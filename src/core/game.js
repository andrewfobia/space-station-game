// Главный класс: собирает мир, сеть, UI и крутит цикл. Станция — набор сцен с переходами через двери/края экрана.
import { WALK_SPEED, INTERACT_RADIUS, NET_SEND_INTERVAL, FADE_TIME } from './config.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { World } from '../world/world.js';
import { applyFacing } from '../world/character.js';
import { Renderer } from '../world/render.js';
import { EMOTES } from '../world/characterArt.js';
import { Modal } from '../ui/modal.js';
import { Hud } from '../ui/hud.js';
import { ChatUI } from '../ui/chat.js';
import { makeToast } from '../ui/toast.js';
import { openShop } from '../ui/shop.js';
import { openMenu } from '../ui/menu.js';
import { MINIGAMES } from '../minigames/index.js';
import { audio as audioApi } from './audio.js';

const DEPTH_Y = 0.6; // движение «вглубь» медленнее, чем вбок (перспектива)

export class Game {
  time = 0; sendT = 0; near = null; ready = false; route = []; stepAcc = 0.2;
  fade = 0; trans = null; exitLock = true;

  constructor({ canvas, station, assets, save, net, audio }) {
    Object.assign(this, { canvas, station, assets, save, net, audio });
    this.world = new World(station);
    this.camera = new Camera();
    this.renderer = new Renderer(canvas, station, assets);
    this.input = new Input(canvas);
    this.toast = makeToast(document.getElementById('toasts'));
    this.modal = new Modal(document.getElementById('modalRoot'));
    this.modal.onChange = (open) => { this.input.enabled = !open; };
    this.chat = new ChatUI({ onSend: (t) => this.net.sendChat(t) });
    this.hud = new Hud(save, { onChat: () => this.chat.toggle(), onMenu: () => this.openMenu(), onUse: () => this.useNearest(), onEmote: (id) => this.emote(id), onEmoteToggle: () => audioApi.click() });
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
    await this.net.connect({ name: s.name, race: s.race, equipped: s.equipped, scene: me.scene });
    this.#snapCamera();
    this.audio?.setZone(this.world.scene.type);
    this.hud.showScene(this.world.scene.name);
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
    net.on('state', (m) => {
      const c = world.get(m.id); if (!c || c.isSelf) return;
      if (m.face) c.face = m.face;
      if (m.view) c.view = m.view;
      if (m.snap || m.scene !== c.scene) { c.scene = m.scene; c.x = c.tx = m.x; c.y = c.ty = m.y; c.moving = false; }
      else { c.tx = m.x; c.ty = m.y; }
    });
    net.on('emote', (m) => { const c = world.get(m.id); if (c && !c.isSelf && EMOTES[m.emote]) c.doEmote({ anim: m.emote }); });
    net.on('appearance', (m) => { const c = world.get(m.id); if (c) Object.assign(c, { name: m.name, race: m.race, equipped: m.equipped }); });
    net.on('chat', (m) => {
      const self = m.id === world.player.id;
      if (!self && m.scene && m.scene !== world.player.scene) return; // локальный чат: слышно только в своей сцене
      world.get(m.id)?.say(m.text);
      this.chat.add({ name: m.name, text: m.text, self });
    });
  }

  #update(dt) {
    this.time += dt;
    const p = this.world.player, st = this.station, sc = this.world.scene;
    this.#updateTransition(dt);
    const busy = !!this.trans;
    const v = busy ? { x: 0, y: 0 } : this.input.vector;
    const k = st.depth(sc, p.y), spd = WALK_SPEED * k * dt;
    p.moving = Math.hypot(v.x, v.y) > 0.05;
    if (p.moving) {
      this.route = []; this.world.dest = null; p.emote = null;
      st.move(sc, p, v.x * spd, v.y * spd * DEPTH_Y);
      applyFacing(p, v.x, v.y);
    } else if (this.route.length && !busy) this.#followRoute(p, spd);
    this.net.update(dt);
    this.sendT += dt;
    if (this.sendT >= NET_SEND_INTERVAL) { this.sendT = 0; this.net.sendState({ scene: p.scene, x: p.x, y: p.y, face: p.face, view: p.view, moving: p.moving }); }
    for (const ch of this.world.characters.values()) { if (!ch.isSelf) ch.interpolate(dt); ch.tick(dt); }
    // выходы: шаг в зону двери/края = переход (после прибытия зона заблокирована, пока не отойдёшь)
    const ex = st.exitAt(sc, p.x, p.y);
    if (!ex) this.exitLock = false;
    else if (!this.exitLock && !busy && !this.modal.isOpen) this.#goExit(ex);
    this.near = this.modal.isOpen || busy ? null : st.nearestTerminal(sc, p.x, p.y, INTERACT_RADIUS);
    this.hud.setUse(this.near);
    this.#audioWorld(dt, p, sc);
    this.camera.follow(p.x, p.y, dt, this.renderer.viewW, this.renderer.viewH, st.width, st.height);
  }

  // ---- переходы между сценами ----
  #goExit(ex) { this.trans = { ex, t: 0, switched: false }; this.route = []; this.world.dest = null; this.chat.close(); }
  #updateTransition(dt) {
    const tr = this.trans; if (!tr) return;
    tr.t += dt;
    if (!tr.switched) {
      this.fade = Math.min(1, tr.t / FADE_TIME);
      if (tr.t >= FADE_TIME) { tr.switched = true; this.#enterScene(tr.ex.to, tr.ex.at[0], tr.ex.at[1]); tr.t = 0; }
    } else {
      this.fade = Math.max(0, 1 - tr.t / FADE_TIME);
      if (tr.t >= FADE_TIME) { this.trans = null; this.fade = 0; }
    }
  }
  /** Мгновенная смена сцены в момент полного затемнения: игрок, камера и звуковая зона (кроссфейд) — вместе. */
  #enterScene(id, x, y) {
    const p = this.world.player, sc = this.station.scene(id);
    p.scene = id; p.x = p.tx = x; p.y = p.ty = y; p.moving = false; p.emote = null;
    this.exitLock = true; this.route = []; this.world.dest = null; this.stepAcc = 0.2;
    this.#snapCamera();
    this.audio?.setZone(sc.type);
    this.audio?.play('SFX_DOOR', 'sfx');
    this.hud.showScene(sc.name);
    this.net.sendState({ scene: id, x, y, face: p.face, view: p.view, moving: false });
  }
  #snapCamera() { const p = this.world.player; this.camera.follow(p.x, p.y, 0, this.renderer.viewW, this.renderer.viewH, this.station.width, this.station.height, true); }

  /** Шаги игрока и ближайших ботов в той же сцене; поверхность — из данных сцены. */
  #audioWorld(dt, p, sc) {
    const a = this.audio; if (!a) return;
    if (p.moving) {
      this.stepAcc += dt;
      if (this.stepAcc >= 0.38) { this.stepAcc = 0; a.footstep(sc.surface, 1); }
    } else this.stepAcc = 0.2;
    let n = 0;
    for (const ch of this.world.inScene()) {
      if (ch.isSelf || !ch.moving || n >= 4) continue;
      if (Math.hypot(ch.x - p.x, ch.y - p.y) > 330) continue;
      ch._stepAcc = (ch._stepAcc || 0) + dt;
      if (ch._stepAcc >= 0.42) { ch._stepAcc = 0; a.footstep(sc.surface, 0.35); n++; }
    }
  }

  /** Тап по экрану = автопуть к точке (тап по двери/терминалу — идём к ним). Джойстик — перетаскиванием. */
  #tapMove(sx, sy) {
    if (this.modal.isOpen || this.trans) return;
    const r = this.renderer, p = this.world.player, sc = this.world.scene, st = this.station;
    let wx = sx / r.scale + this.camera.x, wy = sy / r.scale;
    const t = sc.terminals.find((t) => Math.hypot(t.x - wx, (t.y - 40 - wy) * 0.8) < 60);
    if (t) { wx = t.x; wy = t.y + 18; }
    else { // тап по двери/выходу — идём в зону выхода
      const e = sc.exits.find((e) => { const [rx, ry, rw, rh] = e.rect; return wx > rx - 25 && wx < rx + rw + 25 && wy > ry - 130 && wy < ry + rh + 20 && e.kind === 'door'; });
      if (e) [wx, wy] = st.exitCenter(e);
    }
    const route = st.findPath(sc, p.x, p.y, wx, wy);
    if (!route.length) return;
    this.route = route; this.world.dest = { x: route[route.length - 1].x, y: route[route.length - 1].y };
  }
  #followRoute(p, step) {
    const tgt = this.route[0], dx = tgt.x - p.x, dy = tgt.y - p.y, d = Math.hypot(dx, dy);
    if (d <= step) { p.x = tgt.x; p.y = tgt.y; this.route.shift(); }
    else {
      const ox = p.x, oy = p.y;
      this.station.move(this.world.scene, p, (dx / d) * step, (dy / d) * step * DEPTH_Y);
      if (Math.hypot(p.x - ox, p.y - oy) < step * 0.1) this.route = []; // упёрлись — отменяем маршрут
    }
    p.moving = true; p.emote = null; applyFacing(p, dx, dy);
    if (!this.route.length) { p.moving = false; this.world.dest = null; }
  }

  #draw() { this.renderer.render(this.world, this.camera, this.input, this.time, this.near, this.fade); }

  // ---- действия ----
  emote(id) {
    if (!EMOTES[id] || this.trans) return;
    this.world.player.doEmote({ anim: id }); this.net.sendEmote(id); audioApi.click();
  }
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
    if (this.modal.isOpen || !this.near || this.trans) return;
    const t = this.near;
    this.chat.close();
    if (t.action === 'shop') openShop({ modal: this.modal, save: this.save, assets: this.assets, toast: this.toast, onAppearance: () => this.appearance() });
    else if (t.action === 'minigame') this.openMinigame(t.game, t.label);
    else if (t.action === 'drink') {
      if (!this.save.spend(t.price)) { audioApi.error(); return this.toast(`Не хватает Cr: напиток стоит ${t.price}`); }
      const line = `* пьёт ${t.drink} *`;
      this.net.sendChat(line); audioApi.purchase(); this.toast(`${t.drink}: −${t.price} Cr. Приятного!`);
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
  debugGoScene(id, x, y) { // мгновенный переход (без затемнения), со сменой звуковой зоны
    const sc = this.station.scene(id); if (!sc) return false;
    this.#enterScene(id, x ?? sc.terminals[0]?.x ?? 270, y ?? ((sc.terminals[0]?.y ?? 700) + 18)); this.hud.setUse(null); return true;
  }
  debugTeleportToTerminal(id) {
    const t = this.station.terminals.find((x) => x.id === id); if (!t) return false;
    const p = this.world.player;
    if (p.scene !== t.scene) this.#enterScene(t.scene, t.x, t.y + 18);
    else { Object.assign(p, { x: t.x, y: t.y + 18, tx: t.x, ty: t.y + 18 }); this.#snapCamera(); }
    return true;
  }
}
