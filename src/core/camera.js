// Камера: плавно следует за целью и не выходит за границы мира.
import { clamp } from './util.js';

export class Camera {
  x = 0; y = 0;
  follow(tx, ty, dt, viewW, viewH, worldW, worldH, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 8);
    this.x += (tx - viewW / 2 - this.x) * k;
    this.y += (ty - viewH / 2 - this.y) * k;
    this.x = worldW <= viewW ? (worldW - viewW) / 2 : clamp(this.x, 0, worldW - viewW);
    this.y = worldH <= viewH ? (worldH - viewH) / 2 : clamp(this.y, 0, worldH - viewH);
  }
}
