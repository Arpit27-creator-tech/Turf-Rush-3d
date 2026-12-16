import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Bolt, Snowflake, Sparkles, Sun, Zap } from 'lucide-react';
import type { RevealAdvanceResult, RevealCharacterDef } from '../game/characterReveal';
import type { CharacterMeshKind, FaceStyle } from '../game/cosmetics';
import { computeRevealClipY } from '../game/characterReveal';
import { animateCamelRig, createCamelRig, disposeCamelRig, type CamelRig } from '../renderer/camelModel';
import { animateYetiRig, createYetiRig, disposeYetiRig, type YetiRig } from '../renderer/yetiModel';

interface CharacterUnlockModalProps {
  reveal: RevealAdvanceResult;
  levelNumber: number;
  onConfirm: () => void;
  onContinueEndless?: () => void;
}

const ARC_BRANCHES = 4;
const ARC_SEGS = 6;
const ARC_STRIDE = (ARC_SEGS + 1) * 2;
const ARC_VERTS = ARC_BRANCHES * ARC_STRIDE;

function hashNoise(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x ^= x >>> 16;
  return ((x >>> 0) % 1000) / 1000;
}

function createPreviewFaceTexture(style: FaceStyle): THREE.CanvasTexture {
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
  } else {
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

function createBoltGeo(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.14, 0.9);
  shape.lineTo(-0.52, 0.04);
  shape.lineTo(-0.04, 0.04);
  shape.lineTo(-0.28, -0.9);
  shape.lineTo(0.52, -0.04);
  shape.lineTo(0.04, -0.04);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05,
  });
  geo.center();
  return geo;
}

function createBodyGeo(kind: CharacterMeshKind): THREE.BufferGeometry {
  if (kind === 'puck') return new THREE.CylinderGeometry(0.92, 0.92, 1.62, 28);
  if (kind === 'prism') return new THREE.CylinderGeometry(0.98, 0.98, 1.62, 6);
  if (kind === 'gem') return new THREE.OctahedronGeometry(1.06, 0);
  return new RoundedBoxGeometry(1.74, 1.74, 1.74, 6, 0.3);
}

function getPreviewFaceZ(kind: CharacterMeshKind): number {
  if (kind === 'puck') return 0.94;
  if (kind === 'prism') return 0.88;
  if (kind === 'gem') return 0.78;
  return 0.89;
}

interface TurntableProps {
  character: RevealCharacterDef;
  prevPercent: number;
  targetPercent: number;
  isUnlocked: boolean;
}

const CharacterTurntableCanvas: React.FC<TurntableProps> = ({
  character,
  prevPercent,
  targetPercent,
  isUnlocked,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTexs: THREE.Texture[] = [];

    const size = 228;
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    camera.position.set(2.4, 2.0, 4.15);
    camera.lookAt(0, 0.12, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Three-point turntable lighting
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    keyLight.position.set(4, 7, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimLight.position.set(-5, 3, -4);
    scene.add(rimLight);

    const turntable = new THREE.Group();
    turntable.rotation.y = -0.35;
    scene.add(turntable);

    const trueClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
    const silClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -10);

    const bodyGeo = createBodyGeo(character.meshKind);
    disposableGeos.push(bodyGeo);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: character.trueColor,
      roughness: character.roughness,
      metalness: character.metalness,
      clippingPlanes: [],
    });
    const silMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.56,
      metalness: 0.14,
      clippingPlanes: [],
    });
    disposableMats.push(bodyMat, silMat);

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    const silMesh = new THREE.Mesh(bodyGeo, silMat);
    turntable.add(bodyMesh, silMesh);

    const faceTex = createPreviewFaceTexture(character.faceStyle);
    disposableTexs.push(faceTex);
    const faceGeo = new THREE.PlaneGeometry(1.18, 1.18);
    disposableGeos.push(faceGeo);
    const faceMat = new THREE.MeshBasicMaterial({
      map: faceTex,
      transparent: true,
      clippingPlanes: [],
    });
    disposableMats.push(faceMat);

    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.set(0, 0.06, getPreviewFaceZ(character.meshKind));
    turntable.add(faceMesh);

    // Glow scanline where revealed color meets matte silhouette
    const scanGeo = new THREE.TorusGeometry(1.16, 0.036, 8, 36);
    scanGeo.rotateX(Math.PI / 2);
    disposableGeos.push(scanGeo);
    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    disposableMats.push(scanMat);
    const scanLine = new THREE.Mesh(scanGeo, scanMat);
    scanLine.visible = false;
    scene.add(scanLine);

    // Volt Spark signature ears, #FF3B30 cheeks, zig-zag tail & cheek thunder arcs
    let arcOuterGeo: THREE.BufferGeometry | null = null;
    let arcCoreGeo: THREE.BufferGeometry | null = null;
    let arcOuterPos: Float32Array | null = null;
    let arcOuterCol: Float32Array | null = null;
    let arcCorePos: Float32Array | null = null;
    let arcOuterMesh: THREE.Mesh | null = null;
    let arcCoreMesh: THREE.Mesh | null = null;
    let tipMat: THREE.MeshStandardMaterial | null = null;
    let cheekMat: THREE.MeshStandardMaterial | null = null;
    let voltGroup: THREE.Group | null = null;
    let voltSilGroup: THREE.Group | null = null;

    if (character.meshKind === 'volt') {
      voltGroup = new THREE.Group();
      voltSilGroup = new THREE.Group();

      const earBaseGeo = new THREE.ConeGeometry(0.24, 0.6, 16);
      const earTipGeo = new THREE.ConeGeometry(0.125, 0.31, 16);
      const cheekGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.065, 20);
      cheekGeo.rotateX(Math.PI / 2);
      const boltGeo = createBoltGeo();
      disposableGeos.push(earBaseGeo, earTipGeo, cheekGeo, boltGeo);

      tipMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.35,
        metalness: 0.08,
        clippingPlanes: [],
      });
      cheekMat = new THREE.MeshStandardMaterial({
        color: 0xff3b30,
        emissive: 0xff2d20,
        emissiveIntensity: 0.18,
        roughness: 0.28,
        metalness: 0.04,
        clippingPlanes: [],
      });
      disposableMats.push(tipMat, cheekMat);

      for (const side of [-1, 1]) {
        const earPivot = new THREE.Group();
        earPivot.position.set(side * 0.56, 0.96, 0.04);
        earPivot.rotation.z = -side * 0.42;
        const earBase = new THREE.Mesh(earBaseGeo, bodyMat);
        const earTip = new THREE.Mesh(earTipGeo, tipMat);
        earTip.position.y = 0.16;
        earPivot.add(earBase, earTip);
        voltGroup.add(earPivot);

        const silEarPivot = new THREE.Group();
        silEarPivot.position.set(side * 0.56, 0.96, 0.04);
        silEarPivot.rotation.z = -side * 0.42;
        const silEarBase = new THREE.Mesh(earBaseGeo, silMat);
        const silEarTip = new THREE.Mesh(earTipGeo, silMat);
        silEarTip.position.y = 0.16;
        silEarPivot.add(silEarBase, silEarTip);
        voltSilGroup.add(silEarPivot);

        const cheek = new THREE.Mesh(cheekGeo, cheekMat);
        cheek.position.set(side * 0.46, -0.14, 0.87);
        cheek.rotation.y = side * 0.12;
        voltGroup.add(cheek);
      }

      const tail = new THREE.Mesh(boltGeo, bodyMat);
      tail.scale.set(0.66, 0.74, 0.66);
      tail.position.set(-0.08, 0.22, -1.04);
      tail.rotation.set(0.55, Math.PI * 0.44, -0.16);
      voltGroup.add(tail);

      const silTail = new THREE.Mesh(boltGeo, silMat);
      silTail.scale.set(0.66, 0.74, 0.66);
      silTail.position.set(-0.08, 0.22, -1.04);
      silTail.rotation.set(0.55, Math.PI * 0.44, -0.16);
      voltSilGroup.add(silTail);

      // Cheek lightning arcs (+Z front face)
      const arcIndices = new Uint16Array(ARC_BRANCHES * ARC_SEGS * 6);
      for (let b = 0; b < ARC_BRANCHES; b++) {
        const vOff = b * ARC_STRIDE;
        const iOff = b * ARC_SEGS * 6;
        for (let s = 0; s < ARC_SEGS; s++) {
          const v0 = vOff + s * 2;
          const idx = iOff + s * 6;
          arcIndices[idx] = v0;
          arcIndices[idx + 1] = v0 + 1;
          arcIndices[idx + 2] = v0 + 2;
          arcIndices[idx + 3] = v0 + 1;
          arcIndices[idx + 4] = v0 + 3;
          arcIndices[idx + 5] = v0 + 2;
        }
      }

      arcOuterPos = new Float32Array(ARC_VERTS * 3);
      arcOuterCol = new Float32Array(ARC_VERTS * 3);
      arcOuterGeo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(arcOuterPos, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const colAttr = new THREE.BufferAttribute(arcOuterCol, 3);
      colAttr.setUsage(THREE.DynamicDrawUsage);
      arcOuterGeo.setAttribute('position', posAttr);
      arcOuterGeo.setAttribute('color', colAttr);
      arcOuterGeo.setIndex(new THREE.BufferAttribute(arcIndices, 1));

      arcCorePos = new Float32Array(ARC_VERTS * 3);
      arcCoreGeo = new THREE.BufferGeometry();
      const coreAttr = new THREE.BufferAttribute(arcCorePos, 3);
      coreAttr.setUsage(THREE.DynamicDrawUsage);
      arcCoreGeo.setAttribute('position', coreAttr);
      arcCoreGeo.setIndex(new THREE.BufferAttribute(arcIndices, 1));
      disposableGeos.push(arcOuterGeo, arcCoreGeo);

      const arcOuterMat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const arcCoreMat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      disposableMats.push(arcOuterMat, arcCoreMat);

      arcOuterMesh = new THREE.Mesh(arcOuterGeo, arcOuterMat);
      arcCoreMesh = new THREE.Mesh(arcCoreGeo, arcCoreMat);
      voltGroup.add(arcOuterMesh, arcCoreMesh);
      turntable.add(voltGroup, voltSilGroup);
    }

    const isYeti = character.meshKind === 'yeti';
    const isCamel = character.meshKind === 'camel';
    const isCustomHero = isYeti || isCamel;
    const yetiRig: YetiRig | null = isYeti
      ? createYetiRig({
          facing: 'posZ',
          castShadow: false,
          includeVeilBubble: false,
        })
      : null;
    const camelRig: CamelRig | null = isCamel
      ? createCamelRig({
          facing: 'posZ',
          castShadow: false,
          includeSandAura: true,
        })
      : null;

    if (yetiRig) {
      bodyMesh.visible = false;
      silMesh.visible = false;
      faceMesh.visible = false;
      turntable.add(yetiRig.rootGroup);
    }
    if (camelRig) {
      bodyMesh.visible = false;
      silMesh.visible = false;
      faceMesh.visible = false;
      turntable.add(camelRig.rootGroup);
    }

    const startTime = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const elapsed = (now - startTime) / 1000;

      // Smoothly ease prevPercent -> targetPercent on open (~650ms)
      const animT = Math.min(1, elapsed / 0.65);
      const easedT = 1 - Math.pow(1 - animT, 3);
      const livePct = isUnlocked
        ? 100
        : Math.max(0, Math.min(100, prevPercent + (targetPercent - prevPercent) * easedT));

      const bobY = Math.sin(elapsed * 2.6) * 0.05;
      turntable.rotation.y = -0.35 + elapsed * 0.95;
      turntable.position.y = bobY;

      const minY = -0.88 + bobY;
      const maxY = (isCamel ? 1.54 : isYeti ? 1.44 : character.meshKind === 'volt' ? 1.28 : 0.94) + bobY;

      if (livePct >= 100) {
        bodyMesh.visible = !isCustomHero;
        faceMesh.visible = !isCustomHero;
        silMesh.visible = false;
        scanLine.visible = false;
        if (voltGroup) voltGroup.visible = true;
        if (voltSilGroup) voltSilGroup.visible = false;
        if (yetiRig) {
          yetiRig.colorGroup.visible = true;
          yetiRig.silGroup.visible = false;
          for (const m of yetiRig.colorMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
          for (const m of yetiRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (camelRig) {
          camelRig.colorGroup.visible = true;
          camelRig.silGroup.visible = false;
          for (const m of camelRig.colorMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
          for (const m of camelRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }

        bodyMat.clippingPlanes = [];
        faceMat.clippingPlanes = [];
        silMat.clippingPlanes = [];
        if (tipMat) tipMat.clippingPlanes = [];
        if (cheekMat) cheekMat.clippingPlanes = [];
      } else if (livePct <= 0) {
        bodyMesh.visible = false;
        faceMesh.visible = false;
        silMesh.visible = !isCustomHero;
        scanLine.visible = false;
        if (voltGroup) voltGroup.visible = false;
        if (voltSilGroup) voltSilGroup.visible = true;
        if (yetiRig) {
          yetiRig.colorGroup.visible = false;
          yetiRig.silGroup.visible = true;
          for (const m of yetiRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        if (camelRig) {
          camelRig.colorGroup.visible = false;
          camelRig.silGroup.visible = true;
          for (const m of camelRig.silMaterials) {
            if (m.clippingPlanes && m.clippingPlanes.length > 0) m.clippingPlanes = [];
          }
        }
        silMat.clippingPlanes = [];
      } else {
        const thresholdY = computeRevealClipY(minY, maxY, livePct);
        trueClipPlane.constant = thresholdY;
        silClipPlane.constant = -thresholdY;

        bodyMesh.visible = !isCustomHero;
        faceMesh.visible = !isCustomHero;
        silMesh.visible = !isCustomHero;
        scanLine.visible = true;
        scanLine.position.y = thresholdY;
        scanMat.opacity = 0.72 + 0.25 * Math.sin(elapsed * 7.5);
        scanMat.color.setHex(
          isCamel
            ? Math.sin(elapsed * 4) > 0
              ? 0xfde68a
              : 0xf59e0b
            : isYeti
              ? Math.sin(elapsed * 4) > 0
                ? 0xe0f2fe
                : 0x38bdf8
              : Math.sin(elapsed * 4) > 0
                ? 0x38bdf8
                : 0xfde047
        );

        if (voltGroup) voltGroup.visible = true;
        if (voltSilGroup) voltSilGroup.visible = true;
        if (yetiRig) {
          yetiRig.colorGroup.visible = true;
          yetiRig.silGroup.visible = true;
          for (const m of yetiRig.colorMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [trueClipPlane];
            }
          }
          for (const m of yetiRig.silMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [silClipPlane];
            }
          }
        }
        if (camelRig) {
          camelRig.colorGroup.visible = true;
          camelRig.silGroup.visible = true;
          for (const m of camelRig.colorMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [trueClipPlane];
            }
          }
          for (const m of camelRig.silMaterials) {
            if (!m.clippingPlanes || m.clippingPlanes.length === 0) {
              m.clippingPlanes = [silClipPlane];
            }
          }
        }

        bodyMat.clippingPlanes = [trueClipPlane];
        faceMat.clippingPlanes = [trueClipPlane];
        silMat.clippingPlanes = [silClipPlane];
        if (tipMat) tipMat.clippingPlanes = [trueClipPlane];
        if (cheekMat) cheekMat.clippingPlanes = [trueClipPlane];
      }

      if (yetiRig) {
        animateYetiRig(yetiRig, elapsed, 0, isUnlocked ? 0.85 : 0.45, false, 0, false);
      }
      if (camelRig) {
        animateCamelRig(camelRig, elapsed, 0, isUnlocked ? 0.85 : 0.45, false, 0, false);
      }

      if (
        arcOuterGeo &&
        arcCoreGeo &&
        arcOuterPos &&
        arcOuterCol &&
        arcCorePos &&
        arcOuterMesh &&
        arcCoreMesh
      ) {
        const showArcs = livePct >= 25;
        arcOuterMesh.visible = showArcs;
        arcCoreMesh.visible = showArcs;
        if (showArcs) {
          const tick = Math.floor(elapsed * 26);
          const intensity = livePct >= 100 ? 1.25 : 0.78;
          const branches = livePct >= 100 ? 4 : 2;
          const outerHalf = livePct >= 100 ? 0.09 : 0.065;
          const coreHalf = outerHalf * 0.42;

          for (let b = 0; b < branches; b++) {
            const side = b % 2 === 0 ? -1 : 1;
            const isFork = b >= 2;
            const seed = tick * 19 + b * 83;
            const reach = (isFork ? 0.75 : 0.92) * intensity;

            for (let s = 0; s <= ARC_SEGS; s++) {
              const u = s / ARC_SEGS;
              const env = Math.sin(u * Math.PI);
              const h1 = hashNoise(seed + s * 13) - 0.5;
              const h2 = hashNoise(seed + s * 29 + 5) - 0.5;
              const px = side * (0.48 + Math.pow(u, 0.72) * (reach + 0.45));
              const py = -0.14 + u * (isFork ? 0.42 : 0.22) + h1 * env * 0.42 * intensity;
              const pz =
                0.89 + Math.sin(u * Math.PI) * 0.24 - u * u * (isFork ? 0.45 : 0.75) + h2 * env * 0.35;

              const taper = 1 - 0.6 * u;
              const ow = outerHalf * taper;
              const cw = coreHalf * taper;
              const p3 = (b * ARC_STRIDE + s * 2) * 3;

              arcOuterPos[p3] = px;
              arcOuterPos[p3 + 1] = py - ow * 0.74;
              arcOuterPos[p3 + 2] = pz + ow * 0.68;
              arcOuterPos[p3 + 3] = px;
              arcOuterPos[p3 + 4] = py + ow * 0.74;
              arcOuterPos[p3 + 5] = pz - ow * 0.68;

              arcCorePos[p3] = px;
              arcCorePos[p3 + 1] = py - cw * 0.74;
              arcCorePos[p3 + 2] = pz + cw * 0.68;
              arcCorePos[p3 + 3] = px;
              arcCorePos[p3 + 4] = py + cw * 0.74;
              arcCorePos[p3 + 5] = pz - cw * 0.68;

              const isCyan = hashNoise(seed + s * 3) > 0.42;
              const fade = 1 - u * 0.3;
              const r = (isCyan ? 0.32 : 1.0) * fade;
              const g = (isCyan ? 0.85 : 0.84) * fade;
              const bl = (isCyan ? 1.0 : 0.22) * fade;
              arcOuterCol[p3] = r;
              arcOuterCol[p3 + 1] = g;
              arcOuterCol[p3 + 2] = bl;
              arcOuterCol[p3 + 3] = r;
              arcOuterCol[p3 + 4] = g;
              arcOuterCol[p3 + 5] = bl;
            }
          }
          const drawCount = branches * ARC_SEGS * 6;
          (arcOuterGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
          (arcOuterGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
          arcOuterGeo.setDrawRange(0, drawCount);
          (arcCoreGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
          arcCoreGeo.setDrawRange(0, drawCount);
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (yetiRig) disposeYetiRig(yetiRig);
      if (camelRig) disposeCamelRig(camelRig);
      for (const g of disposableGeos) g.dispose();
      for (const m of disposableMats) m.dispose();
      for (const t of disposableTexs) t.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [character, prevPercent, targetPercent, isUnlocked]);

  return (
    <div
      ref={mountRef}
      className="w-[228px] h-[228px] mx-auto flex items-center justify-center relative z-10"
    />
  );
};

export const CharacterUnlockModal: React.FC<CharacterUnlockModalProps> = ({
  reveal,
  levelNumber,
  onConfirm,
  onContinueEndless,
}) => {
  const { character, prevPercent, nextPercent, gainedPercent, newlyUnlocked } = reveal;
  const isUnlocked = newlyUnlocked || nextPercent >= 100;

  const [animatedPct, setAnimatedPct] = useState(isUnlocked ? 100 : prevPercent);
  useEffect(() => {
    if (isUnlocked) return;
    const id = window.setTimeout(() => setAnimatedPct(nextPercent), 80);
    return () => window.clearTimeout(id);
  }, [isUnlocked, nextPercent]);

  const barPct = isUnlocked ? 100 : animatedPct;

  const remainingLevels = Math.max(0, Math.round((100 - nextPercent) / 10));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in"
      style={{
        background:
          'radial-gradient(circle at 50% 44%, rgba(14, 34, 40, 0.72) 0%, rgba(4, 12, 14, 0.90) 68%, rgba(2, 6, 8, 0.96) 100%)',
      }}
    >
      <div
        className="w-full max-w-[350px] rounded-3xl px-6 py-7 text-center relative overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.65)]"
        style={{
          backgroundColor: 'rgba(10, 20, 24, 0.72)',
          border: '1px solid rgba(255, 255, 255, 0.45)',
        }}
      >
        {/* Top Header */}
        <div className="mb-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/10 border border-white/20 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 mb-2.5">
            <Sparkles className="w-3 h-3" />
            Level {levelNumber} Cleared
            {!isUnlocked && gainedPercent > 0 ? ` • +${gainedPercent}%` : ''}
          </div>
          <h2 className="font-display text-2xl font-black uppercase tracking-[0.08em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
            {isUnlocked ? 'CHARACTER UNLOCKED !' : 'UNLOCKING NEXT CHARACTER'}
          </h2>
        </div>

        {/* Center Live 3D Turntable Preview */}
        <div className="relative my-2 flex items-center justify-center">
          {isUnlocked && (
            <div
              className="absolute inset-2 rounded-full pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(250, 204, 21, 0.42) 0%, rgba(56, 189, 248, 0.16) 46%, transparent 72%)',
              }}
            />
          )}
          <CharacterTurntableCanvas
            character={character}
            prevPercent={prevPercent}
            targetPercent={nextPercent}
            isUnlocked={isUnlocked}
          />
        </div>

        {/* Bottom Info: Full-color Name + Ability Badge OR Reveal Progress Bar */}
        {isUnlocked ? (
          <div className="mb-6">
            <div className="font-display text-2xl font-black uppercase tracking-wider text-amber-300 drop-shadow">
              {character.name}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-300/45 text-xs font-extrabold text-cyan-200">
              {character.meshKind === 'volt' ? (
                <>
                  <Bolt className="w-3.5 h-3.5 text-amber-300" />
                  [E] Thunder Shock
                </>
              ) : character.meshKind === 'yeti' ? (
                <>
                  <Snowflake className="w-3.5 h-3.5 text-sky-300" />
                  [E] Glacial Veil
                </>
              ) : character.meshKind === 'camel' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                  [E] Sandstorm
                </>
              ) : (
                <>
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  100% True Color Style
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="mb-6 px-1">
            <div className="flex items-center justify-between text-xs font-extrabold mb-1.5">
              <span className="text-slate-200 tracking-wide">{character.name}</span>
              <span className="font-tabular text-cyan-300">{nextPercent}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-white/10 border border-white/15 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${barPct}%`,
                  background: `linear-gradient(90deg, ${character.trueColor}, #38bdf8)`,
                }}
              />
            </div>
            <div className="text-[11px] font-bold text-slate-300 mt-2">
              {remainingLevels === 1
                ? '1 more level to unlock 100%!'
                : `${remainingLevels} more levels to unlock 100%`}
            </div>
          </div>
        )}

        {/* Prominent Bright Green Pill Button */}
        <button
          type="button"
          onClick={onConfirm}
          className="w-full py-3.5 px-6 rounded-full font-display font-black text-lg uppercase tracking-wider text-white bg-gradient-to-b from-[#22c55e] to-[#16a34a] hover:brightness-105 active:scale-[0.98] transition border-b-4 border-emerald-800 shadow-[0_10px_28px_rgba(34,197,94,0.42)] cursor-pointer"
        >
          {isUnlocked ? 'EQUIP & OK' : 'OK'}
        </button>

        {onContinueEndless && (
          <button
            type="button"
            onClick={onContinueEndless}
            className="mt-3 text-xs font-bold text-slate-400 hover:text-white transition cursor-pointer"
          >
            Continue in Endless Mode
          </button>
        )}
      </div>
    </div>
  );
};
