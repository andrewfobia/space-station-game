// Боты: бродят по станции (путь BFS), иногда пишут в чат. Живут внутри LocalAdapter.
import { rand, pick } from '../core/util.js';

export class Bot {
  constructor(id, name, race, equipped, station, chat) {
    this.id = id; this.name = name; this.race = race; this.equipped = equipped;
    this.station = station; this.chat = chat;
    const p = station.randomPoint(Math.random, 12);
    // стартуем рядом с хабом, чтобы игрок сразу увидел ботов
    const hub = station.modules[0].px;
    this.x = hub.x + hub.w * rand(0.2, 0.8); this.y = hub.y + hub.h * rand(0.2, 0.8);
    if (station.blocked(this.x, this.y, 12)) { this.x = p.x; this.y = p.y; }
    this.dir = 'down'; this.moving = false; this.speed = rand(55, 85);
    this.path = []; this.idle = rand(0.2, 2); this.chatT = rand(3, 9);
  }
  /** Возвращает фразу, если бот решил заговорить. */
  update(dt) {
    let said = null;
    this.chatT -= dt;
    if (this.chatT <= 0) {
      this.chatT = rand(10, 28);
      const room = this.station.moduleAt(this.x, this.y)?.type;
      const pool = [...this.chat.generic, ...(this.chat[room] || []), ...(this.chat[room] || [])];
      said = pick(pool);
    }
    if (this.path.length === 0) {
      this.moving = false;
      this.idle -= dt;
      if (this.idle <= 0) {
        const t = Math.random() < 0.5 && this.station.terminals.length
          ? pick(this.station.terminals) : null;
        const goal = t ? { x: t.px + rand(-28, 28), y: t.py + rand(14, 36) } : this.station.randomPoint(Math.random, 12);
        this.path = this.station.findPath(this.x, this.y, goal.x, goal.y, 11);
        this.idle = rand(1, 5);
      }
      return said;
    }
    const tgt = this.path[0];
    const dx = tgt.x - this.x, dy = tgt.y - this.y, d = Math.hypot(dx, dy), step = this.speed * dt;
    if (d <= step) { this.x = tgt.x; this.y = tgt.y; this.path.shift(); }
    else { this.x += (dx / d) * step; this.y += (dy / d) * step; }
    this.moving = true;
    this.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return said;
  }
  snapshot() { return { id: this.id, name: this.name, race: this.race, x: this.x, y: this.y, dir: this.dir, equipped: this.equipped }; }
}
