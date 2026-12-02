// Загрузка спрайтов по assets/manifest.json. Нет файла — get() вернёт null, и рисуется плейсхолдер.
export class Assets {
  images = new Map();
  meta = new Map();
  missing = [];
  pixelArt = false;

  async load(url = 'assets/manifest.json') {
    let manifest = { sprites: {} };
    try { manifest = await (await fetch(url)).json(); } catch (e) { console.warn('assets: нет манифеста', e); }
    this.pixelArt = !!manifest.pixelArt;
    const jobs = Object.entries(manifest.sprites || {}).map(([key, entry]) => {
      const meta = typeof entry === 'string' ? { src: entry } : entry;
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.images.set(key, img); this.meta.set(key, meta); resolve(); };
        img.onerror = () => { this.missing.push(key); resolve(); };
        img.src = meta.src;
      });
    });
    await Promise.all(jobs);
    console.info(`assets: загружено ${this.images.size}, плейсхолдеров ${this.missing.length}`);
  }
  has(key) { return this.images.has(key); }
  get(key) { return this.images.get(key) || null; }
  getMeta(key) { return this.meta.get(key) || {}; }
}
