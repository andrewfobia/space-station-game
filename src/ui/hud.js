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
    this.emoteBar = $('emoteBar'); this.sceneName = $('sceneName');
    $('btnEmote').addEventListener('click', () => { this.emoteBar.hidden = !this.emoteBar.hidden; $('btnEmote').classList.toggle('active', !this.emoteBar.hidden); handlers.onEmoteToggle?.(!this.emoteBar.hidden); });
    this.emoteBar.addEventListener('click', (e) => { const b = e.target.closest('[data-emote]'); if (b) { handlers.onEmote(b.dataset.emote); this.emoteBar.hidden = true; $('btnEmote').classList.remove('active'); } });
    this.btnUse.addEventListener('click', handlers.onUse);
  }
  /** Название сцены при входе. */
  showScene(name) {
    this.sceneName.textContent = name; this.sceneName.classList.add('show');
    clearTimeout(this._sn); this._sn = setTimeout(() => this.sceneName.classList.remove('show'), 2200);
  }
  /** Показать/скрыть «Использовать» у терминала. */
  setUse(terminal) {
    if ((terminal?.id ?? null) === this.shown) return;
    this.shown = terminal?.id ?? null;
    this.btnUse.hidden = !terminal;
    if (terminal) this.useLabel.textContent = terminal.label;
  }
}
