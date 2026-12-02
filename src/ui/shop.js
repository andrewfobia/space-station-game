// Магазин косметики: покупка за кредиты, надеть/снять. Превью — тот же отрисовщик персонажа.
import { catalog } from '../world/catalog.js';
import { drawCharacter } from '../world/characterArt.js';
import { audio } from '../core/audio.js';

export function openShop({ modal, save, assets, toast, onAppearance }) {
  const h = modal.open({ title: 'Магазин «Блик»', cls: 'shop' });
  const credits = document.createElement('div'); credits.className = 'shop-credits';
  const grid = document.createElement('div'); grid.className = 'shop-grid';
  h.body.append(credits, grid);

  const preview = (item) => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 200; c.className = 'preview';
    const g = c.getContext('2d'); g.scale(2, 2);
    const ch = { x: 40, y: 92, sc: 0.46, face: 1, animT: 0, view: 'front', moving: false, emote: null, race: save.data.race, equipped: { hat: null, visor: null, suit: null, [item.slot]: item.id } };
    drawCharacter(g, ch, assets, 0);
    return c;
  };

  const render = () => {
    credits.textContent = `Кредиты: ${save.credits} Cr`;
    grid.replaceChildren();
    for (const item of catalog.itemList) {
      const owned = save.owns(item.id), worn = save.data.equipped[item.slot] === item.id;
      const card = document.createElement('div'); card.className = 'card' + (worn ? ' worn' : '');
      const name = document.createElement('div'); name.className = 'card-name'; name.textContent = item.name;
      const slot = document.createElement('div'); slot.className = 'card-slot'; slot.textContent = catalog.slots[item.slot] || item.slot;
      const btn = document.createElement('button'); btn.className = 'btn';
      if (!owned) {
        btn.textContent = `Купить · ${item.price} Cr`; btn.disabled = save.credits < item.price;
        btn.addEventListener('click', () => {
          if (!save.spend(item.price)) { audio.error(); return toast('Не хватает кредитов'); }
          save.own(item.id); save.equip(item.slot, item.id); onAppearance(); audio.purchase(); toast(`Куплено: ${item.name}`); render();
        });
      } else {
        btn.textContent = worn ? 'Снять' : 'Надеть'; btn.classList.add(worn ? 'ghost' : 'ok');
        btn.addEventListener('click', () => { audio.click(); save.equip(item.slot, worn ? null : item.id); onAppearance(); render(); });
      }
      card.append(preview(item), name, slot, btn); grid.append(card);
    }
  };
  render();
}
