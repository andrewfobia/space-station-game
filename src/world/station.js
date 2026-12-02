// Станция: тайловая сетка (проходимость, твёрдые предметы), терминалы, коллизии, поиск пути для ботов.
import { TILE } from '../core/config.js';

export const MARGIN = 6; // пустые тайлы космоса вокруг станции

export class Station {
  static async load(url = 'data/modules.json') {
    return new Station(await (await fetch(url)).json());
  }

  constructor(data) {
    this.data = data;
    const rects = [...data.modules.map((m) => m.rect), ...data.corridors];
    const minX = Math.min(...rects.map((r) => r.x)), minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.w)), maxY = Math.max(...rects.map((r) => r.y + r.h));
    this.ox = MARGIN - minX; this.oy = MARGIN - minY;
    this.cols = maxX - minX + MARGIN * 2; this.rows = maxY - minY + MARGIN * 2;
    this.width = this.cols * TILE; this.height = this.rows * TILE;

    const n = this.cols * this.rows;
    this.walk = new Uint8Array(n);          // 1 — пол
    this.solid = new Uint8Array(n);         // 1 — занято предметом
    this.zone = new Int16Array(n).fill(-1); // индекс модуля, -1 — коридор/пусто

    const fill = (r, fn) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) fn((y + this.oy) * this.cols + (x + this.ox)); };
    this.modules = data.modules.map((m, i) => {
      fill(m.rect, (k) => { this.walk[k] = 1; this.zone[k] = i; });
      return { ...m, index: i, px: this.#rectPx(m.rect) };
    });
    this.corridors = data.corridors.map((c) => { fill(c, (k) => { this.walk[k] = 1; }); return { ...c, px: this.#rectPx(c) }; });

    // Предметы интерьера; твёрдые закрывают тайлы
    this.props = [];
    for (const m of this.modules) for (const p of m.props || []) {
      this.props.push({ ...p, moduleId: m.id, px: this.#rectPx(p) });
      if (p.solid) fill(p, (k) => { this.solid[k] = 1; });
    }
    // Терминалы
    this.terminals = [];
    for (const m of this.modules) for (const t of m.terminals || [])
      this.terminals.push({ ...t, moduleId: m.id, color: m.accent, px: (t.x + this.ox) * TILE, py: (t.y + this.oy) * TILE });
    this.spawn = { x: (data.spawn.x + this.ox) * TILE, y: (data.spawn.y + this.oy) * TILE };
  }

  #rectPx(r) { return { x: (r.x + this.ox) * TILE, y: (r.y + this.oy) * TILE, w: r.w * TILE, h: r.h * TILE }; }

  // ---- сетка ----
  idx(tx, ty) { return ty * this.cols + tx; }
  inBounds(tx, ty) { return tx >= 0 && ty >= 0 && tx < this.cols && ty < this.rows; }
  isFloor(tx, ty) { return this.inBounds(tx, ty) && this.walk[this.idx(tx, ty)] === 1; }
  isSolid(tx, ty) { return !this.isFloor(tx, ty) || this.solid[this.idx(tx, ty)] === 1; }

  /** Пересекается ли бокс радиуса r вокруг (x,y) со стеной/предметом. */
  blocked(x, y, r) {
    const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
    const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (this.isSolid(tx, ty)) return true;
    return false;
  }

  /** Сдвиг сущности по осям раздельно — скольжение вдоль стен. */
  move(ent, dx, dy, r) {
    if (!this.blocked(ent.x + dx, ent.y, r)) ent.x += dx;
    if (!this.blocked(ent.x, ent.y + dy, r)) ent.y += dy;
  }

  /** Модуль в точке (null — коридор). */
  moduleAt(x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!this.inBounds(tx, ty)) return null;
    const z = this.zone[this.idx(tx, ty)];
    return z >= 0 ? this.modules[z] : null;
  }

  nearestTerminal(x, y, radius) {
    let best = null, bd = radius;
    for (const t of this.terminals) { const d = Math.hypot(t.px - x, t.py - y); if (d <= bd) { bd = d; best = t; } }
    return best;
  }

  // ---- навигация ботов ----
  randomPoint(rng = Math.random, r = 10) {
    for (let i = 0; i < 50; i++) {
      const m = this.modules[Math.floor(rng() * this.modules.length)];
      const x = m.px.x + rng() * m.px.w, y = m.px.y + rng() * m.px.h;
      if (!this.blocked(x, y, r)) return { x, y };
    }
    return { ...this.spawn };
  }

  lineClear(x0, y0, x1, y1, r) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6);
    for (let i = 1; i <= steps; i++) { const t = i / steps; if (this.blocked(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r)) return false; }
    return true;
  }

  /** BFS по тайлам + упрощение пути (натяжение нити). Возвращает массив точек или []. */
  findPath(x0, y0, x1, y1, r = 10) {
    const sx = Math.floor(x0 / TILE), sy = Math.floor(y0 / TILE), ex = Math.floor(x1 / TILE), ey = Math.floor(y1 / TILE);
    if (this.isSolid(ex, ey) || this.isSolid(sx, sy)) return [];
    const prev = new Int32Array(this.cols * this.rows).fill(-1);
    const s = this.idx(sx, sy), e = this.idx(ex, ey);
    const q = [s]; prev[s] = s;
    for (let h = 0; h < q.length && prev[e] < 0; h++) {
      const c = q[h], cx = c % this.cols, cy = (c / this.cols) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (this.isSolid(nx, ny)) continue;
        const k = this.idx(nx, ny);
        if (prev[k] < 0) { prev[k] = c; q.push(k); }
      }
    }
    if (prev[e] < 0) return [];
    const tiles = [];
    for (let c = e; c !== s; c = prev[c]) tiles.push(c);
    tiles.reverse();
    const pts = tiles.map((c) => ({ x: (c % this.cols + 0.5) * TILE, y: ((c / this.cols | 0) + 0.5) * TILE }));
    pts[pts.length - 1] = { x: x1, y: y1 };
    const out = []; let cur = { x: x0, y: y0 }, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !this.lineClear(cur.x, cur.y, pts[j].x, pts[j].y, r)) j--;
      out.push(pts[j]); cur = pts[j]; i = j + 1;
    }
    return out;
  }
}
