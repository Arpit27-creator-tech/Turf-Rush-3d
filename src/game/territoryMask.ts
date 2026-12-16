export interface TerritoryOwnerBox {
  readonly id: number;
  readonly alive?: boolean;
  readonly minPx: number;
  readonly maxPx: number;
  readonly minPy: number;
  readonly maxPy: number;
}

export interface TerritoryColorPalette {
  readonly baseR: Uint8Array;
  readonly baseG: Uint8Array;
  readonly baseB: Uint8Array;
  readonly seamR: Uint8Array;
  readonly seamG: Uint8Array;
  readonly seamB: Uint8Array;
  readonly bevelR?: Uint8Array;
  readonly bevelG?: Uint8Array;
  readonly bevelB?: Uint8Array;
}

/**
 * Reusable zero-allocation scratch buffers for rounding discrete owner grid cells into
 * smooth organic curves via per-owner bounding-box smoothing + winner competition.
 */
export class TerritoryMaskSmoother {
  readonly width: number;
  private readonly boxScratchA: Uint8Array;
  private readonly boxScratchB: Uint8Array;
  private readonly bestScore: Uint8Array;
  private readonly bestOwner: Uint8Array;

  constructor(targetRes: number) {
    this.width = targetRes;
    const total = targetRes * targetRes;
    this.boxScratchA = new Uint8Array(total);
    this.boxScratchB = new Uint8Array(total);
    this.bestScore = new Uint8Array(total);
    this.bestOwner = new Uint8Array(total);
  }

  /**
   * Computes smoothed organic territory masks for all active owners (`stride = gridRes / width`),
   * ensuring zero cross-color RGB smudging between rival territories and smooth rounded corners
   * against neutral floor. Only processes each owner's bounding box for fast dirty-only updates.
   */
  renderSmoothPixels(
    ownerGrid: Uint8Array,
    gridRes: number,
    owners: readonly TerritoryOwnerBox[],
    palette: TerritoryColorPalette,
    outRgba: Uint8ClampedArray,
    outBevelRgba?: Uint8ClampedArray,
    thresholdAlpha = true
  ): void {
    const w = this.width;
    const invScale = gridRes / w;
    const scale = w / gridRes;
    const bestScore = this.bestScore;
    const bestOwner = this.bestOwner;
    const bufA = this.boxScratchA;
    const bufB = this.boxScratchB;

    bestScore.fill(0);
    bestOwner.fill(0);

    // 1. Per-owner isolated 5x5 separable smoothing pass inside each owner's bounding box
    for (let oi = 0; oi < owners.length; oi++) {
      const p = owners[oi];
      if (p.id <= 0 || p.alive === false) continue;

      const x0 = Math.max(0, Math.floor(p.minPx * scale) - 4);
      const x1 = Math.min(w - 1, Math.ceil(p.maxPx * scale) + 4);
      const y0 = Math.max(0, Math.floor(p.minPy * scale) - 4);
      const y1 = Math.min(w - 1, Math.ceil(p.maxPy * scale) + 4);
      if (x1 < x0 || y1 < y0) continue;

      const id = p.id;

      // Sample owner binary occupancy (0 or 255) into bufA within expanded bbox
      for (let y = y0; y <= y1; y++) {
        const dstRow = y * w;
        const srcY = Math.min(gridRes - 1, Math.floor(y * invScale));
        const srcRow = srcY * gridRes;
        for (let x = x0; x <= x1; x++) {
          const srcX = Math.min(gridRes - 1, Math.floor(x * invScale));
          bufA[dstRow + x] = ownerGrid[srcRow + srcX] === id ? 255 : 0;
        }
      }

      // Horizontal 5-tap separable smooth: bufA -> bufB (integer * 455 >> 12 approximates / 9)
      for (let y = y0; y <= y1; y++) {
        const row = y * w;
        for (let x = x0; x <= x1; x++) {
          const xm2 = x - 2 >= x0 ? bufA[row + x - 2] : 0;
          const xm1 = x - 1 >= x0 ? bufA[row + x - 1] : 0;
          const xc = bufA[row + x];
          const xp1 = x + 1 <= x1 ? bufA[row + x + 1] : 0;
          const xp2 = x + 2 <= x1 ? bufA[row + x + 2] : 0;
          // Weighted tent kernel [1, 2, 3, 2, 1] / 9 rounds corners smoothly
          bufB[row + x] = ((xm2 + xm1 * 2 + xc * 3 + xp1 * 2 + xp2) * 455) >> 12;
        }
      }

      // Vertical 5-tap separable smooth & winner-takes-all competition against rival owners
      for (let y = y0; y <= y1; y++) {
        const r = y * w;
        const rm2 = y - 2 >= y0 ? (y - 2) * w : -1;
        const rm1 = y - 1 >= y0 ? (y - 1) * w : -1;
        const rp1 = y + 1 <= y1 ? (y + 1) * w : -1;
        const rp2 = y + 2 <= y1 ? (y + 2) * w : -1;

        for (let x = x0; x <= x1; x++) {
          const ym2 = rm2 >= 0 ? bufB[rm2 + x] : 0;
          const ym1 = rm1 >= 0 ? bufB[rm1 + x] : 0;
          const yc = bufB[r + x];
          const yp1 = rp1 >= 0 ? bufB[rp1 + x] : 0;
          const yp2 = rp2 >= 0 ? bufB[rp2 + x] : 0;

          const score = ((ym2 + ym1 * 2 + yc * 3 + yp1 * 2 + yp2) * 455) >> 12;
          const idx = r + x;
          if (score > bestScore[idx]) {
            bestScore[idx] = score;
            bestOwner[idx] = id;
          }
        }
      }
    }

    // 2. Threshold smoothed mask & write crisp unblended RGB + subtle 1px inter-territory contour
    const hasBevel =
      outBevelRgba !== undefined &&
      palette.bevelR !== undefined &&
      palette.bevelG !== undefined &&
      palette.bevelB !== undefined;

    for (let y = 0; y < w; y++) {
      const row = y * w;
      const yN = y > 0 ? row - w : row;
      const yS = y < w - 1 ? row + w : row;

      for (let x = 0; x < w; x++) {
        const idx = row + x;
        const off = idx * 4;
        const owner = bestOwner[idx];
        const score = bestScore[idx];

        // Sub-pixel threshold ramp [98..154] turns blurred occupancy into crisp smooth contour
        let alpha = 0;
        if (owner !== 0 && score >= 98) {
          if (thresholdAlpha) {
            alpha = score >= 154 ? 255 : Math.round(((score - 98) / 56) * 255);
          } else {
            alpha = 255;
          }
        }

        if (alpha === 0 || owner === 0) {
          // RGB padding from immediate adjacent active owner prevents white edge halo on bilinear sample
          const padOwner =
            (x > 0 && bestScore[idx - 1] >= 120 ? bestOwner[idx - 1] : 0) ||
            (x < w - 1 && bestScore[idx + 1] >= 120 ? bestOwner[idx + 1] : 0) ||
            (bestScore[yN + x] >= 120 ? bestOwner[yN + x] : 0) ||
            (bestScore[yS + x] >= 120 ? bestOwner[yS + x] : 0);

          if (padOwner > 0) {
            outRgba[off] = palette.baseR[padOwner];
            outRgba[off + 1] = palette.baseG[padOwner];
            outRgba[off + 2] = palette.baseB[padOwner];
            if (hasBevel) {
              outBevelRgba[off] = palette.bevelR![padOwner];
              outBevelRgba[off + 1] = palette.bevelG![padOwner];
              outBevelRgba[off + 2] = palette.bevelB![padOwner];
            }
          } else {
            outRgba[off] = 0;
            outRgba[off + 1] = 0;
            outRgba[off + 2] = 0;
            if (hasBevel) {
              outBevelRgba[off] = 0;
              outBevelRgba[off + 1] = 0;
              outBevelRgba[off + 2] = 0;
            }
          }
          outRgba[off + 3] = 0;
          if (hasBevel) outBevelRgba[off + 3] = 0;
          continue;
        }

        const oW = x > 0 && bestScore[idx - 1] >= 118 ? bestOwner[idx - 1] : owner;
        const oE = x < w - 1 && bestScore[idx + 1] >= 118 ? bestOwner[idx + 1] : owner;
        const oN = bestScore[yN + x] >= 118 ? bestOwner[yN + x] : owner;
        const oS = bestScore[yS + x] >= 118 ? bestOwner[yS + x] : owner;

        const touchesRival =
          (oW !== 0 && oW !== owner) ||
          (oE !== 0 && oE !== owner) ||
          (oN !== 0 && oN !== owner) ||
          (oS !== 0 && oS !== owner);

        if (touchesRival) {
          outRgba[off] = palette.seamR[owner];
          outRgba[off + 1] = palette.seamG[owner];
          outRgba[off + 2] = palette.seamB[owner];
        } else {
          outRgba[off] = palette.baseR[owner];
          outRgba[off + 1] = palette.baseG[owner];
          outRgba[off + 2] = palette.baseB[owner];
        }
        outRgba[off + 3] = alpha;

        if (hasBevel) {
          outBevelRgba[off] = palette.bevelR![owner];
          outBevelRgba[off + 1] = palette.bevelG![owner];
          outBevelRgba[off + 2] = palette.bevelB![owner];
          outBevelRgba[off + 3] = alpha;
        }
      }
    }
  }
}
