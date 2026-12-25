import * as THREE from 'three';
import type { BiomeId } from '../game/biomes';
import type { EffectiveQuality } from '../utils/devicePerf';
import type { ArenaPolygonData } from '../game/polygonGeometry';
import { createOceanWaterMaterial, type OceanWaterUniforms } from './waterShader';

interface DriftingItem {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  bobPhase: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
}

interface RisingMote {
  angle: number;
  radius: number;
  y: number;
  speed: number;
  phase: number;
  scale: number;
}

function createSunbeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(254, 249, 195, 0.0)');
  grad.addColorStop(0.2, 'rgba(254, 249, 195, 0.85)');
  grad.addColorStop(0.65, 'rgba(254, 249, 195, 0.45)');
  grad.addColorStop(1, 'rgba(254, 249, 195, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soften horizontal edges so beam shafts have zero hard borders
  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hGrad.addColorStop(0.28, 'rgba(255,255,255,1)');
  hGrad.addColorStop(0.72, 'rgba(255,255,255,1)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialBackdropTexture(
  innerColor: string,
  midColor: string,
  outerColor: string
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.58, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCyberVoidGridTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const step = 32;
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.36)';
  ctx.lineWidth = 1.4;
  for (let p = 0; p <= size; p += step) {
    ctx.beginPath();
    ctx.moveTo(p + 0.5, 0);
    ctx.lineTo(p + 0.5, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p + 0.5);
    ctx.lineTo(size, p + 0.5);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  for (let y = 0; y <= size; y += step * 2) {
    for (let x = 0; x <= size; x += step * 2) {
      ctx.beginPath();
      ctx.arc(x, y, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages minimal, low-poly ambient dressing strictly outside the playable country polygon:
 * - Meadows: stylized drifting clouds + sunlit aqua sky/water backdrop
 * - Frost: distant low-poly floating ice floes + glacial ocean backdrop
 * - Desert: warm sandstone horizon gradient + distant low-poly mesas
 * - Cyber Grid: pulsing under-slab grid + slow rising vertical light motes
 */
export class BiomeAtmosphereManager {
  readonly group = new THREE.Group();

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private activeBiomeId: BiomeId = 'grass';
  private activeMaxRadius = 100;
  private quality: EffectiveQuality = 'high';

  private driftingMesh: THREE.InstancedMesh | null = null;
  private driftingItems: DriftingItem[] = [];
  private cloudPuffMesh: THREE.InstancedMesh | null = null;
  private risingMesh: THREE.InstancedMesh | null = null;
  private risingMotes: RisingMote[] = [];
  private cyberGridMat: THREE.MeshBasicMaterial | null = null;
  private oceanUniforms: OceanWaterUniforms | null = null;
  private sunbeams: Array<{ mesh: THREE.Mesh; baseX: number; phase: number }> = [];

  private readonly dummy = new THREE.Object3D();

  rebuild(biomeId: BiomeId, polygon: ArenaPolygonData, quality: EffectiveQuality): void {
    this.disposeCurrent();
    this.activeBiomeId = biomeId;
    this.activeMaxRadius = Math.max(40, polygon.maxRadius);
    this.quality = quality;

    const rOuter = this.activeMaxRadius;
    const planeSize = Math.max(420, rOuter * 6.5);

    if (biomeId === 'grass') {
      if (quality === 'low') {
        // Fast flat ocean plane on Low mobile tier (zero shader overhead)
        const waterGeo = new THREE.PlaneGeometry(planeSize, planeSize);
        const waterMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
        const waterMesh = new THREE.Mesh(waterGeo, waterMat);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.position.y = -2.05;
        this.group.add(waterMesh);
        this.geometries.push(waterGeo);
        this.materials.push(waterMat);
      } else {
        // Animated coastal ocean shader with depth gradient, wave normals & shoreline foam
        const waterGeo = new THREE.PlaneGeometry(planeSize, planeSize);
        const { material: waterMat, uniforms: waterUniforms } = createOceanWaterMaterial(rOuter);
        const waterMesh = new THREE.Mesh(waterGeo, waterMat);
        waterMesh.rotation.x = -Math.PI / 2;
        waterMesh.position.y = -2.05;
        this.oceanUniforms = waterUniforms;
        this.group.add(waterMesh);
        this.geometries.push(waterGeo);
        this.materials.push(waterMat);
      }

      // Lightweight volumetric sunbeam shafts drifting slowly across top-left coastline
      if (quality === 'high') {
        const beamTex = createSunbeamTexture();
        const beamGeo = new THREE.PlaneGeometry(18, 68);
        const beamMat = new THREE.MeshBasicMaterial({
          map: beamTex,
          color: 0xfef9c3,
          transparent: true,
          opacity: 0.085,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        this.textures.push(beamTex);
        this.geometries.push(beamGeo);
        this.materials.push(beamMat);

        const beamCount = 4;
        for (let i = 0; i < beamCount; i++) {
          const beam = new THREE.Mesh(beamGeo, beamMat);
          const baseX = -rOuter * 0.85 + i * 16;
          beam.position.set(baseX, 14, -rOuter * 0.55 + i * 8);
          beam.rotation.set(0.32, 0.28, -0.48);
          beam.renderOrder = 8;
          this.group.add(beam);
          this.sunbeams.push({ mesh: beam, baseX, phase: i * 1.4 });
        }
      }

      // Stylized low-poly drifting clouds strictly outside the country polygon
      const cloudCount = quality === 'high' ? 8 : quality === 'medium' ? 4 : 0;
      if (cloudCount > 0) {
        const cloudGeo = new THREE.IcosahedronGeometry(3.8, 0);
      const cloudMat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
      });
      const mainClouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
      const sidePuffs = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount * 2);
      mainClouds.frustumCulled = false;
      sidePuffs.frustumCulled = false;

      for (let i = 0; i < cloudCount; i++) {
        this.driftingItems.push({
          angle: (i / cloudCount) * Math.PI * 2 + (i % 2) * 0.22,
          radius: rOuter + 24 + (i % 3) * 14,
          y: -6.5 + (i % 3) * 1.8,
          speed: 0.014 + (i % 3) * 0.004,
          bobPhase: i * 1.15,
          scaleX: 1.55 + (i % 2) * 0.4,
          scaleY: 0.62,
          scaleZ: 1.05,
          rotY: (i * 0.8) % Math.PI,
        });
      }

      this.driftingMesh = mainClouds;
      this.cloudPuffMesh = sidePuffs;
      this.group.add(mainClouds, sidePuffs);
      this.geometries.push(cloudGeo);
      this.materials.push(cloudMat);
      }
    } else if (biomeId === 'ice') {
      // Deep glacial ocean halo beneath the Frost island
      const iceBgTex = createRadialBackdropTexture(
        'rgba(125, 211, 252, 0.36)',
        'rgba(56, 189, 248, 0.16)',
        'rgba(166, 216, 247, 0.0)'
      );
      const bgGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const bgMat = new THREE.MeshBasicMaterial({
        map: iceBgTex,
        transparent: true,
        depthWrite: false,
      });
      const bgMesh = new THREE.Mesh(bgGeo, bgMat);
      bgMesh.rotation.x = -Math.PI / 2;
      bgMesh.position.y = -14;
      this.group.add(bgMesh);
      this.geometries.push(bgGeo);
      this.materials.push(bgMat);
      this.textures.push(iceBgTex);

      // Distant low-poly floating ice floes
      const floeCount = quality === 'high' ? 10 : 5;
      const floeGeo = new THREE.CylinderGeometry(3.8, 4.8, 1.8, 6);
      const floeMat = new THREE.MeshLambertMaterial({
        color: 0xe0f2fe,
        emissive: 0x0284c7,
        emissiveIntensity: 0.08,
      });
      const floeMesh = new THREE.InstancedMesh(floeGeo, floeMat, floeCount);
      floeMesh.frustumCulled = false;

      for (let i = 0; i < floeCount; i++) {
        this.driftingItems.push({
          angle: (i / floeCount) * Math.PI * 2 + 0.15,
          radius: rOuter + 20 + (i % 4) * 12,
          y: -7.5 + (i % 3) * 1.4,
          speed: 0.01 + (i % 3) * 0.003,
          bobPhase: i * 0.95,
          scaleX: 1.1 + (i % 3) * 0.45,
          scaleY: 0.8 + (i % 2) * 0.35,
          scaleZ: 0.95 + (i % 2) * 0.4,
          rotY: i * 0.7,
        });
      }

      this.driftingMesh = floeMesh;
      this.group.add(floeMesh);
      this.geometries.push(floeGeo);
      this.materials.push(floeMat);
    } else if (biomeId === 'desert') {
      // Soft golden horizon gradient below the desert slab
      const desertTex = createRadialBackdropTexture(
        'rgba(253, 230, 138, 0.46)',
        'rgba(245, 158, 11, 0.22)',
        'rgba(248, 213, 154, 0.0)'
      );
      const bgGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const bgMat = new THREE.MeshBasicMaterial({
        map: desertTex,
        transparent: true,
        depthWrite: false,
      });
      const bgMesh = new THREE.Mesh(bgGeo, bgMat);
      bgMesh.rotation.x = -Math.PI / 2;
      bgMesh.position.y = -13.5;
      this.group.add(bgMesh);
      this.geometries.push(bgGeo);
      this.materials.push(bgMat);
      this.textures.push(desertTex);

      // Distant low-poly sandstone mesas outside the perimeter
      const mesaCount = quality === 'high' ? 8 : 4;
      const mesaGeo = new THREE.CylinderGeometry(2.6, 5.2, 4.2, 5);
      const mesaMat = new THREE.MeshLambertMaterial({
        color: 0xd97706,
      });
      const mesaMesh = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
      mesaMesh.frustumCulled = false;

      for (let i = 0; i < mesaCount; i++) {
        this.driftingItems.push({
          angle: (i / mesaCount) * Math.PI * 2 + 0.3,
          radius: rOuter + 24 + (i % 3) * 14,
          y: -9.5 + (i % 2) * 1.2,
          speed: 0.004,
          bobPhase: i * 1.2,
          scaleX: 1.2 + (i % 2) * 0.4,
          scaleY: 0.85 + (i % 3) * 0.25,
          scaleZ: 1.15,
          rotY: i * 1.1,
        });
      }

      this.driftingMesh = mesaMesh;
      this.group.add(mesaMesh);
      this.geometries.push(mesaGeo);
      this.materials.push(mesaMat);
    } else if (biomeId === 'cyber') {
      // Subtle pulsing grid plane beneath the Cyber slab
      const gridTex = createCyberVoidGridTexture();
      const gridGeo = new THREE.PlaneGeometry(planeSize, planeSize);
      const gridMat = new THREE.MeshBasicMaterial({
        map: gridTex,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      });
      const gridMesh = new THREE.Mesh(gridGeo, gridMat);
      gridMesh.rotation.x = -Math.PI / 2;
      gridMesh.position.y = -11.5;
      this.group.add(gridMesh);
      this.cyberGridMat = gridMat;
      this.geometries.push(gridGeo);
      this.materials.push(gridMat);
      this.textures.push(gridTex);

      // Slow rising vertical light motes outside the country perimeter
      const moteCount = quality === 'high' ? 18 : 8;
      const moteGeo = new THREE.BoxGeometry(0.36, 3.6, 0.36);
      const moteMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
      moteMesh.frustumCulled = false;

      for (let i = 0; i < moteCount; i++) {
        this.risingMotes.push({
          angle: (i / moteCount) * Math.PI * 2,
          radius: rOuter + 14 + (i % 4) * 9,
          y: -11 + (i % 6) * 3.5,
          speed: 2.2 + (i % 3) * 0.85,
          phase: i * 0.8,
          scale: 0.75 + (i % 3) * 0.25,
        });
      }

      this.risingMesh = moteMesh;
      this.group.add(moteMesh);
      this.geometries.push(moteGeo);
      this.materials.push(moteMat);
    }

    this.update(0, 0);
  }

  setQuality(quality: EffectiveQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.group.visible = quality !== 'low' || this.activeBiomeId === 'grass';
  }

  update(dt: number, elapsed: number): void {
    if (this.driftingMesh && this.driftingItems.length > 0) {
      for (let i = 0; i < this.driftingItems.length; i++) {
        const item = this.driftingItems[i];
        item.angle += item.speed * dt;
        const x = Math.cos(item.angle) * item.radius;
        const z = Math.sin(item.angle) * item.radius;
        const bob = Math.sin(elapsed * 0.9 + item.bobPhase) * 0.45;

        this.dummy.position.set(x, item.y + bob, z);
        this.dummy.rotation.set(0, item.rotY + elapsed * 0.04, 0);
        this.dummy.scale.set(item.scaleX, item.scaleY, item.scaleZ);
        this.dummy.updateMatrix();
        this.driftingMesh.setMatrixAt(i, this.dummy.matrix);

        if (this.cloudPuffMesh) {
          const cosR = Math.cos(item.rotY + elapsed * 0.04);
          const sinR = Math.sin(item.rotY + elapsed * 0.04);
          const off = 3.2 * item.scaleX * 0.7;

          this.dummy.position.set(x + cosR * off, item.y + bob - 0.35, z - sinR * off);
          this.dummy.scale.set(item.scaleX * 0.68, item.scaleY * 0.8, item.scaleZ * 0.8);
          this.dummy.updateMatrix();
          this.cloudPuffMesh.setMatrixAt(i * 2, this.dummy.matrix);

          this.dummy.position.set(x - cosR * off, item.y + bob - 0.25, z + sinR * off);
          this.dummy.scale.set(item.scaleX * 0.62, item.scaleY * 0.75, item.scaleZ * 0.75);
          this.dummy.updateMatrix();
          this.cloudPuffMesh.setMatrixAt(i * 2 + 1, this.dummy.matrix);
        }
      }
      this.driftingMesh.instanceMatrix.needsUpdate = true;
      if (this.cloudPuffMesh) {
        this.cloudPuffMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.oceanUniforms) {
      this.oceanUniforms.uTime.value = elapsed;
    }

    for (let i = 0; i < this.sunbeams.length; i++) {
      const b = this.sunbeams[i];
      b.mesh.position.x = b.baseX + Math.sin(elapsed * 0.22 + b.phase) * 3.5;
    }

    if (this.cyberGridMat) {
      this.cyberGridMat.opacity = 0.28 + 0.12 * Math.sin(elapsed * 2.1);
    }

    if (this.risingMesh && this.risingMotes.length > 0) {
      for (let i = 0; i < this.risingMotes.length; i++) {
        const m = this.risingMotes[i];
        m.y += m.speed * dt;
        if (m.y > 14) {
          m.y = -11.5;
        }
        const x = Math.cos(m.angle + elapsed * 0.02) * m.radius;
        const z = Math.sin(m.angle + elapsed * 0.02) * m.radius;
        this.dummy.position.set(x, m.y, z);
        this.dummy.rotation.set(0, m.phase, 0);
        this.dummy.scale.set(m.scale, m.scale, m.scale);
        this.dummy.updateMatrix();
        this.risingMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.risingMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private disposeCurrent(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.driftingMesh = null;
    this.cloudPuffMesh = null;
    this.risingMesh = null;
    this.cyberGridMat = null;
    this.oceanUniforms = null;
    this.sunbeams.length = 0;
    this.driftingItems.length = 0;
    this.risingMotes.length = 0;

    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries = [];
    this.materials = [];
    this.textures = [];
  }

  dispose(): void {
    this.disposeCurrent();
  }
}
