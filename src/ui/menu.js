// Меню: имя, раса, звук, управление, сброс прогресса.
import { catalog } from '../world/catalog.js';
import { audio, audioRef } from '../core/audio.js';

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
    bt.addEventListener('click', () => { audio.click(); save.set('race', r.id); onAppearance(); paint(); });
    races.append(bt);
  }
  b.append(races); paint();

  b.append(mk('div', 'lbl', 'Звук'));
  const a = audioRef.current;
  const st = a ? { ...a.settings } : { muted: false, music: 0.7, sfx: 0.8 };
  const tog = mk('label', 'tog');
  const chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = !st.muted; chk.id = 'optSound';
  tog.append(chk, document.createTextNode(' Включить звук'));
  b.append(tog);
  const row = (id, label, value) => {
    const wrap = mk('div', 'vol');
    const lab = mk('label', '', label); lab.setAttribute('for', id);
    const inp = document.createElement('input'); inp.type = 'range'; inp.id = id; inp.min = '0'; inp.max = '100'; inp.step = '1'; inp.value = String(Math.round(value * 100));
    const val = mk('span', 'vol-val', inp.value + '%');
    wrap.append(lab, inp, val);
    b.append(wrap);
    return { inp, val };
  };
  const music = row('optMusic', 'Музыка', st.music);
  const sfx = row('optSfx', 'Эффекты', st.sfx);
  const apply = () => {
    a?.setSettings({ muted: !chk.checked, music: Number(music.inp.value) / 100, sfx: Number(sfx.inp.value) / 100 });
    music.val.textContent = music.inp.value + '%';
    sfx.val.textContent = sfx.inp.value + '%';
  };
  chk.addEventListener('change', () => { audio.click(); apply(); });
  music.inp.addEventListener('input', apply);
  sfx.inp.addEventListener('input', apply);

  b.append(mk('div', 'lbl', 'Управление'));
  b.append(mk('div', 'help', 'Телефон: тап по полу — идти туда, потянуть пальцем — джойстик. ПК: клик, WASD или стрелки, E — «Использовать», Enter — чат.'));
  b.append(mk('div', 'lbl', `Статистика: мини-игр ${save.data.stats.games}, заработано ${save.data.stats.earned} Cr.`));

  const reset = mk('button', 'btn danger', 'Сбросить прогресс');
  let armed = false;
  reset.addEventListener('click', () => {
    audio.click();
    if (!armed) { armed = true; reset.textContent = 'Нажми ещё раз для подтверждения'; return; }
    save.reset(); onReset(); modal.close(); toast('Прогресс сброшен');
  });
  b.append(reset);
}
