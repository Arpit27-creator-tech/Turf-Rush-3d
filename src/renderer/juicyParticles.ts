import * as THREE from 'three';
import type { EffectiveQuality } from '../utils/devicePerf';

interface PooledSpark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
  drag: number;
}

const MAX_GLOW_PARTICLES = 140;
const MAX_DUST_PARTICLES = 48;

const COLOR_GOLD_A = 0xfef08a;
const COLOR_GOLD_B = 0xfde047;
const COLOR_MAGENTA = 0xd946ef;
const COLOR_PURPLE = 0xa855f7;
const COLOR_CYAN = 0x67e8f9;
const COLOR_GRASS_A = 0x22c55e;
const COLOR_GRASS_B = 0x15803d;

export class JuicyParticlePool {
  readonly group = new THREE.Group();

  private readonly glowGeo: THREE.BufferGeometry;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly glowMesh: THREE.InstancedMesh;
  private readonly glowPool: PooledSpark[] = [];
  private glowCursor = 0;

  private readonly dustGeo: THREE.BufferGeometry;
  private readonly dustMat: THREE.MeshBasicMaterial;
  private readonly dustMesh: THREE.InstancedMesh;
  private readonly dustPool: PooledSpark[] = [];
  private dustCursor = 0;

  private readonly ringGeo: THREE.BufferGeometry;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringMesh: THREE.Mesh;
  private ringTimer = 0;
  private readonly ringDuration = 0.25;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private glowLimit = MAX_GLOW_PARTICLES;
  private dustLimit = MAX_DUST_PARTICLES;

  setBudget(glowCap: number, dustCap: number): void {
    this.glowLimit = Math.max(0, Math.min(MAX_GLOW_PARTICLES, glowCap));
    this.dustLimit = Math.max(0, Math.min(MAX_DUST_PARTICLES, dustCap));
    this.group.visible = this.glowLimit > 0 || this.dustLimit > 0;
  }

  /**
   * Temporarily unhides the dash ring at 0 opacity for upfront shader compilation.
   */
  setPrewarmState(active: boolean): void {
    if (active) {
      this.group.visible = true;
      this.ringMesh.visible = true;
      this.ringMat.opacity = 0;
    } else if (this.ringTimer <= 0) {
      this.ringMesh.visible = false;
      this.group.visible = this.glowLimit > 0 || this.dustLimit > 0;
    }
  }

  setQuality(quality: EffectiveQuality): void {
    if (quality === 'low') {
      this.setBudget(15, 6);
    } else if (quality === 'medium') {
      this.setBudget(40, 16);
    } else {
      this.setBudget(120, 48);
    }
  }

  constructor() {
    this.glowGeo = new THREE.OctahedronGeometry(0.12, 0);
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowMesh = new THREE.InstancedMesh(this.glowGeo, this.glowMat, MAX_GLOW_PARTICLES);
    this.glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.glowMesh.frustumCulled = false;
    this.glowMesh.renderOrder = 6;

    for (let i = 0; i < MAX_GLOW_PARTICLES; i++) {
      this.glowPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        baseScale: 1,
        drag: 3.5,
      });
      this.glowMesh.setMatrixAt(i, this.zeroMatrix);
      this.glowMesh.setColorAt(i, this.tmpColor.setHex(COLOR_GOLD_A));
    }
    this.glowMesh.instanceMatrix.needsUpdate = true;
    if (this.glowMesh.instanceColor) this.glowMesh.instanceColor.needsUpdate = true;

    this.dustGeo = new THREE.BoxGeometry(0.14, 0.08, 0.14);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, MAX_DUST_PARTICLES);
    this.dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dustMesh.frustumCulled = false;
    this.dustMesh.renderOrder = 5;

    for (let i = 0; i < MAX_DUST_PARTICLES; i++) {
      this.dustPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.45,
        baseScale: 1,
        drag: 4.5,
      });
      this.dustMesh.setMatrixAt(i, this.zeroMatrix);
      this.dustMesh.setColorAt(i, this.tmpColor.setHex(COLOR_GRASS_A));
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;

    this.ringGeo = new THREE.RingGeometry(0.8, 1.12, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: COLOR_MAGENTA,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ringMesh.visible = false;
    this.ringMesh.renderOrder = 6;

    this.group.add(this.glowMesh, this.dustMesh, this.ringMesh);
  }

  private allocGlow(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    baseScale: number,
    drag: number,
    hexColor: number
  ): void {
    if (this.glowLimit <= 0) return;
    const idx = this.glowCursor % this.glowLimit;
    this.glowCursor = (idx + 1) % this.glowLimit;
    const p = this.glowPool[idx];
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.maxLife = maxLife;
    p.life = maxLife;
    p.baseScale = baseScale;
    p.drag = drag;
    this.glowMesh.setColorAt(idx, this.tmpColor.setHex(hexColor));
    if (this.glowMesh.instanceColor) this.glowMesh.instanceColor.needsUpdate = true;
  }

  private allocDust(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    baseScale: number,
    hexColor: number
  ): void {
    if (this.dustLimit <= 0) return;
    const idx = this.dustCursor % this.dustLimit;
    this.dustCursor = (idx + 1) % this.dustLimit;
    const p = this.dustPool[idx];
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.maxLife = maxLife;
    p.life = maxLife;
    p.baseScale = baseScale;
    p.drag = 4.2;
    this.dustMesh.setColorAt(idx, this.tmpColor.setHex(hexColor));
    if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
  }

  /**
   * 1. Golden trail embers along the active ribbon behind the player.
   */
  spawnTrailEmbers(
    x: number,
    y: number,
    z: number,
    backX: number,
    backZ: number,
    count = 2
  ): void {
    for (let i = 0; i < count; i++) {
      const jitterX = (Math.random() - 0.5) * 0.85;
      const jitterZ = (Math.random() - 0.5) * 0.85;
      this.allocGlow(
        x + backX * 0.65 + jitterX,
        y + Math.random() * 0.14,
        z + backZ * 0.65 + jitterZ,
        backX * (1.1 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.1,
        0.2 + Math.random() * 0.6,
        backZ * (1.1 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.1,
        0.5 + Math.random() * 0.3,
        0.65 + Math.random() * 0.65,
        3.2,
        Math.random() < 0.55 ? COLOR_GOLD_A : COLOR_GOLD_B
      );
    }
  }

  /**
   * 2. Purple/magenta radial dash burst + grass/dust flecks + expanding ring wave.
   */
  triggerDashBurst(x: number, y: number, z: number, backX: number, backZ: number): void {
    const sparkCount = 18;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 4.5 + Math.random() * 4.5;
      this.allocGlow(
        x + Math.cos(ang) * 0.55,
        y + 0.05,
        z + Math.sin(ang) * 0.55,
        Math.cos(ang) * spd,
        0.5 + Math.random() * 1.2,
        Math.sin(ang) * spd,
        0.34 + Math.random() * 0.2,
        0.85 + Math.random() * 0.55,
        5.5,
        i % 2 === 0 ? COLOR_MAGENTA : COLOR_PURPLE
      );
    }

    const dustCount = 4;
    for (let i = 0; i < dustCount; i++) {
      const spread = (Math.random() - 0.5) * 2.2;
      this.allocDust(
        x + backX * 0.6 + (Math.random() - 0.5) * 0.7,
        y + 0.08,
        z + backZ * 0.6 + (Math.random() - 0.5) * 0.7,
        backX * (2.6 + Math.random() * 2.2) + spread,
        1.4 + Math.random() * 1.6,
        backZ * (2.6 + Math.random() * 2.2) + spread,
        0.38 + Math.random() * 0.18,
        0.85 + Math.random() * 0.5,
        Math.random() < 0.5 ? COLOR_GRASS_A : COLOR_GRASS_B
      );
    }

    this.ringMesh.position.set(x, y + 0.05, z);
    this.ringMesh.scale.setScalar(0.8);
    this.ringMesh.visible = true;
    this.ringMat.opacity = 0.85;
    this.ringTimer = this.ringDuration;
  }

  /**
   * Subtle grass/dust fleck kicked up while moving.
   */
  spawnMoveDust(x: number, y: number, z: number, backX: number, backZ: number): void {
    this.allocDust(
      x + backX * 0.55 + (Math.random() - 0.5) * 0.6,
      y + 0.06,
      z + backZ * 0.55 + (Math.random() - 0.5) * 0.6,
      backX * (1.2 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
      0.8 + Math.random() * 0.9,
      backZ * (1.2 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
      0.32 + Math.random() * 0.16,
      0.7 + Math.random() * 0.4,
      Math.random() < 0.5 ? COLOR_GRASS_A : COLOR_GRASS_B
    );
  }

  /**
   * 3. Subtle cyan/gold light glints along the active boundary cutting edge.
   */
  spawnBorderGlint(x: number, y: number, z: number): void {
    this.allocGlow(
      x + (Math.random() - 0.5) * 0.9,
      y + 0.14,
      z + (Math.random() - 0.5) * 0.9,
      (Math.random() - 0.5) * 0.6,
      0.45 + Math.random() * 0.65,
      (Math.random() - 0.5) * 0.6,
      0.4,
      0.6 + Math.random() * 0.45,
      2.5,
      Math.random() < 0.55 ? COLOR_CYAN : COLOR_GOLD_A
    );
  }

  update(dt: number): void {
    let glowDirty = false;
    for (let i = 0; i < MAX_GLOW_PARTICLES; i++) {
      const p = this.glowPool[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.glowMesh.setMatrixAt(i, this.zeroMatrix);
        glowDirty = true;
        continue;
      }

      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = Math.max(0, p.life / p.maxLife);
      const scale = p.baseScale * t;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(this.dummy.rotation.x + dt * 4, p.life * 5, 0);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.glowMesh.setMatrixAt(i, this.dummy.matrix);
      glowDirty = true;
    }
    if (glowDirty) {
      this.glowMesh.instanceMatrix.needsUpdate = true;
    }

    let dustDirty = false;
    for (let i = 0; i < MAX_DUST_PARTICLES; i++) {
      const p = this.dustPool[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dustMesh.setMatrixAt(i, this.zeroMatrix);
        dustDirty = true;
        continue;
      }

      const dragFactor = Math.exp(-p.drag * dt);
      p.vx *= dragFactor;
      p.vz *= dragFactor;
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.04, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const t = Math.max(0, p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.life * 8, p.life * 6, 0);
      this.dummy.scale.setScalar(p.baseScale * t);
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, this.dummy.matrix);
      dustDirty = true;
    }
    if (dustDirty) {
      this.dustMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.ringTimer > 0) {
      this.ringTimer = Math.max(0, this.ringTimer - dt);
      const progress = 1 - this.ringTimer / this.ringDuration;
      const eased = 1 - (1 - progress) * (1 - progress);
      this.ringMesh.scale.setScalar(0.8 + eased * 1.0);
      this.ringMat.opacity = 0.85 * (1 - progress);
      if (this.ringTimer <= 0) {
        this.ringMesh.visible = false;
      }
    }
  }

  dispose(): void {
    this.glowGeo.dispose();
    this.glowMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
