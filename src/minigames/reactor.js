// Мини-игра «Почини реактор»: маркер ходит по шкале, нужно нажать СТОП в зелёной зоне. 3 раунда, зона сужается.
// Интерфейс мини-игры: new Game(root, ctx); start(); destroy(). ctx.finish({credits}) — выдать награду.
import { audio } from '../core/audio.js';

const ROUNDS = [
  { speed: 0.85, zone: 0.26 },
  { speed: 1.25, zone: 0.18 },
  { speed: 1.75, zone: 0.12 },
];
const REWARD_GOOD = 15, REWARD_PERFECT = 30;

export default class ReactorGame {
  static meta = { id: 'reactor', title: 'Почини реактор' };

  constructor(root, ctx) { this.root = root; this.ctx = ctx; this.raf = 0; this.dead = false; }

  start() {
    this.root.replaceChildren();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    this.ui = {
      hint: el('div', 'rx-hint', 'Нажми СТОП, когда маркер в зелёной зоне'),
      core: el('div', 'rx-core'),
      lamps: el('div', 'rx-lamps'),
      bar: el('div', 'rx-bar'), zone: el('div', 'rx-zone'), perfect: el('div', 'rx-perfect'), marker: el('div', 'rx-marker'),
      msg: el('div', 'rx-msg', ' '),
      stop: el('button', 'btn rx-stop', 'СТОП'),
      total: el('div', 'rx-total', 'Награда: 0 Cr'),
    };
    this.lamps = ROUNDS.map(() => { const l = el('span', 'lamp'); this.ui.lamps.append(l); return l; });
    this.ui.bar.append(this.ui.zone, this.ui.perfect, this.ui.marker);
    this.root.append(this.ui.hint, this.ui.core, this.ui.lamps, this.ui.bar, this.ui.msg, this.ui.stop, this.ui.total);
    this.ui.stop.addEventListener('pointerdown', (e) => { e.preventDefault(); this.#tap(); });
    this.onKey = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.#tap(); } };
    window.addEventListener('keydown', this.onKey, true);
    this.round = 0; this.sum = 0; this.results = [];
    audio.enterReactor();
    this.#beginRound();
    const loop = (now) => { if (this.dead) return; this.#frame(now); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  #beginRound() {
    const r = ROUNDS[this.round];
    this.zoneStart = 0.08 + Math.random() * (0.84 - r.zone);
    Object.assign(this.ui.zone.style, { left: this.zoneStart * 100 + '%', width: r.zone * 100 + '%' });
    Object.assign(this.ui.perfect.style, { left: (this.zoneStart + r.zone * 0.325) * 100 + '%', width: r.zone * 0.35 * 100 + '%' });
    this.t0 = performance.now(); this.state = 'run'; this.pos = 0;
    this.ui.msg.textContent = `Раунд ${this.round + 1} из ${ROUNDS.length}`; this.ui.msg.className = 'rx-msg';
    this.ui.stop.disabled = false;
  }

  #frame(now) {
    if (this.state !== 'run') return;
    const p = ((now - this.t0) / 1000 * ROUNDS[this.round].speed) % 2;
    this.pos = p < 1 ? p : 2 - p;
    this.ui.marker.style.left = this.pos * 100 + '%';
  }

  #tap() {
    if (this.state !== 'run') return;
    this.state = 'wait'; this.ui.stop.disabled = true;
    const z = ROUNDS[this.round].zone, d = Math.abs(this.pos - (this.zoneStart + z / 2));
    let gain = 0, text = 'Мимо! Реактор искрит…', cls = 'rx-msg bad';
    if (d <= z * 0.175) { gain = REWARD_PERFECT; text = `Идеально! +${gain} Cr`; cls = 'rx-msg perfect'; }
    else if (d <= z / 2) { gain = REWARD_GOOD; text = `Попал! +${gain} Cr`; cls = 'rx-msg good'; }
    audio.play('SFX_REACTOR_SWITCH', 'sfx');
    if (gain) audio.play('SFX_REACTOR_WIRE', 'sfx');
    else { audio.play('SFX_REACTOR_SPARK', 'sfx'); audio.play('SFX_REACTOR_WARN', 'sfx'); }
    this.sum += gain; this.results.push(gain);
    this.lamps[this.round].classList.add(gain ? (gain === REWARD_PERFECT ? 'perfect' : 'good') : 'bad');
    this.ui.msg.textContent = text; this.ui.msg.className = cls;
    this.ui.total.textContent = `Награда: ${this.sum} Cr`;
    this.ui.core.style.setProperty('--glow', gain ? '#5ee08a' : '#ff5a5a');
    this.timer = setTimeout(() => {
      if (this.dead) return;
      this.round++;
      this.round < ROUNDS.length ? this.#beginRound() : this.#end();
    }, 900);
  }

  #end() {
    this.state = 'done';
    this.ctx.finish({ credits: this.sum });
    const ok = this.results.filter(Boolean).length;
    audio.play(ok ? 'SFX_REACTOR_WIN' : 'SFX_REACTOR_LOSE', 'sfx');
    this.root.replaceChildren();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
    const again = el('button', 'btn ok', 'Ещё раз'), exit = el('button', 'btn ghost', 'Вернуться на станцию');
    again.addEventListener('click', () => this.start()); exit.addEventListener('click', () => this.ctx.close());
    this.root.append(
      el('div', 'rx-title', ok === ROUNDS.length ? 'Реактор починен!' : ok ? 'Реактор частично починен' : 'Реактор не удалось починить'),
      el('div', 'rx-big', `+${this.sum} Cr`), el('div', 'rx-hint', `Попаданий: ${ok} из ${ROUNDS.length}`), again, exit);
    window.removeEventListener('keydown', this.onKey, true);
  }

  destroy() { this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.timer); window.removeEventListener('keydown', this.onKey, true); audio.leaveReactor(); }
}
