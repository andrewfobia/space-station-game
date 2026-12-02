// Состояние мира: станция + все персонажи (локальный игрок и чужие) с привязкой к сцене.
import { Character } from './character.js';

export class World {
  characters = new Map();
  player = null;
  dest = null; // точка автопути (тап-to-move), в координатах текущей сцены
  constructor(station) { this.station = station; }
  setPlayer(info) {
    const sp = this.station.spawn;
    this.player = new Character({ ...info, scene: sp.scene, x: sp.x, y: sp.y });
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
  get scene() { return this.station.scene(this.player.scene); }
  /** Персонажи в той же сцене, что и игрок. */
  inScene() { return [...this.characters.values()].filter((c) => c.scene === this.player.scene); }
}
