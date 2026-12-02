// HUD: кредиты, кнопки чата/меню, кнопка «Использовать».
export class Hud {
  constructor(save, handlers) {
    const $ = (id) => document.getElementById(id);
    this.credits = $('creditsVal'); this.btnUse = $('btnUse'); this.useLabel = $('useLabel');
    this.shown = null;
    const update = () => {
      const v = save.credits;
      if (this.credits.textContent !== String(v)) { this.credits.textContent = v; this.credits.parentElement.classList.remove('bump'); void this.credits.offsetWidth; this.credits.parentElement.classList.add('bump'); }
    };
    this.credits.textContent = save.credits; save.on('change', update);
    $('btnChat').addEventListener('click', handlers.onChat);
    $('btnMenu').addEventListener('click', handlers.onMenu);
    this.btnUse.addEventListener('click', handlers.onUse);
  }
  /** Показать/скрыть «Использовать» у терминала. */
  setUse(terminal) {
    if ((terminal?.id ?? null) === this.shown) return;
    this.shown = terminal?.id ?? null;
    this.btnUse.hidden = !terminal;
    if (terminal) this.useLabel.textContent = terminal.label;
  }
}
