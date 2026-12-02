// Отрисовка персонажа: спрайт из манифеста (player_<раса>) или программный плейсхолдер. Точка (x,y) — ноги.
import { catalog } from './catalog.js';
import { shade, TAU } from '../core/util.js';

const DIR_ROW = { down: 0, left: 1, right: 2, up: 3 };

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function star(ctx, cx, cy, R) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? R * 0.45 : R;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
}

/** Косметика поверх головы (общая для спрайтов и плейсхолдеров). headY — центр головы, off — сдвиг взгляда. */
function drawCosmetics(ctx, ch, x, headY, off, r, bob) {
  const hat = catalog.items[ch.equipped.hat], visor = catalog.items[ch.equipped.visor];
  if (visor && ch.dir !== 'up') {
    ctx.fillStyle = visor.style.color; ctx.globalAlpha = 0.85;
    rr(ctx, x - r * 0.9 + off, headY - 2.5 - bob, r * 1.8, 5, 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (hat?.style.kind === 'glass') {
    ctx.fillStyle = 'rgba(190,235,255,.2)'; ctx.strokeStyle = 'rgba(225,246,255,.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, headY - bob, r + 3.5, 0, TAU); ctx.fill(); ctx.stroke();
  } else if (hat?.style.kind === 'star') {
    ctx.strokeStyle = '#9aa7b8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, headY - r - bob + 1); ctx.lineTo(x, headY - r - 8 - bob); ctx.stroke();
    ctx.fillStyle = hat.style.color; star(ctx, x, headY - r - 10 - bob, 5);
  }
}

function drawSprite(ctx, ch, assets, t, key) {
  const img = assets.get(key), m = assets.getMeta(key);
  const bob = ch.moving ? Math.abs(Math.sin(t * 12)) * 2 : 0;
  const suit = catalog.items[ch.equipped.suit];
  // тень (и «аура» костюма, если надет цветной скафандр)
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(ch.x, ch.y, 11, 4.5, 0, 0, TAU); ctx.fill();
  if (suit) { ctx.strokeStyle = suit.style.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ch.x, ch.y, 13, 5.5, 0, 0, TAU); ctx.stroke(); }
  let dw, dh;
  if (m.frameW) { // лист кадров: строки — направления (вниз, влево, вправо, вверх), столбцы — шаг
    const cols = Math.floor(img.width / m.frameW);
    const col = ch.moving && cols > 1 ? 1 + (Math.floor(t * 8) % (cols - 1)) : 0;
    dh = m.drawHeight || m.frameH; dw = (m.frameW / m.frameH) * dh;
    ctx.drawImage(img, col * m.frameW, DIR_ROW[ch.dir] * m.frameH, m.frameW, m.frameH, ch.x - dw / 2, ch.y - dh - bob, dw, dh);
  } else { // одиночная картинка: зеркалим при движении влево
    dh = m.drawHeight || img.height; dw = (img.width / img.height) * dh;
    ctx.save(); ctx.translate(ch.x, ch.y - bob);
    if (m.flipByDir && ch.dir === 'left') ctx.scale(-1, 1);
    ctx.drawImage(img, -dw / 2, -dh, dw, dh); ctx.restore();
  }
  ch.topY = dh + 4;
  drawCosmetics(ctx, ch, ch.x, ch.y - dh * 0.74, ch.dir === 'left' ? -1 : ch.dir === 'right' ? 1 : 0, dh * 0.17, bob);
}

function drawPlaceholder(ctx, ch, t) {
  const race = catalog.races[ch.race] || catalog.raceList[0];
  const suitItem = catalog.items[ch.equipped.suit];
  const suit = suitItem ? suitItem.style.color : race.suit;
  const { x, y } = ch, moving = ch.moving, dir = ch.dir;
  const bob = moving ? Math.abs(Math.sin(t * 12)) * 1.5 : 0;
  const sw = moving ? Math.sin(t * 12) * 3 : 0;
  const off = dir === 'left' ? -2.5 : dir === 'right' ? 2.5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y, 10, 4, 0, 0, TAU); ctx.fill();
  if (ch.race === 'lizard') { // хвост
    ctx.strokeStyle = race.skin; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.quadraticCurveTo(x + (dir === 'left' ? 12 : -12), y - 2 + sw, x + (dir === 'left' ? 16 : -16), y - 8); ctx.stroke();
  }
  ctx.fillStyle = shade(suit, -45); // ноги
  ctx.fillRect(x - 6, y - 9 - Math.max(0, sw), 5, 9); ctx.fillRect(x + 1, y - 9 - Math.max(0, -sw), 5, 9);
  ctx.fillStyle = suit; rr(ctx, x - 8, y - 23 - bob, 16, 16, 5); ctx.fill(); // тело
  ctx.fillStyle = shade(suit, 55); ctx.fillRect(x - 8, y - 13 - bob, 16, 2.5);
  ctx.fillStyle = race.skin; ctx.beginPath(); ctx.arc(x - 9.5, y - 15 - bob, 2.6, 0, TAU); ctx.arc(x + 9.5, y - 15 - bob, 2.6, 0, TAU); ctx.fill(); // руки
  const hy = y - 28 - bob; // центр головы
  ctx.fillStyle = race.skin;
  if (ch.race === 'robot') { rr(ctx, x - 8, hy - 8, 16, 15, 4); ctx.fill(); ctx.strokeStyle = '#7b8798'; ctx.lineWidth = 1.5; ctx.stroke(); }
  else if (ch.race === 'alien') { ctx.beginPath(); ctx.ellipse(x, hy, 8, 9, 0, 0, TAU); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(x, hy, 8, 0, TAU); ctx.fill(); }
  // особенности расы
  if (ch.race === 'human' || ch.race === 'cyborg') { ctx.fillStyle = race.hair; ctx.beginPath(); ctx.arc(x, hy - 1, 8.5, Math.PI, TAU); ctx.fill(); }
  if (ch.race === 'alien') { ctx.strokeStyle = race.skin; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 4, hy - 8); ctx.lineTo(x - 6, hy - 14); ctx.moveTo(x + 4, hy - 8); ctx.lineTo(x + 6, hy - 14); ctx.stroke(); ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.arc(x - 6, hy - 14, 1.8, 0, TAU); ctx.arc(x + 6, hy - 14, 1.8, 0, TAU); ctx.fill(); }
  if (ch.race === 'robot') { ctx.strokeStyle = '#7b8798'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, hy - 8); ctx.lineTo(x, hy - 13); ctx.stroke(); ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(x, hy - 13, 2, 0, TAU); ctx.fill(); }
  if (ch.race === 'lizard') { ctx.fillStyle = shade(race.skin, -40); for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 4 - 2, hy - 7); ctx.lineTo(x + i * 4, hy - 12); ctx.lineTo(x + i * 4 + 2, hy - 7); ctx.fill(); } }
  if (dir !== 'up') { // глаза
    const ey = hy + 0.5;
    if (ch.race === 'robot') { ctx.fillStyle = '#34e0ff'; ctx.fillRect(x - 6 + off, ey - 2, 12, 3.5); }
    else if (ch.race === 'alien') { ctx.fillStyle = '#10051f'; ctx.beginPath(); ctx.ellipse(x - 3.5 + off, ey, 2.4, 3.4, 0.3, 0, TAU); ctx.ellipse(x + 3.5 + off, ey, 2.4, 3.4, -0.3, 0, TAU); ctx.fill(); }
    else if (ch.race === 'lizard') { ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(x - 3.5 + off, ey, 2.2, 0, TAU); ctx.arc(x + 3.5 + off, ey, 2.2, 0, TAU); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(x - 4 + off, ey - 2, 1, 4); ctx.fillRect(x + 3 + off, ey - 2, 1, 4); }
    else { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x - 3 + off, ey, 1.4, 0, TAU); ctx.arc(x + 3 + off, ey, 1.4, 0, TAU); ctx.fill(); if (ch.race === 'cyborg') { ctx.fillStyle = '#ff2a3a'; ctx.beginPath(); ctx.arc(x + 3 + off, ey, 2.4, 0, TAU); ctx.fill(); } }
  }
  ch.topY = 40;
  drawCosmetics(ctx, ch, x, hy, off, 8, 0);
}

export function drawCharacter(ctx, ch, assets, t) {
  const key = 'player_' + ch.race;
  if (assets.has(key)) drawSprite(ctx, ch, assets, t, key); else drawPlaceholder(ctx, ch, t);
}

/** Имя над головой. */
export function drawNameTag(ctx, ch, color = '#fff') {
  ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = color;
  const y = ch.y - (ch.topY || 40) - 2;
  ctx.strokeText(ch.name, ch.x, y); ctx.fillText(ch.name, ch.x, y);
}

/** Облачко чата над именем. */
export function drawBubble(ctx, ch) {
  const b = ch.bubble; if (!b) return;
  const fade = b.t < 0.2 ? b.t / 0.2 : b.t > b.life - 0.5 ? Math.max(0, (b.life - b.t) / 0.5) : 1;
  ctx.font = '11px system-ui, sans-serif';
  const maxW = 110, words = b.text.split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const test = cur ? cur + ' ' + w : w; if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test; }
  lines.push(cur);
  const w = Math.min(maxW + 12, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12), lh = 13, h = lines.length * lh + 8;
  const bx = ch.x - w / 2, by = ch.y - (ch.topY || 40) - 16 - h;
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(255,255,255,.96)'; rr(ctx, bx, by, w, h, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ch.x - 4, by + h - 0.5); ctx.lineTo(ch.x + 4, by + h - 0.5); ctx.lineTo(ch.x, by + h + 5); ctx.fill();
  ctx.fillStyle = '#16203a'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, ch.x, by + 4 + i * lh + 1));
  ctx.globalAlpha = 1;
}
