// Звук v0.3: Web Audio, OGG с запасным MP3, ленивая загрузка фонов, кроссфейд, шины master/music/ambient/sfx/ui.
// Запускается только после первого жеста (тап/клавиша). Пути относительные (подходят и для /space-station-game/).

const AUDIO_KEY = 'spacestation.audio.v1';
const FADE = 1.4;           // кроссфейд эмбиента/музыки, сек (GDD/паспорт: 1–2 с)
const STEP_PITCH = 0.05;    // ±5%
const PRELOAD = [
  'UI_CLICK', 'UI_OPEN', 'UI_CLOSE', 'UI_NOTIFY', 'UI_PURCHASE', 'UI_ERROR',
  'FSTEP_METAL_01', 'FSTEP_METAL_02', 'FSTEP_METAL_03', 'FSTEP_SOFT_01', 'FSTEP_GRATE_01',
  'SFX_DOOR',
];
// lounge в прототипе = кафе «Последний глоток»: берём cafe, а не байтовые копии AMB/MUS_LOUNGE.
const ZONE_ALIAS = { lounge: 'cafe', games: 'arcade', hub: 'hub', shop: 'shop' };

function pickFormat() {
  try {
    const a = document.createElement('audio');
    const ogg = a.canPlayType('audio/ogg; codecs="vorbis"') || a.canPlayType('audio/ogg');
    return ogg ? 'ogg' : 'mp3';
  } catch { return 'mp3'; }
}

function loadSettings() {
  const d = { muted: false, music: 0.7, sfx: 0.8 };
  try { return { ...d, ...JSON.parse(localStorage.getItem(AUDIO_KEY) || '{}') }; } catch { return d; }
}

export class GameAudio {
  constructor(base = 'sounds/') {
    this.base = base.endsWith('/') ? base : base + '/';
    this.format = pickFormat();
    this.settings = loadSettings();
    this.manifest = null;
    this.byId = {};
    this.moduleMap = {};
    this.ctx = null;
    this.unlocked = false;
    this.hidden = false;
    this.buses = {};
    this.duck = null; // приглушение эмбиента в мини-игре
    this.buffers = new Map();
    this.loading = new Map();
    this.voices = { music: null, ambient: null, hum: null };
    this.currentId = { music: null, ambient: null, hum: null };
    this.bedGen = { music: 0, ambient: 0, hum: 0 };
    this.zone = null;          // id из module_map (hub/shop/arcade/cafe/corridor)
    this.inMinigame = false;
    this.lastStep = {};        // покрытие -> последний id, чтобы не повторять подряд
    this.log = { loaded: [], played: [], errors: [] };
    this._unlockBound = () => this.unlock();
    this.#ensureCtx();
  }

  #ensureCtx() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { console.warn('audio: Web Audio не поддерживается'); return; }
    this.#buildGraph(new AC());
  }

  async loadManifest(url = 'sounds/manifest.json') {
    const res = await fetch(url);
    if (!res.ok) throw new Error('нет звукового манифеста: ' + url);
    this.manifest = await res.json();
    for (const s of this.manifest.sounds || []) this.byId[s.id] = s;
    this.moduleMap = this.manifest.module_map || {};
    console.info(`audio: манифест v${this.manifest.version}, формат ${this.format}`);
    this.#listenUnlock();
    document.addEventListener('visibilitychange', () => this.#onVis());
  }

  #listenUnlock() {
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown'])
      window.addEventListener(ev, this._unlockBound, { capture: true, passive: true });
  }

  /** Резюмировать AudioContext из жеста пользователя и запустить фоны. */
  async unlock() {
    this.#ensureCtx();
    if (!this.ctx) return false;
    try {
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') await this.ctx.resume();
    } catch (e) { console.warn('audio: resume', e); }
    if (this.unlocked && this.ctx.state === 'running') return true;
    this.unlocked = true;
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'keydown'])
      window.removeEventListener(ev, this._unlockBound, { capture: true });
    console.info('audio: разблокирован, state=', this.ctx.state);
    PRELOAD.forEach((id) => this.load(id));
    if (this.zone) this.#applyZoneBeds();
    return true;
  }

  #buildGraph(ctx) {
    this.ctx = ctx;
    const mk = () => { const g = ctx.createGain(); return g; };
    this.master = mk();
    this.master.connect(ctx.destination);
    this.duck = mk();
    this.duck.connect(this.master);
    for (const name of ['music', 'ambient', 'sfx', 'ui']) {
      const g = mk();
      g.connect(name === 'ambient' ? this.duck : this.master);
      this.buses[name] = g;
    }
    this.#applyGains();
  }

  #applyGains() {
    if (!this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.muted ? 0 : 1, t, 0.03);
    this.buses.music.gain.setTargetAtTime(this.settings.music, t, 0.03);
    const fx = this.settings.sfx;
    this.buses.sfx.gain.setTargetAtTime(fx, t, 0.03);
    this.buses.ui.gain.setTargetAtTime(fx, t, 0.03);
    this.buses.ambient.gain.setTargetAtTime(fx * 0.85, t, 0.03);
  }

  setSettings(partial) {
    Object.assign(this.settings, partial);
    try { localStorage.setItem(AUDIO_KEY, JSON.stringify(this.settings)); } catch { /* приватный режим */ }
    this.#applyGains();
  }

  #onVis() {
    this.hidden = document.hidden;
    if (!this.ctx || !this.unlocked) return;
    if (document.hidden) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  /** Загрузить и декодировать звук по id манифеста. Лениво, с дедупликацией. */
  load(id) {
    if (!id) return Promise.resolve(null);
    if (this.buffers.has(id)) return Promise.resolve(this.buffers.get(id));
    if (this.loading.has(id)) return this.loading.get(id);
    const job = this.#fetch(id);
    this.loading.set(id, job);
    return job;
  }

  async #fetch(id) {
    const entry = this.byId[id];
    if (!entry) { this.log.errors.push('нет id ' + id); console.warn('audio: нет id', id); return null; }
    const rel = (entry.files && (entry.files[this.format] || entry.files.mp3 || entry.files.ogg));
    if (!rel) { this.log.errors.push('нет файла ' + id); return null; }
    const url = this.base + rel;
    try {
      this.#ensureCtx();
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status + ' ' + url);
      const raw = await res.arrayBuffer();
      if (!this.ctx) throw new Error('нет AudioContext');
      const buf = await this.ctx.decodeAudioData(raw.slice(0));
      this.buffers.set(id, buf);
      this.log.loaded.push(id);
      console.info('audio: загружен', id, url);
      return buf;
    } catch (e) {
      this.log.errors.push(url);
      console.warn('audio: не удалось загрузить', id, e);
      this.loading.delete(id);
      return null;
    }
  }

  /** Одношот на шину ui|sfx. vol 0..1, rate — коэффициент скорости (питч). */
  play(id, bus = 'sfx', vol = 1, rate = 1) {
    this.log.played.push(id);
    console.info('audio: play', id);
    if (!this.unlocked || !this.ctx || this.settings.muted) {
      // всё равно пробуем загрузить — пригодится после unlock
      this.load(id);
      return;
    }
    this.load(id).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = rate;
      g.gain.value = vol;
      src.connect(g); g.connect(this.buses[bus] || this.buses.sfx);
      src.start();
      src.onended = () => { try { src.disconnect(); g.disconnect(); } catch { /* noop */ } };
    });
  }

  ui(id) { this.play(id, 'ui', 1, 1); }
  click() { this.ui('UI_CLICK'); }
  open() { this.ui('UI_OPEN'); }
  close() { this.ui('UI_CLOSE'); }
  notify() { this.ui('UI_NOTIFY'); }
  purchase() { this.ui('UI_PURCHASE'); }
  error() { this.ui('UI_ERROR'); }

  footstep(surface = 'metal', vol = 1) {
    const pool = surface === 'soft' ? ['FSTEP_SOFT_01']
      : surface === 'grate' ? ['FSTEP_GRATE_01']
      : ['FSTEP_METAL_01', 'FSTEP_METAL_02', 'FSTEP_METAL_03'];
    let id = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && id === this.lastStep[surface]) id = pool[(pool.indexOf(id) + 1) % pool.length];
    this.lastStep[surface] = id;
    const rate = 1 - STEP_PITCH + Math.random() * STEP_PITCH * 2;
    this.play(id, 'sfx', vol, rate);
  }

  /**
   * Сменить «зону» станции (type модуля или null = коридор).
   * lounge → cafe, games → arcade (алиасы манифеста).
   */
  setZone(type) {
    const z = !type ? 'corridor' : (ZONE_ALIAS[type] || type);
    if (z === this.zone) return;
    this.zone = z;
    if (this.unlocked) this.#applyZoneBeds();
    else {
      const rec = this.moduleMap[z] || {};
      // предзагрузка, чтобы после жеста сразу заиграть
      if (rec.ambient) this.load(rec.ambient);
      if (rec.music) this.load(rec.music);
    }
  }

  #applyZoneBeds() {
    if (this.inMinigame) return; // мини-игра держит свои лупы
    const rec = this.moduleMap[this.zone] || this.moduleMap.corridor || {};
    this.#setBed('ambient', rec.ambient || null);
    this.#setBed('music', rec.music || null);
  }

  async #setBed(bus, id, { fade = FADE, dest = null, vol = 1 } = {}) {
    const gen = ++this.bedGen[bus];
    if (this.currentId[bus] === id) return;
    const old = this.voices[bus];
    this.currentId[bus] = id;
    if (old) this.#stopVoice(old, fade);
    this.voices[bus] = null;
    if (!id) return;
    const buf = await this.load(id);
    if (gen !== this.bedGen[bus] || !buf || !this.ctx) return;
    const v = this.#startLoop(buf, dest || this.buses[bus], vol, fade);
    this.voices[bus] = v;
    this.log.played.push(id);
    console.info('audio: bed', bus, id);
  }

  #startLoop(buf, dest, vol, fade) {
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf; src.loop = true;
    src.connect(g); g.connect(dest);
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + fade);
    src.start();
    return { src, g };
  }

  #stopVoice(v, fade) {
    try {
      const t = this.ctx.currentTime;
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setValueAtTime(v.g.gain.value, t);
      v.g.gain.linearRampToValueAtTime(0, t + fade);
      v.src.stop(t + fade + 0.05);
      setTimeout(() => { try { v.src.disconnect(); v.g.disconnect(); } catch { /* noop */ } }, (fade + 0.1) * 1000);
    } catch { /* уже остановлен */ }
  }

  /** Фон мини-игры «Почини реактор»: MUS_REACTOR + гул, эмбиент аркады приглушается, не глушится. */
  enterReactor() {
    if (this.inMinigame) return;
    this.inMinigame = true;
    this.#setBed('music', 'MUS_REACTOR');
    this.#setBed('hum', 'SFX_REACTOR_HUM', { dest: this.buses.sfx, vol: 0.55, fade: 0.6 });
    if (this.duck && this.ctx) {
      const t = this.ctx.currentTime;
      this.duck.gain.cancelScheduledValues(t);
      this.duck.gain.setValueAtTime(this.duck.gain.value, t);
      this.duck.gain.linearRampToValueAtTime(0.35, t + 0.5);
    }
  }
  leaveReactor() {
    if (!this.inMinigame) return;
    this.inMinigame = false;
    this.#setBed('hum', null, { fade: 0.5 });
    if (this.duck && this.ctx) {
      const t = this.ctx.currentTime;
      this.duck.gain.cancelScheduledValues(t);
      this.duck.gain.setValueAtTime(this.duck.gain.value, t);
      this.duck.gain.linearRampToValueAtTime(1, t + 0.8);
    }
    this.#applyZoneBeds();
  }

  /** Текущее состояние — для e2e и отладки. */
  snapshot() {
    return {
      unlocked: this.unlocked,
      format: this.format,
      zone: this.zone,
      muted: this.settings.muted,
      music: this.settings.music,
      sfx: this.settings.sfx,
      inMinigame: this.inMinigame,
      loaded: this.log.loaded.slice(),
      played: this.log.played.slice(),
      errors: this.log.errors.slice(),
      beds: { ...this.currentId },
    };
  }
}

/** Глобальная ссылка, чтобы UI мог играть звуки без длинной цепочки пропсов. */
export const audioRef = { current: null };
export const audio = new Proxy({}, {
  get(_, prop) {
    const a = audioRef.current;
    if (!a) return prop === 'snapshot' ? () => ({}) : () => {};
    const v = a[prop];
    return typeof v === 'function' ? v.bind(a) : v;
  },
});
