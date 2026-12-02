// Главный класс: собирает мир, сеть, UI и крутит цикл.
import { PLAYER_RADIUS, PLAYER_SPEED, INTERACT_RADIUS, NET_SEND_INTERVAL } from './config.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { World } from '../world/world.js';
import { Renderer } from '../world/render.js';
import { dirFromVector } from '../world/character.js';
import { Modal } from '../ui/modal.js';
import { Hud } from '../ui/hud.js';
import { ChatUI } from '../ui/chat.js';
import { makeToast } from '../ui/toast.js';
import { openShop } from '../ui/shop.js';
import { openMenu } from '../ui/menu.js';
import { MINIGAMES } from '../minigames/index.js';

export class Game {
  time = 0; sendT = 0; near = null; ready = false; route = [];

  constructor({ canvas, station, assets, save, net }) {
    Object.assign(this, { canvas, station, assets, save, net });
    this.world = new World(station);
    this.camera = new Camera();
    this.renderer = new Renderer(canvas, station, assets);
    this.input = new Input(canvas);
    this.toast = makeToast(document.getElementById('toasts'));
    this.modal = new Modal(document.getElementById('modalRoot'));
    this.modal.onChange = (open) => { this.input.enabled = !open; };
    this.chat = new ChatUI({ onSend: (t) => this.net.sendChat(t) });
    this.hud = new Hud(save, { onChat: () => this.chat.toggle(), onMenu: () => this.openMenu(), onUse: () => this.useNearest() });
    this.input.onUse = () => this.useNearest();
    this.input.onTap = (x, y) => this.#tapMove(x, y);
    this.input.onChat = () => { if (!this.modal.isOpen) this.chat.toggle(); };
    this.input.onEscape = () => { if (this.modal.isOpen) this.modal.close(); else if (this.chat.open) this.chat.close(); };
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.renderer.resize(), 200));
  }

  async start() {
    const s = this.save.data;
    const me = this.world.setPlayer({ id: 'me', name: s.name, race: s.race, equipped: s.equipped });
    this.#wireNet();
    await this.net.connect({ name: s.name, race: s.race, equipped: s.equipped });
    this.camera.follow(me.x, me.y, 0, this.renderer.viewW, this.renderer.viewH, this.station.width, this.station.height, true);
    this.ready = true;
    let last = performance.now();
    const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.#update(dt); this.#draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  #wireNet() {
    const { net, world } = this;
    net.on('welcome', ({ selfId, players }) => { for (const p of players) if (p.id !== selfId) world.addRemote(p); });
    net.on('join', (p) => world.addRemote(p));
    net.on('leave', ({ id }) => world.remove(id));
    net.on('state', (m) => { const c = world.get(m.id); if (c && !c.isSelf) { c.tx = m.x; c.ty = m.y; c.dir = m.dir || c.dir; } });
    net.on('appearance', (m) => { const c = world.get(m.id); if (c) Object.assign(c, { name: m.name, race: m.race, equipped: m.equipped }); });
    net.on('chat', (m) => {
      const c = world.get(m.id); c?.say(m.text);
      this.chat.add({ name: m.name, text: m.text, self: m.id === world.player.id });
    });
  }

  #update(dt) {
    this.time += dt;
    const p = this.world.player, v = this.input.vector;
    const dx = v.x * PLAYER_SPEED * dt, dy = v.y * PLAYER_SPEED * dt;
    p.moving = Math.hypot(v.x, v.y) > 0.05;
    if (p.moving) { this.route = []; this.world.dest = null; this.station.move(p, dx, dy, PLAYER_RADIUS); p.dir = dirFromVector(v.x, v.y, p.dir); }
    else if (this.route.length) this.#followRoute(p, dt);
    this.net.update(dt);
    this.sendT += dt;
    if (this.sendT >= NET_SEND_INTERVAL) { this.sendT = 0; this.net.sendState({ x: p.x, y: p.y, dir: p.dir, moving: p.moving }); }
    for (const ch of this.world.characters.values()) { if (!ch.isSelf) ch.interpolate(dt); ch.tickBubble(dt); }
    this.near = this.modal.isOpen ? null : this.station.nearestTerminal(p.x, p.y, INTERACT_RADIUS);
    this.hud.setUse(this.near);
    const r = this.renderer;
    this.camera.follow(p.x, p.y - 12, dt, r.viewW, r.viewH, this.station.width, this.station.height);
  }

  /** Тап по экрану = автопуть к точке (GDD §3: тап-to-move по умолчанию; джойстик — перетаскиванием). */
  #tapMove(sx, sy) {
    if (this.modal.isOpen) return;
    const r = this.renderer, p = this.world.player;
    let wx = this.camera.x + sx / r.scale, wy = this.camera.y + sy / r.scale;
    const t = this.station.terminals.find((t) => Math.hypot(t.px - wx, t.py - wy) < 26);
    if (t) { wx = t.px; wy = t.py + 26; }
    const route = this.station.findPath(p.x, p.y, wx, wy, PLAYER_RADIUS + 1);
    if (!route.length) return;
    this.route = route; this.world.dest = { x: wx, y: wy };
  }
  #followRoute(p, dt) {
    const tgt = this.route[0], dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy), step = PLAYER_SPEED * dt;
    if (d <= step) { p.x = tgt.x; p.y = tgt.y; this.route.shift(); }
    else {
      const ox = p.x, oy = p.y;
      this.station.move(p, (dx / d) * step, (dy / d) * step, PLAYER_RADIUS);
      if (Math.hypot(p.x - ox, p.y - oy) < step * 0.2) this.route = []; // упёрлись — отменяем маршрут
    }
    p.moving = true; p.dir = dirFromVector(dx, dy, p.dir);
    if (!this.route.length) { p.moving = false; this.world.dest = null; }
  }

  #draw() { this.renderer.render(this.world, this.camera, this.input, this.time, this.near); }

  // ---- действия ----
  appearance() { // применить профиль игрока к персонажу и сообщить сети
    const s = this.save.data, p = this.world.player;
    Object.assign(p, { name: s.name, race: s.race, equipped: { ...s.equipped } });
    this.net.sendAppearance({ name: s.name, race: s.race, equipped: { ...s.equipped } });
  }

  openMenu() {
    if (this.modal.isOpen) return this.modal.close();
    this.chat.close();
    openMenu({ modal: this.modal, save: this.save, toast: this.toast, onAppearance: () => this.appearance(), onReset: () => this.appearance() });
  }

  useNearest() {
    if (this.modal.isOpen || !this.near) return;
    const t = this.near;
    this.chat.close();
    if (t.action === 'shop') openShop({ modal: this.modal, save: this.save, assets: this.assets, toast: this.toast, onAppearance: () => this.appearance() });
    else if (t.action === 'minigame') this.openMinigame(t.game, t.label);
    else if (t.action === 'drink') {
      if (!this.save.spend(t.price)) return this.toast(`Не хватает Cr: напиток стоит ${t.price}`);
      const line = `* пьёт ${t.drink} *`;
      this.net.sendChat(line); this.toast(`${t.drink}: −${t.price} Cr. Приятного!`);
    }
    else if (t.action === 'info') {
      const h = this.modal.open({ title: t.title || t.label });
      const d = document.createElement('div'); d.className = 'help big'; d.textContent = t.text || ''; h.body.append(d);
    }
  }

  openMinigame(id, title) {
    const Cls = MINIGAMES[id];
    if (!Cls) return this.toast('Мини-игра не найдена: ' + id);
    let game;
    const h = this.modal.open({ title: Cls.meta?.title || title, cls: 'minigame', onClose: () => game?.destroy() });
    const root = document.createElement('div'); root.className = 'mg-root'; h.body.append(root);
    game = new Cls(root, {
      finish: ({ credits }) => {
        this.save.addCredits(credits); this.save.data.stats.games++; this.save.save();
        if (credits > 0) this.toast(`Награда: +${credits} Cr`);
      },
      close: () => this.modal.close(),
      toast: this.toast,
    });
    game.start();
  }

  // Отладка/тесты (используется tools/e2e.mjs)
  debugTeleportToTerminal(id) {
    const t = this.station.terminals.find((x) => x.id === id); if (!t) return false;
    Object.assign(this.world.player, { x: t.px, y: t.py + 26, tx: t.px, ty: t.py + 26 });
    this.camera.follow(t.px, t.py + 26 - 12, 0, this.renderer.viewW, this.renderer.viewH, this.station.width, this.station.height, true);
    return true;
  }
}
