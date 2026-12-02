// Точка входа: грузим данные и ассеты, собираем игру.
import { Assets } from './core/assets.js';
import { SaveData } from './core/storage.js';
import { Station } from './world/station.js';
import { catalog } from './world/catalog.js';
import { LocalAdapter } from './net/LocalAdapter.js';
import { Game } from './core/game.js';
import { GameAudio, audioRef } from './core/audio.js';

const json = async (u) => (await fetch(u)).json();

async function boot() {
  const assets = new Assets();
  const audio = new GameAudio('sounds/');
  audioRef.current = audio;
  const [, station, shop, races, chat] = await Promise.all([
    assets.load(), Station.load(), json('data/shop.json'), json('data/races.json'), json('data/chat.json'),
    audio.loadManifest('sounds/manifest.json'),
  ]);
  catalog.setRaces(races.races); catalog.setShop(shop);
  const save = new SaveData();
  // Чтобы подключить сервер: new WebSocketAdapter('wss://...') вместо LocalAdapter
  const net = new LocalAdapter({ station, chat, cosmetics: shop.items, races: races.races, botCount: 5 });
  const game = new Game({ canvas: document.getElementById('game'), station, assets, save, net, audio });
  window.__game = game; // для отладки и e2e
  await game.start();
  document.getElementById('loading').remove();
  game.toast('Подойди к светящемуся терминалу и нажми «Использовать»', 3500);
}

boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Ошибка загрузки: ' + e.message;
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
