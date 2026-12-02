// Сохранение прогресса (кредиты, инвентарь, профиль) в localStorage.
import { Emitter } from './events.js';
import { SAVE_KEY, START_CREDITS } from './config.js';

const defaults = () => ({
  v: 1,
  name: '',
  race: 'human',
  credits: START_CREDITS,
  owned: [],
  equipped: { hat: null, visor: null, suit: null },
  stats: { games: 0, earned: 0 },
});

export class SaveData extends Emitter {
  constructor() {
    super();
    this.data = defaults();
    this.#load();
    if (!this.data.name) this.data.name = 'Пилот-' + String(Math.floor(100 + Math.random() * 900));
  }
  #load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const d = JSON.parse(raw), base = defaults();
        this.data = { ...base, ...d, equipped: { ...base.equipped, ...d.equipped }, stats: { ...base.stats, ...d.stats } };
      }
    } catch (e) { console.warn('save: не удалось прочитать', e); }
  }
  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { /* приватный режим */ }
    this.emit('change', this.data);
  }
  get credits() { return this.data.credits; }
  addCredits(n) { this.data.credits += n; this.data.stats.earned += Math.max(0, n); this.save(); }
  spend(n) { if (this.data.credits < n) return false; this.data.credits -= n; this.save(); return true; }
  owns(id) { return this.data.owned.includes(id); }
  own(id) { if (!this.owns(id)) { this.data.owned.push(id); this.save(); } }
  equip(slot, id) { this.data.equipped[slot] = id; this.save(); }
  set(key, value) { this.data[key] = value; this.save(); }
  reset() { this.data = defaults(); this.data.name = 'Пилот-' + Math.floor(100 + Math.random() * 900); this.save(); }
}
