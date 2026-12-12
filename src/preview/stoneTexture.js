// A stone-like surface for crystals that have no usable bead photo: the crystal's colour with soft
// veins and fine speckles, so the bead reads as polished natural stone instead of plain plastic.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const SIZE = 256;
const cache = new Map(); // `${hex}|${variant}` -> CanvasTexture

// Small seeded random, so the same crystal always gets the same pattern.
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shade(hex, amount) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  const mix = (c) => Math.round((t - c) * p + c);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/** Stone texture for a hex colour; `variant` (0..2) gives beads of the same crystal different veins. */
export function stoneTexture(hex = '#c6a75e', variant = 0) {
  const key = `${hex}|${variant}`;
  if (cache.has(key)) return cache.get(key);
  const rnd = seeded(hashString(key));
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d');

  // Base with a gentle mottle (natural stone is never one flat colour).
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 14; i += 1) {
    const x = rnd() * SIZE;
    const y = rnd() * SIZE;
    const r = SIZE * (0.12 + rnd() * 0.28);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = shade(hex, (rnd() - 0.5) * 0.36);
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }

  // Soft veins.
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  const veins = 2 + Math.floor(rnd() * 3);
  for (let v = 0; v < veins; v += 1) {
    ctx.strokeStyle = shade(hex, rnd() > 0.5 ? 0.35 : -0.3);
    ctx.globalAlpha = 0.18 + rnd() * 0.2;
    ctx.lineWidth = 1 + rnd() * 3;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    let x = rnd() * SIZE;
    let y = -10;
    ctx.moveTo(x, y);
    while (y < SIZE + 10) {
      const nx = x + (rnd() - 0.5) * 60;
      const ny = y + 20 + rnd() * 40;
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 50, (y + ny) / 2, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  // Fine speckles and inclusions.
  for (let i = 0; i < 420; i += 1) {
    ctx.globalAlpha = 0.08 + rnd() * 0.22;
    ctx.fillStyle = shade(hex, rnd() > 0.5 ? 0.5 : -0.45);
    const s = rnd() * 1.8 + 0.4;
    ctx.fillRect(rnd() * SIZE, rnd() * SIZE, s, s);
  }
  ctx.globalAlpha = 1;

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Soft round fade (white centre to transparent edge), used as the alpha of the velvet surface. */
let fadeTex = null;
export function radialFade() {
  if (fadeTex) return fadeTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#ffffff');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  fadeTex = new CanvasTexture(c);
  return fadeTex;
}
