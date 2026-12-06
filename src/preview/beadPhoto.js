// Turns a catalog crystal photo (one round bead on a dark studio background) into a texture for the
// 3D preview: finds the bead, crops it square and fades its edge to transparent. Photos that are not a
// single bead on a dark background (e.g. a whole strand) are rejected so the preview keeps its colour bead.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { mediaUrl } from '../api/client';

const SIZE = 384; // texture size; plenty for a bead a few hundred pixels across
const cache = new Map(); // url -> Promise<CanvasTexture | null>

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Bounding box of everything brighter than the dark background (sampled on a small copy).
function findBead(img) {
  const n = 160;
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, n, n);
  const { data } = ctx.getImageData(0, 0, n, n);
  // Background brightness from the four corners.
  const corner = (x, y) => {
    const i = (y * n + x) * 4;
    return (data[i] + data[i + 1] + data[i + 2]) / 3;
  };
  const bg = (corner(1, 1) + corner(n - 2, 1) + corner(1, n - 2) + corner(n - 2, n - 2)) / 4;
  if (bg > 60) return null; // not a dark studio background
  let minX = n;
  let minY = n;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const i = (y * n + x) * 4;
      const v = Math.max(data[i], data[i + 1], data[i + 2]);
      if (v > bg + 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  // One round bead: roughly square, not touching every edge.
  if (w < n * 0.25 || h < n * 0.25 || Math.abs(w - h) > Math.max(w, h) * 0.18) return null;
  if (minX <= 0 && minY <= 0 && maxX >= n - 1 && maxY >= n - 1) return null;
  const scale = img.naturalWidth / n;
  const d = Math.max(w, h) * scale;
  return { cx: (minX + w / 2) * scale, cy: (minY + h / 2) * scale, d };
}

async function build(url) {
  const img = await loadImage(url);
  const bead = findBead(img);
  if (!bead) return null;
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d');
  // A hair inside the found edge, so no dark rim is left.
  const d = bead.d * 0.985;
  ctx.drawImage(img, bead.cx - d / 2, bead.cy - d / 2, d, d, 0, 0, SIZE, SIZE);
  // Round mask with a soft 2% edge.
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.47, SIZE / 2, SIZE / 2, SIZE * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Promise of the bead texture for a catalog image path, or null when the photo cannot be used. */
export function beadTexture(image) {
  if (!image) return Promise.resolve(null);
  const url = mediaUrl(image);
  // Own URL for the CORS copy: a copy the browser cached for a plain <img> (no CORS headers) would
  // otherwise be reused and refused by WebGL.
  const corsUrl = `${url}${url.includes("?") ? "&" : "?"}pv=1`; // not "cors": S3 reserves that word
  if (!cache.has(url)) cache.set(url, build(corsUrl).catch(() => null));
  return cache.get(url);
}
