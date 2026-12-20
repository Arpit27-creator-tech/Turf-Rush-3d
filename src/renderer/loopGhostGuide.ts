import * as THREE from 'three';
import { pointInPolygon, type ArenaPolygonData } from '../game/polygonGeometry';

const GUIDE_Y = 0.34;
const LOOP_SAMPLES = 48;
const FADE_DURATION = 0.45;

/**
 * Renders a lightweight, zero-text animated dashed arrow loop on Level 1
 * guiding first-time players out of their home patch and back to close a loop.
 */
export class LoopGhostGuide {
  readonly group = new THREE.Group();

  private readonly lineGeo: THREE.BufferGeometry;
  private readonly lineMat: THREE.LineDashedMaterial;
  private readonly line: THREE.Line;
  private readonly arrowGeo: THREE.ConeGeometry;
  private readonly arrowMat: THREE.MeshBasicMaterial;
  private readonly arrowMesh: THREE.Mesh;

  private curve: THREE.CatmullRomCurve3 | null = null;
  private active = false;
  private fading = false;
  private fadeTimer = 0;

  constructor() {
    this.lineGeo = new THREE.BufferGeometry();
    this.lineMat = new THREE.LineDashedMaterial({
      color: 0xffffff,
      dashSize: 0.95,
      gapSize: 0.55,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.line = new THREE.Line(this.lineGeo, this.lineMat);
    this.line.renderOrder = 5;

    this.arrowGeo = new THREE.ConeGeometry(0.62, 1.35, 10);
    this.arrowGeo.rotateX(Math.PI / 2); // Point forward along +Z before lookAt
    this.arrowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.arrowMesh = new THREE.Mesh(this.arrowGeo, this.arrowMat);
    this.arrowMesh.renderOrder = 6;

    this.group.add(this.line, this.arrowMesh);
    this.group.visible = false;
  }

  /**
   * Builds a safe teardrop loop starting at (spawnX, spawnZ), curving into the
   * deepest nearby interior direction inside `polygon`, and returning to start.
   */
  showForSpawn(spawnX: number, spawnZ: number, polygon: ArenaPolygonData): void {
    // Pick the direction around spawn that stays cleanly inside the country polygon
    const dirs = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5, Math.PI * 0.25, -Math.PI * 0.25];
    let bestDir = 0;
    let bestScore = -1;
    const loopReach = Math.min(11.5, Math.max(7.2, polygon.maxRadius * 0.42));

    for (const dir of dirs) {
      const fwdX = Math.cos(dir);
      const fwdZ = Math.sin(dir);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const probePts = [
        { x: spawnX + fwdX * loopReach, z: spawnZ + fwdZ * loopReach },
        {
          x: spawnX + fwdX * (loopReach * 0.65) + rightX * (loopReach * 0.55),
          z: spawnZ + fwdZ * (loopReach * 0.65) + rightZ * (loopReach * 0.55),
        },
        {
          x: spawnX + fwdX * (loopReach * 0.65) - rightX * (loopReach * 0.55),
          z: spawnZ + fwdZ * (loopReach * 0.65) - rightZ * (loopReach * 0.55),
        },
      ];
      let insideCount = 0;
      for (const pt of probePts) {
        if (pointInPolygon(pt.x, pt.z, polygon.vertices)) insideCount++;
      }
      if (insideCount > bestScore) {
        bestScore = insideCount;
        bestDir = dir;
        if (insideCount === 3) break;
      }
    }

    const fwdX = Math.cos(bestDir);
    const fwdZ = Math.sin(bestDir);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const r = bestScore === 3 ? loopReach : Math.max(6.2, loopReach * 0.72);

    const ctrlPts = [
      new THREE.Vector3(spawnX + fwdX * 2.2, GUIDE_Y, spawnZ + fwdZ * 2.2),
      new THREE.Vector3(
        spawnX + fwdX * (r * 0.62) + rightX * (r * 0.46),
        GUIDE_Y,
        spawnZ + fwdZ * (r * 0.62) + rightZ * (r * 0.46)
      ),
      new THREE.Vector3(spawnX + fwdX * r, GUIDE_Y, spawnZ + fwdZ * r),
      new THREE.Vector3(
        spawnX + fwdX * (r * 0.62) - rightX * (r * 0.46),
        GUIDE_Y,
        spawnZ + fwdZ * (r * 0.62) - rightZ * (r * 0.46)
      ),
      new THREE.Vector3(spawnX + fwdX * 2.2, GUIDE_Y, spawnZ + fwdZ * 2.2),
    ];

    this.curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'centripetal', 0.5);
    const sampled = this.curve.getPoints(LOOP_SAMPLES);
    this.lineGeo.setFromPoints(sampled);
    this.line.computeLineDistances();

    this.active = true;
    this.fading = false;
    this.fadeTimer = FADE_DURATION;
    this.lineMat.opacity = 0.85;
    this.arrowMat.opacity = 0.92;
    this.group.visible = true;
  }

  triggerFadeOut(): void {
    if (!this.active || this.fading) return;
    this.fading = true;
    this.fadeTimer = FADE_DURATION;
  }

  hide(): void {
    this.active = false;
    this.fading = false;
    this.group.visible = false;
  }

  isActive(): boolean {
    return this.active;
  }

  update(dt: number, elapsed: number): void {
    if (!this.active || !this.curve) return;

    let alphaMult = 1;
    if (this.fading) {
      this.fadeTimer = Math.max(0, this.fadeTimer - dt);
      alphaMult = this.fadeTimer / FADE_DURATION;
      if (this.fadeTimer <= 0) {
        this.hide();
        return;
      }
    }

    const breathe = 0.72 + 0.22 * Math.sin(elapsed * 4.5);
    this.lineMat.opacity = 0.88 * breathe * alphaMult;
    this.arrowMat.opacity = 0.95 * alphaMult;

    // Glide the arrowhead smoothly along the loop
    const t = (elapsed * 0.36) % 1;
    const pos = this.curve.getPointAt(t);
    const tan = this.curve.getTangentAt(t);
    this.arrowMesh.position.copy(pos);
    this.arrowMesh.lookAt(pos.x + tan.x, pos.y, pos.z + tan.z);
  }

  dispose(): void {
    this.lineGeo.dispose();
    this.lineMat.dispose();
    this.arrowGeo.dispose();
    this.arrowMat.dispose();
  }
}
