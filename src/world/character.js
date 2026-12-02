// Персонаж на сцене (игрок или чужой игрок): позиция, направление, облачко чата.
export class Character {
  constructor({ id, name, race, x, y, equipped }) {
    this.id = id; this.name = name || '???'; this.race = race || 'human';
    this.x = x; this.y = y; this.tx = x; this.ty = y;
    this.dir = 'down'; this.moving = false;
    this.equipped = { hat: null, visor: null, suit: null, ...(equipped || {}) };
    this.bubble = null; // { text, t, life }
    this.isSelf = false;
  }
  say(text) { this.bubble = { text, t: 0, life: 4 + Math.min(4, text.length * 0.05) }; }
  tickBubble(dt) {
    if (!this.bubble) return;
    this.bubble.t += dt;
    if (this.bubble.t > this.bubble.life) this.bubble = null;
  }
  /** Чужие игроки плавно догоняют позицию, присланную сетью. */
  interpolate(dt) {
    const k = Math.min(1, dt * 10);
    const dx = this.tx - this.x, dy = this.ty - this.y;
    this.x += dx * k; this.y += dy * k;
    this.moving = Math.hypot(dx, dy) > 0.6;
  }
}

export function dirFromVector(x, y, prev) {
  if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) return prev;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}
