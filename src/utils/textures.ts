import * as THREE from 'three';
import type { MaterialId } from '../types/illusion';

export interface MaterialTextureSet {
  map?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  bumpScale?: number;
}

const _cache = new Map<MaterialId, MaterialTextureSet>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp, 100% offline procedural PBR maps (grain + bump) per stagecraft material.
 */
export function getMaterialTextures(materialId: MaterialId): MaterialTextureSet {
  if (typeof document === 'undefined') return {};
  const existing = _cache.get(materialId);
  if (existing) return existing;

  let set: MaterialTextureSet = {};

  switch (materialId) {
    case 'plywood': {
      const pair = makeCanvas(256);
      const bumpPair = makeCanvas(256);
      if (pair && bumpPair) {
        const [c, ctx] = pair;
        const [bc, bctx] = bumpPair;
        ctx.fillStyle = '#e5d3bc';
        ctx.fillRect(0, 0, 256, 256);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, 256, 256);

        // Organic wood grain streaks
        for (let y = 0; y < 256; y += 2) {
          const wave = Math.sin(y * 0.08) * 14 + Math.cos(y * 0.21) * 7;
          const tone = Math.round(196 + wave);
          ctx.fillStyle = `rgb(${tone}, ${Math.round(tone * 0.88)}, ${Math.round(tone * 0.72)})`;
          ctx.fillRect(0, y, 256, 2);

          const bTone = Math.round(128 + wave * 1.4);
          bctx.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
          bctx.fillRect(0, y, 256, 2);
        }
        // Subtle fiber scratches
        ctx.strokeStyle = 'rgba(110, 74, 42, 0.14)';
        for (let i = 0; i < 40; i++) {
          const y = (i * 19) % 256;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(85, y + ((i % 3) - 1) * 6, 170, y - ((i % 3) - 1) * 6, 256, y);
          ctx.stroke();
        }
        set = {
          map: toTexture(c, 2, 2),
          bumpMap: toTexture(bc, 2, 2),
          bumpScale: 0.004,
        };
      }
      break;
    }

    case 'aluminum':
    case 'steel': {
      const pair = makeCanvas(256);
      const bumpPair = makeCanvas(256);
      if (pair && bumpPair) {
        const [c, ctx] = pair;
        const [bc, bctx] = bumpPair;
        ctx.fillStyle = '#efefef';
        ctx.fillRect(0, 0, 256, 256);
        bctx.fillStyle = '#808080';
        bctx.fillRect(0, 0, 256, 256);

        // Brushed metal horizontal micro-streaks
        for (let y = 0; y < 256; y++) {
          const v = 228 + ((Math.sin(y * 1.7) * 12 + Math.cos(y * 4.3) * 8) | 0);
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(0, y, 256, 1);

          const bv = 128 + ((Math.sin(y * 2.1) * 18) | 0);
          bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
          bctx.fillRect(0, y, 256, 1);
        }
        set = {
          map: toTexture(c, 2, 2),
          bumpMap: toTexture(bc, 2, 2),
          bumpScale: materialId === 'steel' ? 0.0025 : 0.002,
        };
      }
      break;
    }

    case 'velvet_curtain':
    case 'black_art': {
      const pair = makeCanvas(128);
      const bumpPair = makeCanvas(128);
      if (pair && bumpPair) {
        const [c, ctx] = pair;
        const [bc, bctx] = bumpPair;
        ctx.fillStyle = '#eaeaea';
        ctx.fillRect(0, 0, 128, 128);
        bctx.fillStyle = '#787878';
        bctx.fillRect(0, 0, 128, 128);

        for (let y = 0; y < 128; y += 2) {
          for (let x = 0; x < 128; x += 2) {
            const n = ((x * 37 + y * 17) % 29) - 14;
            const v = 232 + n;
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(x, y, 2, 2);

            const bv = 128 + n * 2;
            bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
            bctx.fillRect(x, y, 2, 2);
          }
        }
        set = {
          map: toTexture(c, 4, 4),
          bumpMap: toTexture(bc, 4, 4),
          bumpScale: 0.005,
        };
      }
      break;
    }

    case 'eva_foam': {
      const bumpPair = makeCanvas(128);
      if (bumpPair) {
        const [bc, bctx] = bumpPair;
        bctx.fillStyle = '#686868';
        bctx.fillRect(0, 0, 128, 128);
        bctx.strokeStyle = '#b4b4b4';
        bctx.lineWidth = 2;
        for (let i = -128; i < 256; i += 16) {
          bctx.beginPath();
          bctx.moveTo(i, 0);
          bctx.lineTo(i + 128, 128);
          bctx.stroke();
          bctx.beginPath();
          bctx.moveTo(i + 128, 0);
          bctx.lineTo(i, 128);
          bctx.stroke();
        }
        set = {
          bumpMap: toTexture(bc, 5, 5),
          bumpScale: 0.006,
        };
      }
      break;
    }

    case 'mdf': {
      const pair = makeCanvas(128);
      if (pair) {
        const [c, ctx] = pair;
        ctx.fillStyle = '#f3f3f3';
        ctx.fillRect(0, 0, 128, 128);
        // Subtle studio lacquered sheen variation
        const grad = ctx.createLinearGradient(0, 0, 128, 128);
        grad.addColorStop(0, 'rgba(255,255,255,0.06)');
        grad.addColorStop(0.5, 'rgba(0,0,0,0.03)');
        grad.addColorStop(1, 'rgba(255,255,255,0.05)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        set = { map: toTexture(c, 1, 1) };
      }
      break;
    }

    case 'mirror': {
      const pair = makeCanvas(256);
      if (pair) {
        const [c, ctx] = pair;
        const grad = ctx.createLinearGradient(0, 0, 256, 256);
        grad.addColorStop(0, '#d8e4f0');
        grad.addColorStop(0.28, '#f8fafc');
        grad.addColorStop(0.45, '#cbd5e1');
        grad.addColorStop(0.7, '#ffffff');
        grad.addColorStop(1, '#d1dce8');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
        set = { map: toTexture(c, 1, 1) };
      }
      break;
    }

    default:
      set = {};
  }

  _cache.set(materialId, set);
  return set;
}
