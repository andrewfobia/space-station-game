// Отрисовка персонажа из арта ХудожникаСтанции.
// Виды: front / side (смотрит вправо, влево — зеркало) / back. Ходьба — 6 кадров, 9 к/с.
// Жест — готовая поза ges_<раса>_<жест> (вместо эмоции на лице). Косметика — по якорям кадра 256x384.
import { catalog } from './catalog.js';
import { CHAR_H } from '../core/config.js';
import { TAU } from '../core/util.js';

export const EMOTES = {
  wave:  { icon: 'icon_gesture_wave',  label: 'Помахать' },
  bow:   { icon: 'icon_gesture_bow',   label: 'Поклон' },
  point: { icon: 'icon_gesture_point', label: 'Показать' },
  dance: { icon: 'icon_gesture_dance', label: 'Танец' },
};
const WALK_FPS = 9;
const SRC_W = 256, SRC_H = 384;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/** Косметика крепится к точке якоря на кадре спрайта (голова качается вместе с кадром ходьбы). */
function drawCosmetics(ctx, ch, assets, view, destW, destH) {
  const pack = assets.cosmetics, rec = pack?.races?.[ch.race]?.[view] || pack?.races?.[ch.race]?.front;
  if (!rec) return;
  const pivot = pack.pivot || {};
  const layers = [];
  const visor = catalog.items[ch.equipped.visor];
  const hat = catalog.items[ch.equipped.hat];
  if (visor && rec.visor) layers.push(['visor', rec.visor]);
  if (hat?.style.kind === 'glass' && rec.helmet) layers.push(['helmet', rec.helmet]);
  if (hat?.style.kind === 'star' && rec.star) layers.push(['star', rec.star]);
  const order = { visor: 1, helmet: 2, star: 3 };
  layers.sort((a, b) => order[a[0]] - order[b[0]]);
  for (const [name, a] of layers) {
    const img = assets.get('cos_' + name); if (!img) continue;
    const k = (a.scale || 1) * (destH / SRC_H);
    const [px, py] = pivot[name] || [img.width / 2, img.height / 2];
    const lx = -destW / 2 + (a.x / SRC_W) * destW;
    const ly = -destH + (a.y / SRC_H) * destH;
    ctx.drawImage(img, lx - px * k, ly - py * k, img.width * k, img.height * k);
  }
}

function drawPlaceholder(ctx, ch, H) {
  const race = catalog.races[ch.race] || catalog.raceList[0] || { skin: '#ccc', suit: '#58a' };
  ctx.fillStyle = race.suit; rr(ctx, -H * 0.17, -H * 0.55, H * 0.34, H * 0.55, H * 0.08); ctx.fill();
  ctx.fillStyle = race.skin; ctx.beginPath(); ctx.arc(0, -H * 0.7, H * 0.17, 0, TAU); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(-H * 0.07, -H * 0.72, H * 0.03, H * 0.04); ctx.fillRect(H * 0.04, -H * 0.72, H * 0.03, H * 0.04);
}

export function drawCharacter(ctx, ch, assets, t = 0) {
  const sc = ch.sc || 1, H = CHAR_H * sc, e = ch.emote;
  const gesturing = e && !ch.moving && assets.get(`ges_${ch.race}_${e.anim}`);
  const view = gesturing ? 'front' : (ch.view || 'front');
  const suit = catalog.items[ch.equipped.suit];
  ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(ch.x, ch.y, H * 0.26, H * 0.05, 0, 0, TAU); ctx.fill();
  if (suit) { ctx.strokeStyle = suit.style.color; ctx.globalAlpha = 0.9; ctx.lineWidth = Math.max(1.5, H * 0.012); ctx.beginPath(); ctx.ellipse(ch.x, ch.y, H * 0.3, H * 0.06, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }

  // зеркало: вид сбоку смотрит вправо; «указать» в арте направлен влево — разворачиваем по лицу
  let flip = 1;
  if (gesturing && e.anim === 'point') flip = ch.face < 0 ? 1 : -1;
  else if (view === 'side') flip = ch.face < 0 ? -1 : 1;

  ctx.save();
  ctx.translate(ch.x, ch.y);
  let hop = 0, sy = 1;
  if (gesturing && e.anim === 'dance') hop = Math.abs(Math.sin(e.t * 7)) * H * 0.03;
  else if (ch.moving) hop = 0; // качка уже в кадрах листа
  else if (!gesturing) sy = 1 + Math.sin(ch.animT * 2.2) * 0.008;
  ctx.translate(0, -hop); ctx.scale(flip, sy);

  const suffix = view === 'front' ? '' : '_' + view;
  const walkKey = 'walk_' + ch.race + suffix;
  const idleKey = 'idle_' + ch.race + suffix;
  const w = H * (SRC_W / SRC_H);
  const ges = gesturing ? assets.get(`ges_${ch.race}_${e.anim}`) : null;
  if (ges) ctx.drawImage(ges, -w / 2, -H, w, H);
  else if (ch.moving && assets.get(walkKey)) {
    const img = assets.get(walkKey), m = assets.getMeta(walkKey), fw = m.frameW || SRC_W, fh = m.frameH || SRC_H;
    const f = Math.floor(ch.animT * WALK_FPS) % (m.frames || 6);
    ctx.drawImage(img, f * fw, 0, fw, fh, -w / 2, -H, w, H);
  } else if (assets.get(idleKey)) ctx.drawImage(assets.get(idleKey), -w / 2, -H, w, H);
  else if (assets.get('idle_' + ch.race)) ctx.drawImage(assets.get('idle_' + ch.race), -w / 2, -H, w, H);
  else drawPlaceholder(ctx, ch, H);
  drawCosmetics(ctx, ch, assets, view, w, H);
  ctx.restore();
  ch.topY = H + 2;

  if (e && assets.get(EMOTES[e.anim]?.icon)) {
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
  const cx = Math.max(w / 2 + 4, Math.min(540 - w / 2 - 4, ch.x));
  const bx = cx - w / 2, by = ch.y - (ch.topY || 150) - 22 - h;
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(255,255,255,.97)'; rr(ctx, bx, by, w, h, 9); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ch.x - 5, by + h - 0.5); ctx.lineTo(ch.x + 5, by + h - 0.5); ctx.lineTo(ch.x, by + h + 7); ctx.fill();
  ctx.fillStyle = '#16203a'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, cx, by + 5 + i * lh + 1));
  ctx.globalAlpha = 1;
}
