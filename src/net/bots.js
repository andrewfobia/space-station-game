// Боты: бродят по сценам станции (ходят к терминалам и через двери), иногда пишут в чат. Живут внутри LocalAdapter.
import { rand, pick } from '../core/util.js';
import { applyFacing } from '../world/character.js';

export class Bot {
  constructor(id, name, race, equipped, station, chat) {
    this.id = id; this.name = name; this.race = race; this.equipped = equipped;
    this.station = station; this.chat = chat;
    // половина ботов стартует в атриуме (чтобы игрок сразу кого-то увидел), остальные — по другим сценам
    const ids = [...station.scenes.keys()];
    this.scene = Math.random() < 0.6 ? 'atrium' : pick(ids);
    const sc = station.scene(this.scene);
    [this.x, this.y] = station.randomPoint(sc);
    this.face = 1; this.moving = false; this.speed = rand(0.7, 1);
    this.path = []; this.idle = rand(0.2, 2); this.chatT = rand(3, 9); this.goalExit = null; this.emoteT = rand(12, 30);
  }
  /** Возвращает { say, emote, moved: scene } события за кадр. */
  update(dt) {
    const out = {}, st = this.station, sc = st.scene(this.scene);
    this.chatT -= dt; this.emoteT -= dt;
    if (this.chatT <= 0) {
      this.chatT = rand(10, 28);
      const pool = [...this.chat.generic, ...(this.chat[sc.type] || []), ...(this.chat[sc.type] || [])];
      out.say = pick(pool);
    }
    if (this.emoteT <= 0) { this.emoteT = rand(15, 40); out.emote = pick(['wave', 'bow', 'point', 'dance']); }
    if (this.path.length === 0) {
      if (this.goalExit) { // дошли до двери — переходим в соседнюю сцену
        const e = this.goalExit; this.goalExit = null;
        this.scene = e.to; this.x = e.at[0]; this.y = e.at[1]; this.moving = false; this.idle = rand(0.5, 2);
        out.moved = true; return out;
      }
      this.moving = false; this.idle -= dt;
      if (this.idle <= 0) {
        const r = Math.random();
        let goal;
        if (r < 0.2 && sc.exits.length) { const e = pick(sc.exits); this.goalExit = e; const [cx, cy] = st.exitCenter(e); goal = [cx, cy]; }
        else if (r < 0.55 && sc.terminals.length) { const t = pick(sc.terminals); goal = [t.x + rand(-40, 40), t.y + rand(25, 55)]; }
        else goal = st.randomPoint(sc);
        this.path = st.findPath(sc, this.x, this.y, goal[0], goal[1]);
        if (!this.path.length) this.goalExit = null;
        this.idle = rand(1, 5);
      }
      return out;
    }
    const tgt = this.path[0], dx = tgt.x - this.x, dy = tgt.y - this.y, d = Math.hypot(dx, dy);
    const step = 120 * this.speed * st.depth(sc, this.y) * dt;
    if (d <= step) { this.x = tgt.x; this.y = tgt.y; this.path.shift(); }
    else { this.x += (dx / d) * step; this.y += (dy / d) * step * 0.6; }
    this.moving = true;
    applyFacing(this, dx, dy);
    return out;
  }
  snapshot() { return { id: this.id, name: this.name, race: this.race, scene: this.scene, x: this.x, y: this.y, face: this.face, view: this.view, equipped: this.equipped }; }
}
