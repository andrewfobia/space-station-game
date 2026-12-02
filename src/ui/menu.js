// Меню: имя, раса, управление, сброс прогресса.
import { catalog } from '../world/catalog.js';

export function openMenu({ modal, save, toast, onAppearance, onReset }) {
  const h = modal.open({ title: 'Меню' });
  const b = h.body;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  b.append(mk('div', 'lbl', 'Имя'));
  const name = mk('input', 'field'); name.value = save.data.name; name.maxLength = 14; name.autocomplete = 'off';
  name.addEventListener('change', () => { save.set('name', name.value.trim() || save.data.name); onAppearance(); });
  b.append(name);

  b.append(mk('div', 'lbl', 'Раса'));
  const races = mk('div', 'races');
  const paint = () => races.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x.dataset.id === save.data.race));
  for (const r of catalog.raceList) {
    const bt = mk('button', 'btn small', r.name); bt.dataset.id = r.id;
    bt.addEventListener('click', () => { save.set('race', r.id); onAppearance(); paint(); });
    races.append(bt);
  }
  b.append(races); paint();

  b.append(mk('div', 'lbl', 'Управление'));
  b.append(mk('div', 'help', 'Телефон: тяни по экрану — появится джойстик. ПК: WASD или стрелки, E — «Использовать», Enter — чат.'));
  b.append(mk('div', 'lbl', `Статистика: мини-игр ${save.data.stats.games}, заработано ${save.data.stats.earned} Cr.`));

  const reset = mk('button', 'btn danger', 'Сбросить прогресс');
  let armed = false;
  reset.addEventListener('click', () => {
    if (!armed) { armed = true; reset.textContent = 'Нажми ещё раз для подтверждения'; return; }
    save.reset(); onReset(); modal.close(); toast('Прогресс сброшен');
  });
  b.append(reset);
}
