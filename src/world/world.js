// Состояние мира: станция + все персонажи (локальный игрок и чужие).
import { Character } from './character.js';

export class World {
  characters = new Map();
  player = null;
  dest = null; // точка автопути (тап-to-move)
  constructor(station) { this.station = station; }
  setPlayer(info) {
    this.player = new Character({ ...info, x: this.station.spawn.x, y: this.station.spawn.y });
    this.player.isSelf = true;
    this.characters.set(this.player.id, this.player);
    return this.player;
  }
  addRemote(info) {
    if (this.characters.has(info.id)) return this.characters.get(info.id);
    const ch = new Character(info);
    this.characters.set(ch.id, ch);
    return ch;
  }
  remove(id) { if (id !== this.player?.id) this.characters.delete(id); }
  get(id) { return this.characters.get(id); }
}
