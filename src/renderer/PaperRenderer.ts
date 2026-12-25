import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  paintBiomeFloorCanvas,
  paintDesertFloorBumpMap,
  paintIceFloorSurfaceMap,
  type BiomeId,
} from '../game/biomes';
import { rotateTowards, shortestAngleDiff } from '../game/botAI';
import { computeRevealClipY } from '../game/characterReveal';
import type {
  CharacterMeshKind,
  FaceStyle,
  GraphicsQuality,
  TopperKind,
  TrailStyleKind,
} from '../game/cosmetics';
import { getLevelConfig, type LevelConfig } from '../game/levelGenerator';
import { hasSeenLoopGuide, markLoopGuideSeen } from '../game/onboarding';
import { BiomeAtmosphereManager } from './biomeAtmosphere';
import { buildCountryArenaMeshes } from './countryArenaBuilder';
import { JuicyParticlePool } from './juicyParticles';
import { LoopGhostGuide } from './loopGhostGuide';
import {
  createCheckerTrailTexture,
  createFrostTrailTexture,
  createGoldGlowTrailTexture,
} from './trailTextures';
import { FREEZE_PULSE_RADIUS, type PowerUpType } from '../game/powerups';
import {
  isMobileDevice,
  resolveEffectiveQuality,
  type EffectiveQuality,
} from '../utils/devicePerf';
import {
  GRID_RES,
  MAX_FOLLOW_TROPHIES,
  type PaperEngine,
  type PaperEvent,
  type PaperPlayer,
} from '../game/PaperEngine';
import {
  animateCamelRig,
  createCamelFaceTexture,
  createCamelRig,
  disposeCamelRig,
  type CamelRig,
} from './camelModel';
import {
  animateYetiRig,
  createYetiFaceTexture,
  createYetiRig,
  disposeYetiRig,
  type YetiRig,
} from './yetiModel';
import {
  createTerritoryMaterial,
  createTerritoryShadowMaterial,
  createTerritorySkirtMaterial,
  MAX_TERRITORY_OWNERS,
  type TerritoryUniforms,
} from './territoryShader';

const MINI_FOLLOWER_SCALE = 0.38;
const MAX_RIBBON_SEGMENTS = 2400;
const MAX_PARTICLES = 500;
const MAX_SNOW_FLAKES = 140;
const MAX_BREATH_PARTICLES = 96;
const MENU_ORBIT_RADIUS = 23;
const MENU_ORBIT_HEIGHT = 36;
const MENU_ORBIT_SPEED = 0.12; // rad/s gentle aerial orbit on Menu / Post-match overview

/** Tuning constants for Volt Spark cheek thunder arcs & spark particles */
export const CHEEK_ARC_IDLE_INTENSITY = 0.62;
export const CHEEK_ARC_BOOST_INTENSITY = 1.55;
export const CHEEK_SPARK_SPAWN_RATE = 24;

const CHEEK_ARC_BRANCHES = 4; // Left primary, right primary, left fork, right fork
const CHEEK_ARC_SEGS = 6;
const CHEEK_ARC_STRIDE = (CHEEK_ARC_SEGS + 1) * 2;
const CHEEK_ARC_VERTS = CHEEK_ARC_BRANCHES * CHEEK_ARC_STRIDE;
const TAIL_STREAK_PTS = 18;

function hashStep(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return ((x >>> 0) % 1000) / 1000;
}

interface SnowFlake {
  ox: number;
  oy: number;
  oz: number;
  vy: number;
  driftPhase: number;
  scale: number;
}

// Pre-allocated Catmull-Rom scratch coordinates so trail smoothing allocates zero memory per frame.
const _smoothTrailX = new Float32Array(MAX_RIBBON_SEGMENTS + 4);
const _smoothTrailZ = new Float32Array(MAX_RIBBON_SEGMENTS + 4);

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  size: number;
  isConfetti: boolean;
  color: THREE.Color;
}

interface BreathParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  swirlFreq: number;
  swirlPhase: number;
  swirlAmp: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface PlayerVisual {
  group: THREE.Group;
  tiltGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  silhouetteMesh: THREE.Mesh;
  silhouetteMat: THREE.MeshStandardMaterial;
  trueClipPlane: THREE.Plane;
  silClipPlane: THREE.Plane;
  revealSeam: THREE.Mesh;
  faceMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  labelSprite: THREE.Sprite;
  ribbonMesh: THREE.Mesh;
  ribbonGeo: THREE.BufferGeometry;
  ribbonMat: THREE.MeshBasicMaterial;
  ribbonPos: Float32Array;
  ribbonCoreMesh: THREE.Mesh;
  ribbonCoreGeo: THREE.BufferGeometry;
  ribbonCoreMat: THREE.MeshBasicMaterial;
  ribbonCorePos: Float32Array;
  trenchMesh: THREE.Mesh;
  trenchGeo: THREE.BufferGeometry;
  trenchPos: Float32Array;
  voltGroup: THREE.Group;
  voltTail: THREE.Mesh;
  voltSilGroup: THREE.Group;
  voltSilTail: THREE.Mesh;
  voltTipMat: THREE.MeshStandardMaterial;
  voltCheekMat: THREE.MeshStandardMaterial;
  cheekArcOuterMesh: THREE.Mesh;
  cheekArcOuterGeo: THREE.BufferGeometry;
  cheekArcOuterPos: Float32Array;
  cheekArcOuterCol: Float32Array;
  cheekArcCoreMesh: THREE.Mesh;
  cheekArcCoreGeo: THREE.BufferGeometry;
  cheekArcCorePos: Float32Array;
  tailStreakMesh: THREE.Mesh;
  tailStreakGeo: THREE.BufferGeometry;
  tailStreakPos: Float32Array;
  tailStreakCol: Float32Array;
  tailStreakCoreMesh: THREE.Mesh;
  tailStreakCoreGeo: THREE.BufferGeometry;
  tailStreakCorePos: Float32Array;
  tailStreakCoreCol: Float32Array;
  tailStreakCoords: Float32Array;
  tailStreakCount: number;
  lastRecordedX: number;
  lastRecordedZ: number;
  wasTrailing: boolean;
  wasDashing: boolean;
  cheekSurgeTimer: number;
  sparkCooldown: number;
  yetiRig: YetiRig | null;
  breathCooldown: number;
  camelRig: CamelRig | null;
  sandSwirlCooldown: number;
  topperCrown: THREE.Mesh;
  topperHalo: THREE.Mesh;
  topperSpark: THREE.Group;
  shieldBubble: THREE.Mesh;
  speedAura: THREE.Mesh;
  magnetAura: THREE.Mesh;
  spawnGraceRing: THREE.Mesh;
  stunGroup: THREE.Group;
  stunCyanRing: THREE.Mesh;
  stunGoldRing: THREE.Mesh;
  stunSparkCooldown: number;
  lastName: string;
  lastSkinId: string;
  lastFrozen: boolean;
  lastStunned: boolean;
  lastMeshKind: CharacterMeshKind;
  lastTrailStyle: TrailStyleKind;
  lastTrailBiome: BiomeId;
  lastTopper: TopperKind;
  visualX: number;
  visualZ: number;
  visualAngle: number;
  visualRoll: number;
  visualLean: number;
  visualY: number;
  captureSquashTimer: number;
  dashStretch: number;
  hasVisualPose: boolean;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxRadius: number;
  startOpacity: number;
}

interface MiniFollowerVisual {
  group: THREE.Group;
  tiltGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  faceMesh: THREE.Mesh;
  faceMat: THREE.MeshBasicMaterial;
  assignedId: number;
  lastMeshKind: CharacterMeshKind;
  lastFaceStyle: FaceStyle;
  lastColor: string;
  visualX: number;
  visualZ: number;
  visualAngle: number;
  hasPose: boolean;
}

const MAX_SHOCKWAVES = 8;

function createFaceTexture(style: FaceStyle): THREE.CanvasTexture {
  if (style === 'yeti') {
    return createYetiFaceTexture();
  }
  if (style === 'camel') {
    return createCamelFaceTexture();
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.scale(2, 2);

  ctx.fillStyle = '#0b0f19';
  ctx.strokeStyle = '#0b0f19';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (style === 'cool') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(18, 42, 40, 26, 7);
    ctx.roundRect(70, 42, 40, 26, 7);
    ctx.fill();
    ctx.fillRect(54, 48, 20, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(25, 47, 12, 4);
    ctx.fillRect(77, 47, 12, 4);
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(64, 78, 16, 0.25, Math.PI - 0.55);
    ctx.stroke();
  } else if (style === 'wink') {
    ctx.beginPath();
    ctx.arc(40, 54, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(37, 50.5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0f19';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(88, 56, 10, Math.PI + 0.35, -0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 74, 15, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (style === 'fierce') {
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(28, 44);
    ctx.lineTo(49, 52);
    ctx.moveTo(100, 44);
    ctx.lineTo(79, 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(40, 58, 7.5, 0, Math.PI * 2);
    ctx.arc(88, 58, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(37.5, 55.5, 2.4, 0, Math.PI * 2);
    ctx.arc(85.5, 55.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, 84);
    ctx.lineTo(80, 84);
    ctx.stroke();
  } else if (style === 'star') {
    ctx.beginPath();
    ctx.arc(40, 54, 9.5, 0, Math.PI * 2);
    ctx.arc(88, 54, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(36.8, 50.5, 3.4, 0, Math.PI * 2);
    ctx.arc(84.8, 50.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0f19';
    ctx.beginPath();
    ctx.arc(64, 74, 16, 0, Math.PI);
    ctx.fill();
  } else if (style === 'derp') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(40, 54, 12, 0, Math.PI * 2);
    ctx.arc(88, 54, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(37, 56, 6, 0, Math.PI * 2);
    ctx.arc(91, 52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(64, 82, 8, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Glossy dark eyes with crisp dual white catchlights + cute small happy mouth
    ctx.beginPath();
    ctx.arc(40, 52, 9.2, 0, Math.PI * 2);
    ctx.arc(88, 52, 9.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(36.6, 48.2, 3.4, 0, Math.PI * 2);
    ctx.arc(84.6, 48.2, 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(43.4, 55.6, 1.35, 0, Math.PI * 2);
    ctx.arc(91.4, 55.6, 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.arc(64, 71, 11.5, 0.22, Math.PI - 0.22);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createNameplateTexture(name: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.font = '800 26px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Compact translucent pill backdrop so nameplates stay legible over bright snow/yellow/cyan turf
  const textWidth = Math.min(220, Math.max(48, ctx.measureText(name).width));
  const pillW = textWidth + 28;
  const pillH = 38;
  const pillX = (256 - pillW) / 2;
  const pillY = (64 - pillH) / 2;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.strokeText(name, 128, 33, 212);

  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, 128, 33, 212);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.35)');
  grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cross-ribbon feathered glow gradient texture (16x64):
 * soft glowing outer edges (V=0, V=1) -> vibrant saturated ribbon band (V=0.5).
 */
function createRibbonGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const vGrad = ctx.createLinearGradient(0, 0, 0, 64);
  vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.14)');
  vGrad.addColorStop(0.2, 'rgba(255, 255, 255, 0.78)');
  vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
  vGrad.addColorStop(0.8, 'rgba(255, 255, 255, 0.78)');
  vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.14)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle longitudinal energy pulse highlights for animated trail flow
  const hGrad = ctx.createLinearGradient(0, 0, 64, 0);
  hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  hGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.24)');
  hGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.24)');
  hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 12, 64, 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createRibbonCoreFlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.76)');
  grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.76)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 16);

  // Bright energy pulse crest sweeping smoothly along the trail center
  const pulse = ctx.createLinearGradient(44, 0, 84, 0);
  pulse.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  pulse.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)');
  pulse.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = pulse;
  ctx.fillRect(44, 0, 40, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createDirtTrenchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, 'rgba(74, 50, 34, 0.0)');
  grad.addColorStop(0.18, 'rgba(74, 50, 34, 0.85)');
  grad.addColorStop(0.5, 'rgba(92, 64, 51, 0.95)');
  grad.addColorStop(0.82, 'rgba(74, 50, 34, 0.85)');
  grad.addColorStop(1.0, 'rgba(74, 50, 34, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  // Subtle earthy soil grain
  for (let i = 0; i < 85; i++) {
    const gx = (i * 19) % 64;
    const gy = 14 + ((i * 29) % 36);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(46, 30, 20, 0.38)' : 'rgba(120, 86, 66, 0.25)';
    ctx.fillRect(gx, gy, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createCyberDepthTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.12)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.0)');
  grad.addColorStop(0.82, 'rgba(6, 10, 24, 0.36)');
  grad.addColorStop(1.0, 'rgba(2, 6, 20, 0.74)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Outer-margin recessed circuit track rings & radial sector tick decals
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.arc(256, 256, 240, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(99, 102, 241, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.36)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 224, 256 + Math.sin(a) * 224);
    ctx.lineTo(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Desert contrast ribbon gradient (16x64):
 * crisp dark-amber lower edge/outline (V=0..0.28) fading into bright saturated core
 * so yellow/gold trails stay sharply readable over sunlit sand dunes.
 */
function createDesertRibbonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  // Top edge (V=1 -> y=0) -> bright top rim, saturated core, dark-amber lower edge (V=0 -> y=64)
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(0.16, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.78, 'rgba(138, 76, 22, 0.96)');
  grad.addColorStop(0.92, 'rgba(84, 44, 12, 0.95)');
  grad.addColorStop(1.0, 'rgba(66, 32, 8, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createLightningBoltGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.14, 0.9);
  shape.lineTo(-0.52, 0.04);
  shape.lineTo(-0.04, 0.04);
  shape.lineTo(-0.28, -0.9);
  shape.lineTo(0.52, -0.04);
  shape.lineTo(0.04, -0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  geo.center();
  return geo;
}

function createCrownGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55, -0.28);
  shape.lineTo(-0.62, 0.32);
  shape.lineTo(-0.26, 0.04);
  shape.lineTo(0, 0.46);
  shape.lineTo(0.26, 0.04);
  shape.lineTo(0.62, 0.32);
  shape.lineTo(0.55, -0.28);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  geo.center();
  return geo;
}

export interface CapturePopupSpawn {
  id: number;
  text: string;
  coinsEarned?: number;
  color: string;
  screenX: number;
  screenY: number;
}

export interface DangerChevronState {
  visible: boolean;
  x: number;
  y: number;
  angleDeg: number;
}

const TRAIL_DANGER_RANGE_SQ = 15.5 * 15.5;
const DANGER_AMBER_COLOR = new THREE.Color(0xf59e0b);
const DANGER_RED_COLOR = new THREE.Color(0xef4444);

export class PaperRenderer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private isCompactMobile = false;
  private isPortraitAspect = false;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly fog: THREE.Fog;

  // Arena themeable groups, materials & cached biome textures
  private arenaGroup: THREE.Group = new THREE.Group();
  private cyberDecoGroup: THREE.Group = new THREE.Group();
  private readonly biomeAtmosphere = new BiomeAtmosphereManager();
  private arenaDynamicGeometries: THREE.BufferGeometry[] = [];
  private readonly cyberTrimMat: THREE.MeshBasicMaterial;
  private readonly cyberLowerMat: THREE.MeshBasicMaterial;
  private readonly pylonBaseMat: THREE.MeshStandardMaterial;
  private readonly cyberPylonGlowMat: THREE.MeshBasicMaterial;
  private readonly cyberDepthMat: THREE.MeshBasicMaterial;
  private readonly dropMat: THREE.MeshBasicMaterial;
  private readonly beachMat: THREE.MeshStandardMaterial;
  private readonly foamMat: THREE.MeshBasicMaterial;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly rimMat: THREE.MeshLambertMaterial;
  private readonly borderMat: THREE.MeshBasicMaterial;
  private readonly borderGlowMat: THREE.MeshBasicMaterial;
  private readonly borderLineMat: THREE.LineBasicMaterial;
  private readonly biomeTextures = new Map<BiomeId, THREE.CanvasTexture>();
  private iceSurfaceTexture: THREE.CanvasTexture | null = null;
  private desertBumpTexture: THREE.CanvasTexture | null = null;
  private activeBiomeId: BiomeId = 'grass';
  private activeParticleAccent = '#4ade80';

  // Integer ownerId DataTexture + custom anti-aliased territory ShaderMaterial (dirty-flag upload only)
  private readonly ownerData: Uint8Array;
  private readonly ownerDataTexture: THREE.DataTexture;
  private readonly ownerColors: THREE.Color[];
  private readonly territoryMat: THREE.MeshStandardMaterial;
  private readonly territorySkirtMat: THREE.MeshStandardMaterial;
  private readonly territoryShadowMat: THREE.MeshBasicMaterial;
  private readonly territoryUniforms: TerritoryUniforms;
  private territoryMesh!: THREE.Mesh;
  private readonly territorySkirtMeshes: THREE.Mesh[] = [];
  private territoryShadowMesh!: THREE.Mesh;
  private currentCountryTerritoryGeo: THREE.BufferGeometry | null = null;
  private readonly trailGradientTex: THREE.CanvasTexture;
  private readonly trailCoreTex: THREE.CanvasTexture;
  private readonly trailDesertTex: THREE.CanvasTexture;
  private readonly trailCheckerTex: THREE.CanvasTexture;
  private readonly trailFrostTex: THREE.CanvasTexture;
  private readonly trailGoldTex: THREE.CanvasTexture;
  private readonly dirtTrenchTex: THREE.CanvasTexture;
  private readonly territoryGroup = new THREE.Group();
  private readonly loopGhostGuide = new LoopGhostGuide();
  private readonly juicyParticles = new JuicyParticlePool();
  private lastGhostSessionId = -1;
  private trailDangerActive = false;
  private dangerChevronCb: ((state: DangerChevronState | null) => void) | null = null;
  private lastTerritoryVersion = -1;
  private lastAppliedLevelNumber = -1;
  private lastWorldSessionId = -1;
  private currentGridHalfExtent = 100;
  private captureBounceTimer = 0;
  private conquestSweepTimer = 0;
  private captureRippleTimer = 0;
  private cameraShakeTimer = 0;
  private cameraShakeDuration = 0.09;
  private cameraShakeAmp = 0;
  private dynamicCamZoom = 1;
  private fpsSampleFrames = 0;
  private fpsSampleAccum = 0;
  private lowFpsStreak = 0;
  private highFpsStreak = 0;
  private dynamicShadowsDisabled = false;

  // Player visuals + shared character mesh & topper geometries/materials
  private readonly playerVisuals = new Map<number, PlayerVisual>();
  private readonly activePlayerIds = new Set<number>();
  private readonly activePowerUpIds = new Set<number>();
  private readonly faceTextures = new Map<string, THREE.CanvasTexture>();
  private readonly cubeGeo: THREE.BufferGeometry;
  private readonly puckGeo: THREE.BufferGeometry;
  private readonly prismGeo: THREE.BufferGeometry;
  private readonly gemGeo: THREE.BufferGeometry;
  private readonly faceGeo: THREE.BufferGeometry;
  private readonly contactShadowGeo: THREE.BufferGeometry;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly crownGeo: THREE.BufferGeometry;
  private readonly crownMat: THREE.MeshStandardMaterial;
  private readonly haloGeo: THREE.BufferGeometry;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly sparkRingGeo: THREE.BufferGeometry;
  private readonly sparkOrbGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly shieldBubbleGeo: THREE.BufferGeometry;
  private readonly shieldBubbleMat: THREE.MeshBasicMaterial;
  private readonly auraRingGeo: THREE.BufferGeometry;
  private readonly speedAuraMat: THREE.MeshBasicMaterial;
  private readonly magnetAuraMat: THREE.MeshBasicMaterial;
  private readonly spawnGraceMat: THREE.MeshBasicMaterial;
  private readonly stunRingGeo: THREE.BufferGeometry;
  private readonly stunRingCyanMat: THREE.MeshBasicMaterial;
  private readonly stunRingGoldMat: THREE.MeshBasicMaterial;
  private readonly stunCageGeo: THREE.BufferGeometry;
  private readonly stunCageMat: THREE.MeshBasicMaterial;
  private readonly revealSeamGeo: THREE.BufferGeometry;
  private readonly revealSeamMat: THREE.MeshBasicMaterial;
  private readonly voltEarBaseGeo: THREE.BufferGeometry;
  private readonly voltEarTipGeo: THREE.BufferGeometry;
  private readonly voltCheekGeo: THREE.BufferGeometry;
  private readonly cheekArcOuterMat: THREE.MeshBasicMaterial;
  private readonly cheekArcCoreMat: THREE.MeshBasicMaterial;
  private readonly tailStreakMat: THREE.MeshBasicMaterial;
  private readonly tailStreakCoreMat: THREE.MeshBasicMaterial;
  private readonly leaderCrownMesh: THREE.Mesh;

  // Power-Up pickup shared geometries & materials
  private readonly powerUpGroup = new THREE.Group();
  private readonly powerUpMeshes = new Map<number, THREE.Group>();
  private readonly puShadowGeo: THREE.BufferGeometry;
  private readonly puGroundRingGeo: THREE.BufferGeometry;
  private readonly puOrbGeo: THREE.BufferGeometry;
  private readonly puOrbRingGeo: THREE.BufferGeometry;
  private readonly puBoltGeo: THREE.BufferGeometry;
  private readonly puShieldCoreGeo: THREE.BufferGeometry;
  private readonly puCrystalGeo: THREE.BufferGeometry;
  private readonly puMagnetGeo: THREE.BufferGeometry;
  private readonly puGroundRingMat: THREE.MeshBasicMaterial;
  private readonly puBombMat: THREE.MeshStandardMaterial;
  private readonly puBoltMat: THREE.MeshStandardMaterial;
  private readonly puShieldMat: THREE.MeshBasicMaterial;
  private readonly puFreezeMat: THREE.MeshStandardMaterial;
  private readonly puMagnetMat: THREE.MeshStandardMaterial;

  // Frost shockwaves
  private readonly shockwaveGeo: THREE.BufferGeometry;
  private readonly shockwaves: Shockwave[] = [];

  // Particle pool + pooled drifting Frost snow & Desert dust atmosphere
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private readonly breathMesh: THREE.InstancedMesh;
  private readonly breathParticles: BreathParticle[] = [];
  private readonly snowMesh: THREE.InstancedMesh;
  private readonly snowMat: THREE.MeshBasicMaterial;
  private readonly snowFlakes: SnowFlake[] = [];
  private readonly miniFollowerPool: MiniFollowerVisual[] = [];
  private confettiCooldown = 0;

  // Reusable math scratch
  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly tmpColor = new THREE.Color();
  private readonly camTarget = new THREE.Vector3(0, 0, 0);
  private readonly desiredCamPos = new THREE.Vector3(0, MENU_ORBIT_HEIGHT, MENU_ORBIT_RADIUS);
  private readonly camOffset = new THREE.Vector3(0, 26, 21);
  private readonly projVec = new THREE.Vector3();
  private hasCamPose = false;
  private menuOrbitAngle = 0;
  private wasFollowingPlayer = false;
  private playZoomTimer = 0;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];
  private readonly disposableTextures: THREE.Texture[] = [];

  private qualitySetting: GraphicsQuality = 'auto';
  private quality: EffectiveQuality = resolveEffectiveQuality('auto');
  private popupCounter = 1;
  private elapsed = 0;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#a7e8d8');
    this.fog = new THREE.Fog('#a7e8d8', 220, 560);
    this.scene.fog = this.fog;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.isPortraitAspect = w < h;
    this.isCompactMobile = w < 768 || h < 520;
    this.camera = new THREE.PerspectiveCamera(
      this.isPortraitAspect ? 52 : this.isCompactMobile ? 49 : 44,
      w / h,
      1,
      760
    );
    this.camera.position.copy(this.camOffset);
    this.camera.lookAt(0, 0, 0);

    const mobile = isMobileDevice();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    const initialDpr =
      this.quality === 'low'
        ? 1.0
        : this.quality === 'medium'
          ? Math.min(window.devicePixelRatio, 1.15)
          : Math.min(window.devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(initialDpr);
    const initialShadows = this.quality === 'high';
    this.renderer.shadowMap.enabled = initialShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    // Cinematic Warm Sun + Cool Sky Fill + Subtle Warm Ambient Bounce
    this.ambientLight = new THREE.AmbientLight(0xfef08a, 0.25);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xb9e2fe, 0x14532d, 1.2);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 2.4);
    this.dirLight.position.set(30, 50, 15);
    this.dirLight.castShadow = initialShadows;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    const d = 35;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 120;
    this.dirLight.shadow.bias = -0.0015;
    this.dirLight.shadow.normalBias = 0.02;
    this.dirLight.shadow.radius = 2.0;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
    this.scene.add(this.biomeAtmosphere.group);

    // Shared Arena Materials (reused across dynamically rebuilt country silhouettes)
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.03,
    });
    this.rimMat = new THREE.MeshLambertMaterial({ color: 0xd5dde8 });
    this.borderMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      side: THREE.DoubleSide,
    });
    this.borderGlowMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.borderLineMat = new THREE.LineBasicMaterial({ color: 0x4ade80 });

    const dropTex = createSoftShadowTexture();
    this.dropMat = new THREE.MeshBasicMaterial({
      map: dropTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.beachMat = new THREE.MeshStandardMaterial({
      color: 0xe6cfa3,
      roughness: 0.9,
      metalness: 0.02,
    });
    this.foamMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });

    const cyberDepthTex = createCyberDepthTexture();
    this.cyberDepthMat = new THREE.MeshBasicMaterial({
      map: cyberDepthTex,
      transparent: true,
      depthWrite: false,
    });
    this.cyberTrimMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    this.cyberLowerMat = new THREE.MeshBasicMaterial({
      color: 0x1d4ed8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    this.pylonBaseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.38,
      metalness: 0.45,
    });
    this.cyberPylonGlowMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.92,
    });

    this.disposableMaterials.push(
      this.floorMat,
      this.rimMat,
      this.borderMat,
      this.borderGlowMat,
      this.borderLineMat,
      this.dropMat,
      this.beachMat,
      this.foamMat,
      this.cyberDepthMat,
      this.cyberTrimMat,
      this.cyberLowerMat,
      this.pylonBaseMat,
      this.cyberPylonGlowMat
    );
    this.disposableTextures.push(dropTex, cyberDepthTex);

    this.rebuildCountryArena(getLevelConfig(1));

    // Integer ownerId DataTexture (`RedFormat`, `UnsignedByteType`, `NearestFilter`, zero mipmaps)
    this.ownerData = new Uint8Array(GRID_RES * GRID_RES);
    this.ownerDataTexture = new THREE.DataTexture(
      this.ownerData,
      GRID_RES,
      GRID_RES,
      THREE.RedFormat,
      THREE.UnsignedByteType
    );
    this.ownerDataTexture.minFilter = THREE.NearestFilter;
    this.ownerDataTexture.magFilter = THREE.NearestFilter;
    this.ownerDataTexture.generateMipmaps = false;
    this.ownerDataTexture.unpackAlignment = 1;
    this.ownerDataTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.ownerDataTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.disposableTextures.push(this.ownerDataTexture);

    this.ownerColors = Array.from(
      { length: MAX_TERRITORY_OWNERS },
      () => new THREE.Color(0x000000)
    );
    const builtTerritory = createTerritoryMaterial(
      this.ownerDataTexture,
      this.ownerColors,
      GRID_RES
    );
    this.territoryMat = builtTerritory.material;
    this.territoryUniforms = builtTerritory.uniforms;
    this.territorySkirtMat = createTerritorySkirtMaterial(
      this.ownerDataTexture,
      this.ownerColors,
      GRID_RES
    );
    this.territoryShadowMat = createTerritoryShadowMaterial(
      this.ownerDataTexture,
      GRID_RES
    );
    this.disposableMaterials.push(
      this.territoryMat,
      this.territorySkirtMat,
      this.territoryShadowMat
    );

    this.trailGradientTex = createRibbonGlowTexture();
    this.trailCoreTex = createRibbonCoreFlowTexture();
    this.trailDesertTex = createDesertRibbonTexture();
    this.trailCheckerTex = createCheckerTrailTexture();
    this.trailFrostTex = createFrostTrailTexture();
    this.trailGoldTex = createGoldGlowTrailTexture();
    this.dirtTrenchTex = createDirtTrenchTexture();
    this.disposableTextures.push(
      this.trailGradientTex,
      this.trailCoreTex,
      this.trailDesertTex,
      this.trailCheckerTex,
      this.trailFrostTex,
      this.trailGoldTex,
      this.dirtTrenchTex
    );

    // Multi-slice extruded 3D territory slab (shadow base + 5 vertical skirt slices + top cap at y = 0.20)
    const initialTerritoryGeo =
      this.currentCountryTerritoryGeo ?? new THREE.PlaneGeometry(2, 2);

    this.territoryShadowMesh = new THREE.Mesh(initialTerritoryGeo, this.territoryShadowMat);
    this.territoryShadowMesh.position.set(-0.32, 0.012, -0.16);
    this.territoryShadowMesh.renderOrder = 0;
    this.territoryGroup.add(this.territoryShadowMesh);

    const skirtHeights = [0.035, 0.076, 0.117, 0.158, 0.199];
    for (let sIdx = 0; sIdx < skirtHeights.length; sIdx++) {
      const sy = skirtHeights[sIdx];
      const skirtMesh = new THREE.Mesh(initialTerritoryGeo, this.territorySkirtMat);
      skirtMesh.position.y = sy;
      skirtMesh.castShadow = false;
      skirtMesh.receiveShadow = false;
      skirtMesh.renderOrder = 1;
      skirtMesh.visible =
        this.quality === 'high' ||
        (this.quality === 'medium' && sIdx % 2 === 0) ||
        (this.quality === 'low' && sIdx === 2);
      this.territoryGroup.add(skirtMesh);
      this.territorySkirtMeshes.push(skirtMesh);
    }

    this.territoryMesh = new THREE.Mesh(initialTerritoryGeo, this.territoryMat);
    this.territoryMesh.position.y = 0.24;
    this.territoryMesh.castShadow = false;
    this.territoryMesh.receiveShadow = true;
    this.territoryMesh.renderOrder = 2;
    this.territoryGroup.add(this.territoryMesh);
    this.scene.add(this.territoryGroup);
    this.scene.add(this.loopGhostGuide.group);
    this.juicyParticles.setQuality(this.quality);
    this.scene.add(this.juicyParticles.group);

    // Shared Character Meshes, Face, Contact Shadow & Toppers
    this.cubeGeo = new RoundedBoxGeometry(2.1, 2.1, 2.1, 6, 0.36);
    this.puckGeo = new THREE.CylinderGeometry(1.12, 1.12, 2.0, 24);
    this.prismGeo = new THREE.CylinderGeometry(1.2, 1.2, 2.0, 6);
    this.gemGeo = new THREE.OctahedronGeometry(1.28, 0);
    this.faceGeo = new THREE.PlaneGeometry(1.42, 1.42);
    this.contactShadowGeo = new THREE.PlaneGeometry(3.1, 3.1);
    const shadowTex = createSoftShadowTexture();
    this.disposableTextures.push(shadowTex);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });

    this.crownGeo = createCrownGeometry();
    this.crownMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.36,
      roughness: 0.22,
      metalness: 0.72,
    });
    this.haloGeo = new THREE.TorusGeometry(0.95, 0.12, 10, 28);
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.sparkRingGeo = new THREE.TorusGeometry(1.55, 0.08, 8, 32);
    this.sparkOrbGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
    this.shieldBubbleGeo = new THREE.SphereGeometry(1.82, 22, 18);
    this.shieldBubbleMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.auraRingGeo = new THREE.TorusGeometry(1.55, 0.1, 8, 28);
    this.speedAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
    });
    this.magnetAuraMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.85,
    });
    this.spawnGraceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.stunRingGeo = new THREE.TorusGeometry(1.68, 0.085, 8, 28);
    this.stunRingCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });
    this.stunRingGoldMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.9,
    });
    this.stunCageGeo = new THREE.SphereGeometry(1.78, 14, 10);
    this.stunCageMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
      depthWrite: false,
    });
    this.revealSeamGeo = new THREE.TorusGeometry(1.42, 0.055, 8, 28);
    this.revealSeamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });

    // Volt Spark shared geometries & shared additive lightning/streak materials
    // earBase radius 0.29 / height 0.72 matches earTip radius 0.15 / height 0.38 for a flush pointed seam
    this.voltEarBaseGeo = new THREE.ConeGeometry(0.29, 0.72, 16);
    this.voltEarTipGeo = new THREE.ConeGeometry(0.15, 0.38, 16);
    this.voltCheekGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 20);
    this.voltCheekGeo.rotateX(Math.PI / 2);

    this.cheekArcOuterMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cheekArcCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.tailStreakMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.tailStreakCoreMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Power-up reusable geometries & materials
    this.puShadowGeo = new THREE.PlaneGeometry(3.2, 3.2);
    this.puGroundRingGeo = new THREE.RingGeometry(1.05, 1.32, 32);
    this.puOrbGeo = new THREE.SphereGeometry(0.82, 20, 16);
    this.puOrbRingGeo = new THREE.TorusGeometry(1.12, 0.1, 8, 28);
    this.puBoltGeo = createLightningBoltGeometry();
    this.puShieldCoreGeo = new THREE.IcosahedronGeometry(0.88, 1);
    this.puCrystalGeo = new THREE.OctahedronGeometry(0.82, 0);
    this.puMagnetGeo = new THREE.TorusGeometry(0.78, 0.22, 12, 28);

    this.puGroundRingMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.puBombMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xdb2777,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    this.puBoltMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.4,
      roughness: 0.22,
    });
    this.puShieldMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
    });
    this.puFreezeMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    this.puMagnetMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    this.shockwaveGeo = new THREE.RingGeometry(0.84, 1.0, 56);
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.disposableMaterials.push(mat);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.5,
        maxRadius: FREEZE_PULSE_RADIUS,
        startOpacity: 0.85,
      });
    }
    this.scene.add(this.powerUpGroup);

    this.leaderCrownMesh = new THREE.Mesh(this.crownGeo, this.crownMat);
    this.leaderCrownMesh.scale.setScalar(0.95);
    this.leaderCrownMesh.castShadow = true;
    this.leaderCrownMesh.visible = false;
    this.scene.add(this.leaderCrownMesh);

    this.disposableGeometries.push(
      this.cubeGeo,
      this.puckGeo,
      this.prismGeo,
      this.gemGeo,
      this.faceGeo,
      this.contactShadowGeo,
      this.crownGeo,
      this.haloGeo,
      this.sparkRingGeo,
      this.sparkOrbGeo,
      this.shieldBubbleGeo,
      this.auraRingGeo,
      this.stunRingGeo,
      this.stunCageGeo,
      this.revealSeamGeo,
      this.voltEarBaseGeo,
      this.voltEarTipGeo,
      this.voltCheekGeo,
      this.puShadowGeo,
      this.puGroundRingGeo,
      this.puOrbGeo,
      this.puOrbRingGeo,
      this.puBoltGeo,
      this.puShieldCoreGeo,
      this.puCrystalGeo,
      this.puMagnetGeo,
      this.shockwaveGeo
    );
    this.disposableMaterials.push(
      this.contactShadowMat,
      this.crownMat,
      this.haloMat,
      this.sparkMat,
      this.shieldBubbleMat,
      this.speedAuraMat,
      this.magnetAuraMat,
      this.spawnGraceMat,
      this.stunRingCyanMat,
      this.stunRingGoldMat,
      this.stunCageMat,
      this.revealSeamMat,
      this.cheekArcOuterMat,
      this.cheekArcCoreMat,
      this.tailStreakMat,
      this.tailStreakCoreMat,
      this.puGroundRingMat,
      this.puBombMat,
      this.puBoltMat,
      this.puShieldMat,
      this.puFreezeMat,
      this.puMagnetMat
    );

    // Particle Pool
    const particleGeo = new THREE.BoxGeometry(1, 0.16, 1);
    const particleMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.disposableGeometries.push(particleGeo);
    this.disposableMaterials.push(particleMat);

    this.particleMesh = new THREE.InstancedMesh(particleGeo, particleMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        life: 0,
        maxLife: 1,
        size: 0.5,
        isConfetti: false,
        color: new THREE.Color(0xffffff),
      });
      this.particleMesh.setMatrixAt(i, this.zeroMatrix);
      this.particleMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Lightweight pooled drifting Frost snow/ice crystal & Desert golden dust particles
    const snowGeo = new THREE.OctahedronGeometry(0.15, 0);
    this.snowMat = new THREE.MeshBasicMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.disposableGeometries.push(snowGeo);
    this.disposableMaterials.push(this.snowMat);

    this.snowMesh = new THREE.InstancedMesh(snowGeo, this.snowMat, MAX_SNOW_FLAKES);
    this.snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;

    for (let i = 0; i < MAX_SNOW_FLAKES; i++) {
      this.snowFlakes.push({
        ox: (Math.random() - 0.5) * 90,
        oy: 0.4 + Math.random() * 22,
        oz: (Math.random() - 0.5) * 90,
        vy: 1.6 + Math.random() * 1.8,
        driftPhase: Math.random() * Math.PI * 2,
        scale: 0.65 + Math.random() * 0.85,
      });
      this.snowMesh.setMatrixAt(i, this.zeroMatrix);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.snowMesh);

    // Pooled cold snow-breeze breath mist & tiny snowflakes emitted by Frost Fang Yeti
    const breathGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const breathMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.disposableGeometries.push(breathGeo);
    this.disposableMaterials.push(breathMat);

    this.breathMesh = new THREE.InstancedMesh(breathGeo, breathMat, MAX_BREATH_PARTICLES);
    this.breathMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.breathMesh.frustumCulled = false;

    for (let i = 0; i < MAX_BREATH_PARTICLES; i++) {
      this.breathParticles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        swirlFreq: 6,
        swirlPhase: 0,
        swirlAmp: 1.2,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.7,
        baseScale: 1,
      });
      this.breathMesh.setMatrixAt(i, this.zeroMatrix);
      this.breathMesh.setColorAt(i, this.tmpColor.setHex(0xe0f2fe));
    }
    this.breathMesh.instanceMatrix.needsUpdate = true;
    if (this.breathMesh.instanceColor) this.breathMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.breathMesh);

    // Pre-allocated pool of mini-bot trophy followers behind player (reusing shared geometries/textures)
    const defaultFace = this.getFaceTexture('happy');
    for (let i = 0; i < MAX_FOLLOW_TROPHIES; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const tiltGroup = new THREE.Group();
      group.add(tiltGroup);

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.36,
        metalness: 0.08,
      });
      const bodyMesh = new THREE.Mesh(this.cubeGeo, bodyMat);
      bodyMesh.castShadow = true;
      tiltGroup.add(bodyMesh);

      const faceMat = new THREE.MeshBasicMaterial({
        map: defaultFace,
        transparent: true,
      });
      const faceMesh = new THREE.Mesh(this.faceGeo, faceMat);
      faceMesh.position.set(0, 0.08, -1.06);
      faceMesh.rotation.y = Math.PI;
      tiltGroup.add(faceMesh);

      const shadowMesh = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(0, -1.02, 0);
      group.add(shadowMesh);

      this.scene.add(group);
      this.disposableMaterials.push(bodyMat, faceMat);
      this.miniFollowerPool.push({
        group,
        tiltGroup,
        bodyMesh,
        bodyMat,
        faceMesh,
        faceMat,
        assignedId: -1,
        lastMeshKind: 'cube',
        lastFaceStyle: 'happy',
        lastColor: '',
        visualX: 0,
        visualZ: 0,
        visualAngle: 0,
        hasPose: false,
      });
    }
  }

  private rebuildCountryArena(level: LevelConfig): void {
    this.scene.remove(this.arenaGroup);
    for (const g of this.arenaDynamicGeometries) {
      g.dispose();
    }
    this.arenaDynamicGeometries = [];

    const built = buildCountryArenaMeshes({
      polygon: level.arenaPolygon,
      floorMat: this.floorMat,
      rimMat: this.rimMat,
      borderMat: this.borderMat,
      borderGlowMat: this.borderGlowMat,
      borderLineMat: this.borderLineMat,
      dropMat: this.dropMat,
      beachMat: this.beachMat,
      foamMat: this.foamMat,
      cyberTrimMat: this.cyberTrimMat,
      cyberLowerMat: this.cyberLowerMat,
      pylonBaseMat: this.pylonBaseMat,
      cyberPylonGlowMat: this.cyberPylonGlowMat,
      cyberDepthMat: this.cyberDepthMat,
    });

    this.arenaGroup = built.arenaGroup;
    this.cyberDecoGroup = built.cyberDecoGroup;
    this.arenaDynamicGeometries = built.disposableGeometries;
    this.currentCountryTerritoryGeo = built.territoryGeo;
    if (this.territoryMesh) {
      this.territoryMesh.geometry = built.territoryGeo;
    }
    if (this.territoryShadowMesh) {
      this.territoryShadowMesh.geometry = built.territoryGeo;
    }
    for (const skirtMesh of this.territorySkirtMeshes) {
      skirtMesh.geometry = built.territoryGeo;
    }
    this.cyberDecoGroup.visible = level.biomeId === 'cyber';
    this.scene.add(this.arenaGroup);
  }

  private getBiomeTexture(biomeId: BiomeId): THREE.CanvasTexture {
    let tex = this.biomeTextures.get(biomeId);
    if (!tex) {
      const canvas = document.createElement('canvas');
      paintBiomeFloorCanvas(canvas, biomeId);
      tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.biomeTextures.set(biomeId, tex);
      this.disposableTextures.push(tex);
    }
    return tex;
  }

  private getIceSurfaceTexture(): THREE.CanvasTexture {
    if (!this.iceSurfaceTexture) {
      const canvas = document.createElement('canvas');
      paintIceFloorSurfaceMap(canvas);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.iceSurfaceTexture = tex;
      this.disposableTextures.push(tex);
    }
    return this.iceSurfaceTexture;
  }

  private getDesertBumpTexture(): THREE.CanvasTexture {
    if (!this.desertBumpTexture) {
      const canvas = document.createElement('canvas');
      paintDesertFloorBumpMap(canvas);
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.desertBumpTexture = tex;
      this.disposableTextures.push(tex);
    }
    return this.desertBumpTexture;
  }

  private clearShockwaves(): void {
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
  }

  private applyLevelTheme(level: LevelConfig): void {
    const t = level.theme;
    const isFrost = level.biomeId === 'ice';
    const isDesert = level.biomeId === 'desert';
    const isCyber = level.biomeId === 'cyber';
    this.activeBiomeId = level.biomeId;

    this.rebuildCountryArena(level);
    this.biomeAtmosphere.rebuild(level.biomeId, level.arenaPolygon, this.quality);
    this.clearShockwaves();
    this.captureRippleTimer = 0;
    this.captureBounceTimer = 0;
    this.conquestSweepTimer = 0;
    this.territoryUniforms.uSweepProgress.value = 0.0;
    this.territoryUniforms.uSweepOwnerId.value = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
      this.particleMesh.setMatrixAt(i, this.zeroMatrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    const tex = this.getBiomeTexture(level.biomeId);
    const tileRepeat = Math.max(
      9,
      Math.round((level.arenaPolygon.gridHalfExtent / 220) * 34)
    );
    tex.repeat.set(tileRepeat, tileRepeat);

    this.floorMat.map = tex;
    this.floorMat.color.setHex(0xffffff);

    if (isFrost) {
      const surfaceTex = this.getIceSurfaceTexture();
      surfaceTex.repeat.set(tileRepeat, tileRepeat);
      this.floorMat.bumpMap = surfaceTex;
      this.floorMat.bumpScale = 0.14;
      this.floorMat.roughnessMap = surfaceTex;
      this.floorMat.roughness = 0.56;
      this.floorMat.metalness = 0.08;

      this.hemiLight.color.setHex(0xb9e2fe);
      this.hemiLight.groundColor.setHex(0x0c4a6e);
      this.hemiLight.intensity = 1.2;
      this.ambientLight.intensity = 0.25;
      this.dirLight.intensity = 2.35;
      this.borderGlowMat.opacity = 0.56;

      this.snowMat.color.setHex(0xf0f9ff);
      this.snowMat.opacity = 0.8;
    } else if (isDesert) {
      const desertBump = this.getDesertBumpTexture();
      desertBump.repeat.set(tileRepeat, tileRepeat);
      this.floorMat.bumpMap = desertBump;
      this.floorMat.bumpScale = 0.28;
      this.floorMat.roughnessMap = null;
      this.floorMat.roughness = 0.84;
      this.floorMat.metalness = 0.04;

      // Warm golden-hour key paired with cool sky / terracotta bounce fill
      this.hemiLight.color.setHex(0xb9e2fe);
      this.hemiLight.groundColor.setHex(0x7c2d12);
      this.hemiLight.intensity = 1.15;
      this.ambientLight.intensity = 0.25;
      this.dirLight.intensity = 2.4;
      this.borderGlowMat.opacity = 0.52;

      this.snowMat.color.setHex(0xfde68a);
      this.snowMat.opacity = 0.62;
    } else if (isCyber) {
      this.floorMat.bumpMap = null;
      this.floorMat.roughnessMap = null;
      this.floorMat.roughness = 0.68;
      this.floorMat.metalness = 0.22;

      this.hemiLight.color.setHex(0xb9e2fe);
      this.hemiLight.groundColor.setHex(0x091224);
      this.hemiLight.intensity = 1.05;
      this.ambientLight.intensity = 0.26;
      this.dirLight.intensity = 2.2;
      this.borderGlowMat.opacity = 0.68;

      this.snowMat.color.setHex(0x22d3ee);
      this.snowMat.opacity = 0.62;
    } else {
      const useDetailMaps = this.quality === 'high';
      this.floorMat.bumpMap = useDetailMaps ? tex : null;
      this.floorMat.bumpScale = useDetailMaps ? 0.32 : 0;
      this.floorMat.roughnessMap = useDetailMaps ? tex : null;
      this.floorMat.roughness = 0.94;
      this.floorMat.metalness = 0.02;

      this.hemiLight.color.setHex(0xb9e2fe);
      this.hemiLight.groundColor.setHex(t.isDark ? 0x0f172a : 0x14532d);
      this.hemiLight.intensity = t.isDark ? 1.0 : 1.2;
      this.ambientLight.intensity = 0.25;
      this.dirLight.intensity = t.isDark ? 2.15 : 2.4;
      this.borderGlowMat.opacity = 0.34;
    }
    this.floorMat.needsUpdate = true;

    this.snowMesh.visible = (isFrost || isDesert || isCyber) && this.quality === 'high';
    this.scene.background = this.tmpColor.set(t.backgroundColor).clone();
    this.fog.color.set(t.fogColor);
    this.rimMat.color.set(t.cliffColor);
    this.borderMat.color.set(t.borderColor);
    this.borderGlowMat.color.set(t.borderColor);
    this.borderLineMat.color.set(t.borderColor);
    this.dirLight.color.set(t.directionalLightTint);
    this.ambientLight.color.set(t.ambientLightTint);
    this.activeParticleAccent = t.particleAccent;
    this.currentGridHalfExtent = level.arenaPolygon.gridHalfExtent;

    this.territoryGroup.scale.set(1, 1, 1);
    this.clearShockwaves();
  }

  private getTargetPixelRatio(): number {
    if (this.quality === 'low') return 1.0;
    if (this.quality === 'medium') return Math.min(window.devicePixelRatio, 1.15);
    return Math.min(window.devicePixelRatio, 1.5);
  }

  setQuality(qualitySetting: GraphicsQuality): void {
    if (this.disposed) return;
    const prevQuality = this.quality;
    this.qualitySetting = qualitySetting;
    this.quality = resolveEffectiveQuality(qualitySetting);
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    const enableShadows = this.quality === 'high' && !this.dynamicShadowsDisabled;
    this.renderer.shadowMap.enabled = enableShadows;
    this.dirLight.castShadow = enableShadows;
    this.snowMesh.visible =
      (this.activeBiomeId === 'ice' ||
        this.activeBiomeId === 'desert' ||
        this.activeBiomeId === 'cyber') &&
      this.quality === 'high';
    for (let sIdx = 0; sIdx < this.territorySkirtMeshes.length; sIdx++) {
      this.territorySkirtMeshes[sIdx].visible =
        this.quality === 'high' ||
        (this.quality === 'medium' && sIdx % 2 === 0) ||
        (this.quality === 'low' && sIdx === 2);
    }
    this.juicyParticles.setQuality(this.quality);
    if (prevQuality !== this.quality && this.lastAppliedLevelNumber > 0) {
      const lvl = getLevelConfig(this.lastAppliedLevelNumber);
      this.biomeAtmosphere.rebuild(this.activeBiomeId, lvl.arenaPolygon, this.quality);
      this.applyLevelTheme(lvl);
    } else {
      this.biomeAtmosphere.setQuality(this.quality);
    }
  }

  setDangerChevronCallback(cb: ((state: DangerChevronState | null) => void) | null): void {
    this.dangerChevronCb = cb;
  }

  resize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.isPortraitAspect = w < h;
    this.isCompactMobile = w < 768 || h < 520;
    this.quality = resolveEffectiveQuality(this.qualitySetting);
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.camera.fov = this.isPortraitAspect ? 52 : this.isCompactMobile ? 49 : 44;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private triggerCameraShake(amplitude: number, duration = 0.2): void {
    if (amplitude >= this.cameraShakeAmp || this.cameraShakeTimer <= 0) {
      this.cameraShakeAmp = amplitude;
      this.cameraShakeDuration = duration;
      this.cameraShakeTimer = duration;
    }
  }

  handleEvents(
    events: PaperEvent[],
    playerId: number | null,
    onCapturePopup?: (popup: CapturePopupSpawn) => void
  ): void {
    const qualityMult = this.quality === 'high' ? 1 : 0.45;
    for (const ev of events) {
      if (ev.type === 'kill') {
        const primaryCount = Math.round(28 * qualityMult);
        const biomeCount = Math.round(10 * qualityMult);
        this.spawnBurst(ev.x, 1.1, ev.z, ev.color, primaryCount, 15.5, false);
        if (biomeCount > 0) {
          this.spawnBurst(ev.x, 1.0, ev.z, this.activeParticleAccent, biomeCount, 13.0, true);
        }
        if (ev.killerId === playerId) {
          this.triggerCameraShake(0.34, 0.09);
        } else if (ev.victimId === playerId) {
          this.triggerCameraShake(0.42, 0.095);
        }
      } else if (ev.type === 'capture') {
        const sparkCount = Math.round(
          Math.min(18, 4 + Math.floor(ev.percentGained * 2)) * qualityMult
        );
        if (sparkCount > 0) {
          this.spawnBurst(ev.x, 0.5, ev.z, ev.color, Math.ceil(sparkCount * 0.65), 6.5, true);
          this.spawnBurst(
            ev.x,
            0.6,
            ev.z,
            this.activeParticleAccent,
            Math.max(1, Math.floor(sparkCount * 0.35)),
            7.2,
            true
          );

          // Pooled perimeter confetti/sparks around the captured loop area
          const ringPoints = Math.min(8, Math.max(4, Math.round(4 + ev.percentGained)));
          const ringRadius = Math.min(9.5, 3.2 + ev.percentGained * 1.1);
          const perPtSparks = this.quality === 'high' ? 2 : 1;
          for (let ri = 0; ri < ringPoints; ri++) {
            const ang = (ri / ringPoints) * Math.PI * 2 + this.elapsed;
            const px = ev.x + Math.cos(ang) * ringRadius;
            const pz = ev.z + Math.sin(ang) * ringRadius;
            this.spawnBurst(px, 0.45, pz, ev.color, perPtSparks, 5.2, true);
          }
        }

        const captureVis = this.playerVisuals.get(ev.entityId);
        if (captureVis) {
          captureVis.cheekSurgeTimer = 0.85;
          captureVis.captureSquashTimer = 0.24;
          this.hardResetTrail(captureVis);
        }

        if (ev.entityId === playerId) {
          if (!hasSeenLoopGuide()) {
            markLoopGuideSeen();
            this.loopGhostGuide.triggerFadeOut();
          }
          if (ev.percentGained >= 3) {
            this.triggerCameraShake(0.14, 0.065);
          }
          this.captureBounceTimer = 0.26;
          this.captureRippleTimer = 0.25;
          const span = Math.max(1, this.currentGridHalfExtent * 2);
          const u = Math.max(0, Math.min(1, (ev.x + this.currentGridHalfExtent) / span));
          const v = Math.max(0, Math.min(1, (ev.z + this.currentGridHalfExtent) / span));
          this.territoryUniforms.uRippleCenter.value.set(u, v);
          this.territoryUniforms.uRippleOwnerId.value = ev.entityId;
          this.territoryUniforms.uRippleProgress.value = 0.01;

          if (ev.percentGained >= 1.5) {
            this.triggerCameraShake(Math.min(0.42, 0.18 + ev.percentGained * 0.035), 0.18);
          }

          if (onCapturePopup && ev.percentGained >= 0.1) {
            const screen = this.worldToScreen(ev.x, 2.2, ev.z);
            if (screen) {
              onCapturePopup({
                id: this.popupCounter++,
                text: `+${ev.percentGained.toFixed(1)}%`,
                coinsEarned: ev.coinsEarned,
                color: ev.color,
                screenX: screen.x,
                screenY: screen.y,
              });
            }
          }
        }
      } else if (ev.type === 'powerup') {
        const puVis = this.playerVisuals.get(ev.entityId);
        if (puVis) puVis.cheekSurgeTimer = 0.85;
        const burstCount = Math.round(
          (ev.powerType === 'color_bomb' ? 32 : 18) * qualityMult
        );
        if (burstCount > 0) {
          this.spawnBurst(ev.x, 1.1, ev.z, ev.color, burstCount, 12.5, true);
        }
        if (ev.powerType === 'freeze') {
          this.spawnShockwave(ev.x, ev.z, FREEZE_PULSE_RADIUS, 0x38bdf8, 0.55, 0.22, 0.85);
        }
      } else if (ev.type === 'glacial_veil') {
        this.spawnShockwave(ev.x, ev.z, 5.4, 0xbae6fd, 0.44, 0.25, 0.88);
        this.spawnShockwave(ev.x, ev.z, 3.8, 0xe0f2fe, 0.34, 0.3, 0.92);
        const burst = Math.round(24 * qualityMult);
        if (burst > 0) {
          this.spawnBurst(ev.x, 1.0, ev.z, '#e0f2fe', Math.ceil(burst * 0.55), 11.5, true);
          this.spawnBurst(ev.x, 0.9, ev.z, '#7dd3fc', Math.floor(burst * 0.45), 10.0, true);
        }
      } else if (ev.type === 'sandstorm') {
        this.spawnShockwave(ev.x, ev.z, ev.radius, 0xf59e0b, 0.56, 0.24, 0.92);
        this.spawnShockwave(ev.x, ev.z, ev.radius * 0.68, 0xfef3c7, 0.42, 0.28, 0.94);
        const burst = Math.round(30 * qualityMult);
        if (burst > 0) {
          this.spawnBurst(ev.x, 1.0, ev.z, '#fde68a', Math.ceil(burst * 0.55), 14.0, true);
          this.spawnBurst(ev.x, 0.85, ev.z, '#f59e0b', Math.floor(burst * 0.45), 12.5, true);
        }
      } else if (ev.type === 'thunder_shock') {
        const shockVis = this.playerVisuals.get(ev.entityId);
        if (shockVis) shockVis.cheekSurgeTimer = 1.25;
        this.spawnShockwave(ev.x, ev.z, ev.radius, 0x38bdf8, 0.46, 0.24, 0.92);
        this.spawnShockwave(ev.x, ev.z, ev.radius * 0.92, 0xfde047, 0.38, 0.28, 0.94);
        const burst = Math.round(28 * qualityMult);
        if (burst > 0) {
          this.spawnBurst(ev.x, 0.9, ev.z, '#38bdf8', Math.ceil(burst * 0.5), 14.5, true);
          this.spawnBurst(ev.x, 1.0, ev.z, '#FFD60A', Math.floor(burst * 0.5), 13.0, true);
        }
      } else if (ev.type === 'level_clear') {
        const focus = this.camTarget;
        this.spawnBurst(focus.x, 2.0, focus.z, '#fbbf24', 36, 14, true);
        this.spawnBurst(focus.x, 2.4, focus.z, this.activeParticleAccent, 24, 12, true);
        this.spawnShockwave(focus.x, focus.z, FREEZE_PULSE_RADIUS, 0x38bdf8, 0.55, 0.22, 0.85);

        const span = Math.max(1, this.currentGridHalfExtent * 2);
        const u = Math.max(0, Math.min(1, (ev.sweepOriginX + this.currentGridHalfExtent) / span));
        const v = Math.max(0, Math.min(1, (ev.sweepOriginZ + this.currentGridHalfExtent) / span));
        this.territoryUniforms.uSweepCenter.value.set(u, v);
        this.territoryUniforms.uSweepOwnerId.value = ev.playerId;
        this.territoryUniforms.uSweepProgress.value = 0.001;
        this.conquestSweepTimer = 0.5;
      }
    }
  }

  private spawnShockwave(
    wx: number,
    wz: number,
    maxRadius: number,
    hexColor: number,
    duration: number,
    yOffset = 0.22,
    startOpacity = 0.85
  ): void {
    let slot = this.shockwaves.find((s) => !s.active);
    if (!slot) {
      slot = this.shockwaves[0];
      for (let i = 1; i < this.shockwaves.length; i++) {
        if (this.shockwaves[i].age > slot.age) slot = this.shockwaves[i];
      }
    }
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = duration;
    slot.maxRadius = maxRadius;
    slot.startOpacity = startOpacity;
    slot.mat.color.setHex(hexColor);
    slot.mat.opacity = startOpacity;
    slot.mesh.position.set(wx, yOffset, wz);
    slot.mesh.scale.setScalar(1);
    slot.mesh.visible = true;
  }

  private worldToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    this.projVec.set(wx, wy, wz);
    this.projVec.project(this.camera);
    if (this.projVec.z > 1) return null;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (this.projVec.x * 0.5 + 0.5) * w,
      y: (-this.projVec.y * 0.5 + 0.5) * h,
    };
  }

  private spawnBurst(
    wx: number,
    wy: number,
    wz: number,
    hexColor: string,
    count: number,
    speed: number,
    isConfetti: boolean
  ): void {
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.25 + Math.random() * 0.85) * speed;
      p.active = true;
      p.isConfetti = isConfetti;
      p.x = wx + (Math.random() - 0.5) * (isConfetti ? 1.4 : 0.8);
      p.y = wy + Math.random() * 0.5;
      p.z = wz + (Math.random() - 0.5) * (isConfetti ? 1.4 : 0.8);
      p.vx = Math.cos(angle) * spd;
      p.vy = isConfetti ? 7.5 + Math.random() * 6 : 6 + Math.random() * speed * 0.7;
      p.vz = Math.sin(angle) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.maxLife = isConfetti ? 0.5 + Math.random() * 0.25 : 0.55 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.size = isConfetti ? 0.32 + Math.random() * 0.16 : 0.48 + Math.random() * 0.34;
      p.color.set(hexColor);
      this.particleMesh.setColorAt(i, p.color);
      spawned++;
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnElectricSpark(
    wx: number,
    wy: number,
    wz: number,
    vx: number,
    vy: number,
    vz: number,
    hexColor: string,
    size: number
  ): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.active = true;
      p.isConfetti = false;
      p.x = wx;
      p.y = wy;
      p.z = wz;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.maxLife = 0.2 + Math.random() * 0.14;
      p.life = p.maxLife;
      p.size = size;
      p.color.set(hexColor);
      this.particleMesh.setColorAt(i, p.color);
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
      break;
    }
  }

  render(engine: PaperEngine, accumulator: number, dt: number, leaderId: number): void {
    if (this.disposed) return;
    this.elapsed += dt;

    // Rolling-FPS dynamic quality check: step down real-time shadows if FPS drops consistently
    if (dt > 0 && dt < 0.1) {
      this.fpsSampleFrames++;
      this.fpsSampleAccum += dt;
      if (this.fpsSampleAccum >= 1.0) {
        const avgFps = this.fpsSampleFrames / this.fpsSampleAccum;
        this.fpsSampleFrames = 0;
        this.fpsSampleAccum = 0;
        if (avgFps < 45) {
          this.lowFpsStreak++;
          this.highFpsStreak = 0;
          if (this.lowFpsStreak >= 3 && !this.dynamicShadowsDisabled) {
            this.dynamicShadowsDisabled = true;
            this.renderer.shadowMap.enabled = false;
            this.dirLight.castShadow = false;
          }
        } else if (avgFps >= 55 && this.dynamicShadowsDisabled && this.quality === 'high') {
          this.highFpsStreak++;
          this.lowFpsStreak = 0;
          if (this.highFpsStreak >= 3) {
            this.dynamicShadowsDisabled = false;
            this.renderer.shadowMap.enabled = true;
            this.dirLight.castShadow = true;
          }
        } else {
          this.lowFpsStreak = 0;
          this.highFpsStreak = 0;
        }
      }
    }
    // Animate subtle longitudinal energy flow along active trails & Cyber Grid perimeter pulse
    this.trailGradientTex.offset.x = (this.trailGradientTex.offset.x - dt * 1.15) % 1;
    this.trailCoreTex.offset.x = (this.trailCoreTex.offset.x - dt * 1.85) % 1;
    this.trailCheckerTex.offset.x = (this.trailCheckerTex.offset.x - dt * 1.45) % 1;
    this.trailFrostTex.offset.x = (this.trailFrostTex.offset.x - dt * 1.2) % 1;
    this.trailGoldTex.offset.x = (this.trailGoldTex.offset.x - dt * 1.35) % 1;
    if (this.activeBiomeId === 'grass') {
      this.foamMat.opacity = 0.46 + 0.2 * Math.sin(this.elapsed * 2.2);
    }
    if (this.activeBiomeId === 'cyber') {
      const cyberWave = Math.sin(this.elapsed * 2.4);
      this.borderGlowMat.opacity = 0.56 + 0.16 * cyberWave;
      this.cyberTrimMat.opacity = 0.8 + 0.18 * cyberWave;
      this.cyberPylonGlowMat.opacity = 0.78 + 0.2 * Math.sin(this.elapsed * 3.1);
    }

    if (this.lastAppliedLevelNumber !== engine.currentLevel.levelNumber) {
      this.lastAppliedLevelNumber = engine.currentLevel.levelNumber;
      this.applyLevelTheme(engine.currentLevel);
    }

    if (this.lastWorldSessionId !== engine.worldSessionId) {
      this.lastWorldSessionId = engine.worldSessionId;
      for (const vis of this.playerVisuals.values()) {
        vis.hasVisualPose = false;
        vis.tailStreakCount = 0;
      }
    }

    // Level 1 zero-text interactive ghost loop guide (shown once on player's very first match)
    const activePlayer = engine.getPlayer();
    if (
      engine.phase === 'playing' &&
      engine.currentLevel.levelNumber === 1 &&
      !hasSeenLoopGuide() &&
      activePlayer &&
      activePlayer.alive
    ) {
      if (this.lastGhostSessionId !== engine.worldSessionId) {
        this.lastGhostSessionId = engine.worldSessionId;
        this.loopGhostGuide.showForSpawn(
          activePlayer.x,
          activePlayer.z,
          engine.currentLevel.arenaPolygon
        );
      }
    } else if (engine.phase !== 'playing' && this.loopGhostGuide.isActive()) {
      this.loopGhostGuide.hide();
    }
    this.loopGhostGuide.update(dt, this.elapsed);

    // Trail-danger telegraph: detect if an enemy bot is within cutting range of player's exposed trail
    let threatBot: PaperPlayer | null = null;
    if (
      engine.phase === 'playing' &&
      activePlayer &&
      activePlayer.alive &&
      activePlayer.trailPoints.length >= 2
    ) {
      let bestDistSq = TRAIL_DANGER_RANGE_SQ;
      const pts = activePlayer.trailPoints;
      const step = pts.length > 40 ? 2 : 1;
      for (const bot of engine.players) {
        if (!bot.isBot || !bot.alive || bot.stunTimer > 0) continue;
        for (let i = 0; i < pts.length; i += step) {
          const dx = bot.x - pts[i].x;
          const dz = bot.z - pts[i].z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            threatBot = bot;
          }
        }
        const lastPt = pts[pts.length - 1];
        const ldx = bot.x - lastPt.x;
        const ldz = bot.z - lastPt.z;
        const ldSq = ldx * ldx + ldz * ldz;
        if (ldSq < bestDistSq) {
          bestDistSq = ldSq;
          threatBot = bot;
        }
      }
    }
    this.trailDangerActive = threatBot !== null;

    if (threatBot && this.dangerChevronCb) {
      this.projVec.set(threatBot.x, 1.0, threatBot.z);
      this.projVec.project(this.camera);
      const behind = this.projVec.z > 1;
      let ndcX = behind ? -this.projVec.x : this.projVec.x;
      let ndcY = behind ? -this.projVec.y : this.projVec.y;
      if (behind || Math.abs(ndcX) > 0.78 || Math.abs(ndcY) > 0.78) {
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        const margin = 28;
        const halfW = Math.max(40, w * 0.5 - margin);
        const halfH = Math.max(40, h * 0.5 - margin);
        const dx = ndcX * (w * 0.5);
        const dy = -ndcY * (h * 0.5);
        const scale = Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH, 1e-4);
        const clampedX = w * 0.5 + dx / scale;
        const clampedY = h * 0.5 + dy / scale;
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        this.dangerChevronCb({
          visible: true,
          x: clampedX,
          y: clampedY,
          angleDeg,
        });
      } else {
        this.dangerChevronCb(null);
      }
    } else {
      this.dangerChevronCb?.(null);
    }

    if (this.lastTerritoryVersion !== engine.territoryVersion) {
      this.lastTerritoryVersion = engine.territoryVersion;
      this.uploadTerritoryTexture(engine);
    }

    if (this.captureRippleTimer > 0) {
      this.captureRippleTimer = Math.max(0, this.captureRippleTimer - dt);
      this.territoryUniforms.uRippleProgress.value =
        1.0 - this.captureRippleTimer / 0.25;
    } else {
      this.territoryUniforms.uRippleProgress.value = 1.0;
    }

    if (this.captureBounceTimer > 0) {
      this.captureBounceTimer = Math.max(0, this.captureBounceTimer - dt);
      const t = 1 - this.captureBounceTimer / 0.26;
      const bounce = 1 + Math.sin(t * Math.PI) * 0.55;
      this.territoryGroup.scale.set(1, bounce, 1);
    } else {
      this.territoryGroup.scale.set(1, 1, 1);
    }

    if (engine.phase !== 'level_clear') {
      if (this.conquestSweepTimer > 0 || this.territoryUniforms.uSweepProgress.value > 0) {
        this.conquestSweepTimer = 0;
        this.territoryUniforms.uSweepProgress.value = 0.0;
        this.territoryUniforms.uSweepOwnerId.value = 0;
      }
    } else if (this.conquestSweepTimer > 0) {
      this.conquestSweepTimer = Math.max(0, this.conquestSweepTimer - dt);
      this.territoryUniforms.uSweepProgress.value =
        1.0 - this.conquestSweepTimer / 0.5;
    }

    this.confettiCooldown -= dt;
    if (this.confettiCooldown <= 0) {
      this.confettiCooldown = this.quality === 'high' ? 0.065 : 0.16;
      for (const p of engine.players) {
        if (p.alive && p.inEnemyTerritory) {
          this.spawnBurst(
            p.x,
            0.7,
            p.z,
            p.enemyTerritoryColor,
            this.quality === 'high' ? 2 : 1,
            4.5,
            true
          );
        }
      }
    }

    this.syncPlayers(engine, accumulator, dt, leaderId);
    this.syncMiniFollowers(engine, dt);
    this.syncPowerUps(engine);
    this.updateShockwaves(dt);
    if (this.activeBiomeId === 'grass' && this.quality === 'high' && Math.random() < dt * 8) {
      const verts = engine.currentLevel.arenaPolygon.vertices;
      if (verts.length > 0) {
        const v = verts[Math.floor(Math.random() * verts.length)];
        this.juicyParticles.spawnBorderGlint(v.x * 1.03, -1.92, v.z * 1.03);
      }
    }

    this.updateParticles(dt);
    this.juicyParticles.update(dt);
    this.updateBreathParticles(dt);
    this.updateCamera(engine, dt);
    this.updateSnow(dt);
    this.biomeAtmosphere.update(dt, this.elapsed);

    this.renderer.render(this.scene, this.camera);
  }

  private uploadTerritoryTexture(engine: PaperEngine): void {
    for (let i = 0; i < MAX_TERRITORY_OWNERS; i++) {
      this.ownerColors[i].setRGB(0, 0, 0);
    }
    for (const p of engine.players) {
      if (p.id <= 0 || p.id >= MAX_TERRITORY_OWNERS) continue;
      this.ownerColors[p.id].set(p.skin.base);
    }

    // Upload raw integer ownerId bytes directly (RedFormat, NearestFilter, zero mipmaps)
    this.ownerData.set(engine.ownerGrid);
    this.ownerDataTexture.needsUpdate = true;
  }

  private getFaceTexture(style: FaceStyle): THREE.CanvasTexture {
    let tex = this.faceTextures.get(style);
    if (!tex) {
      tex = createFaceTexture(style);
      this.faceTextures.set(style, tex);
      this.disposableTextures.push(tex);
    }
    return tex;
  }

  private getMeshGeometry(kind: CharacterMeshKind): THREE.BufferGeometry {
    if (kind === 'puck') return this.puckGeo;
    if (kind === 'prism') return this.prismGeo;
    if (kind === 'gem') return this.gemGeo;
    return this.cubeGeo;
  }

  private getFaceOffsetZ(kind: CharacterMeshKind): number {
    if (kind === 'puck') return -1.14;
    if (kind === 'prism') return -1.06;
    if (kind === 'gem') return -0.92;
    return -1.06;
  }

  private ensureYetiRig(vis: PlayerVisual): YetiRig {
    if (!vis.yetiRig) {
      vis.yetiRig = createYetiRig({
        facing: 'negZ',
        castShadow: true,
        includeVeilBubble: true,
      });
      vis.tiltGroup.add(vis.yetiRig.rootGroup);
    }
    return vis.yetiRig;
  }

  private ensureCamelRig(vis: PlayerVisual): CamelRig {
    if (!vis.camelRig) {
      vis.camelRig = createCamelRig({
        facing: 'negZ',
        castShadow: true,
        includeSandAura: true,
      });
      vis.tiltGroup.add(vis.camelRig.rootGroup);
    }
    return vis.camelRig;
  }

  private syncPlayers(
    engine: PaperEngine,
    accumulator: number,
    dt: number,
    leaderId: number
  ): void {
    const activeIds = this.activePlayerIds;
    activeIds.clear();
    let crownPlaced = false;
    const posAlpha = 1 - Math.exp(-34 * dt);
    const rotAlpha = 1 - Math.exp(-26 * dt);
    const rollAlpha = 1 - Math.exp(-16 * dt);
    const leanAlpha = 1 - Math.exp(-14 * dt);

    for (const p of engine.players) {
      if (!p.alive) continue;
      activeIds.add(p.id);

      let vis = this.playerVisuals.get(p.id);
      if (!vis) {
        vis = this.createPlayerVisual(p);
        this.playerVisuals.set(p.id, vis);
        this.scene.add(vis.group);
        this.scene.add(vis.ribbonMesh);
        this.scene.add(vis.ribbonCoreMesh);
        this.scene.add(vis.trenchMesh);
        this.scene.add(vis.tailStreakMesh);
        this.scene.add(vis.tailStreakCoreMesh);
      }

      const frozen = p.frozenTimer > 0;
      const stunned = p.stunTimer > 0;
      const sandSlowed = p.sandSlowTimer > 0;
      const isVoltMesh = p.meshKind === 'volt';
      const isYetiMesh = p.meshKind === 'yeti';
      const isCamelMesh = p.meshKind === 'camel';
      const yetiRig = isYetiMesh ? this.ensureYetiRig(vis) : vis.yetiRig;
      if (yetiRig) {
        yetiRig.rootGroup.visible = isYetiMesh;
      }
      const camelRig = isCamelMesh ? this.ensureCamelRig(vis) : vis.camelRig;
      if (camelRig) {
        camelRig.rootGroup.visible = isCamelMesh;
      }
      if (
        vis.lastSkinId !== p.skin.id ||
        vis.lastName !== p.name ||
        vis.lastFrozen !== frozen ||
        vis.lastStunned !== stunned ||
        vis.lastMeshKind !== p.meshKind
      ) {
        if (frozen) {
          vis.bodyMat.color.set('#7dd3fc');
          vis.bodyMat.emissive.set('#0284c7');
          vis.bodyMat.emissiveIntensity = 0.25;
        } else if (stunned) {
          vis.bodyMat.color.set(p.skin.base);
          vis.bodyMat.emissive.setHex(0x38bdf8);
          vis.bodyMat.emissiveIntensity = 0.34;
        } else if (sandSlowed) {
          vis.bodyMat.color.set(p.skin.base);
          vis.bodyMat.emissive.setHex(0xf59e0b);
          vis.bodyMat.emissiveIntensity = 0.28;
        } else {
          vis.bodyMat.color.set(p.skin.base);
          vis.bodyMat.emissive.setHex(0x000000);
          vis.bodyMat.emissiveIntensity = 0;
        }
        vis.bodyMat.roughness = isVoltMesh
          ? Math.min(p.skin.roughness, 0.25)
          : Math.min(p.skin.roughness, 0.35);
        vis.bodyMat.metalness = isVoltMesh ? 0.06 : Math.max(0.05, p.skin.metalness);
        if (yetiRig) {
          yetiRig.furMat.color.setHex(frozen ? 0xbae6fd : 0xf8fafc);
          yetiRig.furMat.emissive.setHex(frozen ? 0x0284c7 : stunned ? 0x38bdf8 : 0x000000);
          yetiRig.furMat.emissiveIntensity = frozen ? 0.26 : stunned ? 0.34 : 0;
          yetiRig.underFurMat.color.setHex(frozen ? 0x7dd3fc : 0xbae6fd);
        }
        if (camelRig) {
          camelRig.tanFurMat.emissive.setHex(
            frozen ? 0x0284c7 : stunned ? 0x38bdf8 : sandSlowed ? 0xf59e0b : 0x000000
          );
          camelRig.tanFurMat.emissiveIntensity = frozen || stunned || sandSlowed ? 0.26 : 0;
        }
        vis.ribbonMat.color.set(p.skin.trail);
        vis.ribbonCoreMat.color
          .set(p.skin.trail)
          .lerp(this.tmpColor.setHex(0xffffff), p.isBot ? 0.42 : 0.72);

        if (vis.lastSkinId !== p.skin.id || vis.lastName !== p.name) {
          vis.faceMat.map = this.getFaceTexture(p.skin.faceStyle);
          vis.faceMat.needsUpdate = true;

          const newLabel = createNameplateTexture(p.name);
          (vis.labelSprite.material as THREE.SpriteMaterial).map?.dispose();
          (vis.labelSprite.material as THREE.SpriteMaterial).map = newLabel;
          (vis.labelSprite.material as THREE.SpriteMaterial).needsUpdate = true;
          this.disposableTextures.push(newLabel);
        }

        vis.lastSkinId = p.skin.id;
        vis.lastName = p.name;
        vis.lastFrozen = frozen;
        vis.lastStunned = stunned;
      }

      if (stunned && !frozen) {
        vis.bodyMat.emissiveIntensity = 0.24 + 0.18 * Math.sin(this.elapsed * 32 + p.id);
      } else if (!p.isBot && engine.getComboCount() >= 3 && !frozen && !sandSlowed) {
        vis.bodyMat.emissive.setHex(0xfacc15);
        vis.bodyMat.emissiveIntensity = 0.22 + 0.14 * Math.sin(this.elapsed * 9);
        if (this.quality === 'high' && Math.random() < dt * 9) {
          this.spawnBurst(vis.visualX, 0.9, vis.visualZ, '#facc15', 1, 4.2, true);
        }
      } else if (!frozen && !sandSlowed && !stunned) {
        vis.bodyMat.emissive.setHex(0x000000);
        vis.bodyMat.emissiveIntensity = 0;
      }

      if (vis.lastMeshKind !== p.meshKind) {
        vis.lastMeshKind = p.meshKind;
        const geo = this.getMeshGeometry(p.meshKind);
        vis.bodyMesh.geometry = geo;
        vis.silhouetteMesh.geometry = geo;
        vis.faceMesh.position.z = this.getFaceOffsetZ(p.meshKind);
        vis.voltGroup.visible = isVoltMesh;
        vis.voltSilGroup.visible = isVoltMesh && p.revealPercent < 100;
        vis.tailStreakCount = 0;
      }

      if (isVoltMesh) {
        const tailWag = Math.sin(this.elapsed * 9.5 + p.id) * 0.16;
        vis.voltTail.rotation.z = 0.18 + tailWag;
        vis.voltSilTail.rotation.z = 0.18 + tailWag;
      }

      if (vis.lastTrailStyle !== p.trailStyle || vis.lastTrailBiome !== this.activeBiomeId) {
        vis.lastTrailStyle = p.trailStyle;
        vis.lastTrailBiome = this.activeBiomeId;
        vis.ribbonMat.map =
          p.trailStyle === 'checker'
            ? this.trailCheckerTex
            : p.trailStyle === 'frost'
              ? this.trailFrostTex
              : p.trailStyle === 'gold_glow'
                ? this.trailGoldTex
                : this.activeBiomeId === 'desert'
                  ? this.trailDesertTex
                  : this.trailGradientTex;
        vis.ribbonMat.blending = THREE.NormalBlending;
        vis.ribbonMat.opacity =
          p.trailStyle === 'gold_glow'
            ? 0.98
            : p.trailStyle === 'checker' || p.trailStyle === 'frost'
              ? 0.95
              : this.activeBiomeId === 'desert'
                ? 0.96
                : 0.92;
        vis.ribbonMat.needsUpdate = true;
      }

      if (vis.lastTopper !== p.topper) {
        vis.lastTopper = p.topper;
        vis.topperCrown.visible = p.topper === 'crown';
        vis.topperHalo.visible = p.topper === 'halo';
        vis.topperSpark.visible = p.topper === 'spark_ring';
      }

      // Animate equipped toppers smoothly
      if (p.topper === 'crown') {
        vis.topperCrown.position.y = 1.68 + Math.sin(this.elapsed * 4.5) * 0.08;
        vis.topperCrown.rotation.y = this.elapsed * 1.5;
      } else if (p.topper === 'halo') {
        vis.topperHalo.position.y = 1.66 + Math.sin(this.elapsed * 4) * 0.07;
      } else if (p.topper === 'spark_ring') {
        vis.topperSpark.rotation.y = this.elapsed * 2.6;
      }

      // Pulse, Speed, Dash Boost, Glacial Veil, Sandstorm & Trail-Danger Warning Tint
      if (!p.isBot && this.trailDangerActive) {
        const warnWave = 0.5 + 0.5 * Math.sin(this.elapsed * 18);
        this.tmpColor.copy(DANGER_AMBER_COLOR).lerp(DANGER_RED_COLOR, warnWave);
        vis.ribbonMat.color.set(p.skin.trail).lerp(this.tmpColor, 0.55 + 0.45 * warnWave);
        vis.ribbonCoreMat.color.copy(this.tmpColor);
        vis.ribbonMat.opacity = 1.0;
        vis.ribbonCoreMat.opacity = 1.0;
      } else {
        if (p.trailStyle === 'gold_glow') {
          vis.ribbonMat.color.setHex(0xfacc15);
          vis.ribbonCoreMat.color.setHex(0xfef9c3);
        } else if (p.trailStyle === 'frost') {
          vis.ribbonMat.color.setHex(0xbae6fd);
          vis.ribbonCoreMat.color.setHex(0xf0f9ff);
        } else if (p.trailStyle === 'checker') {
          vis.ribbonMat.color.set(p.skin.trail).lerp(this.tmpColor.setHex(0xffffff), 0.4);
          vis.ribbonCoreMat.color.setHex(0xffffff);
        } else if (!p.isBot) {
          vis.ribbonMat.color.setHex(0xf97316);
          vis.ribbonCoreMat.color.setHex(0xfef08a);
          vis.ribbonCoreMat.blending = THREE.AdditiveBlending;
        } else {
          vis.ribbonMat.color.set(p.skin.trail);
          vis.ribbonCoreMat.color
            .set(p.skin.trail)
            .lerp(this.tmpColor.setHex(0xffffff), 0.42);
        }
        if (p.speedTimer > 0 || p.dashTimer > 0 || p.veilTimer > 0 || p.sandstormTimer > 0) {
          vis.ribbonMat.opacity = 1.0;
          vis.ribbonCoreMat.opacity = 1.0;
        } else {
          vis.ribbonMat.opacity =
            p.trailStyle === 'gold_glow'
              ? 0.98
              : p.trailStyle === 'checker' || p.trailStyle === 'frost'
                ? 0.95
                : this.activeBiomeId === 'desert'
                  ? 0.96
                  : 0.92;
          vis.ribbonCoreMat.opacity = this.activeBiomeId === 'desert' ? 0.96 : 0.92;
        }
      }

      // Shield bubble, speed/dash aura, and magnet ring
      if (p.shieldTimer > 0) {
        vis.shieldBubble.visible = true;
        const pulse =
          p.shieldTimer < 1.0 ? 0.92 + 0.14 * Math.sin(this.elapsed * 22) : 1.0;
        vis.shieldBubble.scale.setScalar(pulse);
      } else {
        vis.shieldBubble.visible = false;
      }

      if (p.speedTimer > 0 || p.dashTimer > 0) {
        vis.speedAura.visible = true;
        vis.speedAura.rotation.z += p.dashTimer > 0 ? 0.28 : 0.16;
      } else {
        vis.speedAura.visible = false;
      }

      if (p.magnetTimer > 0) {
        vis.magnetAura.visible = true;
        vis.magnetAura.rotation.z -= 0.12;
      } else {
        vis.magnetAura.visible = false;
      }

      if (p.spawnGraceTimer > 0) {
        vis.spawnGraceRing.visible = true;
        const fadeOut = Math.min(1, p.spawnGraceTimer / 0.6);
        this.spawnGraceMat.opacity = (0.42 + 0.28 * Math.sin(this.elapsed * 10)) * fadeOut;
        vis.spawnGraceRing.scale.setScalar(1.08 + 0.08 * Math.sin(this.elapsed * 7));
        vis.spawnGraceRing.rotation.z -= 2.2 * dt;
      } else {
        vis.spawnGraceRing.visible = false;
      }

      if (stunned) {
        vis.stunGroup.visible = true;
        vis.stunCyanRing.rotation.z += 5.5 * dt;
        vis.stunGoldRing.rotation.y += 7.2 * dt;
        vis.stunGoldRing.rotation.x = 0.55 + Math.sin(this.elapsed * 9 + p.id) * 0.25;
        const stunPulse =
          p.stunTimer < 0.45 ? 0.88 + 0.14 * Math.sin(this.elapsed * 28) : 1.0;
        vis.stunGroup.scale.setScalar(stunPulse);

        vis.stunSparkCooldown -= dt;
        if (vis.stunSparkCooldown <= 0) {
          vis.stunSparkCooldown = this.quality === 'high' ? 0.09 : 0.18;
          const a = Math.random() * Math.PI * 2;
          const sparkCol = Math.random() < 0.5 ? '#38bdf8' : '#fde047';
          this.spawnElectricSpark(
            vis.visualX + Math.cos(a) * 1.35,
            1.15 + Math.random() * 0.9,
            vis.visualZ + Math.sin(a) * 1.35,
            Math.cos(a) * 2.8,
            2.4 + Math.random() * 2.5,
            Math.sin(a) * 2.8,
            sparkCol,
            0.24
          );
        }
      } else {
        vis.stunGroup.visible = false;
      }

      const speed = engine.getPlayerMoveSpeed(p);
      const subStepAngle =
        p.targetAngle !== null && Math.abs(p.angularVelocity) > 0.01
          ? rotateTowards(p.angle, p.targetAngle, Math.abs(p.angularVelocity) * accumulator)
          : p.angle;
      const targetX = p.x + Math.cos(subStepAngle) * speed * accumulator;
      const targetZ = p.z + Math.sin(subStepAngle) * speed * accumulator;

      if (!vis.hasVisualPose || Math.hypot(targetX - vis.visualX, targetZ - vis.visualZ) > 18) {
        vis.visualX = targetX;
        vis.visualZ = targetZ;
        vis.visualAngle = subStepAngle;
        vis.visualRoll = p.roll;
        vis.hasVisualPose = true;
        this.hardResetTrail(vis);
      } else {
        vis.visualX += (targetX - vis.visualX) * posAlpha;
        vis.visualZ += (targetZ - vis.visualZ) * posAlpha;
        const angleDiff = shortestAngleDiff(vis.visualAngle, subStepAngle);
        vis.visualAngle = Math.atan2(
          Math.sin(vis.visualAngle + angleDiff * rotAlpha),
          Math.cos(vis.visualAngle + angleDiff * rotAlpha)
        );
        vis.visualRoll += (p.roll - vis.visualRoll) * rollAlpha;
      }

      const isBoosting = !stunned && (p.dashTimer > 0 || p.speedTimer > 0);
      const targetLean = stunned ? 0 : isBoosting ? 0.24 : 0.085;
      vis.visualLean = !vis.hasVisualPose
        ? targetLean
        : vis.visualLean + (targetLean - vis.visualLean) * leanAlpha;

      const vx = vis.visualX;
      const vz = vis.visualZ;

      const bobFreq = isBoosting ? 18 : 11;
      const rawBounce = stunned
        ? 0
        : Math.abs(Math.sin(this.elapsed * bobFreq + p.id * 1.7)) *
          (isBoosting ? 0.14 : 0.075);
      const bobOffset = p.revealPercent < 100 ? rawBounce * 0.3 : rawBounce;

      if (vis.captureSquashTimer > 0) {
        vis.captureSquashTimer = Math.max(0, vis.captureSquashTimer - dt);
      }
      const captureT = vis.captureSquashTimer > 0 ? 1 - vis.captureSquashTimer / 0.24 : 0;
      const capturePulse = vis.captureSquashTimer > 0 ? Math.sin(captureT * Math.PI) : 0;

      const targetDashStretch = !stunned && p.dashTimer > 0 ? 1 : 0;
      vis.dashStretch = !vis.hasVisualPose
        ? targetDashStretch
        : THREE.MathUtils.damp(vis.dashStretch, targetDashStretch, 14, dt);

      const stretchZ = 1 + vis.dashStretch * 0.22 - capturePulse * 0.12 - bobOffset * 0.14;
      const stretchX = 1 - vis.dashStretch * 0.1 - capturePulse * 0.12 - bobOffset * 0.14;
      const stretchY = 1 - vis.dashStretch * 0.1 + capturePulse * 0.28 + bobOffset * 0.24;

      const onTerritory =
        engine.ownerGrid[engine.worldToGrid(vx) + engine.worldToGrid(vz) * GRID_RES] > 0;
      const targetBaseY = onTerritory ? 1.32 : 1.12;
      vis.visualY = !vis.hasVisualPose
        ? targetBaseY
        : THREE.MathUtils.damp(vis.visualY, targetBaseY, 16, dt);

      vis.group.visible = true;
      vis.group.position.set(vx, vis.visualY, vz);
      vis.group.rotation.y = -Math.PI / 2 - vis.visualAngle;
      vis.tiltGroup.rotation.z = vis.visualRoll;
      vis.tiltGroup.rotation.x = -vis.visualLean;
      vis.tiltGroup.position.set(
        stunned ? Math.sin(this.elapsed * 58 + p.id) * 0.055 : 0,
        bobOffset + capturePulse * 0.18,
        0
      );
      vis.tiltGroup.scale.set(stretchX, stretchY, stretchZ);

      // Height-based 0%–100% Silhouette-to-True-Color local clipping plane reveal.
      // Rounded body, pointed angled ears, and lightning-bolt tail always preserve their silhouette.
      const pct = Math.max(0, Math.min(100, p.revealPercent));
      const isVolt = p.meshKind === 'volt';
      const isYeti = p.meshKind === 'yeti';
      const isCamel = p.meshKind === 'camel';
      const isCustomHero = isYeti || isCamel;
      if (pct >= 100) {
        vis.bodyMesh.visible = !isCustomHero;
        vis.faceMesh.visible = !isCustomHero;
        vis.silhouetteMesh.visible = false;
        vis.revealSeam.visible = false;
        vis.voltGroup.visible = isVolt;
        vis.voltSilGroup.visible = false;
        if (yetiRig && isYeti) {
          yetiRig.colorGroup.visible = true;
          yetiRig.silGroup.visible = false;
          for (const m of yetiRig.colorMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
          for (const m of yetiRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (camelRig && isCamel) {
          camelRig.colorGroup.visible = true;
          camelRig.silGroup.visible = false;
          for (const m of camelRig.colorMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
          for (const m of camelRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (vis.bodyMat.clippingPlanes && vis.bodyMat.clippingPlanes.length > 0) {
          vis.bodyMat.clippingPlanes = [];
          vis.faceMat.clippingPlanes = [];
          vis.voltTipMat.clippingPlanes = [];
          vis.voltCheekMat.clippingPlanes = [];
        }
      } else if (pct <= 0) {
        vis.bodyMesh.visible = false;
        vis.faceMesh.visible = false;
        vis.silhouetteMesh.visible = !isCustomHero;
        vis.revealSeam.visible = false;
        vis.voltGroup.visible = false;
        vis.voltSilGroup.visible = isVolt;
        if (yetiRig && isYeti) {
          yetiRig.colorGroup.visible = false;
          yetiRig.silGroup.visible = true;
          for (const m of yetiRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (camelRig && isCamel) {
          camelRig.colorGroup.visible = false;
          camelRig.silGroup.visible = true;
          for (const m of camelRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (vis.silhouetteMat.clippingPlanes && vis.silhouetteMat.clippingPlanes.length > 0) {
          vis.silhouetteMat.clippingPlanes = [];
        }
      } else {
        const minY = vis.visualY - 1.06;
        const maxY = vis.visualY + (isCamel ? 1.54 : 1.48);
        const thresholdWorldY = computeRevealClipY(minY, maxY, pct);
        vis.trueClipPlane.constant = thresholdWorldY;
        vis.silClipPlane.constant = -thresholdWorldY;

        vis.bodyMesh.visible = !isCustomHero;
        vis.faceMesh.visible = !isCustomHero;
        vis.silhouetteMesh.visible = !isCustomHero;
        vis.revealSeam.visible = true;
        vis.revealSeam.position.y = -1.06 + (maxY - minY) * (pct / 100);
        vis.voltGroup.visible = isVolt;
        vis.voltSilGroup.visible = isVolt;
        if (yetiRig && isYeti) {
          yetiRig.colorGroup.visible = true;
          yetiRig.silGroup.visible = true;
          for (const m of yetiRig.colorMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [vis.trueClipPlane];
            }
          }
          for (const m of yetiRig.silMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [vis.silClipPlane];
            }
          }
        }
        if (camelRig && isCamel) {
          camelRig.colorGroup.visible = true;
          camelRig.silGroup.visible = true;
          for (const m of camelRig.colorMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [vis.trueClipPlane];
            }
          }
          for (const m of camelRig.silMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [vis.silClipPlane];
            }
          }
        }

        if (!vis.bodyMat.clippingPlanes || vis.bodyMat.clippingPlanes.length === 0) {
          vis.bodyMat.clippingPlanes = [vis.trueClipPlane];
          vis.faceMat.clippingPlanes = [vis.trueClipPlane];
          vis.voltTipMat.clippingPlanes = [vis.trueClipPlane];
          vis.voltCheekMat.clippingPlanes = [vis.trueClipPlane];
        }
        if (!vis.silhouetteMat.clippingPlanes || vis.silhouetteMat.clippingPlanes.length === 0) {
          vis.silhouetteMat.clippingPlanes = [vis.silClipPlane];
        }
      }

      if (yetiRig && isYeti) {
        const veilActive = p.veilTimer > 0;
        animateYetiRig(
          yetiRig,
          this.elapsed,
          p.id * 1.35,
          isBoosting || veilActive ? 1.0 : 0.45,
          veilActive,
          p.veilTimer,
          stunned
        );

        // Continuous cold snow-breeze breath puffing forward from Frost Fang's mouth
        if (pct >= 15 && !stunned) {
          vis.breathCooldown -= dt;
          const energizedBreath = p.dashTimer > 0 || veilActive;
          const interval =
            this.quality === 'high'
              ? energizedBreath
                ? 0.024
                : 0.052
              : energizedBreath
                ? 0.048
                : 0.095;
          if (vis.breathCooldown <= 0) {
            vis.breathCooldown = interval;
            const fwdX = Math.cos(vis.visualAngle);
            const fwdZ = Math.sin(vis.visualAngle);
            const burstCount = energizedBreath ? 2 : 1;
            for (let b = 0; b < burstCount; b++) {
              this.spawnBreathPuff(
                vx + fwdX * 1.04 + (Math.random() - 0.5) * 0.16,
                1.04 + bobOffset + (Math.random() - 0.5) * 0.12,
                vz + fwdZ * 1.04 + (Math.random() - 0.5) * 0.16,
                fwdX,
                fwdZ,
                energizedBreath,
                'frost'
              );
            }
          }
        }
      }

      if (camelRig && isCamel) {
        const stormActive = p.sandstormTimer > 0;
        animateCamelRig(
          camelRig,
          this.elapsed,
          p.id * 1.45,
          isBoosting || stormActive ? 1.0 : 0.55,
          stormActive,
          p.sandstormTimer,
          stunned
        );

        // Swirling desert sand wisps & golden sparkles around body and trail
        if (pct >= 15 && !stunned) {
          vis.sandSwirlCooldown -= dt;
          const energizedSand = p.dashTimer > 0 || stormActive;
          const interval =
            this.quality === 'high'
              ? energizedSand
                ? 0.022
                : 0.06
              : energizedSand
                ? 0.046
                : 0.11;
          if (vis.sandSwirlCooldown <= 0) {
            vis.sandSwirlCooldown = interval;
            const backX = -Math.cos(vis.visualAngle);
            const backZ = -Math.sin(vis.visualAngle);
            const burstCount = energizedSand ? 3 : 1;
            for (let b = 0; b < burstCount; b++) {
              const orbitAng = this.elapsed * 6 + b * 2.1 + Math.random() * 0.8;
              const rad = energizedSand ? 1.85 : 1.15;
              this.spawnBreathPuff(
                vx + Math.cos(orbitAng) * rad,
                0.55 + bobOffset + Math.random() * 0.85,
                vz + Math.sin(orbitAng) * rad,
                backX,
                backZ,
                energizedSand,
                'sand'
              );
            }
          }
        }
      }

      if (vis.cheekSurgeTimer > 0) {
        vis.cheekSurgeTimer = Math.max(0, vis.cheekSurgeTimer - dt);
      }

      if (isVolt && pct >= 15) {
        const arcIntensity =
          isBoosting || vis.cheekSurgeTimer > 0
            ? CHEEK_ARC_BOOST_INTENSITY
            : CHEEK_ARC_IDLE_INTENSITY;
        this.updateCheekLightningArcs(vis, p, arcIntensity, vx, vz, bobOffset, dt);
        this.updateTailEnergyStreak(vis, p, vx, vz, bobOffset, arcIntensity);
      } else if (isCamel && pct >= 15) {
        vis.cheekArcOuterMesh.visible = false;
        vis.cheekArcCoreMesh.visible = false;
        const sandWakeIntensity =
          isBoosting || p.sandstormTimer > 0 || vis.cheekSurgeTimer > 0
            ? CHEEK_ARC_BOOST_INTENSITY
            : 0.78;
        this.updateTailEnergyStreak(vis, p, vx, vz, bobOffset, sandWakeIntensity);
      } else {
        vis.cheekArcOuterMesh.visible = false;
        vis.cheekArcCoreMesh.visible = false;
        vis.tailStreakMesh.visible = false;
        vis.tailStreakCoreMesh.visible = false;
        vis.tailStreakCount = 0;
      }

      if (!p.isBot && this.quality !== 'low') {
        const backX = -Math.cos(vis.visualAngle);
        const backZ = -Math.sin(vis.visualAngle);
        if (p.trailPoints.length > 1) {
          if (this.quality === 'high' || Math.random() < dt * 15) {
            this.juicyParticles.spawnTrailEmbers(
              vx,
              0.28,
              vz,
              backX,
              backZ,
              this.quality === 'high' ? 2 : 1
            );
          }
          if (this.quality === 'high' && Math.random() < dt * 14) {
            this.juicyParticles.spawnBorderGlint(vx, 0.14, vz);
          }
        }
        if (!onTerritory && this.quality === 'high' && Math.random() < dt * 16) {
          this.juicyParticles.spawnMoveDust(vx, 0.02, vz, backX, backZ);
        }
      }

      const isDashingNow = p.dashTimer > 0;
      if (isDashingNow && !vis.wasDashing) {
        vis.tailStreakCount = 0;
        vis.tailStreakCoords.fill(0);
        vis.tailStreakMesh.visible = false;
        vis.tailStreakCoreMesh.visible = false;
        vis.tailStreakGeo.setDrawRange(0, 0);
        vis.tailStreakCoreGeo.setDrawRange(0, 0);
        if (p.trailPoints.length === 0) {
          this.hardResetTrail(vis);
        }
        if (!p.isBot) {
          this.juicyParticles.triggerDashBurst(
            vx,
            onTerritory ? 0.24 : 0.02,
            vz,
            -Math.cos(vis.visualAngle),
            -Math.sin(vis.visualAngle)
          );
        }
      }
      vis.wasDashing = isDashingNow;

      this.updateRibbonMesh(vis, p);

      if (p.id === leaderId) {
        const extraY =
          (p.topper === 'crown' || p.topper === 'halo' ? 0.85 : 0) +
          (isYeti ? 0.38 : isCamel ? 0.56 : 0);
        this.leaderCrownMesh.visible = true;
        this.leaderCrownMesh.position.set(
          vx,
          3.05 + extraY + bobOffset * 0.5 + Math.sin(this.elapsed * 3.8) * 0.14,
          vz
        );
        this.leaderCrownMesh.rotation.y = this.elapsed * 1.6;
        crownPlaced = true;
      }
    }

    if (!crownPlaced) {
      this.leaderCrownMesh.visible = false;
    }

    for (const [id, vis] of this.playerVisuals) {
      if (!activeIds.has(id)) {
        vis.group.visible = false;
        vis.cheekArcOuterMesh.visible = false;
        vis.cheekArcCoreMesh.visible = false;
        this.hardResetTrail(vis);
        vis.hasVisualPose = false;
      }
    }
  }

  private syncMiniFollowers(engine: PaperEngine, dt: number): void {
    const followers = engine.miniFollowers;
    const activeCount = engine.phase === 'playing' || engine.phase === 'level_clear'
      ? Math.min(followers.length, this.miniFollowerPool.length)
      : 0;
    const posAlpha = 1 - Math.exp(-20 * dt);
    const rotAlpha = 1 - Math.exp(-18 * dt);

    for (let i = 0; i < this.miniFollowerPool.length; i++) {
      const slot = this.miniFollowerPool[i];
      if (i >= activeCount) {
        slot.group.visible = false;
        slot.assignedId = -1;
        slot.hasPose = false;
        continue;
      }

      const f = followers[i];
      if (slot.assignedId !== f.id) {
        slot.assignedId = f.id;
        if (slot.lastColor !== f.color) {
          slot.lastColor = f.color;
          slot.bodyMat.color.set(f.color);
        }
        if (slot.lastMeshKind !== f.meshKind) {
          slot.lastMeshKind = f.meshKind;
          slot.bodyMesh.geometry = this.getMeshGeometry(f.meshKind);
          slot.faceMesh.position.z = this.getFaceOffsetZ(f.meshKind);
        }
        if (slot.lastFaceStyle !== f.faceStyle) {
          slot.lastFaceStyle = f.faceStyle;
          slot.faceMat.map = this.getFaceTexture(f.faceStyle);
          slot.faceMat.needsUpdate = true;
        }
        slot.visualX = f.x;
        slot.visualZ = f.z;
        slot.visualAngle = f.angle;
        slot.hasPose = true;

        if (f.spawnAge < 0.3) {
          this.spawnBurst(
            f.x,
            0.7,
            f.z,
            f.color,
            this.quality === 'high' ? 6 : 3,
            5.2,
            true
          );
        }
      } else if (!slot.hasPose) {
        slot.visualX = f.x;
        slot.visualZ = f.z;
        slot.visualAngle = f.angle;
        slot.hasPose = true;
      } else {
        slot.visualX += (f.x - slot.visualX) * posAlpha;
        slot.visualZ += (f.z - slot.visualZ) * posAlpha;
        const aDiff = shortestAngleDiff(slot.visualAngle, f.angle);
        slot.visualAngle = Math.atan2(
          Math.sin(slot.visualAngle + aDiff * rotAlpha),
          Math.cos(slot.visualAngle + aDiff * rotAlpha)
        );
      }

      const popT = Math.min(1, Math.max(0.05, f.spawnAge / 0.28));
      const popScale = MINI_FOLLOWER_SCALE * (0.25 + 0.75 * (1 - Math.pow(1 - popT, 3)));
      const hopPhase = this.elapsed * 9.5 + i * 0.8;
      const hop = Math.abs(Math.sin(hopPhase)) * 0.52;

      slot.group.visible = true;
      slot.group.position.set(slot.visualX, 0.44, slot.visualZ);
      slot.group.scale.setScalar(popScale);
      slot.group.rotation.y = -Math.PI / 2 - slot.visualAngle;
      slot.tiltGroup.position.y = hop;
      slot.tiltGroup.rotation.z = Math.sin(hopPhase) * 0.09;
    }
  }

  private createPlayerVisual(p: PaperPlayer): PlayerVisual {
    const group = new THREE.Group();
    const tiltGroup = new THREE.Group();
    group.add(tiltGroup);

    const trueClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
    const silClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -10);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: p.skin.base,
      roughness:
        p.meshKind === 'volt'
          ? Math.min(p.skin.roughness, 0.22)
          : Math.min(p.skin.roughness, 0.28),
      metalness: p.meshKind === 'volt' ? 0.08 : Math.max(0.08, p.skin.metalness),
      clipShadows: true,
    });
    const geom = this.getMeshGeometry(p.meshKind);
    const bodyMesh = new THREE.Mesh(geom, bodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    tiltGroup.add(bodyMesh);

    const silhouetteMat = new THREE.MeshStandardMaterial({
      color: 0x161b26,
      roughness: 0.48,
      metalness: 0.22,
      clipShadows: true,
    });
    const silhouetteMesh = new THREE.Mesh(geom, silhouetteMat);
    silhouetteMesh.castShadow = true;
    silhouetteMesh.receiveShadow = true;
    silhouetteMesh.visible = false;
    tiltGroup.add(silhouetteMesh);

    const revealSeam = new THREE.Mesh(this.revealSeamGeo, this.revealSeamMat);
    revealSeam.rotation.x = Math.PI / 2;
    revealSeam.visible = false;
    tiltGroup.add(revealSeam);

    const faceMat = new THREE.MeshBasicMaterial({
      map: this.getFaceTexture(p.skin.faceStyle),
      transparent: true,
    });
    const faceMesh = new THREE.Mesh(this.faceGeo, faceMat);
    faceMesh.position.set(0, 0.08, this.getFaceOffsetZ(p.meshKind));
    faceMesh.rotation.y = Math.PI;
    tiltGroup.add(faceMesh);

    // Volt Spark stylized features: pointed black-tipped ears, #FF3B30 cheek discs, zig-zag lightning tail & thunder arcs
    // Built with matching silhouette geometry so ears & tail remain unmistakable even at 0% reveal.
    const voltTipMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.08,
      clipShadows: true,
    });
    const voltCheekMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff2d20,
      emissiveIntensity: 0.16,
      roughness: 0.28,
      metalness: 0.04,
      clipShadows: true,
    });

    const voltGroup = new THREE.Group();
    voltGroup.visible = p.meshKind === 'volt';

    const voltSilGroup = new THREE.Group();
    voltSilGroup.visible = p.meshKind === 'volt' && p.revealPercent < 100;

    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.68, 1.16, -0.06);
      earPivot.rotation.z = -side * 0.42;
      const earBase = new THREE.Mesh(this.voltEarBaseGeo, bodyMat);
      earBase.castShadow = true;
      const earTip = new THREE.Mesh(this.voltEarTipGeo, voltTipMat);
      earTip.position.y = 0.19;
      earTip.castShadow = true;
      earPivot.add(earBase, earTip);
      voltGroup.add(earPivot);

      const silEarPivot = new THREE.Group();
      silEarPivot.position.set(side * 0.68, 1.16, -0.06);
      silEarPivot.rotation.z = -side * 0.42;
      const silEarBase = new THREE.Mesh(this.voltEarBaseGeo, silhouetteMat);
      silEarBase.castShadow = true;
      const silEarTip = new THREE.Mesh(this.voltEarTipGeo, silhouetteMat);
      silEarTip.position.y = 0.19;
      silEarTip.castShadow = true;
      silEarPivot.add(silEarBase, silEarTip);
      voltSilGroup.add(silEarPivot);

      const cheek = new THREE.Mesh(this.voltCheekGeo, voltCheekMat);
      cheek.position.set(side * 0.56, -0.17, -1.045);
      cheek.rotation.y = -side * 0.12;
      voltGroup.add(cheek);
    }

    const voltTail = new THREE.Mesh(this.puBoltGeo, bodyMat);
    voltTail.scale.set(0.76, 0.86, 0.78);
    voltTail.position.set(0.08, 0.28, 1.24);
    voltTail.rotation.set(-0.55, Math.PI * 0.44, 0.18);
    voltTail.castShadow = true;
    voltGroup.add(voltTail);

    const voltSilTail = new THREE.Mesh(this.puBoltGeo, silhouetteMat);
    voltSilTail.scale.set(0.76, 0.86, 0.78);
    voltSilTail.position.set(0.08, 0.28, 1.24);
    voltSilTail.rotation.set(-0.55, Math.PI * 0.44, 0.18);
    voltSilTail.castShadow = true;
    voltSilGroup.add(voltSilTail);

    // Pre-allocated dynamic jagged thunder lightning arcs radiating from leftCheek (-0.56) & rightCheek (+0.56)
    const cheekArcIndices = new Uint16Array(CHEEK_ARC_BRANCHES * CHEEK_ARC_SEGS * 6);
    for (let b = 0; b < CHEEK_ARC_BRANCHES; b++) {
      const vOff = b * CHEEK_ARC_STRIDE;
      const iOff = b * CHEEK_ARC_SEGS * 6;
      for (let s = 0; s < CHEEK_ARC_SEGS; s++) {
        const v0 = vOff + s * 2;
        const idx = iOff + s * 6;
        cheekArcIndices[idx] = v0;
        cheekArcIndices[idx + 1] = v0 + 1;
        cheekArcIndices[idx + 2] = v0 + 2;
        cheekArcIndices[idx + 3] = v0 + 1;
        cheekArcIndices[idx + 4] = v0 + 3;
        cheekArcIndices[idx + 5] = v0 + 2;
      }
    }

    const cheekArcOuterPos = new Float32Array(CHEEK_ARC_VERTS * 3);
    const cheekArcOuterCol = new Float32Array(CHEEK_ARC_VERTS * 3);
    const cheekArcOuterGeo = new THREE.BufferGeometry();
    const arcOuterPosAttr = new THREE.BufferAttribute(cheekArcOuterPos, 3);
    arcOuterPosAttr.setUsage(THREE.DynamicDrawUsage);
    const arcOuterColAttr = new THREE.BufferAttribute(cheekArcOuterCol, 3);
    arcOuterColAttr.setUsage(THREE.DynamicDrawUsage);
    cheekArcOuterGeo.setAttribute('position', arcOuterPosAttr);
    cheekArcOuterGeo.setAttribute('color', arcOuterColAttr);
    cheekArcOuterGeo.setIndex(new THREE.BufferAttribute(cheekArcIndices, 1));
    cheekArcOuterGeo.setDrawRange(0, 0);

    const cheekArcOuterMesh = new THREE.Mesh(cheekArcOuterGeo, this.cheekArcOuterMat);
    cheekArcOuterMesh.frustumCulled = false;
    cheekArcOuterMesh.renderOrder = 5;
    cheekArcOuterMesh.visible = false;

    const cheekArcCorePos = new Float32Array(CHEEK_ARC_VERTS * 3);
    const cheekArcCoreGeo = new THREE.BufferGeometry();
    const arcCorePosAttr = new THREE.BufferAttribute(cheekArcCorePos, 3);
    arcCorePosAttr.setUsage(THREE.DynamicDrawUsage);
    cheekArcCoreGeo.setAttribute('position', arcCorePosAttr);
    cheekArcCoreGeo.setIndex(new THREE.BufferAttribute(cheekArcIndices, 1));
    cheekArcCoreGeo.setDrawRange(0, 0);

    const cheekArcCoreMesh = new THREE.Mesh(cheekArcCoreGeo, this.cheekArcCoreMat);
    cheekArcCoreMesh.frustumCulled = false;
    cheekArcCoreMesh.renderOrder = 6;
    cheekArcCoreMesh.visible = false;

    voltGroup.add(cheekArcOuterMesh, cheekArcCoreMesh);
    tiltGroup.add(voltGroup, voltSilGroup);

    // Toppers
    const topperCrown = new THREE.Mesh(this.crownGeo, this.crownMat);
    topperCrown.scale.setScalar(0.75);
    topperCrown.position.y = 1.68;
    topperCrown.visible = p.topper === 'crown';
    tiltGroup.add(topperCrown);

    const topperHalo = new THREE.Mesh(this.haloGeo, this.haloMat);
    topperHalo.rotation.x = Math.PI / 2;
    topperHalo.position.y = 1.66;
    topperHalo.visible = p.topper === 'halo';
    tiltGroup.add(topperHalo);

    const topperSpark = new THREE.Group();
    const sRing = new THREE.Mesh(this.sparkRingGeo, this.sparkMat);
    sRing.rotation.x = Math.PI / 2.4;
    const sOrb1 = new THREE.Mesh(this.sparkOrbGeo, this.sparkMat);
    sOrb1.position.set(1.55, 0, 0);
    const sOrb2 = new THREE.Mesh(this.sparkOrbGeo, this.sparkMat);
    sOrb2.position.set(-1.55, 0, 0);
    topperSpark.add(sRing, sOrb1, sOrb2);
    topperSpark.position.y = 0.1;
    topperSpark.visible = p.topper === 'spark_ring';
    group.add(topperSpark);

    const shieldBubble = new THREE.Mesh(this.shieldBubbleGeo, this.shieldBubbleMat);
    shieldBubble.visible = false;
    group.add(shieldBubble);

    const speedAura = new THREE.Mesh(this.auraRingGeo, this.speedAuraMat);
    speedAura.rotation.x = Math.PI / 2;
    speedAura.position.y = -0.85;
    speedAura.visible = false;
    group.add(speedAura);

    const magnetAura = new THREE.Mesh(this.auraRingGeo, this.magnetAuraMat);
    magnetAura.rotation.x = Math.PI / 2;
    magnetAura.position.y = -0.55;
    magnetAura.scale.setScalar(1.12);
    magnetAura.visible = false;
    group.add(magnetAura);

    const spawnGraceRing = new THREE.Mesh(this.auraRingGeo, this.spawnGraceMat);
    spawnGraceRing.rotation.x = Math.PI / 2;
    spawnGraceRing.position.y = -0.78;
    spawnGraceRing.visible = false;
    group.add(spawnGraceRing);

    // 2.0s Stun + Cut-Immunity electric indicator (crackling cyan/gold rings + static cage)
    const stunGroup = new THREE.Group();
    const stunCyanRing = new THREE.Mesh(this.stunRingGeo, this.stunRingCyanMat);
    stunCyanRing.rotation.x = Math.PI / 2;
    stunCyanRing.position.y = -0.55;
    const stunGoldRing = new THREE.Mesh(this.stunRingGeo, this.stunRingGoldMat);
    stunGoldRing.scale.setScalar(0.92);
    stunGoldRing.position.y = 0.05;
    const stunCage = new THREE.Mesh(this.stunCageGeo, this.stunCageMat);
    stunGroup.add(stunCyanRing, stunGoldRing, stunCage);
    stunGroup.visible = false;
    group.add(stunGroup);

    const contactShadow = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, -1.07, 0);
    group.add(contactShadow);

    const labelTex = createNameplateTexture(p.name);
    this.disposableTextures.push(labelTex);
    const labelMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(5.4, 1.35, 1);
    labelSprite.position.set(0, 2.45, 0);
    labelSprite.renderOrder = 10;
    group.add(labelSprite);

    // Quad-per-segment upright 3D ribbon buffer (with V=0 floor base & V=1 glowing top rim)
    const maxVerts = MAX_RIBBON_SEGMENTS * 4;
    const ribbonPos = new Float32Array(maxVerts * 3);
    const ribbonUv = new Float32Array(maxVerts * 2);
    const ribbonIndices = new Uint16Array(MAX_RIBBON_SEGMENTS * 6);
    for (let i = 0; i < MAX_RIBBON_SEGMENTS; i++) {
      const v = i * 4;
      const uv = i * 8;
      // Continuous UV along ribbon length so animated energy flow glides without segment seams
      const u0 = i * 0.25;
      const u1 = (i + 1) * 0.25;
      ribbonUv[uv] = u0;
      ribbonUv[uv + 1] = 0;
      ribbonUv[uv + 2] = u0;
      ribbonUv[uv + 3] = 1;
      ribbonUv[uv + 4] = u1;
      ribbonUv[uv + 5] = 0;
      ribbonUv[uv + 6] = u1;
      ribbonUv[uv + 7] = 1;

      const idx = i * 6;
      ribbonIndices[idx] = v;
      ribbonIndices[idx + 1] = v + 1;
      ribbonIndices[idx + 2] = v + 2;
      ribbonIndices[idx + 3] = v + 1;
      ribbonIndices[idx + 4] = v + 3;
      ribbonIndices[idx + 5] = v + 2;
    }

    const ribbonUvAttr = new THREE.BufferAttribute(ribbonUv, 2);
    const ribbonGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(ribbonPos, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    ribbonGeo.setAttribute('position', posAttr);
    ribbonGeo.setAttribute('uv', ribbonUvAttr);
    ribbonGeo.setIndex(new THREE.BufferAttribute(ribbonIndices, 1));
    ribbonGeo.setDrawRange(0, 0);

    const ribbonMat = new THREE.MeshBasicMaterial({
      color: p.skin.trail,
      map:
        p.trailStyle === 'checker'
          ? this.trailCheckerTex
          : p.trailStyle === 'frost'
            ? this.trailFrostTex
            : p.trailStyle === 'gold_glow'
              ? this.trailGoldTex
              : this.activeBiomeId === 'desert'
                ? this.trailDesertTex
                : this.trailGradientTex,
      transparent: true,
      opacity:
        p.trailStyle === 'gold_glow'
          ? 0.98
          : p.trailStyle === 'checker' || p.trailStyle === 'frost'
            ? 0.95
            : this.activeBiomeId === 'desert'
              ? 0.96
              : 0.92,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.name = 'captureRibbonMesh';
    ribbonMesh.position.y = 0.21;
    ribbonMesh.frustumCulled = false;
    ribbonMesh.renderOrder = 3;

    // Bright glowing top-rim cap tracing the upright ribbon crest
    const ribbonCorePos = new Float32Array(maxVerts * 3);
    const ribbonCoreGeo = new THREE.BufferGeometry();
    const corePosAttr = new THREE.BufferAttribute(ribbonCorePos, 3);
    corePosAttr.setUsage(THREE.DynamicDrawUsage);
    ribbonCoreGeo.setAttribute('position', corePosAttr);
    ribbonCoreGeo.setAttribute('uv', ribbonUvAttr);
    ribbonCoreGeo.setIndex(new THREE.BufferAttribute(ribbonIndices, 1));
    ribbonCoreGeo.setDrawRange(0, 0);

    const ribbonCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.skin.trail).lerp(new THREE.Color(0xffffff), 0.38),
      map: this.trailCoreTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const ribbonCoreMesh = new THREE.Mesh(ribbonCoreGeo, ribbonCoreMat);
    ribbonCoreMesh.name = 'captureRibbonCoreMesh';
    ribbonCoreMesh.position.y = 0.21;
    ribbonCoreMesh.frustumCulled = false;
    ribbonCoreMesh.renderOrder = 4;

    // Carved earthy dirt trench directly beneath the active player trail
    const trenchPos = new Float32Array(maxVerts * 3);
    const trenchGeo = new THREE.BufferGeometry();
    const trenchPosAttr = new THREE.BufferAttribute(trenchPos, 3);
    trenchPosAttr.setUsage(THREE.DynamicDrawUsage);
    trenchGeo.setAttribute('position', trenchPosAttr);
    trenchGeo.setAttribute('uv', ribbonUvAttr);
    trenchGeo.setIndex(new THREE.BufferAttribute(ribbonIndices, 1));
    trenchGeo.setDrawRange(0, 0);

    const trenchMat = new THREE.MeshBasicMaterial({
      map: this.dirtTrenchTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const trenchMesh = new THREE.Mesh(trenchGeo, trenchMat);
    trenchMesh.name = 'carvedDirtTrenchMesh';
    trenchMesh.position.y = 0.025;
    trenchMesh.frustumCulled = false;
    trenchMesh.renderOrder = 1;
    trenchMesh.visible = false;

    // Luminous golden-white energy wake/streak trailing from Volt Spark's lightning tail
    const streakIndices = new Uint16Array((TAIL_STREAK_PTS - 1) * 6);
    for (let s = 0; s < TAIL_STREAK_PTS - 1; s++) {
      const v0 = s * 2;
      const idx = s * 6;
      streakIndices[idx] = v0;
      streakIndices[idx + 1] = v0 + 1;
      streakIndices[idx + 2] = v0 + 2;
      streakIndices[idx + 3] = v0 + 1;
      streakIndices[idx + 4] = v0 + 3;
      streakIndices[idx + 5] = v0 + 2;
    }

    const tailStreakPos = new Float32Array(TAIL_STREAK_PTS * 2 * 3);
    const tailStreakCol = new Float32Array(TAIL_STREAK_PTS * 2 * 3);
    const tailStreakGeo = new THREE.BufferGeometry();
    const streakPosAttr = new THREE.BufferAttribute(tailStreakPos, 3);
    streakPosAttr.setUsage(THREE.DynamicDrawUsage);
    const streakColAttr = new THREE.BufferAttribute(tailStreakCol, 3);
    streakColAttr.setUsage(THREE.DynamicDrawUsage);
    tailStreakGeo.setAttribute('position', streakPosAttr);
    tailStreakGeo.setAttribute('color', streakColAttr);
    tailStreakGeo.setIndex(new THREE.BufferAttribute(streakIndices, 1));
    tailStreakGeo.setDrawRange(0, 0);

    const tailStreakMesh = new THREE.Mesh(tailStreakGeo, this.tailStreakMat);
    tailStreakMesh.name = 'fadingRibbonMesh';
    tailStreakMesh.frustumCulled = false;
    tailStreakMesh.renderOrder = 4;
    tailStreakMesh.visible = false;

    const tailStreakCorePos = new Float32Array(TAIL_STREAK_PTS * 2 * 3);
    const tailStreakCoreCol = new Float32Array(TAIL_STREAK_PTS * 2 * 3);
    const tailStreakCoreGeo = new THREE.BufferGeometry();
    const streakCoreAttr = new THREE.BufferAttribute(tailStreakCorePos, 3);
    streakCoreAttr.setUsage(THREE.DynamicDrawUsage);
    const streakCoreColAttr = new THREE.BufferAttribute(tailStreakCoreCol, 3);
    streakCoreColAttr.setUsage(THREE.DynamicDrawUsage);
    tailStreakCoreGeo.setAttribute('position', streakCoreAttr);
    tailStreakCoreGeo.setAttribute('color', streakCoreColAttr);
    tailStreakCoreGeo.setIndex(new THREE.BufferAttribute(streakIndices, 1));
    tailStreakCoreGeo.setDrawRange(0, 0);

    const tailStreakCoreMesh = new THREE.Mesh(tailStreakCoreGeo, this.tailStreakCoreMat);
    tailStreakCoreMesh.name = 'fadingRibbonCoreMesh';
    tailStreakCoreMesh.frustumCulled = false;
    tailStreakCoreMesh.renderOrder = 5;
    tailStreakCoreMesh.visible = false;

    this.disposableGeometries.push(
      ribbonGeo,
      ribbonCoreGeo,
      trenchGeo,
      cheekArcOuterGeo,
      cheekArcCoreGeo,
      tailStreakGeo,
      tailStreakCoreGeo
    );
    this.disposableMaterials.push(
      bodyMat,
      silhouetteMat,
      faceMat,
      voltTipMat,
      voltCheekMat,
      labelMat,
      ribbonMat,
      ribbonCoreMat,
      trenchMat
    );

    return {
      group,
      tiltGroup,
      bodyMesh,
      bodyMat,
      silhouetteMesh,
      silhouetteMat,
      trueClipPlane,
      silClipPlane,
      revealSeam,
      faceMesh,
      faceMat,
      labelSprite,
      ribbonMesh,
      ribbonGeo,
      ribbonMat,
      ribbonPos,
      ribbonCoreMesh,
      ribbonCoreGeo,
      ribbonCoreMat,
      ribbonCorePos,
      trenchMesh,
      trenchGeo,
      trenchPos,
      voltGroup,
      voltTail,
      voltSilGroup,
      voltSilTail,
      voltTipMat,
      voltCheekMat,
      cheekArcOuterMesh,
      cheekArcOuterGeo,
      cheekArcOuterPos,
      cheekArcOuterCol,
      cheekArcCoreMesh,
      cheekArcCoreGeo,
      cheekArcCorePos,
      tailStreakMesh,
      tailStreakGeo,
      tailStreakPos,
      tailStreakCol,
      tailStreakCoreMesh,
      tailStreakCoreGeo,
      tailStreakCorePos,
      tailStreakCoreCol,
      tailStreakCoords: new Float32Array(TAIL_STREAK_PTS * 3),
      tailStreakCount: 0,
      lastRecordedX: Number.NaN,
      lastRecordedZ: Number.NaN,
      wasTrailing: false,
      wasDashing: false,
      cheekSurgeTimer: 0,
      sparkCooldown: 0,
      yetiRig: null,
      breathCooldown: 0,
      camelRig: null,
      sandSwirlCooldown: 0,
      topperCrown,
      topperHalo,
      topperSpark,
      shieldBubble,
      speedAura,
      magnetAura,
      spawnGraceRing,
      stunGroup,
      stunCyanRing,
      stunGoldRing,
      stunSparkCooldown: 0,
      lastName: p.name,
      lastSkinId: p.skin.id,
      lastFrozen: false,
      lastStunned: false,
      lastMeshKind: p.meshKind,
      lastTrailStyle: p.trailStyle,
      lastTrailBiome: this.activeBiomeId,
      lastTopper: p.topper,
      visualX: p.x,
      visualZ: p.z,
      visualAngle: p.angle,
      visualRoll: p.roll,
      visualLean: 0.085,
      visualY: 1.32,
      captureSquashTimer: 0,
      dashStretch: 0,
      hasVisualPose: false,
    };
  }

  private createPowerUpMesh(type: PowerUpType): THREE.Group {
    const group = new THREE.Group();
    const iconGroup = new THREE.Group();
    iconGroup.name = 'icon';

    // Ground ring shadow + soft contact shadow
    const shadow = new THREE.Mesh(this.puShadowGeo, this.contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.14;
    group.add(shadow);

    const groundRing = new THREE.Mesh(this.puGroundRingGeo, this.puGroundRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.15;
    group.add(groundRing);

    if (type === 'color_bomb') {
      const orb = new THREE.Mesh(this.puOrbGeo, this.puBombMat);
      orb.castShadow = true;
      const ring = new THREE.Mesh(this.puOrbRingGeo, this.puBoltMat);
      ring.rotation.x = Math.PI / 3;
      const splash1 = new THREE.Mesh(this.sparkOrbGeo, this.puBoltMat);
      splash1.position.set(1.05, 0.35, 0);
      const splash2 = new THREE.Mesh(this.sparkOrbGeo, this.puFreezeMat);
      splash2.position.set(-0.9, -0.35, 0.55);
      const splash3 = new THREE.Mesh(this.sparkOrbGeo, this.puMagnetMat);
      splash3.position.set(0.1, 0.5, -1.0);
      iconGroup.add(orb, ring, splash1, splash2, splash3);
    } else if (type === 'speed') {
      const bolt = new THREE.Mesh(this.puBoltGeo, this.puBoltMat);
      bolt.castShadow = true;
      iconGroup.add(bolt);
    } else if (type === 'shield') {
      const sphere = new THREE.Mesh(this.puOrbGeo, this.shieldBubbleMat);
      sphere.scale.setScalar(1.15);
      const wire = new THREE.Mesh(this.puShieldCoreGeo, this.puShieldMat);
      iconGroup.add(sphere, wire);
    } else if (type === 'freeze') {
      const shard = new THREE.Mesh(this.puCrystalGeo, this.puFreezeMat);
      shard.scale.set(0.85, 1.5, 0.85);
      shard.castShadow = true;
      iconGroup.add(shard);
    } else {
      const ring = new THREE.Mesh(this.puMagnetGeo, this.puMagnetMat);
      ring.rotation.x = Math.PI / 5;
      ring.castShadow = true;
      const core = new THREE.Mesh(this.puOrbGeo, this.puBoltMat);
      core.scale.setScalar(0.45);
      iconGroup.add(ring, core);
    }

    group.add(iconGroup);
    return group;
  }

  private syncPowerUps(engine: PaperEngine): void {
    const activeIds = this.activePowerUpIds;
    activeIds.clear();

    for (const pu of engine.powerUps) {
      activeIds.add(pu.id);
      let meshGroup = this.powerUpMeshes.get(pu.id);
      if (!meshGroup) {
        meshGroup = this.createPowerUpMesh(pu.type);
        this.powerUpMeshes.set(pu.id, meshGroup);
        this.powerUpGroup.add(meshGroup);
      }

      meshGroup.position.set(pu.x, 0, pu.z);
      const icon = meshGroup.getObjectByName('icon');
      if (icon) {
        icon.position.y = 1.65 + Math.sin(this.elapsed * 3.2 + pu.id) * 0.28;
        icon.rotation.y = this.elapsed * 1.8 + pu.id;
      }
    }

    for (const [id, meshGroup] of this.powerUpMeshes) {
      if (!activeIds.has(id)) {
        this.powerUpGroup.remove(meshGroup);
        this.powerUpMeshes.delete(id);
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / sw.maxAge;
      const eased = 1 - (1 - t) * (1 - t);
      const scale = 1 + eased * (sw.maxRadius - 1);
      sw.mesh.scale.setScalar(scale);
      sw.mat.opacity = (1 - t) * sw.startOpacity;
    }
  }

  private hardResetTrail(vis: PlayerVisual): void {
    vis.ribbonPos.fill(0);
    vis.ribbonCorePos.fill(0);
    vis.trenchPos.fill(0);
    vis.tailStreakPos.fill(0);
    vis.tailStreakCorePos.fill(0);
    vis.tailStreakCoords.fill(0);
    vis.tailStreakCount = 0;
    vis.lastRecordedX = Number.NaN;
    vis.lastRecordedZ = Number.NaN;
    vis.wasTrailing = false;

    (vis.ribbonGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.ribbonCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.trenchGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.tailStreakGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.tailStreakCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    vis.ribbonGeo.setDrawRange(0, 0);
    vis.ribbonCoreGeo.setDrawRange(0, 0);
    vis.trenchGeo.setDrawRange(0, 0);
    vis.tailStreakGeo.setDrawRange(0, 0);
    vis.tailStreakCoreGeo.setDrawRange(0, 0);

    vis.ribbonMesh.visible = false;
    vis.ribbonCoreMesh.visible = false;
    vis.trenchMesh.visible = false;
    vis.tailStreakMesh.visible = false;
    vis.tailStreakCoreMesh.visible = false;
  }

  private updateRibbonMesh(vis: PlayerVisual, p: PaperPlayer): void {
    const pts = p.trailPoints;
    const isTrailing = pts.length >= 2;
    if (!isTrailing) {
      if (vis.wasTrailing || vis.ribbonMesh.visible || vis.ribbonCoreMesh.visible) {
        this.hardResetTrail(vis);
      }
      return;
    }

    if (!vis.wasTrailing) {
      // Transitioned from inside-turf to outside-turf: ensure clean vertex state
      vis.ribbonPos.fill(0);
      vis.ribbonCorePos.fill(0);
      vis.wasTrailing = true;
    }

    const MAX_SEGMENT_GAP = 12;
    const MAX_SEGMENT_GAP_SQ = MAX_SEGMENT_GAP * MAX_SEGMENT_GAP;

    // Build contiguous linear polyline [oldest ... newest] strictly from recorded trailPoints
    // (never append a synthetic bridge vertex from lastExitPoint to player.position)
    const startIdx = Math.max(0, pts.length - MAX_RIBBON_SEGMENTS);
    const activeCount = pts.length - startIdx;
    let smoothCount = 0;
    const subdivs = activeCount > 2 && activeCount * 2 <= MAX_RIBBON_SEGMENTS ? 2 : 1;

    for (let i = startIdx; i < pts.length - 1 && smoothCount < MAX_RIBBON_SEGMENTS; i++) {
      const p0x = i > startIdx ? pts[i - 1].x : pts[startIdx].x;
      const p0z = i > startIdx ? pts[i - 1].z : pts[startIdx].z;
      const p1x = pts[i].x;
      const p1z = pts[i].z;
      const p2x = pts[i + 1].x;
      const p2z = pts[i + 1].z;
      const p3x = i + 2 < pts.length ? pts[i + 2].x : p2x;
      const p3z = i + 2 < pts.length ? pts[i + 2].z : p2z;

      const stepGapSq = (p2x - p1x) * (p2x - p1x) + (p2z - p1z) * (p2z - p1z);
      const allowSubdiv =
        subdivs > 1 &&
        Number.isFinite(stepGapSq) &&
        stepGapSq <= MAX_SEGMENT_GAP_SQ &&
        smoothCount + subdivs < MAX_RIBBON_SEGMENTS;

      const localSubdivs = allowSubdiv ? subdivs : 1;
      for (let s = 0; s < localSubdivs && smoothCount < MAX_RIBBON_SEGMENTS; s++) {
        const t = s / localSubdivs;
        if (t === 0) {
          _smoothTrailX[smoothCount] = p1x;
          _smoothTrailZ[smoothCount] = p1z;
        } else {
          const t2 = t * t;
          const t3 = t2 * t;
          _smoothTrailX[smoothCount] =
            0.5 *
            (2 * p1x +
              (-p0x + p2x) * t +
              (2 * p0x - 5 * p1x + 4 * p2x - p3x) * t2 +
              (-p0x + 3 * p1x - 3 * p2x + p3x) * t3);
          _smoothTrailZ[smoothCount] =
            0.5 *
            (2 * p1z +
              (-p0z + p2z) * t +
              (2 * p0z - 5 * p1z + 4 * p2z - p3z) * t2 +
              (-p0z + 3 * p1z - 3 * p2z + p3z) * t3);
        }
        smoothCount++;
      }
    }
    const lastPt = pts[pts.length - 1];
    _smoothTrailX[smoothCount] = lastPt.x;
    _smoothTrailZ[smoothCount] = lastPt.z;
    smoothCount++;

    // Compact/deduplicate overlapping smooth samples in-place so adjacent quads share clean endpoints
    let cleanCount = 0;
    for (let i = 0; i < smoothCount; i++) {
      const sx = _smoothTrailX[i];
      const sz = _smoothTrailZ[i];
      if (!Number.isFinite(sx) || !Number.isFinite(sz)) continue;
      if (cleanCount === 0) {
        _smoothTrailX[cleanCount] = sx;
        _smoothTrailZ[cleanCount] = sz;
        cleanCount++;
      } else {
        const dx = sx - _smoothTrailX[cleanCount - 1];
        const dz = sz - _smoothTrailZ[cleanCount - 1];
        const dSq = dx * dx + dz * dz;
        const minStepSq = i === smoothCount - 1 ? 1e-4 : 0.025;
        if (dSq >= minStepSq) {
          _smoothTrailX[cleanCount] = sx;
          _smoothTrailZ[cleanCount] = sz;
          cleanCount++;
        }
      }
    }
    smoothCount = cleanCount;

    vis.lastRecordedX = lastPt.x;
    vis.lastRecordedZ = lastPt.z;
    vis.ribbonMesh.visible = true;
    vis.ribbonCoreMesh.visible = true;
    vis.trenchMesh.visible = !p.isBot && this.activeBiomeId === 'grass';

    const pos = vis.ribbonPos;
    const corePos = vis.ribbonCorePos;
    const trenchPos = vis.trenchPos;
    const boosted = p.speedTimer > 0 || p.dashTimer > 0;
    const halfWidth = boosted ? 1.05 : 0.82;
    const coreHalf = halfWidth * 0.38;
    const outerY = 0.12;
    const innerY = 0.17;

    const debugEnabled =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { __trailDebug?: boolean }).__trailDebug);
    let maxGapFound = 0;

    let segIdx = 0;
    const totalSmoothSegs = smoothCount - 1;
    for (let i = 0; i < totalSmoothSegs && segIdx < MAX_RIBBON_SEGMENTS; i++) {
      const ax = _smoothTrailX[i];
      const az = _smoothTrailZ[i];
      const bx = _smoothTrailX[i + 1];
      const bz = _smoothTrailZ[i + 1];

      const segDx = bx - ax;
      const segDz = bz - az;
      const segLenSq = segDx * segDx + segDz * segDz;
      if (segLenSq < 1e-6) {
        continue;
      }

      // Split trail on discontinuous gaps/teleports instead of bridging with a quad
      if (segLenSq > MAX_SEGMENT_GAP_SQ) {
        const gapDist = Math.sqrt(segLenSq);
        if (gapDist > maxGapFound) maxGapFound = gapDist;
        if (debugEnabled) {
          console.warn('[trailDebug] gap > threshold', {
            playerId: p.id,
            pointCount: pts.length,
            headIdx: pts.length,
            gap: Number(gapDist.toFixed(2)),
          });
        }
        continue;
      }

      const segLen = Math.sqrt(segLenSq);
      const dirX = segDx / segLen;
      const dirZ = segDz / segLen;

      const prevX = i > 0 ? _smoothTrailX[i - 1] : ax;
      const prevZ = i > 0 ? _smoothTrailZ[i - 1] : az;
      const nextX = i + 2 < smoothCount ? _smoothTrailX[i + 2] : bx;
      const nextZ = i + 2 < smoothCount ? _smoothTrailZ[i + 2] : bz;

      let t1x = bx - prevX;
      let t1z = bz - prevZ;
      const l1Sq = t1x * t1x + t1z * t1z;
      if (l1Sq < 1e-6 || l1Sq > MAX_SEGMENT_GAP_SQ * 4) {
        t1x = dirX;
        t1z = dirZ;
      } else {
        const l1 = Math.sqrt(l1Sq);
        t1x /= l1;
        t1z /= l1;
      }

      let t2x = nextX - ax;
      let t2z = nextZ - az;
      const l2Sq = t2x * t2x + t2z * t2z;
      if (l2Sq < 1e-6 || l2Sq > MAX_SEGMENT_GAP_SQ * 4) {
        t2x = dirX;
        t2z = dirZ;
      } else {
        const l2 = Math.sqrt(l2Sq);
        t2x /= l2;
        t2z /= l2;
      }

      // Guard sharp turns so quads never twist into a triangular bowtie spike
      if (t1x * t2x + t1z * t2z < 0.25) {
        t1x = dirX;
        t1z = dirZ;
        t2x = dirX;
        t2z = dirZ;
      }

      const w1 = halfWidth;
      const w2 = halfWidth;
      const cw1 = coreHalf;
      const cw2 = coreHalf;

      const n1x = -t1z * w1;
      const n1z = t1x * w1;
      const n2x = -t2z * w2;
      const n2z = t2x * w2;

      const c1x = -t1z * cw1;
      const c1z = t1x * cw1;
      const c2x = -t2z * cw2;
      const c2z = t2x * cw2;

      // Wide glowing feathered ribbon band tracking curved player path
      const base = segIdx * 12;
      pos[base] = ax - n1x;
      pos[base + 1] = outerY;
      pos[base + 2] = az - n1z;
      pos[base + 3] = ax + n1x;
      pos[base + 4] = outerY;
      pos[base + 5] = az + n1z;
      pos[base + 6] = bx - n2x;
      pos[base + 7] = outerY;
      pos[base + 8] = bz - n2z;
      pos[base + 9] = bx + n2x;
      pos[base + 10] = outerY;
      pos[base + 11] = bz + n2z;

      // Raised vibrant glowing inner ridge
      corePos[base] = ax - c1x;
      corePos[base + 1] = innerY;
      corePos[base + 2] = az - c1z;
      corePos[base + 3] = ax + c1x;
      corePos[base + 4] = innerY;
      corePos[base + 5] = az + c1z;
      corePos[base + 6] = bx - c2x;
      corePos[base + 7] = innerY;
      corePos[base + 8] = bz - c2z;
      corePos[base + 9] = bx + c2x;
      corePos[base + 10] = innerY;
      corePos[base + 11] = bz + c2z;

      if (!p.isBot) {
        const tn1x = n1x * 1.18;
        const tn1z = n1z * 1.18;
        const tn2x = n2x * 1.18;
        const tn2z = n2z * 1.18;
        trenchPos[base] = ax - tn1x;
        trenchPos[base + 1] = 0;
        trenchPos[base + 2] = az - tn1z;
        trenchPos[base + 3] = ax + tn1x;
        trenchPos[base + 4] = 0;
        trenchPos[base + 5] = az + tn1z;
        trenchPos[base + 6] = bx - tn2x;
        trenchPos[base + 7] = 0;
        trenchPos[base + 8] = bz - tn2z;
        trenchPos[base + 9] = bx + tn2x;
        trenchPos[base + 10] = 0;
        trenchPos[base + 11] = bz + tn2z;
      }
      segIdx++;
    }

    if (debugEnabled && !p.isBot && Math.floor(this.elapsed * 4) !== Math.floor((this.elapsed - 0.016) * 4)) {
      console.log('[trailDebug]', {
        pointCount: pts.length,
        headIdx: pts.length,
        segCount: segIdx,
        maxGap: Number(maxGapFound.toFixed(2)),
      });
    }

    (vis.ribbonGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    vis.ribbonGeo.setDrawRange(0, segIdx * 6);
    (vis.ribbonCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    vis.ribbonCoreGeo.setDrawRange(0, segIdx * 6);
    if (!p.isBot) {
      (vis.trenchGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      vis.trenchGeo.setDrawRange(0, segIdx * 6);
    }
  }

  private updateCheekLightningArcs(
    vis: PlayerVisual,
    p: PaperPlayer,
    intensity: number,
    wx: number,
    wz: number,
    bobOffset: number,
    dt: number
  ): void {
    vis.cheekArcOuterMesh.visible = true;
    vis.cheekArcCoreMesh.visible = true;

    const flickerTick = Math.floor(this.elapsed * 28) + p.id * 31;
    const isSurging = intensity > 1.0;
    const branchCount = isSurging ? CHEEK_ARC_BRANCHES : 2;
    const reach = 1.05 * intensity;
    const outerHalf = isSurging ? 0.13 : 0.085;
    const coreHalf = outerHalf * 0.42;

    const pos = vis.cheekArcOuterPos;
    const col = vis.cheekArcOuterCol;
    const corePos = vis.cheekArcCorePos;

    for (let b = 0; b < branchCount; b++) {
      const side = b % 2 === 0 ? -1 : 1; // leftCheek (-1) / rightCheek (+1)
      const isFork = b >= 2;
      const seedBase = flickerTick * 17 + b * 97;

      const anchorX = side * 0.58;
      const anchorY = -0.17;
      const anchorZ = -1.08;
      const forkElev = isFork ? 0.48 : 0.26;
      const branchLen = isFork ? reach * 0.85 : reach;

      for (let s = 0; s <= CHEEK_ARC_SEGS; s++) {
        const u = s / CHEEK_ARC_SEGS;
        const env = Math.sin(u * Math.PI);
        const h1 = hashStep(seedBase + s * 13) - 0.5;
        const h2 = hashStep(seedBase + s * 29 + 7) - 0.5;

        const jagY = h1 * env * 0.58 * intensity;
        const jagZ = h2 * env * 0.46 * intensity;

        // Flare outward past cube corners first before sweeping backward along both flanks
        const px = anchorX + side * Math.pow(u, 0.72) * (branchLen + 0.55);
        const py = anchorY + u * forkElev + jagY;
        const pz =
          anchorZ -
          Math.sin(u * Math.PI) * 0.28 +
          u * u * (isFork ? 0.58 : 0.96) +
          jagZ;

        const taper = 1 - 0.62 * u;
        const ow = outerHalf * taper;
        const cw = coreHalf * taper;

        const vIdx = b * CHEEK_ARC_STRIDE + s * 2;
        const p3 = vIdx * 3;
        const dy = ow * 0.74;
        const dz = ow * 0.68;

        pos[p3] = px;
        pos[p3 + 1] = py - dy;
        pos[p3 + 2] = pz - dz;
        pos[p3 + 3] = px;
        pos[p3 + 4] = py + dy;
        pos[p3 + 5] = pz + dz;

        const cdy = cw * 0.74;
        const cdz = cw * 0.68;
        corePos[p3] = px;
        corePos[p3 + 1] = py - cdy;
        corePos[p3 + 2] = pz - cdz;
        corePos[p3 + 3] = px;
        corePos[p3 + 4] = py + cdy;
        corePos[p3 + 5] = pz + cdz;

        // Blend electric cyan (#38bdf8) and warm amber (#fbbf24) across nodes
        const blendCyan = hashStep(seedBase + s * 3) > 0.44 ? 1 : 0;
        const fade = 1 - u * 0.35;
        const cr = (blendCyan ? 0.32 : 1.0) * fade;
        const cg = (blendCyan ? 0.85 : 0.82) * fade;
        const cb = (blendCyan ? 1.0 : 0.24) * fade;
        col[p3] = cr;
        col[p3 + 1] = cg;
        col[p3 + 2] = cb;
        col[p3 + 3] = cr;
        col[p3 + 4] = cg;
        col[p3 + 5] = cb;
      }
    }

    const drawVerts = branchCount * CHEEK_ARC_SEGS * 6;
    (vis.cheekArcOuterGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.cheekArcOuterGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    vis.cheekArcOuterGeo.setDrawRange(0, drawVerts);
    (vis.cheekArcCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    vis.cheekArcCoreGeo.setDrawRange(0, drawVerts);

    // Pooled cheek & tail electric sparks (rate controlled by CHEEK_SPARK_SPAWN_RATE)
    const qualityMult = this.quality === 'high' ? 1 : 0.4;
    const rate = CHEEK_SPARK_SPAWN_RATE * (isSurging ? 1.0 : 0.28) * qualityMult;
    vis.sparkCooldown -= dt;
    if (rate > 0 && vis.sparkCooldown <= 0) {
      vis.sparkCooldown = 1 / rate;
      const cosA = Math.cos(vis.visualAngle);
      const sinA = Math.sin(vis.visualAngle);
      const rightX = -sinA;
      const rightZ = cosA;
      const side = Math.random() < 0.5 ? -1 : 1;
      const sx = wx + cosA * 0.95 + rightX * (side * 0.85);
      const sz = wz + sinA * 0.95 + rightZ * (side * 0.85);
      const sy = 1.12 + bobOffset;
      const sparkColor = Math.random() < 0.38 ? '#38bdf8' : Math.random() < 0.5 ? '#fde047' : '#fffbeb';
      this.spawnElectricSpark(
        sx,
        sy,
        sz,
        rightX * side * (3.5 + Math.random() * 4.0) - cosA * 2.5,
        2.2 + Math.random() * 3.8,
        rightZ * side * (3.5 + Math.random() * 4.0) - sinA * 2.5,
        sparkColor,
        isSurging ? 0.28 : 0.2
      );
    }
  }

  private updateTailEnergyStreak(
    vis: PlayerVisual,
    p: PaperPlayer,
    wx: number,
    wz: number,
    bobOffset: number,
    intensity: number
  ): void {
    const cosA = Math.cos(vis.visualAngle);
    const sinA = Math.sin(vis.visualAngle);
    const backX = -cosA;
    const backZ = -sinA;
    const rightX = -sinA;
    const rightZ = cosA;

    const tailSwish = Math.sin(this.elapsed * 9.5 + p.id) * 0.14;
    const headX = wx + backX * 1.52 + rightX * (0.08 + tailSwish);
    const headZ = wz + backZ * 1.52 + rightZ * (0.08 + tailSwish);
    const headY = 1.44 + bobOffset * 0.7;

    const coords = vis.tailStreakCoords;
    if (vis.tailStreakCount === 0) {
      coords[0] = headX;
      coords[1] = headY;
      coords[2] = headZ;
      vis.tailStreakCount = 1;
    } else {
      const dx = headX - coords[0];
      const dz = headZ - coords[2];
      const d2 = dx * dx + dz * dz;
      if (!Number.isFinite(d2) || d2 > 16) {
        // Respawn/teleport reset so wake never stretches across the map
        coords[0] = headX;
        coords[1] = headY;
        coords[2] = headZ;
        vis.tailStreakCount = 1;
      } else if (d2 >= 0.09) {
        const moveCount = Math.min(vis.tailStreakCount, TAIL_STREAK_PTS - 1);
        for (let i = moveCount; i >= 1; i--) {
          const dst = i * 3;
          const src = (i - 1) * 3;
          coords[dst] = coords[src];
          coords[dst + 1] = coords[src + 1];
          coords[dst + 2] = coords[src + 2];
        }
        coords[0] = headX;
        coords[1] = headY;
        coords[2] = headZ;
        vis.tailStreakCount = Math.min(TAIL_STREAK_PTS, vis.tailStreakCount + 1);
      }
    }

    const n = vis.tailStreakCount;
    if (n < 2) {
      vis.tailStreakMesh.visible = false;
      vis.tailStreakCoreMesh.visible = false;
      vis.tailStreakGeo.setDrawRange(0, 0);
      vis.tailStreakCoreGeo.setDrawRange(0, 0);
      return;
    }

    vis.tailStreakMesh.visible = true;
    vis.tailStreakCoreMesh.visible = true;

    const isSurging = intensity > 1.0;
    const maxHalf = isSurging ? 0.56 : 0.36;
    const maxCoreHalf = maxHalf * 0.42;

    const pos = vis.tailStreakPos;
    const col = vis.tailStreakCol;
    const corePos = vis.tailStreakCorePos;
    const coreCol = vis.tailStreakCoreCol;

    for (let i = 0; i < n; i++) {
      const c3 = i * 3;
      const px = coords[c3];
      const py = coords[c3 + 1];
      const pz = coords[c3 + 2];

      const ax = i > 0 ? coords[(i - 1) * 3] : px;
      const az = i > 0 ? coords[(i - 1) * 3 + 2] : pz;
      const bx = i + 1 < n ? coords[(i + 1) * 3] : px;
      const bz = i + 1 < n ? coords[(i + 1) * 3 + 2] : pz;

      let tx = bx - ax;
      let tz = bz - az;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      const nx = -tz;
      const nz = tx;
      const u = i / (n - 1);
      const fade = (1 - u) * (1 - u);
      const hw = maxHalf * (1 - u * 0.85);
      const cw = maxCoreHalf * (1 - u * 0.88);

      const v6 = i * 6;
      pos[v6] = px - nx * hw;
      pos[v6 + 1] = py;
      pos[v6 + 2] = pz - nz * hw;
      pos[v6 + 3] = px + nx * hw;
      pos[v6 + 4] = py;
      pos[v6 + 5] = pz + nz * hw;

      corePos[v6] = px - nx * cw;
      corePos[v6 + 1] = py + 0.03;
      corePos[v6 + 2] = pz - nz * cw;
      corePos[v6 + 3] = px + nx * cw;
      corePos[v6 + 4] = py + 0.03;
      corePos[v6 + 5] = pz + nz * cw;

      const gain = isSurging ? 1.0 : 0.72;
      const r = fade * gain;
      const g = fade * 0.86 * gain;
      const b = fade * 0.28 * gain;
      col[v6] = r;
      col[v6 + 1] = g;
      col[v6 + 2] = b;
      col[v6 + 3] = r;
      col[v6 + 4] = g;
      col[v6 + 5] = b;

      const cr = fade * gain;
      const cg = fade * 0.97 * gain;
      const cb = fade * 0.84 * gain;
      coreCol[v6] = cr;
      coreCol[v6 + 1] = cg;
      coreCol[v6 + 2] = cb;
      coreCol[v6 + 3] = cr;
      coreCol[v6 + 4] = cg;
      coreCol[v6 + 5] = cb;
    }

    const drawIndices = (n - 1) * 6;
    (vis.tailStreakGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.tailStreakGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    vis.tailStreakGeo.setDrawRange(0, drawIndices);
    (vis.tailStreakCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (vis.tailStreakCoreGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    vis.tailStreakCoreGeo.setDrawRange(0, drawIndices);
  }

  private spawnBreathPuff(
    wx: number,
    wy: number,
    wz: number,
    fwdX: number,
    fwdZ: number,
    energized: boolean,
    palette: 'frost' | 'sand' = 'frost'
  ): void {
    let slotIndex = -1;
    let oldest = Infinity;
    for (let i = 0; i < MAX_BREATH_PARTICLES; i++) {
      if (!this.breathParticles[i].active) {
        slotIndex = i;
        break;
      }
      if (this.breathParticles[i].life < oldest) {
        oldest = this.breathParticles[i].life;
        slotIndex = i;
      }
    }
    if (slotIndex < 0) return;

    const bp = this.breathParticles[slotIndex];
    const sideX = -fwdZ;
    const sideZ = fwdX;
    const lateral = (Math.random() - 0.5) * (energized ? 3.2 : 2.1);
    const speed = (energized ? 8.8 : 5.4) + Math.random() * 2.6;
    const isSparkle = Math.random() < (energized ? 0.45 : 0.35);

    bp.active = true;
    bp.x = wx;
    bp.y = wy;
    bp.z = wz;
    bp.vx = fwdX * speed + sideX * lateral;
    bp.vy = (energized ? 1.55 : 1.05) + (Math.random() - 0.25) * 1.1;
    bp.vz = fwdZ * speed + sideZ * lateral;
    bp.swirlFreq = palette === 'sand' ? 7 + Math.random() * 6 : 5 + Math.random() * 5;
    bp.swirlPhase = Math.random() * Math.PI * 2;
    bp.swirlAmp = energized ? 2.4 : palette === 'sand' ? 1.65 : 1.35;
    bp.rx = Math.random() * Math.PI;
    bp.ry = Math.random() * Math.PI;
    bp.maxLife = (energized ? 0.72 : 0.56) + Math.random() * 0.22;
    bp.life = bp.maxLife;
    bp.baseScale = isSparkle
      ? (energized ? 0.85 : 0.65) + Math.random() * 0.35
      : (energized ? 1.55 : 1.15) + Math.random() * 0.55;

    if (palette === 'sand') {
      this.tmpColor.setHex(
        isSparkle ? 0xfef3c7 : Math.random() < 0.5 ? 0xfde68a : 0xf59e0b
      );
    } else {
      this.tmpColor.setHex(
        isSparkle ? 0xffffff : Math.random() < 0.5 ? 0xe0f2fe : 0xbae6fd
      );
    }
    this.breathMesh.setColorAt(slotIndex, this.tmpColor);
    if (this.breathMesh.instanceColor) this.breathMesh.instanceColor.needsUpdate = true;
  }

  private updateBreathParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < MAX_BREATH_PARTICLES; i++) {
      const bp = this.breathParticles[i];
      if (!bp.active) continue;

      bp.life -= dt;
      if (bp.life <= 0) {
        bp.active = false;
        this.breathMesh.setMatrixAt(i, this.zeroMatrix);
        anyActive = true;
        continue;
      }

      const age = bp.maxLife - bp.life;
      const swirl = Math.sin(age * bp.swirlFreq + bp.swirlPhase) * bp.swirlAmp;
      bp.x += (bp.vx + swirl * 0.45) * dt;
      bp.y += bp.vy * dt;
      bp.z += (bp.vz - swirl * 0.45) * dt;
      bp.vx *= 1 - Math.min(0.6, dt * 1.8);
      bp.vz *= 1 - Math.min(0.6, dt * 1.8);
      bp.rx += 4.5 * dt;
      bp.ry += 5.5 * dt;

      const t = bp.life / bp.maxLife;
      // Puff expands softly out of Yeti's mouth then shrinks cleanly into air
      const envelope = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * Math.min(1, (1 - t) * 5 + 0.35);
      const s = Math.max(0.04, bp.baseScale * envelope);

      this.dummy.position.set(bp.x, bp.y, bp.z);
      this.dummy.rotation.set(bp.rx, bp.ry, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.breathMesh.setMatrixAt(i, this.dummy.matrix);
      anyActive = true;
    }
    if (anyActive) {
      this.breathMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, this.zeroMatrix);
        anyActive = true;
        continue;
      }

      p.vy -= (p.isConfetti ? 20 : 30) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.14) {
        p.y = 0.14;
        p.vy *= -0.3;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      p.rx += 7 * dt;
      p.ry += 6 * dt;
      p.rz += 5 * dt;

      const s = p.size * Math.max(0.05, p.life / p.maxLife);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.set(s, p.isConfetti ? s : s * 5.8, s);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      anyActive = true;
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateCamera(engine: PaperEngine, dt: number): void {
    const player = engine.getPlayer();
    const followPlayer =
      player !== null &&
      player.alive &&
      (engine.phase === 'playing' || engine.phase === 'level_clear');

    if (followPlayer && !this.wasFollowingPlayer) {
      this.playZoomTimer = 0.75;
    }
    this.wasFollowingPlayer = followPlayer;
    if (this.playZoomTimer > 0) {
      this.playZoomTimer = Math.max(0, this.playZoomTimer - dt);
    }

    let targetX = 0;
    let targetZ = 0;
    if (followPlayer && player) {
      const focusVis = this.playerVisuals.get(player.id);
      if (focusVis && focusVis.hasVisualPose) {
        targetX = focusVis.visualX;
        targetZ = focusVis.visualZ;
      } else {
        targetX = player.x;
        targetZ = player.z;
      }
    } else {
      // Decoupled aerial overview orbit: never track bots on Menu or inactive post-match screens
      this.menuOrbitAngle = (this.menuOrbitAngle + MENU_ORBIT_SPEED * dt) % (Math.PI * 2);
      targetX = Math.sin(this.menuOrbitAngle * 0.7) * 6.5;
      targetZ = Math.cos(this.menuOrbitAngle * 0.5) * 6.5;
    }

    const desiredFogNear = followPlayer
      ? this.activeBiomeId === 'ice'
        ? 250
        : 220
      : this.activeBiomeId === 'ice'
        ? 320
        : 290;
    const desiredFogFar = followPlayer
      ? this.activeBiomeId === 'ice'
        ? 620
        : 560
      : this.activeBiomeId === 'ice'
        ? 740
        : 700;

    if (!this.hasCamPose) {
      this.hasCamPose = true;
      this.fog.near = desiredFogNear;
      this.fog.far = desiredFogFar;
      this.camTarget.set(targetX, 0, targetZ);
      const playerTerrPct =
        followPlayer && player
          ? (engine.territoryCounts[player.id] / Math.max(1, engine.totalPlayablePixels)) * 100
          : 0;
      const targetZoomMult =
        followPlayer && player
          ? 1 +
            (player.dashTimer > 0 ? 0.1 : 0) +
            Math.min(0.16, (playerTerrPct / 100) * 0.22)
          : 1;
      this.dynamicCamZoom = THREE.MathUtils.damp(this.dynamicCamZoom, targetZoomMult, 4.5, dt);

      const camScaleXZ =
        (this.isPortraitAspect ? 1.24 : this.isCompactMobile ? 1.22 : 1) *
        this.dynamicCamZoom;
      const camScaleY =
        (this.isPortraitAspect ? 1.42 : this.isCompactMobile ? 1.22 : 1) *
        this.dynamicCamZoom;
      if (followPlayer) {
        this.desiredCamPos.set(
          this.camTarget.x + this.camOffset.x * camScaleXZ,
          this.camOffset.y * camScaleY,
          this.camTarget.z + this.camOffset.z * camScaleXZ
        );
      } else {
        this.desiredCamPos.set(
          targetX + Math.sin(this.menuOrbitAngle) * MENU_ORBIT_RADIUS,
          MENU_ORBIT_HEIGHT,
          targetZ + Math.cos(this.menuOrbitAngle) * MENU_ORBIT_RADIUS
        );
      }
      this.camera.position.copy(this.desiredCamPos);
    } else {
      this.fog.near = THREE.MathUtils.damp(this.fog.near, desiredFogNear, 4.5, dt);
      this.fog.far = THREE.MathUtils.damp(this.fog.far, desiredFogFar, 4.5, dt);

      const zoomProgress = 1 - this.playZoomTimer / 0.75;
      const targetLambda = followPlayer ? 5.5 + zoomProgress * 6.5 : 3.2;
      const camLambda = followPlayer ? 4.8 + zoomProgress * 11.2 : 3.6;

      this.camTarget.x = THREE.MathUtils.damp(this.camTarget.x, targetX, targetLambda, dt);
      this.camTarget.z = THREE.MathUtils.damp(this.camTarget.z, targetZ, targetLambda, dt);

      const playerTerrPct =
        followPlayer && player
          ? (engine.territoryCounts[player.id] / Math.max(1, engine.totalPlayablePixels)) * 100
          : 0;
      const targetZoomMult =
        followPlayer && player
          ? 1 +
            (player.dashTimer > 0 ? 0.1 : 0) +
            Math.min(0.16, (playerTerrPct / 100) * 0.22)
          : 1;
      this.dynamicCamZoom = THREE.MathUtils.damp(this.dynamicCamZoom, targetZoomMult, 4.5, dt);

      const camScaleXZ =
        (this.isPortraitAspect ? 1.24 : this.isCompactMobile ? 1.22 : 1) *
        this.dynamicCamZoom;
      const camScaleY =
        (this.isPortraitAspect ? 1.42 : this.isCompactMobile ? 1.22 : 1) *
        this.dynamicCamZoom;
      if (followPlayer) {
        this.desiredCamPos.set(
          this.camTarget.x + this.camOffset.x * camScaleXZ,
          this.camOffset.y * camScaleY,
          this.camTarget.z + this.camOffset.z * camScaleXZ
        );
      } else {
        this.desiredCamPos.set(
          targetX + Math.sin(this.menuOrbitAngle) * MENU_ORBIT_RADIUS,
          MENU_ORBIT_HEIGHT,
          targetZ + Math.cos(this.menuOrbitAngle) * MENU_ORBIT_RADIUS
        );
      }

      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.desiredCamPos.x,
        camLambda,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.desiredCamPos.y,
        camLambda,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.desiredCamPos.z,
        camLambda,
        dt
      );
    }

    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);
      const decay = this.cameraShakeTimer / Math.max(0.01, this.cameraShakeDuration);
      const amp = this.cameraShakeAmp * decay * decay;
      this.camera.position.x += Math.sin(this.elapsed * 58) * amp;
      this.camera.position.y += Math.cos(this.elapsed * 47) * amp * 0.55;
      this.camera.position.z += Math.sin(this.elapsed * 51 + 1.1) * amp;
    }

    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z);

    this.dirLight.position.set(this.camTarget.x + 30, 50, this.camTarget.z + 15);
    this.dirLight.target.position.set(this.camTarget.x, 0, this.camTarget.z);
    this.dirLight.target.updateMatrixWorld();
  }

  private updateSnow(dt: number): void {
    if (!this.snowMesh.visible) return;
    const cx = this.camTarget.x;
    const cz = this.camTarget.z;
    const isDesert = this.activeBiomeId === 'desert';
    const isCyber = this.activeBiomeId === 'cyber';

    for (let i = 0; i < MAX_SNOW_FLAKES; i++) {
      const f = this.snowFlakes[i];
      if (isCyber) {
        // Gentle drifting cyber motes biased toward outer margin / canopy height
        f.oy += (0.85 + (f.vy - 1.6) * 0.4) * dt;
        f.ox += Math.sin(this.elapsed * 1.1 + f.driftPhase) * 0.9 * dt;
        f.oz += Math.cos(this.elapsed * 0.9 + f.driftPhase) * 0.9 * dt;
        if (f.oy > 16) {
          const ang = f.driftPhase + this.elapsed * 0.25;
          const rimR = 30 + (i % 15) * 1.4;
          f.ox = Math.cos(ang) * rimR;
          f.oz = Math.sin(ang) * rimR;
          f.oy = 0.35;
        }
        this.dummy.position.set(cx + f.ox, f.oy, cz + f.oz);
        this.dummy.rotation.set(0, this.elapsed * 1.4 + f.driftPhase, 0);
        this.dummy.scale.setScalar(f.scale * 0.68);
      } else if (isDesert) {
        // Low golden dust motes drifting across sunlit sand dunes
        f.ox += (4.8 + Math.sin(this.elapsed * 1.1 + f.driftPhase) * 1.4) * dt;
        f.oz += (2.4 + Math.cos(this.elapsed * 0.9 + f.driftPhase) * 1.1) * dt;
        f.oy += Math.sin(this.elapsed * 2.1 + f.driftPhase) * 0.45 * dt;
        if (f.oy > 5.8) f.oy = 0.35 + (f.oy % 5.0);
        if (f.oy < 0.25) f.oy += 5.2;
        if (f.ox > 45) f.ox -= 90;
        if (f.oz > 45) f.oz -= 90;
        this.dummy.position.set(cx + f.ox, f.oy, cz + f.oz);
        this.dummy.rotation.set(
          this.elapsed * 0.9 + f.driftPhase,
          this.elapsed * 1.4 + f.driftPhase,
          0
        );
        this.dummy.scale.set(f.scale * 0.78, f.scale * 0.56, f.scale * 0.78);
      } else {
        f.oy -= f.vy * dt;
        f.ox += Math.sin(this.elapsed * 1.4 + f.driftPhase) * 1.8 * dt;
        f.oz += Math.cos(this.elapsed * 1.1 + f.driftPhase) * 1.2 * dt;
        if (f.oy < 0.25) {
          f.oy = 22;
          f.ox = (Math.random() - 0.5) * 90;
          f.oz = (Math.random() - 0.5) * 90;
        }
        this.dummy.position.set(cx + f.ox, f.oy, cz + f.oz);
        this.dummy.rotation.set(
          this.elapsed * 1.2 + f.driftPhase,
          this.elapsed * 1.8 + f.driftPhase,
          0
        );
        this.dummy.scale.setScalar(f.scale);
      }
      this.dummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
  }

  getRenderInfo(): { calls: number; triangles: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.clearShockwaves();
    this.biomeTextures.clear();

    for (const vis of this.playerVisuals.values()) {
      if (vis.yetiRig) disposeYetiRig(vis.yetiRig);
      if (vis.camelRig) disposeCamelRig(vis.camelRig);
    }

    for (const g of this.arenaDynamicGeometries) g.dispose();
    this.biomeAtmosphere.dispose();
    this.loopGhostGuide.dispose();
    this.juicyParticles.dispose();
    for (const g of this.disposableGeometries) g.dispose();
    for (const m of this.disposableMaterials) m.dispose();
    for (const t of this.disposableTextures) t.dispose();

    this.particleMesh.dispose();
    this.breathMesh.dispose();
    this.snowMesh.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
