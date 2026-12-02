// Окно чата: история + поле ввода; плюс «лента» последних сообщений поверх игры.
import { hashColor } from '../core/util.js';
import { CHAT_MAX_LEN } from '../core/config.js';
import { audio } from '../core/audio.js';

export class ChatUI {
  open = false;
  constructor({ onSend }) {
    const $ = (id) => document.getElementById(id);
    this.panel = $('chatPanel'); this.log = $('chatLog'); this.form = $('chatForm'); this.input = $('chatInput'); this.feed = $('feed');
    this.btn = $('btnChat'); this.input.maxLength = CHAT_MAX_LEN;
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim().slice(0, CHAT_MAX_LEN);
      if (text) onSend(text);
      this.input.value = '';
      if (!text) this.close();
    });
    $('chatClose').addEventListener('click', () => this.close());
  }
  toggle() { this.open ? this.close() : this.openPanel(); }
  openPanel() { this.open = true; this.panel.hidden = false; this.feed.hidden = true; this.btn.classList.add('active'); this.log.scrollTop = this.log.scrollHeight; audio.open(); setTimeout(() => this.input.focus(), 0); }
  close() { if (!this.open) return; this.open = false; this.panel.hidden = true; this.feed.hidden = false; this.btn.classList.remove('active'); this.input.blur(); audio.close(); }

  /** msg: {name, text, self} */
  add(msg) {
    const line = (cls) => {
      const el = document.createElement('div'); el.className = cls;
      const n = document.createElement('b'); n.textContent = msg.name + ': '; n.style.color = msg.self ? '#7fe3ff' : hashColor(msg.name);
      const t = document.createElement('span'); t.textContent = msg.text;
      el.append(n, t); return el;
    };
    this.log.append(line('chat-line'));
    if (!msg.self) audio.notify();
    while (this.log.children.length > 60) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
    const f = line('feed-line'); this.feed.append(f);
    while (this.feed.children.length > 3) this.feed.firstChild.remove();
    setTimeout(() => f.classList.add('out'), 6000); setTimeout(() => f.remove(), 6500);
  }
}
