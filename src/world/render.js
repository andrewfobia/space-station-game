// Отрисовка 3/4-сцены: фон, двери/стрелки/терминалы (сортировка с персонажами по y),
// персонажи с видами и масштабом глубины, облачка, затемнение, джойстик из арта.
import { clamp, TAU } from '../core/util.js';
import { SCENE_H } from '../core/config.js';
import { drawCharacter, drawNameTag, drawBubble } from './characterArt.js';

const DOOR_W = 100;     // ширина двери в единицах сцены на переднем плане
const TERM_W = 100;     // ширина терминала на переднем плане
const ARROW_W = 44;

export class Renderer {
  constructor(canvas, station, assets) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.station = station; this.assets = assets;
    this.cssW = 0; this.cssH = 0; this.dpr = 1; this.scale = 1; this.viewW = 0; this.viewH = SCENE_H;
    this.resize();
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.cssW = Math.max(1, r.width); this.cssH = Math.max(1, r.height);
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    this.canvas.width = Math.round(this.cssW * this.dpr); this.canvas.height = Math.round(this.cssH * this.dpr);
    this.scale = this.cssH / SCENE_H;
    this.viewW = this.cssW / this.scale; this.viewH = SCENE_H;
  }

  render(world, cam, input, time, near, fade = 0) {
    const { ctx, dpr, scale, station } = this;
    const scene = world.scene, player = world.player;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05080f'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const s = dpr * scale;
    ctx.setTransform(s, 0, 0, s, -Math.round(cam.x * s), 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const bg = this.assets.get('bg_' + scene.id);
    if (bg) ctx.drawImage(bg, 0, 0, station.width, station.height);
    else { ctx.fillStyle = '#16203a'; ctx.fillRect(0, 0, station.width, station.height); }

    // напольные стрелки — под ногами, до персонажей
    for (const e of scene.exits) this.#drawArrow(ctx, e, time, player, scene);

    const props = [];
    for (const e of scene.exits) if (e.kind === 'door') {
      const [rx, ry, rw, rh] = e.rect;
      props.push({ y: ry + 4, draw: () => this.#drawDoor(ctx, e, player, scene) });
    }
    for (const t of scene.terminals) props.push({ y: t.y, draw: () => this.#drawTerminal(ctx, t, time, t === near, scene) });
    const list = world.inScene().slice();
    for (const ch of list) ch.sc = station.depth(scene, ch.y);
    const sprites = [
      ...props,
      ...list.map((ch) => ({ y: ch.y, draw: () => { drawCharacter(ctx, ch, this.assets, time); drawNameTag(ctx, ch, ch.isSelf ? '#7fe3ff' : '#fff'); } })),
    ].sort((a, b) => a.y - b.y);
    for (const p of sprites) p.draw();
    for (const ch of list) drawBubble(ctx, ch);

    if (world.dest) {
      const k = 0.5 + 0.5 * Math.sin(time * 8);
      ctx.strokeStyle = '#7fe3ff'; ctx.globalAlpha = 0.9; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(world.dest.x, world.dest.y, 14 + k * 4, 6 + k * 2, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const j = input.joy;
    if (j.active) this.#joystick(j.bx, j.by, j.kx, j.ky, 1);
    else if (input.touchDevice && input.enabled) this.#joystick(80, this.cssH - 140, 80, this.cssH - 140, 0.4);
    if (fade > 0) { ctx.fillStyle = `rgba(3,6,14,${fade})`; ctx.fillRect(0, 0, this.cssW, this.cssH); }
  }

  #depth(scene, y) { return this.station.depth(scene, y); }

  /** Рисует картинку, ноги в (x,y), ширина w, сохраняет пропорции. */
  #feet(ctx, img, x, y, w) {
    if (!img) return 0;
    const h = w * (img.height / img.width);
    ctx.drawImage(img, x - w / 2, y - h, w, h);
    return h;
  }

  #drawArrow(ctx, e, time, player, scene) {
    const [rx, ry, rw, rh] = e.rect, cx = rx + rw / 2, cy = ry + rh / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + cx);
    const near = Math.hypot(player.x - cx, (player.y - cy) * 1.3) < 140;
    let dir, ax, ay;
    if (e.kind === 'door') { dir = 'up'; ax = cx; ay = ry + rh + 8; }
    else if (rx < 5 && rw < 80) { dir = 'left'; ax = rx + 28; ay = cy; }
    else if (rx + rw > 535 && rw < 80) { dir = 'right'; ax = rx + rw - 28; ay = cy; }
    else if (ry + rh > 900) { dir = 'down'; ax = cx; ay = ry - 4; }
    else if (ry < 80) { dir = 'up'; ax = cx; ay = ry + rh + 8; }
    else { dir = 'up'; ax = cx; ay = cy; }
    const img = this.assets.get('obj_arrow_' + dir);
    const sc = this.#depth(scene, ay), w = ARROW_W * sc * (0.92 + 0.08 * pulse);
    ctx.save();
    ctx.globalAlpha = near ? 0.95 : 0.55 + 0.25 * pulse;
    if (img) this.#feet(ctx, img, ax, ay, w);
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#fff';
    ctx.globalAlpha = near ? 1 : 0.8;
    let tx = ax, ty = ay - (img ? w * (img.height / img.width) : 20) - 6;
    if (dir === 'left') { tx = Math.max(70, ax + 46); ty = ay - 18; }
    if (e.kind === 'door') ty = ry - 10; // подпись двери рисуется в #drawDoor, здесь не дублируем
    else { ctx.strokeText(e.label, tx, ty); ctx.fillText(e.label, tx, ty); }
    ctx.restore();
  }

  #drawDoor(ctx, e, player, scene) {
    const [rx, ry, rw, rh] = e.rect, cx = rx + rw / 2, fy = ry + 4; // ноги у порога, ближе к стене (на фоне уже нарисована дверь)
    const near = Math.hypot(player.x - cx, (player.y - (ry + rh / 2)) * 1.3) < 140;
    const sc = this.#depth(scene, fy);
    const img = this.assets.get(near ? 'obj_door_open' : 'obj_door_closed');
    const w = DOOR_W * sc;
    ctx.save();
    const h = this.#feet(ctx, img, cx, fy, w);
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#fff';
    const lx = Math.max(75, Math.min(465, cx));
    ctx.strokeText(e.label, lx, fy - (h || 70) - 6); ctx.fillText(e.label, lx, fy - (h || 70) - 6);
    ctx.restore();
  }

  #drawTerminal(ctx, t, time, near, scene) {
    const { x, y } = t, pulse = 0.5 + 0.5 * Math.sin(time * 3 + x);
    const sc = this.#depth(scene, y);
    const key = t.action === 'shop' ? 'obj_terminal_shop' : t.action === 'minigame' ? 'obj_terminal_reactor' : null;
    const img = key && this.assets.get(key);
    const w = TERM_W * sc;
    let h = 0;
    if (img) h = this.#feet(ctx, img, x, y, w);
    else {
      ctx.strokeStyle = t.color; ctx.lineWidth = near ? 3 : 2; ctx.globalAlpha = near ? 0.95 : 0.35 + 0.25 * pulse;
      ctx.beginPath(); ctx.ellipse(x, y, 34 * sc + pulse * 4, 12 * sc + pulse * 1.5, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = t.color; ctx.globalAlpha = 0.12 + 0.1 * pulse; ctx.beginPath(); ctx.ellipse(x, y, 34 * sc, 12 * sc, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      const ic = this.assets.get(t.icon);
      if (ic) { const bob = Math.sin(time * 2.5 + x) * 3; const s = 48 * sc; ctx.drawImage(ic, x - s / 2, y - s - 20 * sc + bob, s, s); }
    }
    // иконку на уже нарисованный экран магазина/реактора не кладём — там свой рисунок; для остальных иконка уже выше
    if (near) {
      ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.fillStyle = '#fff';
      const ly = img ? y + 22 : y + 34;
      ctx.strokeText(t.label, x, ly); ctx.fillText(t.label, x, ly);
    }
  }

  #joystick(bx, by, kx, ky, a) {
    const { ctx, assets } = this, base = assets.get('joystick_base'), knob = assets.get('joystick_knob');
    ctx.globalAlpha = a;
    if (base && knob) { ctx.drawImage(base, bx - 62, by - 62, 124, 124); ctx.drawImage(knob, kx - 32, ky - 32, 64, 64); }
    else {
      ctx.lineWidth = 2; ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.beginPath(); ctx.arc(bx, by, 48, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(76,201,240,.55)'; ctx.beginPath(); ctx.arc(kx, ky, 22, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
