import * as THREE from 'three';

function makeRepeatTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stylized high-contrast racing stripe/checker pattern.
 */
export function createCheckerTrailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const cell = 16;
  for (let y = 0; y < 64; y += cell) {
    for (let x = 0; x < 64; x += cell) {
      const dark = ((x / cell + y / cell) & 1) === 0;
      ctx.fillStyle = dark ? '#1e293b' : '#ffffff';
      ctx.fillRect(x, y, cell, cell);
    }
  }

  // Crisp bright center racing stripe
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(0, 26, 64, 12);
  return makeRepeatTexture(canvas);
}

/**
 * Cool icy shimmer with subtle crystalline edge tint.
 */
export function createFrostTrailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, 'rgba(186, 230, 253, 0.96)');
  grad.addColorStop(0.3, 'rgba(125, 211, 252, 0.9)');
  grad.addColorStop(0.5, 'rgba(240, 249, 255, 0.98)');
  grad.addColorStop(0.75, 'rgba(56, 189, 248, 0.85)');
  grad.addColorStop(1.0, 'rgba(224, 242, 254, 0.78)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle crystalline facet sparkles
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(6, 10, 6, 4);
  ctx.fillRect(28, 38, 8, 4);
  ctx.fillRect(48, 18, 6, 4);
  return makeRepeatTexture(canvas);
}

/**
 * Warm metallic gold ribbon with a bright luminous center edge.
 */
export function createGoldGlowTrailTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, 'rgba(254, 240, 138, 1.0)');
  grad.addColorStop(0.28, 'rgba(250, 204, 21, 0.96)');
  grad.addColorStop(0.5, 'rgba(255, 251, 235, 1.0)');
  grad.addColorStop(0.74, 'rgba(217, 119, 6, 0.92)');
  grad.addColorStop(1.0, 'rgba(245, 158, 11, 0.86)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  // Metallic shimmer band
  const shimmer = ctx.createLinearGradient(0, 0, 64, 0);
  shimmer.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  shimmer.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
  shimmer.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = shimmer;
  ctx.fillRect(0, 14, 64, 36);
  return makeRepeatTexture(canvas);
}
