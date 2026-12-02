// Интерфейс сетевого слоя. Игра знает только его; реализации: LocalAdapter (боты), WebSocketAdapter (сервер).
//
// События (adapter.on(имя, fn)):
//   'welcome'    { selfId, players: [Player] }            — после connect()
//   'join'       Player                                    — зашёл игрок
//   'leave'      { id }                                    — вышел игрок
//   'state'      { id, scene, x, y, face, moving, snap? }  — позиция чужого игрока (~10 Гц); snap — телепорт (смена сцены)
//   'emote'      { id, emote }                             — жест: wave|bow|point|dance
//   'appearance' { id, name, race, equipped }              — смена имени/расы/косметики
//   'chat'       { id, name, scene, text, time }           — сообщение (в т.ч. своё — эхо); показывают только игрокам в той же сцене
// Player = { id, name, race, scene, x, y, face, equipped:{hat,visor,suit} }
import { Emitter } from '../core/events.js';

export class NetworkAdapter extends Emitter {
  /** @param {object} profile {name, race, equipped} @returns {Promise<{selfId:string}>} */
  async connect(profile) { throw new Error('connect() не реализован'); }
  disconnect() {}
  /** Вызывается каждый кадр (для локальных симуляций). */
  update(dt) {}
  sendState(state) {}       // { scene, x, y, face, moving }
  sendEmote(emote) {}       // 'wave' | 'bow' | 'point' | 'dance'
  sendChat(text) {}         // строка ≤ CHAT_MAX_LEN
  sendAppearance(info) {}   // { name, race, equipped }
}
