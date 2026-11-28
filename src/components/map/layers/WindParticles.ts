import type { Map as MLMap } from 'maplibre-gl';

export interface WindSample {
  lng: number;
  lat: number;
  /** km/h */
  speed: number;
  /** meteorological direction the wind blows FROM (deg) */
  fromDeg: number;
}

interface Particle {
  lng: number;
  lat: number;
  age: number;
  max: number;
}

/**
 * Lightweight animated wind field drawn on a 2D canvas above the WebGL map.
 *
 * - Advects particles in geographic space (so pitch / rotation are handled by
 *   `map.project`) using inverse-distance weighting of the per-district
 *   Open-Meteo wind vectors.
 * - Motion speed is normalised to screen pixels, so it looks the same at every zoom.
 * - Pauses when the tab is hidden; never started under `prefers-reduced-motion`.
 */
export class WindParticles {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private raf = 0;
  private running = false;
  private samples: Array<WindSample & { u: number; v: number }> = [];
  private dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  constructor(private map: MLMap, private count = window.innerWidth < 768 ? 220 : 520) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fw-wind-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2',
    });
    map.getCanvasContainer().appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    map.on('resize', this.resize);
    map.on('move', this.clear);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  setSamples(samples: WindSample[]) {
    this.samples = samples.map((s) => {
      const to = ((s.fromDeg + 180) * Math.PI) / 180;
      return { ...s, u: Math.sin(to) * s.speed, v: Math.cos(to) * s.speed };
    });
  }

  start() {
    if (this.running || this.samples.length === 0) return;
    this.running = true;
    this.seed();
    this.loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.clear();
  }

  destroy() {
    this.stop();
    this.map.off('resize', this.resize);
    this.map.off('move', this.clear);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.remove();
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
    } else if (this.running) {
      this.loop();
    }
  };

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  private clear = () => {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  };

  private randomParticle(): Particle {
    const b = this.map.getBounds();
    return {
      lng: b.getWest() + Math.random() * (b.getEast() - b.getWest()),
      lat: b.getSouth() + Math.random() * (b.getNorth() - b.getSouth()),
      age: 0,
      max: 40 + Math.random() * 60,
    };
  }

  private seed() {
    this.particles = Array.from({ length: this.count }, () => {
      const p = this.randomParticle();
      p.age = Math.random() * p.max;
      return p;
    });
  }

  /** Inverse-distance-weighted wind vector (km/h) at a point. */
  private windAt(lng: number, lat: number): [number, number] {
    let su = 0;
    let sv = 0;
    let sw = 0;
    for (const s of this.samples) {
      const d2 = (s.lng - lng) ** 2 * 0.45 + (s.lat - lat) ** 2 + 1e-4;
      const w = 1 / d2;
      su += s.u * w;
      sv += s.v * w;
      sw += w;
    }
    return sw > 0 ? [su / sw, sv / sw] : [0, 0];
  }

  private loop = () => {
    if (!this.running || document.hidden) return;
    const ctx = this.ctx;
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    // Fade the previous frame to leave short trails.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.09)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = 'rgba(186,230,253,0.75)';
    ctx.beginPath();

    const zoom = this.map.getZoom();
    const degPerPx = 360 / (512 * 2 ** zoom);
    const cosLat = Math.cos((47.9 * Math.PI) / 180);

    for (const p of this.particles) {
      const [u, v] = this.windAt(p.lng, p.lat);
      const speed = Math.hypot(u, v);
      // ~0.25 px/frame per km/h, capped so storms stay readable.
      const px = Math.min(6, 0.12 + speed * 0.09);
      const norm = speed > 0.01 ? px / speed : 0;
      const a = this.map.project([p.lng, p.lat]);
      p.lng += (u * norm * degPerPx) / cosLat;
      p.lat += v * norm * degPerPx;
      p.age += 1;
      const b = this.map.project([p.lng, p.lat]);
      const off = b.x < -20 || b.y < -20 || b.x > w + 20 || b.y > h + 20;
      if (p.age > p.max || off) {
        Object.assign(p, this.randomParticle());
        continue;
      }
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    this.raf = requestAnimationFrame(this.loop);
  };
}
