// Станция = набор сцен. В каждой: выпуклый пол (многоугольник), препятствия, зоны выхода, терминалы.
// Все координаты — в единицах сцены (см. SCENE_W/H). Глубина: чем выше по экрану, тем меньше персонаж.
import { FOOT_MARGIN } from '../core/config.js';
import { clamp } from '../core/util.js';

function inPoly(poly, x, y) { // выпуклый (и вообще простой) многоугольник, чётно-нечётное правило
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function nearestOnSegment(ax, ay, bx, by, px, py) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return [ax + dx * t, ay + dy * t];
}

export class Station {
  static async load(url = 'data/scenes.json') { return new Station(await (await fetch(url)).json()); }

  constructor(data) {
    this.data = data;
    this.width = data.size.w; this.height = data.size.h;
    this.scenes = new Map();
    for (const s of data.scenes) {
      this.scenes.set(s.id, {
        ...s, blockers: s.blockers || [], exits: (s.exits || []).map((e) => ({ ...e, scene: s.id })),
        terminals: (s.terminals || []).map((t) => ({ ...t, scene: s.id, color: s.accent })),
      });
    }
    this.spawn = { ...data.spawn };
  }
  scene(id) { return this.scenes.get(id); }
  get terminals() { return [...this.scenes.values()].flatMap((s) => s.terminals); }
  get exits() { return [...this.scenes.values()].flatMap((s) => s.exits); }

  /** Масштаб персонажа на высоте y (глубина). */
  depth(scene, y) {
    const [a, b] = scene.scaleRange, t = clamp((y - scene.floorTop) / (this.height - scene.floorTop), 0, 1);
    return a + (b - a) * t;
  }

  /** Можно ли стоять ногами в точке (внутри пола, не в препятствии). */
  walkable(scene, x, y, margin = FOOT_MARGIN) {
    if (!inPoly(scene.floor, x, y)) return false;
    // отступ от краёв пола — проверяем 4 точки вокруг (края экрана/низ оставляем открытыми для выходов)
    for (const [dx, dy] of [[margin, 0], [-margin, 0], [0, -margin]]) {
      const px = x + dx, py = y + dy;
      if (px < 0 || px > this.width) continue;
      if (!inPoly(scene.floor, px, py)) return false;
    }
    for (const b of scene.blockers) {
      if (b.ellipse) { const [cx, cy, rx, ry] = b.ellipse; if (((x - cx) / (rx + margin)) ** 2 + ((y - cy) / (ry + margin * 0.6)) ** 2 < 1) return false; }
      else if (b.rect) { const [rx, ry, rw, rh] = b.rect; if (x > rx - margin && x < rx + rw + margin && y > ry - margin && y < ry + rh + margin) return false; }
    }
    return true;
  }

  /** Сдвиг по осям раздельно — скольжение вдоль краёв пола и препятствий. */
  move(scene, ent, dx, dy) {
    if (this.walkable(scene, ent.x + dx, ent.y)) ent.x += dx;
    if (this.walkable(scene, ent.x, ent.y + dy)) ent.y += dy;
  }

  /** Ближайшая проходимая точка к (x,y) — для тапа вне пола. */
  clampToFloor(scene, x, y) {
    x = clamp(x, 0, this.width); y = clamp(y, 0, this.height);
    if (this.walkable(scene, x, y)) return [x, y];
    let best = null, bd = Infinity;
    const poly = scene.floor;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const [px, py] = nearestOnSegment(a[0], a[1], b[0], b[1], x, y);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = [px, py]; }
    }
    // сдвигаем чуть внутрь пола, к центру
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    for (let k = 0; k <= 12; k++) {
      const t = k / 12 * 0.1, px = best[0] + (cx - best[0]) * t, py = best[1] + (cy - best[1]) * t;
      if (this.walkable(scene, px, py, 2)) return [px, py];
    }
    return best;
  }

  /** Зона выхода под ногами. */
  exitAt(scene, x, y) {
    for (const e of scene.exits) { const [rx, ry, rw, rh] = e.rect; if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return e; }
    return null;
  }
  exitCenter(e) { const [rx, ry, rw, rh] = e.rect; return [rx + rw / 2, ry + rh / 2]; }

  nearestTerminal(scene, x, y, radius) {
    let best = null, bd = radius;
    for (const t of scene.terminals) { const d = Math.hypot(t.x - x, (t.y - y) * 1.6); if (d <= bd) { bd = d; best = t; } }
    return best;
  }


  /** Путь по сетке 15 ед. (A*-подобный BFS, 8 соседей) с упрощением по прямой видимости. Пусто — цели не достичь. */
  findPath(scene, x0, y0, x1, y1) {
    const [tx, ty] = this.clampToFloor(scene, x1, y1);
    if (this.#clear(scene, x0, y0, tx, ty)) return [{ x: tx, y: ty }];
    const G = 15, cols = Math.ceil(this.width / G) + 1, rows = Math.ceil(this.height / G) + 1;
    const cx = (i) => Math.min(this.width, i * G), cy = (j) => Math.min(this.height, j * G);
    const ok = (i, j) => this.walkable(scene, cx(i), cy(j), 3);
    const near = (x, y) => {
      let best = null, bd = Infinity;
      const ci = Math.round(x / G), cj = Math.round(y / G);
      for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++) {
        const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= cols || j >= rows || !ok(i, j)) continue;
        const d = Math.hypot(cx(i) - x, cy(j) - y); if (d < bd) { bd = d; best = [i, j]; }
      }
      return best;
    };
    const s = near(x0, y0), g = near(tx, ty);
    if (!s || !g) return [];
    const key = (i, j) => j * cols + i, prev = new Map([[key(...s), -1]]), q = [s];
    for (let h = 0; h < q.length; h++) {
      const [i, j] = q[h];
      if (i === g[0] && j === g[1]) break;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a = i + di, b = j + dj, k = key(a, b);
        if (a < 0 || b < 0 || a >= cols || b >= rows || prev.has(k) || !ok(a, b)) continue;
        if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;
        prev.set(k, key(i, j)); q.push([a, b]);
      }
    }
    if (!prev.has(key(...g))) return [];
    const pts = []; for (let k = key(...g); k !== -1; k = prev.get(k)) pts.push({ x: cx(k % cols), y: cy(Math.floor(k / cols)) });
    pts.reverse(); pts.push({ x: tx, y: ty });
    const out = []; let ax = x0, ay = y0, i = 0;
    while (i < pts.length) { // упрощение: идём к самой дальней видимой точке
      let j = pts.length - 1; while (j > i && !this.#clear(scene, ax, ay, pts[j].x, pts[j].y)) j--;
      out.push(pts[j]); ax = pts[j].x; ay = pts[j].y; i = j + 1;
    }
    return out;
  }
  #clear(scene, x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.walkable(scene, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 3)) return false; }
    return true;
  }

  randomPoint(scene, rng = Math.random) {
    const xs = scene.floor.map((p) => p[0]), ys = scene.floor.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let i = 0; i < 60; i++) {
      const x = x0 + rng() * (x1 - x0), y = y0 + rng() * (y1 - y0);
      if (this.walkable(scene, x, y, 14) && !this.exitAt(scene, x, y) && y < this.height - 40) return [x, y];
    }
    return [this.spawn.x, this.spawn.y];
  }
}
