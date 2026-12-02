// Отрисовка персонажа из арта ХудожникаСтанции: стоя (idle_<раса>), ходьба (walk_<раса>, 6 кадров), эмоции (emo_<раса>_<вид>).
// Точка (x,y) — ноги. Размер: CHAR_H * ch.sc (sc — масштаб глубины, выставляет рендерер). Зеркало по ch.face.
import { catalog } from './catalog.js';
import { CHAR_H } from '../core/config.js';
import { shade, TAU } from '../core/util.js';

export const EMOTES = {
  wave:  { kind: 'happy',     icon: 'icon_gesture_wave',  label: 'Помахать' },
  bow:   { kind: 'shy',       icon: 'icon_gesture_bow',   label: 'Поклон' },
  point: { kind: 'surprised', icon: 'icon_gesture_point', label: 'Показать' },
  dance: { kind: 'happy',     icon: 'icon_gesture_dance', label: 'Танец' },
};
const WALK_FPS = 9;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function star(ctx, cx, cy, R) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * 0.45 : R; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}

/** Косметика поверх головы спрайта. Голова в арте: центр ≈ 22% высоты сверху, радиус ≈ 19% высоты. */
function drawCosmetics(ctx, ch, H) {
  const hat = catalog.items[ch.equipped.hat], visor = catalog.items[ch.equipped.visor];
  const cx = 0, cy = -H * 0.78, r = H * 0.19;
  if (visor) {
    ctx.fillStyle = visor.style.color; ctx.globalAlpha = 0.8;
    rr(ctx, cx - r * 0.95, cy + r * 0.05, r * 1.9, r * 0.38, r * 0.15); ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1, H * 0.006); ctx.stroke();
  }
  if (hat?.style.kind === 'glass') {
    ctx.fillStyle = 'rgba(190,235,255,.18)'; ctx.strokeStyle = 'rgba(225,246,255,.95)'; ctx.lineWidth = Math.max(1.5, H * 0.012);
    ctx.beginPath(); ctx.arc(cx, cy + r * 0.1, r * 1.32, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(cx, cy + r * 0.1, r * 1.1, Math.PI * 1.15, Math.PI * 1.45); ctx.stroke();
  } else if (hat?.style.kind === 'star') {
    ctx.strokeStyle = '#9aa7b8'; ctx.lineWidth = Math.max(1.5, H * 0.012);
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.95); ctx.lineTo(cx, cy - r * 1.6); ctx.stroke();
    ctx.fillStyle = hat.style.color; star(ctx, cx, cy - r * 1.85, r * 0.42);
  }
}

function drawPlaceholder(ctx, ch, H) { // если арт не загрузился
  const race = catalog.races[ch.race] || catalog.raceList[0] || { skin: '#ccc', suit: '#58a' };
  ctx.fillStyle = race.suit; rr(ctx, -H * 0.17, -H * 0.55, H * 0.34, H * 0.55, H * 0.08); ctx.fill();
  ctx.fillStyle = race.skin; ctx.beginPath(); ctx.arc(0, -H * 0.7, H * 0.17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(-H * 0.07, -H * 0.72, H * 0.03, H * 0.04); ctx.fillRect(H * 0.04, -H * 0.72, H * 0.03, H * 0.04);
}

export function drawCharacter(ctx, ch, assets, t = 0) {
  const sc = ch.sc || 1, H = CHAR_H * sc, e = ch.emote;
  const kind = e ? (EMOTES[e.anim]?.kind || e.kind) : null;
  const suit = catalog.items[ch.equipped.suit];
  // тень (и кольцо цветного скафандра)
  ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(ch.x, ch.y, H * 0.26, H * 0.05, 0, 0, TAU); ctx.fill();
  if (suit) { ctx.strokeStyle = suit.style.color; ctx.globalAlpha = 0.9; ctx.lineWidth = Math.max(1.5, H * 0.012); ctx.beginPath(); ctx.ellipse(ch.x, ch.y, H * 0.3, H * 0.06, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }

  ctx.save();
  ctx.translate(ch.x, ch.y);
  // анимация жеста (тело — готовый спрайт эмоции, поэтому жест = покачивание/прыжок/поклон всего спрайта)
  let rot = 0, hop = 0, sy = 1;
  if (e && !ch.moving) {
    const k = e.t;
    if (e.anim === 'wave') rot = Math.sin(k * 11) * 0.09;
    else if (e.anim === 'dance') { hop = Math.abs(Math.sin(k * 7)) * H * 0.05; rot = Math.sin(k * 7) * 0.12; }
    else if (e.anim === 'bow') rot = Math.sin(Math.min(1, k / 1.2) * Math.PI) * 0.38 * ch.face;
    else if (e.anim === 'point') sy = 1 + Math.abs(Math.sin(k * 6)) * 0.04;
  } else if (ch.moving) hop = Math.abs(Math.sin(ch.animT * WALK_FPS * 0.5 * Math.PI)) * H * 0.012;
  else sy = 1 + Math.sin(ch.animT * 2.2) * 0.008; // дыхание
  ctx.translate(0, -hop); ctx.rotate(rot); ctx.scale(ch.face * 1, sy);

  const emoImg = kind && !ch.moving ? assets.get(`emo_${ch.race}_${kind}`) : null;
  const walk = ch.moving ? assets.get('walk_' + ch.race) : null;
  const idle = assets.get('idle_' + ch.race);
  const w = H * (256 / 384);
  if (emoImg) ctx.drawImage(emoImg, -w / 2, -H, w, H);
  else if (walk) {
    const m = assets.getMeta('walk_' + ch.race), fw = m.frameW || 256, fh = m.frameH || 384;
    const f = Math.floor(ch.animT * WALK_FPS) % (m.frames || 6);
    ctx.drawImage(walk, f * fw, 0, fw, fh, -w / 2, -H, w, H);
  } else if (idle) ctx.drawImage(idle, -w / 2, -H, w, H);
  else drawPlaceholder(ctx, ch, H);
  ctx.scale(ch.face, 1); // косметика симметрична — рисуем без зеркала
  drawCosmetics(ctx, ch, H);
  ctx.restore();
  ch.topY = H + 2;

  if (e && assets.get(EMOTES[e.anim]?.icon)) { // значок жеста над головой, всплывает и гаснет
    const ic = assets.get(EMOTES[e.anim].icon), s = 30, a = Math.min(1, (3 - e.t) * 2, e.t * 5);
    ctx.globalAlpha = Math.max(0, a); ctx.drawImage(ic, ch.x + H * 0.2, ch.y - H - 4 - Math.min(10, e.t * 30), s, s); ctx.globalAlpha = 1;
  }
}

/** Имя над головой (размер в единицах сцены, не зависит от глубины). */
export function drawNameTag(ctx, ch, color = '#fff') {
  ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = color;
  const y = ch.y - (ch.topY || 150) - 3;
  ctx.strokeText(ch.name, ch.x, y); ctx.fillText(ch.name, ch.x, y);
}

/** Облачко чата над именем. */
export function drawBubble(ctx, ch) {
  const b = ch.bubble; if (!b) return;
  const fade = b.t < 0.2 ? b.t / 0.2 : b.t > b.life - 0.5 ? Math.max(0, (b.life - b.t) / 0.5) : 1;
  ctx.font = '14px system-ui, sans-serif';
  const maxW = 150, words = b.text.split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const test = cur ? cur + ' ' + w : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
  lines.push(cur);
  const w = Math.min(maxW + 16, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16), lh = 17, h = lines.length * lh + 10;
  const cx = Math.max(w / 2 + 4, Math.min(540 - w / 2 - 4, ch.x)); // не вылезает за край сцены
  const bx = cx - w / 2, by = ch.y - (ch.topY || 150) - 22 - h;
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, bx, by, w, h, 9); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ch.x - 5, by + h - 0.5); ctx.lineTo(ch.x + 5, by + h - 0.5); ctx.lineTo(ch.x, by + h + 7); ctx.fill();
  ctx.fillStyle = '#16203a'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, cx, by + 5 + i * lh + 1));
  ctx.globalAlpha = 1;
}
