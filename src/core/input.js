// Ввод: плавающий виртуальный джойстик (тач/мышь) + WASD/стрелки + горячие клавиши.
const JOY_R = 48;

export class Input {
  enabled = true;
  keys = new Set();
  joy = { active: false, id: null, bx: 0, by: 0, kx: 0, ky: 0, x: 0, y: 0 };
  onUse = null; onChat = null; onEscape = null; onTap = null; // onTap(cssX, cssY) — короткий тап = «идти сюда»
  pending = null;
  touchDevice = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  constructor(canvas) {
    this.canvas = canvas;
    canvas.addEventListener('pointerdown', (e) => this.#down(e));
    canvas.addEventListener('pointermove', (e) => this.#move(e));
    canvas.addEventListener('pointerup', (e) => this.#up(e));
    canvas.addEventListener('pointercancel', (e) => this.#up(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.#key(e, true));
    window.addEventListener('keyup', (e) => this.#key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.pending = null; this.#reset(); });
  }

  #pos(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  #down(e) {
    if (this.joy.active || this.pending) return;
    const [x, y] = this.#pos(e);
    this.pending = { id: e.pointerId, x, y, t0: performance.now() }; // джойстик включится, как только палец сдвинется
    this.canvas.setPointerCapture?.(e.pointerId);
  }
  #move(e) {
    const j = this.joy, pd = this.pending;
    const [x, y] = this.#pos(e);
    if (pd && e.pointerId === pd.id && Math.hypot(x - pd.x, y - pd.y) > 10) {
      Object.assign(j, { active: true, id: pd.id, bx: pd.x, by: pd.y, kx: pd.x, ky: pd.y, x: 0, y: 0 }); this.pending = null;
    }
    if (!j.active || e.pointerId !== j.id) return;
    let dx = x - j.bx, dy = y - j.by;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx = (dx / d) * JOY_R; dy = (dy / d) * JOY_R; }
    j.kx = j.bx + dx; j.ky = j.by + dy;
    const m = Math.min(1, d / JOY_R), dead = 0.15;
    const k = m < dead ? 0 : (m - dead) / (1 - dead);
    j.x = d > 0 ? (x - j.bx) / d * k : 0;
    j.y = d > 0 ? (y - j.by) / d * k : 0;
  }
  #up(e) {
    const pd = this.pending;
    if (pd && e.pointerId === pd.id) { this.pending = null; if (this.enabled && performance.now() - pd.t0 < 400) this.onTap?.(pd.x, pd.y); return; }
    if (this.joy.active && e.pointerId === this.joy.id) this.#reset();
  }
  #reset() { Object.assign(this.joy, { active: false, id: null, x: 0, y: 0 }); }

  #key(e, down) {
    if (!down) this.keys.delete(e.code); // отпускание всегда снимаем, даже если фокус в поле чата
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) { if (down && e.code === 'Escape') this.onEscape?.(); return; }
    const c = e.code;
    const move = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    if (move.includes(c)) { down ? this.keys.add(c) : this.keys.delete(c); e.preventDefault(); return; }
    if (!down) return;
    if (c === 'KeyE' || c === 'Space') { if (!e.repeat) this.onUse?.(); e.preventDefault(); }
    else if (c === 'Enter' || c === 'KeyT') { if (!e.repeat) { this.onChat?.(); e.preventDefault(); } }
    else if (c === 'Escape') this.onEscape?.();
  }

  /** Вектор движения длиной ≤ 1. */
  get vector() {
    if (!this.enabled) return { x: 0, y: 0 };
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
    return { x: this.joy.x, y: this.joy.y };
  }
}
