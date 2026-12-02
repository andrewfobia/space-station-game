// Модальные окна поверх игры (магазин, мини-игра, меню). Одновременно открыто одно.
import { audio } from '../core/audio.js';

export class Modal {
  current = null;
  onChange = null;
  constructor(root) { this.root = root; }
  get isOpen() { return !!this.current; }

  /** @returns {{body:HTMLElement, close:()=>void}} */
  open({ title, onClose, cls = '' }) {
    this.close();
    const back = document.createElement('div'); back.className = 'backdrop';
    const box = document.createElement('div'); box.className = 'modal ' + cls;
    const head = document.createElement('div'); head.className = 'modal-head';
    const h = document.createElement('div'); h.className = 'modal-title'; h.textContent = title;
    const x = document.createElement('button'); x.className = 'btn small'; x.textContent = 'Закрыть'; x.setAttribute('aria-label', 'Закрыть');
    head.append(h, x);
    const body = document.createElement('div'); body.className = 'modal-body';
    box.append(head, body); back.append(box); this.root.append(back);
    const handle = { body, titleEl: h, close: () => this.close() };
    this.current = { back, onClose, handle };
    x.addEventListener('click', () => this.close());
    audio.open();
    this.onChange?.(true);
    return handle;
  }
  close() {
    const c = this.current; if (!c) return;
    this.current = null;
    c.back.remove();
    audio.close();
    try { c.onClose?.(); } catch (e) { console.error(e); }
    this.onChange?.(false);
  }
}
