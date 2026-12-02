// Отрисовка 3/4-сцены: нарисованный фон (вся высота экрана, горизонтальная панорама), метки выходов и терминалов,
// персонажи с сортировкой по y и масштабом глубины, облачка, затемнение при переходе, джойстик из арта.
import { clamp, TAU } from '../core/util.js';
import { SCENE_H } from '../core/config.js';
import { drawCharacter, drawNameTag, drawBubble } from './characterArt.js';

export class Renderer {
  constructor(canvas, station, assets) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.station = station; this.assets = assets;
    this.cssW = 0; this.cssH = 0; this.dpr = 1; this.scale = 1; this.viewW = 0; this.viewH = SCENE_H;
    this.resize();
  }
  /** Сцена вписывается по высоте экрана (scale = пиксели на единицу сцены); по ширине — панорама камерой. */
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
    const scene = world.scene;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05080f'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const s = dpr * scale;
    ctx.setTransform(s, 0, 0, s, -Math.round(cam.x * s), 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const bg = this.assets.get('bg_' + scene.id);
    if (bg) ctx.drawImage(bg, 0, 0, station.width, station.height);
    else { ctx.fillStyle = '#16203a'; ctx.fillRect(0, 0, station.width, station.height); }

    for (const e of scene.exits) this.#drawExit(ctx, e, time, world.player);
    for (const t of scene.terminals) this.#drawTerminal(ctx, t, time, t === near);
    if (world.dest) { // маркер цели тап-to-move
      const k = 0.5 + 0.5 * Math.sin(time * 8);
      ctx.strokeStyle = '#7fe3ff'; ctx.globalAlpha = 0.9; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(world.dest.x, world.dest.y, 14 + k * 4, 6 + k * 2, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const list = world.inScene().sort((a, b) => a.y - b.y);
    for (const ch of list) ch.sc = station.depth(scene, ch.y);
    for (const ch of list) { drawCharacter(ctx, ch, this.assets, time); drawNameTag(ctx, ch, ch.isSelf ? '#7fe3ff' : '#fff'); }
    for (const ch of list) drawBubble(ctx, ch);

    // экранный слой
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const j = input.joy;
    if (j.active) this.#joystick(j.bx, j.by, j.kx, j.ky, 1);
    else if (input.touchDevice && input.enabled) this.#joystick(80, this.cssH - 140, 80, this.cssH - 140, 0.4);
    if (fade > 0) { ctx.fillStyle = `rgba(3,6,14,${fade})`; ctx.fillRect(0, 0, this.cssW, this.cssH); }
  }

  #drawExit(ctx, e, time, player) {
    const [rx, ry, rw, rh] = e.rect, cx = rx + rw / 2;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + cx);
    const near = Math.hypot(player.x - cx, (player.y - (ry + rh / 2)) * 1.3) < 130;
    ctx.save();
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.8)';
    if (e.kind === 'door') {
      const y = ry - 8;
      ctx.globalAlpha = near ? 1 : 0.8; ctx.fillStyle = '#fff';
      const lx = Math.max(75, Math.min(465, cx)); ctx.strokeText(e.label, lx, y - 26); ctx.fillText(e.label, lx, y - 26);
      ctx.globalAlpha = 0.5 + 0.5 * pulse; ctx.fillStyle = '#7fe3ff'; // стрелка вверх (в дверь)
      ctx.beginPath(); ctx.moveTo(cx, y - 20 - pulse * 3); ctx.lineTo(cx + 10, y - 6 - pulse * 3); ctx.lineTo(cx - 10, y - 6 - pulse * 3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 + 0.3 * pulse; ctx.beginPath(); ctx.ellipse(cx, ry + rh + 6, rw / 2 + 6, 9, 0, 0, TAU); ctx.stroke();
    } else { // край экрана: стрелка в сторону выхода
      const left = rx < 5 && rw < 60;
      const ax = left ? rx + 22 : cx, ay = left ? ry + rh / 2 : ry - 4;
      ctx.globalAlpha = 0.45 + 0.4 * pulse; ctx.fillStyle = '#7fe3ff';
      ctx.beginPath();
      if (left) { ctx.moveTo(ax - 10 - pulse * 3, ay); ctx.lineTo(ax + 6, ay - 14); ctx.lineTo(ax + 6, ay + 14); }
      else { ctx.moveTo(ax, ay + 12 + pulse * 3); ctx.lineTo(ax - 16, ay - 6); ctx.lineTo(ax + 16, ay - 6); }
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = near ? 1 : 0.75; ctx.fillStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      const ty = left ? ay - 22 : ay - 12, tx = left ? Math.max(70, ax + 40) : ax;
      ctx.strokeText(e.label, tx, ty); ctx.fillText(e.label, tx, ty);
    }
    ctx.restore();
  }

  #drawTerminal(ctx, t, time, near) {
    const { x, y } = t, pulse = 0.5 + 0.5 * Math.sin(time * 3 + x);
    ctx.strokeStyle = t.color; ctx.lineWidth = near ? 3 : 2; ctx.globalAlpha = near ? 0.95 : 0.35 + 0.25 * pulse;
    ctx.beginPath(); ctx.ellipse(x, y, 34 + pulse * 4, 12 + pulse * 1.5, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = t.color; ctx.globalAlpha = 0.12 + 0.1 * pulse; ctx.beginPath(); ctx.ellipse(x, y, 34, 12, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    const ic = this.assets.get(t.icon);
    if (ic) { const bob = Math.sin(time * 2.5 + x) * 3; ctx.drawImage(ic, x - 24, y - 78 + bob, 48, 48); }
    if (near) {
      ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.fillStyle = '#fff';
      ctx.strokeText(t.label, x, y + 34); ctx.fillText(t.label, x, y + 34);
    }
  }

  #joystick(bx, by, kx, ky, a) {
    const { ctx, assets } = this, base = assets.get('joystick_base'), knob = assets.get('joystick_knob');
    ctx.globalAlpha = a;
    if (base && knob) { ctx.drawImage(base, bx - 62, by - 62, 124, 124); ctx.drawImage(knob, kx - 32, ky - 32, 64, 64); }
    else { // запасной вариант
      ctx.lineWidth = 2; ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.beginPath(); ctx.arc(bx, by, 48, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(76,201,240,.55)'; ctx.beginPath(); ctx.arc(kx, ky, 22, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
