// Персонаж на сцене (игрок или чужой игрок): сцена, позиция, направление, облачко чата, эмоция.
import { EMOTE_TIME } from '../core/config.js';

export class Character {
  constructor({ id, name, race, scene, x, y, equipped }) {
    this.id = id; this.name = name || '???'; this.race = race || 'human';
    this.scene = scene; this.x = x; this.y = y; this.tx = x; this.ty = y;
    this.face = 1;          // 1 — смотрит вправо (спрайт как есть), -1 — влево (зеркало)
    this.moving = false;
    this.equipped = { hat: null, visor: null, suit: null, ...(equipped || {}) };
    this.bubble = null;     // { text, t, life }
    this.emote = null;      // { id, kind: happy|surprised|shy, anim, t }
    this.isSelf = false;
    this.animT = Math.random() * 10;
  }
  say(text) { this.bubble = { text, t: 0, life: 4 + Math.min(4, text.length * 0.05) }; }
  doEmote(e) { this.emote = { ...e, t: 0 }; }
  tick(dt) {
    this.animT += dt;
    if (this.bubble && (this.bubble.t += dt) > this.bubble.life) this.bubble = null;
    if (this.emote && (this.emote.t += dt) > EMOTE_TIME) this.emote = null;
  }
  /** Чужие игроки плавно догоняют позицию, присланную сетью (в одной сцене). */
  interpolate(dt) {
    const k = Math.min(1, dt * 10);
    const dx = this.tx - this.x, dy = this.ty - this.y;
    this.x += dx * k; this.y += dy * k;
    this.moving = Math.hypot(dx, dy) > 0.8;
    if (Math.abs(dx) > 0.6) this.face = dx > 0 ? 1 : -1;
  }
}
