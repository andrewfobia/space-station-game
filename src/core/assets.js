// Загрузка картинок по gfx/manifest.json (его собирает tools/optimize_assets.py из assets/).
// Нет файла — get() вернёт null, и рисуется упрощённый плейсхолдер.
export class Assets {
  images = new Map();
  meta = new Map();
  missing = [];
  cosmetics = null; // якоря шлема/визора/звезды (gfx/cosmetics_anchors.json)

  async load(url = 'gfx/manifest.json') {
    let manifest = { images: {} };
    try { manifest = await (await fetch(url)).json(); } catch (e) { console.warn('assets: нет манифеста', e); }
    const jobs = Object.entries(manifest.images || {}).map(([key, meta]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.images.set(key, img); this.meta.set(key, meta); resolve(); };
      img.onerror = () => { this.missing.push(key); console.warn('assets: нет файла', meta.src); resolve(); };
      img.src = meta.src;
    }));
    const anchorsUrl = manifest.cosmetics || 'gfx/cosmetics_anchors.json';
    jobs.push(fetch(anchorsUrl).then((r) => r.ok ? r.json() : null).then((j) => { this.cosmetics = j; }).catch(() => {}));
    await Promise.all(jobs);
    console.info(`assets: загружено ${this.images.size}, не найдено ${this.missing.length}`);
  }
  has(key) { return this.images.has(key); }
  get(key) { return this.images.get(key) || null; }
  getMeta(key) { return this.meta.get(key) || {}; }
}
