// Каталоги данных (расы, косметика), доступные отрисовке и UI.
export const catalog = {
  races: {}, raceList: [], items: {}, itemList: [], slots: {},
  setRaces(list) { this.raceList = list; this.races = Object.fromEntries(list.map((r) => [r.id, r])); },
  setShop(shop) { this.itemList = shop.items; this.items = Object.fromEntries(shop.items.map((i) => [i.id, i])); this.slots = shop.slots || {}; },
};
