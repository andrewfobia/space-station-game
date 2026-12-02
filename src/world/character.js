// Персонаж на сцене (игрок или чужой игрок): сцена, позиция, вид (front/side/back), облачко чата, жест.
import { EMOTE_TIME } from '../core/config.js';

/** Обновляет лицо (лево/право) и вид (front/side/back) по вектору движения. */
export function applyFacing(ch, dx, dy) {
  if (Math.abs(dx) > 0.6) ch.face = dx > 0 ? 1 : -1;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx < 0.25 && ady < 0.25) return;
  if (adx > ady * 1.05) ch.view = 'side';
  else ch.view = dy < 0 ? 'back' : 'front';
}

export class Character {
  constructor({ id, name, race, scene, x, y, equipped, view, face }) {
    this.id = id; this.name = name || '???'; this.race = race || 'human';
    this.scene = scene; this.x = x; this.y = y; this.tx = x; this.ty = y;
    this.face = face || 1;  // 1 — вправо (side как в арте), -1 — влево (зеркало)
    this.view = view || 'front'; // front | side | back — по направлению движения
    this.moving = false;
    this.equipped = { hat: null, visor: null, suit: null, ...(equipped || {}) };
    this.bubble = null;     // { text, t, life }
    this.emote = null;      // { anim: wave|bow|point|dance, t }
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
    if (this.moving) applyFacing(this, dx, dy);
  }
}
