// Локальная заглушка «сервера»: боты вместо живых игроков. Тот же интерфейс, что и у сетевого адаптера.
import { NetworkAdapter } from './NetworkAdapter.js';
import { Bot } from './bots.js';
import { pick } from '../core/util.js';

export class LocalAdapter extends NetworkAdapter {
  /** @param {{station, chat, cosmetics:Array, races:Array, botCount?:number}} opts */
  constructor(opts) {
    super();
    this.o = opts; this.bots = []; this.selfId = 'me'; this.profile = null;
    this.pending = []; // отложенные ответы ботов [{t, fn}]
    this.accum = 0;
  }
  async connect(profile) {
    this.profile = { ...profile };
    const { station, chat, cosmetics, races } = this.o;
    const n = this.o.botCount ?? 5;
    for (let i = 0; i < n; i++) {
      const equipped = { hat: null, visor: null, suit: null };
      if (Math.random() < 0.6) { const it = pick(cosmetics); equipped[it.slot] = it.id; }
      this.bots.push(new Bot('bot' + i, chat.names[i % chat.names.length], races[i % races.length].id, equipped, station, chat));
    }
    const players = this.bots.map((b) => b.snapshot());
    queueMicrotask(() => this.emit('welcome', { selfId: this.selfId, players }));
    return { selfId: this.selfId };
  }
  update(dt) {
    for (const b of this.bots) {
      const ev = b.update(dt);
      if (ev.say) this.emit('chat', { id: b.id, name: b.name, scene: b.scene, text: ev.say, time: Date.now() });
      if (ev.emote) this.emit('emote', { id: b.id, emote: ev.emote });
      if (ev.moved) this.emit('state', { id: b.id, scene: b.scene, x: b.x, y: b.y, face: b.face, view: b.view, moving: false, snap: true });
    }
    this.accum += dt;
    if (this.accum >= 0.1) { // «сетевая» частота 10 Гц
      this.accum = 0;
      for (const b of this.bots) this.emit('state', { id: b.id, scene: b.scene, x: b.x, y: b.y, face: b.face, view: b.view, moving: b.moving });
    }
    for (const p of this.pending) p.t -= dt;
    const due = this.pending.filter((p) => p.t <= 0);
    this.pending = this.pending.filter((p) => p.t > 0);
    due.forEach((p) => p.fn());
  }
  sendState(st) { this.self = st; /* локально некому слать; запоминаем сцену игрока для ответов ботов */ }
  sendEmote() {}
  sendAppearance(info) { Object.assign(this.profile, info); }
  sendChat(text) {
    const scene = this.self?.scene;
    this.emit('chat', { id: this.selfId, name: this.profile.name, scene, text, time: Date.now() });
    // иногда боты отвечают игроку
    const { chat } = this.o;
    const near = this.bots.filter((b) => b.scene === scene);
    if (near.length && Math.random() < 0.7) {
      const bot = pick(near);
      const greet = /прив|здаров|хай|hello|hi\b/i.test(text);
      const reply = pick(greet ? chat.greetings : chat.replies);
      this.pending.push({ t: 1.2 + Math.random() * 2, fn: () => this.emit('chat', { id: bot.id, name: bot.name, scene: bot.scene, text: reply, time: Date.now() }) });
    }
  }
}
