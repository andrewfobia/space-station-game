// ЗАГОТОВКА под реальный сервер (не проверена — сервера пока нет).
// Протокол: JSON-сообщения { t: 'hello'|'state'|'chat'|'appearance', ... } в обе стороны.
// Сервер должен отвечать: {t:'welcome', selfId, players}, {t:'join', player}, {t:'leave', id},
// {t:'state', id,scene,x,y,face,moving,snap?}, {t:'emote', id,emote}, {t:'appearance', id,name,race,equipped}, {t:'chat', id,name,scene,text,time}.
import { NetworkAdapter } from './NetworkAdapter.js';

export class WebSocketAdapter extends NetworkAdapter {
  constructor(url) { super(); this.url = url; this.ws = null; }
  connect(profile) {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => this.#send({ t: 'hello', ...profile });
      this.ws.onerror = () => reject(new Error('WebSocket: ошибка соединения'));
      this.ws.onclose = () => this.emit('disconnect');
      this.ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') { this.emit('welcome', m); resolve({ selfId: m.selfId }); }
        else if (m.t === 'join') this.emit('join', m.player);
        else if (m.t === 'leave') this.emit('leave', { id: m.id });
        else if (m.t === 'state') this.emit('state', m);
        else if (m.t === 'appearance') this.emit('appearance', m);
        else if (m.t === 'chat') this.emit('chat', m);
        else if (m.t === 'emote') this.emit('emote', m);
      };
    });
  }
  disconnect() { this.ws?.close(); }
  #send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  sendState(s) { this.#send({ t: 'state', ...s }); }
  sendEmote(emote) { this.#send({ t: 'emote', emote }); }
  sendChat(text) { this.#send({ t: 'chat', text }); }
  sendAppearance(a) { this.#send({ t: 'appearance', ...a }); }
}
