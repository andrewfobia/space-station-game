// Отрисовка мира: запечённая статика станции + динамика (терминалы, персонажи, облачка) + джойстик.
import { TILE } from '../core/config.js';
import { clamp, shade, TAU } from '../core/util.js';
import { drawCharacter, drawNameTag, drawBubble } from './characterArt.js';

// Стили плейсхолдеров предметов: [основной цвет, акцент]
const PROP_STYLE = {
  rug: ['#35507a', '#4cc9f0'], pillar: ['#56637f', '#8fa3c7'], plant: ['#2f7d4a', '#7ee08f'], shelf: ['#6a4b36', '#c58d62'],
  counter: ['#7a5a3a', '#ffb454'], crate: ['#8a6b3f', '#c9a15f'], arcade: ['#3a2f66', '#b48cff'], reactor: ['#2a4a52', '#5ee08a'],
  sofa: ['#7a3f66', '#ff7eb6'], table: ['#5a5568', '#a79fbf'],
};

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Запекаем пол, стены, звёзды и предметы в один канвас (рисуется быстро каждый кадр). */
export function bakeStation(st, assets) {
  const c = document.createElement('canvas'); c.width = st.width; c.height = st.height;
  const g = c.getContext('2d');
  g.fillStyle = '#070b16'; g.fillRect(0, 0, c.width, c.height);
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 380; i++) { g.globalAlpha = 0.25 + rnd() * 0.6; g.fillStyle = rnd() < 0.15 ? '#9fd8ff' : '#fff'; g.fillRect(rnd() * c.width, rnd() * c.height, rnd() < 0.1 ? 2 : 1, rnd() < 0.1 ? 2 : 1); }
  g.globalAlpha = 1;

  const wallImg = assets.get('tile_wall');
  for (let ty = 0; ty < st.rows; ty++) for (let tx = 0; tx < st.cols; tx++) {
    const x = tx * TILE, y = ty * TILE;
    if (st.isFloor(tx, ty)) {
      const zi = st.zone[st.idx(tx, ty)], m = zi >= 0 ? st.modules[zi] : null;
      const img = assets.get('tile_floor_' + (m ? m.type : 'corridor'));
      if (img) g.drawImage(img, x, y, TILE, TILE);
      else {
        g.fillStyle = (tx + ty) % 2 ? (m ? m.floor2 : st.data.corridorFloor2) : (m ? m.floor : st.data.corridorFloor);
        g.fillRect(x, y, TILE, TILE);
        g.strokeStyle = 'rgba(255,255,255,.04)'; g.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      }
    } else {
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (st.isFloor(tx + dx, ty + dy)) { near = true; break; }
      if (!near) continue;
      if (wallImg) { g.drawImage(wallImg, x, y, TILE, TILE); continue; }
      g.fillStyle = '#1b2440'; g.fillRect(x, y, TILE, TILE);
      g.fillStyle = '#2c3a66';
      if (st.isFloor(tx, ty + 1)) g.fillRect(x, y + TILE - 5, TILE, 5);
      if (st.isFloor(tx, ty - 1)) g.fillRect(x, y, TILE, 3);
      if (st.isFloor(tx - 1, ty)) g.fillRect(x, y, 3, TILE);
      if (st.isFloor(tx + 1, ty)) g.fillRect(x + TILE - 3, y, 3, TILE);
    }
  }
  // Подписи модулей на верхней стене
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const m of st.modules) {
    g.font = 'bold 12px system-ui, sans-serif'; g.fillStyle = m.accent; g.globalAlpha = 0.9;
    g.fillText(m.name.toUpperCase(), m.px.x + m.px.w / 2, m.px.y - TILE / 2);
    g.globalAlpha = 1; g.fillStyle = m.accent; g.fillRect(m.px.x + m.px.w / 2 - 30, m.px.y - 6, 60, 2);
  }
  // Предметы интерьера
  for (const p of st.props) drawProp(g, p, assets);
  return c;
}

function drawProp(g, p, assets) {
  const { x, y, w, h } = p.px;
  const img = assets.get('prop_' + p.type);
  if (img) { g.drawImage(img, x, y, w, h); return; }
  const [col, acc] = PROP_STYLE[p.type] || ['#555', '#aaa'];
  if (p.type === 'rug') { g.fillStyle = col; rr(g, x + 2, y + 2, w - 4, h - 4, 14); g.fill(); g.strokeStyle = acc; g.lineWidth = 2; g.stroke(); g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) / 4, 0, TAU); g.stroke(); return; }
  if (p.type === 'pillar') { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x + w / 2, y + h - 3, 14, 6, 0, 0, TAU); g.fill(); g.fillStyle = col; rr(g, x + 5, y + 2, w - 10, h - 6, 6); g.fill(); g.fillStyle = acc; g.fillRect(x + 5, y + 8, w - 10, 3); return; }
  if (p.type === 'plant') { g.fillStyle = '#6a4b36'; rr(g, x + 9, y + 18, 14, 11, 3); g.fill(); g.fillStyle = col; for (const [dx, dy] of [[16, 11], [10, 15], [22, 15], [16, 6]]) { g.beginPath(); g.arc(x + dx, y + dy, 7, 0, TAU); g.fill(); } g.fillStyle = acc; g.beginPath(); g.arc(x + 16, y + 9, 3, 0, TAU); g.fill(); return; }
  if (p.type === 'reactor') {
    g.fillStyle = col; rr(g, x + 2, y + 2, w - 4, h - 4, 8); g.fill();
    g.strokeStyle = acc; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#0a1a1d'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 20, 0, TAU); g.fill();
    g.fillStyle = acc; g.globalAlpha = 0.85; g.beginPath(); g.arc(x + w / 2, y + h / 2, 11, 0, TAU); g.fill(); g.globalAlpha = 1; return;
  }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 2, y + h - 4, w - 4, 4);
  g.fillStyle = col; rr(g, x + 1, y + 1, w - 2, h - 3, 5); g.fill();
  g.fillStyle = shade(col, 30); g.fillRect(x + 3, y + 3, w - 6, 4);
  g.fillStyle = acc;
  if (p.type === 'shelf') for (let i = 0; i < h / TILE; i++) g.fillRect(x + 6, y + i * TILE + 8, w - 12, 3), g.fillRect(x + 6, y + i * TILE + 20, w - 12, 3);
  else if (p.type === 'counter') g.fillRect(x + 6, y + h - 10, w - 12, 3);
  else if (p.type === 'arcade') for (let i = 0; i < w / TILE; i++) { g.fillRect(x + i * TILE + 6, y + 10, TILE - 12, 8); }
  else if (p.type === 'sofa') { g.fillRect(x + 4, y + 4, w - 8, 5); }
  else if (p.type === 'crate') { g.strokeStyle = acc; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, h - 12); }
  else if (p.type === 'table') { g.strokeStyle = acc; g.lineWidth = 2; g.strokeRect(x + 6, y + 6, w - 12, h - 14); }
}

function drawTerminal(ctx, t, assets, time, near) {
  const { px: x, py: y } = t;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3 + x);
  const img = assets.get('terminal_' + t.action) || assets.get('terminal_' + t.id);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + 8, 13, 5, 0, 0, TAU); ctx.fill();
  if (img) ctx.drawImage(img, x - TILE / 2, y - TILE + 8, TILE, TILE);
  else {
    ctx.fillStyle = '#1a2036'; rr(ctx, x - 12, y - 18, 24, 26, 4); ctx.fill();
    ctx.strokeStyle = t.color; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = t.color; ctx.globalAlpha = 0.45 + 0.35 * pulse; rr(ctx, x - 9, y - 15, 18, 13, 2); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.glyph || '*', x, y - 8);
    ctx.fillStyle = t.color; ctx.fillRect(x - 6, y + 1, 12, 2);
  }
  // кольцо зоны использования
  ctx.strokeStyle = t.color; ctx.globalAlpha = near ? 0.9 : 0.25 + 0.2 * pulse; ctx.lineWidth = near ? 2 : 1;
  ctx.beginPath(); ctx.ellipse(x, y + 8, 20 + pulse * 3, 8 + pulse, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  if (near) {
    ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#fff';
    ctx.strokeText(t.label, x, y - 36); ctx.fillText(t.label, x, y - 36);
  }
}

export class Renderer {
  constructor(canvas, station, assets) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.station = station; this.assets = assets;
    this.baked = bakeStation(station, assets);
    this.cssW = 0; this.cssH = 0; this.dpr = 1; this.scale = 1; this.viewW = 0; this.viewH = 0;
    this.resize();
  }
  /** Подгоняем канвас под экран с учётом devicePixelRatio; масштаб мира зависит от короткой стороны. */
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, r.width); this.cssH = Math.max(1, r.height);
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    this.canvas.width = Math.round(this.cssW * this.dpr); this.canvas.height = Math.round(this.cssH * this.dpr);
    this.scale = clamp(Math.min(this.cssW, this.cssH) / 320, 1, 2);
    this.viewW = this.cssW / this.scale; this.viewH = this.cssH / this.scale;
  }
  render(world, cam, input, time, nearTerminal) {
    const { ctx, dpr, scale } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#070b16'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const s = dpr * scale;
    ctx.setTransform(s, 0, 0, s, -Math.round(cam.x * s), -Math.round(cam.y * s));
    ctx.imageSmoothingEnabled = !this.assets.pixelArt;
    ctx.drawImage(this.baked, 0, 0);
    for (const t of this.station.terminals) drawTerminal(ctx, t, this.assets, time, t === nearTerminal);
    if (world.dest) { // маркер цели тап-to-move
      const k = 0.5 + 0.5 * Math.sin(time * 8);
      ctx.strokeStyle = '#7fe3ff'; ctx.globalAlpha = 0.9; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(world.dest.x, world.dest.y, 8 + k * 3, 4 + k * 1.5, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const list = [...world.characters.values()].sort((a, b) => a.y - b.y);
    for (const ch of list) { drawCharacter(ctx, ch, this.assets, time); drawNameTag(ctx, ch, ch.isSelf ? '#7fe3ff' : '#fff'); }
    for (const ch of list) drawBubble(ctx, ch);
    // экранный слой: джойстик
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const j = input.joy;
    if (j.active) this.#joystick(j.bx, j.by, j.kx, j.ky, 1);
    else if (input.touchDevice && input.enabled) this.#joystick(78, this.cssH - 120, 78, this.cssH - 120, 0.35);
  }
  #joystick(bx, by, kx, ky, a) {
    const { ctx } = this;
    ctx.globalAlpha = a; ctx.lineWidth = 2;
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.strokeStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.arc(bx, by, 48, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(76,201,240,.55)'; ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(kx, ky, 22, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
