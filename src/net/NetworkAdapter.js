// Интерфейс сетевого слоя. Игра знает только его; реализации: LocalAdapter (боты), WebSocketAdapter (сервер).
//
// События (adapter.on(имя, fn)):
//   'welcome'    { selfId, players: [Player] }            — после connect()
//   'join'       Player                                    — зашёл игрок
//   'leave'      { id }                                    — вышел игрок
//   'state'      { id, x, y, dir, moving }                 — позиция чужого игрока (~10 Гц)
//   'appearance' { id, name, race, equipped }              — смена имени/расы/косметики
//   'chat'       { id, name, text, time }                  — сообщение (в т.ч. своё — эхо от «сервера»)
// Player = { id, name, race, x, y, dir, equipped:{hat,visor,suit} }
import { Emitter } from '../core/events.js';

export class NetworkAdapter extends Emitter {
  /** @param {object} profile {name, race, equipped} @returns {Promise<{selfId:string}>} */
  async connect(profile) { throw new Error('connect() не реализован'); }
  disconnect() {}
  /** Вызывается каждый кадр (для локальных симуляций). */
  update(dt) {}
  sendState(state) {}       // { x, y, dir, moving }
  sendChat(text) {}         // строка ≤ CHAT_MAX_LEN
  sendAppearance(info) {}   // { name, race, equipped }
}
