import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface CamelRigOptions {
  /** 'negZ' for in-game arena characters, 'posZ' for CharacterUnlockModal turntable */
  facing?: 'negZ' | 'posZ';
  castShadow?: boolean;
  includeSandAura?: boolean;
}

export interface CamelRig {
  rootGroup: THREE.Group;
  colorGroup: THREE.Group;
  silGroup: THREE.Group;
  flLeg: THREE.Group;
  frLeg: THREE.Group;
  blLeg: THREE.Group;
  brLeg: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group;
  sandAuraGroup: THREE.Group | null;
  auraRings: THREE.Mesh[];
  sandstormVortex: THREE.Group | null;
  stormRings: THREE.Mesh[];
  stormMat: THREE.MeshBasicMaterial | null;
  auraMat: THREE.MeshBasicMaterial | null;
  tanFurMat: THREE.MeshStandardMaterial;
  warmTanMat: THREE.MeshStandardMaterial;
  colorMaterials: THREE.Material[];
  silMaterials: THREE.Material[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

/**
 * Generates a crisp 256x256 patterned woven desert saddle blanket texture:
 * rich terracotta/rust-red base accented with turquoise, warm gold,
 * cream diamond/chevron motifs, and a tasseled lower hem.
 */
export function createDesertBlanketTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich terracotta / rust-red woven weave base
    ctx.fillStyle = '#C2410C';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle horizontal woven thread grain
    for (let y = 0; y < 256; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(180, 83, 9, 0.35)' : 'rgba(124, 45, 18, 0.25)';
      ctx.fillRect(0, y, 256, 3);
    }

    // Center teal / turquoise saddle band
    ctx.fillStyle = '#0D9488';
    ctx.fillRect(0, 38, 256, 22);
    ctx.fillRect(0, 196, 256, 22);

    // Warm amber gold & cream chevron zig-zag strips
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = -16; x <= 272; x += 24) {
      if (x === -16) ctx.moveTo(x, 76);
      else ctx.lineTo(x, (Math.floor((x + 16) / 24) % 2 === 0 ? 76 : 64));
    }
    ctx.stroke();

    ctx.beginPath();
    for (let x = -16; x <= 272; x += 24) {
      if (x === -16) ctx.moveTo(x, 180);
      else ctx.lineTo(x, (Math.floor((x + 16) / 24) % 2 === 0 ? 180 : 192));
    }
    ctx.stroke();

    // Central geometric diamond motifs along middle terracotta band
    for (let x = 22; x < 256; x += 44) {
      // Gold outer diamond
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(x, 96);
      ctx.lineTo(x + 17, 128);
      ctx.lineTo(x, 160);
      ctx.lineTo(x - 17, 128);
      ctx.closePath();
      ctx.fill();

      // Cream inner diamond
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(x, 108);
      ctx.lineTo(x + 10, 128);
      ctx.lineTo(x, 148);
      ctx.lineTo(x - 10, 128);
      ctx.closePath();
      ctx.fill();

      // Turquoise core dot
      ctx.fillStyle = '#0D9488';
      ctx.beginPath();
      ctx.arc(x, 128, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gold border trim near hem + cream fringe tassels
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 224, 256, 8);
    ctx.fillRect(0, 24, 256, 8);
    for (let x = 4; x < 256; x += 12) {
      ctx.fillStyle = x % 24 === 4 ? '#FEF3C7' : '#FDE68A';
      ctx.fillRect(x, 234, 6, 22);
      ctx.fillRect(x, 0, 6, 22);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an expressive desert camel face decal plane (glossy eyes + catchlights +
 * subtle eyelashes, rosy cheeks, nostrils, and warm friendly smile).
 */
export function createCamelFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);

    // Soft rosy desert blush cheeks
    for (const cx of [52, 204]) {
      const grad = ctx.createRadialGradient(cx, 152, 3, cx, 152, 24);
      grad.addColorStop(0, 'rgba(251, 113, 133, 0.55)');
      grad.addColorStop(1, 'rgba(251, 113, 133, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, 152, 24, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Large glossy dark eyes + crisp white catchlights + delicate eyelashes
    const drawCamelEye = (ex: number, ey: number, side: -1 | 1) => {
      // Subtle eyelashes fanning outward
      ctx.strokeStyle = '#3E2723';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const ang = side * (0.28 + i * 0.24) - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(ang) * 18, ey + Math.sin(ang) * 20);
        ctx.lineTo(ex + Math.cos(ang) * 28, ey + Math.sin(ang) * 30);
        ctx.stroke();
      }

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 18, 21, 0, 0, Math.PI * 2);
      ctx.fill();

      // Primary & secondary catchlights
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex + 5.5, ey - 6.5, 6.2, 7.2, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - 5, ey + 7.5, 3.0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCamelEye(76, 108, -1);
    drawCamelEye(180, 108, 1);

    // Cute camel nostrils on tapered snout
    ctx.fillStyle = '#5C4033';
    ctx.beginPath();
    ctx.ellipse(109, 150, 5.2, 3.6, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(147, 150, 5.2, 3.6, -0.32, 0, Math.PI * 2);
    ctx.fill();

    // Gentle friendly camel smile
    ctx.strokeStyle = '#5C4033';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(98, 174);
    ctx.quadraticCurveTo(128, 194, 158, 174);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the complete Dune Strider sculpted Bactrian camel rig, complete with
 * patterned woven desert blanket, matte silhouette mirror for 0%-90% reveal clipping,
 * subtle sand swirl wisps, and Sandstorm vortex shell.
 */
export function createCamelRig(options: CamelRigOptions = {}): CamelRig {
  const { facing = 'negZ', castShadow = true, includeSandAura = true } = options;

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  const colorMaterials: THREE.Material[] = [];
  const silMaterials: THREE.Material[] = [];

  const rootGroup = new THREE.Group();
  const orientGroup = new THREE.Group();
  orientGroup.rotation.y = facing === 'posZ' ? Math.PI : 0;
  rootGroup.add(orientGroup);

  const colorGroup = new THREE.Group();
  const silGroup = new THREE.Group();
  orientGroup.add(colorGroup, silGroup);

  // Materials (soft matte-satin PBR camel fur + woven blanket + hooves)
  const tanFurMat = new THREE.MeshStandardMaterial({
    color: 0xd69e5e,
    roughness: 0.45,
    metalness: 0.04,
  });
  const warmTanMat = new THREE.MeshStandardMaterial({
    color: 0xc68b49,
    roughness: 0.48,
    metalness: 0.04,
  });
  const snoutMat = new THREE.MeshStandardMaterial({
    color: 0xe6b87d,
    roughness: 0.44,
    metalness: 0.03,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 0.56,
    metalness: 0.06,
  });
  const blanketTex = createDesertBlanketTexture();
  disposableTexs.push(blanketTex);
  const blanketMat = new THREE.MeshStandardMaterial({
    map: blanketTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.65,
    metalness: 0.02,
  });
  const faceTex = createCamelFaceTexture();
  disposableTexs.push(faceTex);
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceTex,
    transparent: true,
    depthWrite: false,
  });
  const silMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.58,
    metalness: 0.14,
  });

  colorMaterials.push(
    tanFurMat,
    warmTanMat,
    snoutMat,
    hoofMat,
    blanketMat,
    creamTrimMat,
    faceMat
  );
  silMaterials.push(silMat);
  disposableMats.push(
    tanFurMat,
    warmTanMat,
    snoutMat,
    hoofMat,
    blanketMat,
    creamTrimMat,
    faceMat,
    silMat
  );

  // Geometries
  const bodyGeo = new RoundedBoxGeometry(1.36, 0.94, 1.84, 5, 0.42);
  const chestGeo = new THREE.SphereGeometry(0.56, 16, 12);
  const humpGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const blanketGeo = new RoundedBoxGeometry(1.48, 0.68, 1.18, 4, 0.22);
  const fringeGeo = new RoundedBoxGeometry(0.14, 0.14, 1.06, 2, 0.04);

  const neckGeo = new THREE.CylinderGeometry(0.32, 0.44, 0.92, 14);
  const headGeo = new RoundedBoxGeometry(0.92, 0.84, 0.86, 5, 0.34);
  const snoutGeo = new RoundedBoxGeometry(0.62, 0.44, 0.54, 4, 0.18);
  const facePlaneGeo = new THREE.PlaneGeometry(0.86, 0.78);
  const earGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const tuftCurlGeo = new THREE.SphereGeometry(0.19, 12, 10);

  const legGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.52, 12);
  const hoofGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.18, 12);
  const tailShaftGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.52, 8);
  const tailTuftGeo = new THREE.SphereGeometry(0.13, 10, 8);

  disposableGeos.push(
    bodyGeo,
    chestGeo,
    humpGeo,
    blanketGeo,
    fringeGeo,
    neckGeo,
    headGeo,
    snoutGeo,
    facePlaneGeo,
    earGeo,
    tuftCurlGeo,
    legGeo,
    hoofGeo,
    tailShaftGeo,
    tailTuftGeo
  );

  const addDualPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    parentColor: THREE.Object3D = colorGroup,
    parentSil: THREE.Object3D = silGroup
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.rotation.set(rot[0], rot[1], rot[2]);
    m.scale.set(scale[0], scale[1], scale[2]);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parentColor.add(m);

    const sm = new THREE.Mesh(geo, silMat);
    sm.position.set(pos[0], pos[1], pos[2]);
    sm.rotation.set(rot[0], rot[1], rot[2]);
    sm.scale.set(scale[0], scale[1], scale[2]);
    parentSil.add(sm);
  };

  // Core rounded camel barrel & chest + twin Bactrian humps
  addDualPart(bodyGeo, tanFurMat, [0, -0.2, 0.08]);
  addDualPart(chestGeo, tanFurMat, [0, -0.18, -0.58], [0, 0, 0], [1.08, 0.94, 0.95]);
  addDualPart(humpGeo, warmTanMat, [0, 0.42, -0.16], [0, 0, 0], [1.02, 1.15, 0.98]);
  addDualPart(humpGeo, warmTanMat, [0, 0.4, 0.52], [0, 0, 0], [1.02, 1.12, 0.98]);

  // Woven patterned desert blanket + cream/gold lower fringe strips on sides
  addDualPart(blanketGeo, blanketMat, [0, 0.06, 0.2]);
  addDualPart(fringeGeo, creamTrimMat, [-0.71, -0.28, 0.2]);
  addDualPart(fringeGeo, creamTrimMat, [0.71, -0.28, 0.2]);

  // Curved neck + expressive animated head pivot
  addDualPart(neckGeo, tanFurMat, [0, 0.22, -0.78], [0.24, 0, 0]);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, -0.94);
  const headSilGroup = new THREE.Group();
  headSilGroup.position.copy(headGroup.position);
  colorGroup.add(headGroup);
  silGroup.add(headSilGroup);
  headGroup.userData.silMirror = headSilGroup;

  // Rounded head + softly tapered lighter snout cushion
  addDualPart(headGeo, tanFurMat, [0, 0.06, 0], [0, 0, 0], [1, 1, 1], headGroup, headSilGroup);
  addDualPart(snoutGeo, snoutMat, [0, -0.08, -0.44], [0, 0, 0], [1, 1, 1], headGroup, headSilGroup);

  // Expressive front-facing camel face decal cleanly hugging the snout/forehead
  const faceMesh = new THREE.Mesh(facePlaneGeo, faceMat);
  faceMesh.position.set(0, 0.03, -0.68);
  faceMesh.rotation.y = Math.PI;
  headGroup.add(faceMesh);

  // Small rounded side ears
  addDualPart(earGeo, tanFurMat, [-0.48, 0.34, 0.08], [0, 0, 0.38], [1.1, 0.85, 0.65], headGroup, headSilGroup);
  addDualPart(earGeo, tanFurMat, [0.48, 0.34, 0.08], [0, 0, -0.38], [1.1, 0.85, 0.65], headGroup, headSilGroup);
  addDualPart(earGeo, warmTanMat, [-0.49, 0.33, 0.02], [0, 0, 0.38], [0.65, 0.52, 0.35], headGroup, headSilGroup);
  addDualPart(earGeo, warmTanMat, [0.49, 0.33, 0.02], [0, 0, -0.38], [0.65, 0.52, 0.35], headGroup, headSilGroup);

  // Curly/coiled tan fur tuft on top of forehead crown
  addDualPart(tuftCurlGeo, warmTanMat, [-0.08, 0.52, -0.06], [0, 0, 0.25], [1.1, 0.9, 1.0], headGroup, headSilGroup);
  addDualPart(tuftCurlGeo, warmTanMat, [0.1, 0.54, 0.04], [0, 0, -0.2], [0.95, 0.95, 0.95], headGroup, headSilGroup);
  addDualPart(tuftCurlGeo, tanFurMat, [0.0, 0.62, -0.02], [0, 0, 0], [0.8, 0.8, 0.8], headGroup, headSilGroup);

  // Four sturdy legs with darker hooves/paws resting at ground level (y ~ -1.0)
  const buildLeg = (x: number, z: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, -0.44, z);
    const legSil = new THREE.Group();
    legSil.position.copy(leg.position);
    colorGroup.add(leg);
    silGroup.add(legSil);
    addDualPart(legGeo, tanFurMat, [0, -0.22, 0], [0, 0, 0], [1, 1, 1], leg, legSil);
    addDualPart(hoofGeo, hoofMat, [0, -0.5, 0], [0, 0, 0], [1, 1, 1], leg, legSil);
    leg.userData.silMirror = legSil;
    return leg;
  };
  const flLeg = buildLeg(-0.42, -0.5);
  const frLeg = buildLeg(0.42, -0.5);
  const blLeg = buildLeg(-0.42, 0.66);
  const brLeg = buildLeg(0.42, 0.66);

  // Slender tail with dark tufted tip
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.1, 0.96);
  const tailSilGroup = new THREE.Group();
  tailSilGroup.position.copy(tailGroup.position);
  colorGroup.add(tailGroup);
  silGroup.add(tailSilGroup);
  addDualPart(tailShaftGeo, tanFurMat, [0, -0.2, 0.14], [0.65, 0, 0], [1, 1, 1], tailGroup, tailSilGroup);
  addDualPart(tailTuftGeo, hoofMat, [0, -0.42, 0.28], [0, 0, 0], [0.95, 1.25, 0.95], tailGroup, tailSilGroup);
  tailGroup.userData.silMirror = tailSilGroup;

  // Swirling golden desert wind aura + [E] Sandstorm expanding vortex rings
  let sandAuraGroup: THREE.Group | null = null;
  let sandstormVortex: THREE.Group | null = null;
  let auraMat: THREE.MeshBasicMaterial | null = null;
  let stormMat: THREE.MeshBasicMaterial | null = null;
  const auraRings: THREE.Mesh[] = [];
  const stormRings: THREE.Mesh[] = [];

  if (includeSandAura) {
    sandAuraGroup = new THREE.Group();
    auraMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    disposableMats.push(auraMat);

    const auraGeo1 = new THREE.TorusGeometry(1.52, 0.042, 8, 36, Math.PI * 1.35);
    const auraGeo2 = new THREE.TorusGeometry(1.78, 0.036, 8, 36, Math.PI * 1.15);
    disposableGeos.push(auraGeo1, auraGeo2);

    const ring1 = new THREE.Mesh(auraGeo1, auraMat);
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = -0.78;
    const ring2 = new THREE.Mesh(auraGeo2, auraMat);
    ring2.rotation.x = Math.PI / 2 + 0.2;
    ring2.position.y = -0.45;
    ring2.rotation.z = Math.PI;
    sandAuraGroup.add(ring1, ring2);
    auraRings.push(ring1, ring2);
    orientGroup.add(sandAuraGroup);

    // [E] Sandstorm cyclone vortex swirling cleanly around Dune Strider
    sandstormVortex = new THREE.Group();
    sandstormVortex.visible = false;
    stormMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const stormCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    disposableMats.push(stormMat, stormCoreMat);

    const stormRadii = [1.8, 2.25, 2.7, 3.15];
    for (let i = 0; i < stormRadii.length; i++) {
      const rGeo = new THREE.TorusGeometry(stormRadii[i], 0.075 - i * 0.008, 8, 36, Math.PI * 1.65);
      disposableGeos.push(rGeo);
      const rMesh = new THREE.Mesh(rGeo, i % 2 === 0 ? stormCoreMat : stormMat);
      rMesh.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.14 : -0.14);
      rMesh.position.y = -0.68 + i * 0.44;
      rMesh.rotation.z = i * 1.4;
      sandstormVortex.add(rMesh);
      stormRings.push(rMesh);
    }
    orientGroup.add(sandstormVortex);
  }

  return {
    rootGroup,
    colorGroup,
    silGroup,
    flLeg,
    frLeg,
    blLeg,
    brLeg,
    headGroup,
    tailGroup,
    sandAuraGroup,
    auraRings,
    sandstormVortex,
    stormRings,
    stormMat,
    auraMat,
    tanFurMat,
    warmTanMat,
    colorMaterials,
    silMaterials,
    disposableGeos,
    disposableMats,
    disposableTexs,
  };
}

/**
 * Animates Dune Strider's 4-leg desert stride, head nod, tail sway, swirling sand wisps,
 * and expanding [E] Sandstorm vortex rings with zero per-frame allocations.
 */
export function animateCamelRig(
  rig: CamelRig,
  elapsed: number,
  phaseOffset: number,
  speedNorm: number,
  sandstormActive: boolean,
  sandstormRemaining = 0,
  stunned = false
): void {
  const rate = stunned ? 0 : 8.5 + speedNorm * 4.0;
  const t = elapsed * rate + phaseOffset;
  const strideAmp = stunned ? 0 : 0.24 + speedNorm * 0.26;

  // Camel pacing gait (same-side legs step closely in smooth wave)
  const leftStride = Math.sin(t) * strideAmp;
  const rightStride = Math.sin(t + Math.PI) * strideAmp;
  rig.flLeg.rotation.x = leftStride;
  rig.blLeg.rotation.x = leftStride * 0.88;
  rig.frLeg.rotation.x = rightStride;
  rig.brLeg.rotation.x = rightStride * 0.88;

  rig.headGroup.rotation.x = stunned ? 0 : Math.sin(t * 2) * 0.055;
  rig.headGroup.rotation.y = stunned ? 0 : Math.cos(elapsed * 2.2 + phaseOffset) * 0.04;
  rig.tailGroup.rotation.z = Math.sin(elapsed * 7.2 + phaseOffset) * 0.24;

  if (rig.silGroup.visible) {
    const syncMirror = (src: THREE.Group) => {
      const mirror = src.userData.silMirror as THREE.Group | undefined;
      if (mirror) {
        mirror.position.copy(src.position);
        mirror.rotation.copy(src.rotation);
      }
    };
    syncMirror(rig.flLeg);
    syncMirror(rig.frLeg);
    syncMirror(rig.blLeg);
    syncMirror(rig.brLeg);
    syncMirror(rig.headGroup);
    syncMirror(rig.tailGroup);
  }

  if (rig.sandAuraGroup) {
    for (let i = 0; i < rig.auraRings.length; i++) {
      const ring = rig.auraRings[i];
      ring.rotation.z = elapsed * (2.6 + i * 1.1) * (i % 2 === 0 ? 1 : -1) + phaseOffset;
      const scalePulse = 1 + Math.sin(elapsed * 4.5 + i * 1.5) * 0.045;
      ring.scale.set(scalePulse, scalePulse, 1);
    }
    if (rig.auraMat) {
      rig.auraMat.opacity = sandstormActive ? 0.72 : 0.36 + speedNorm * 0.16;
    }
  }

  if (rig.sandstormVortex) {
    rig.sandstormVortex.visible = sandstormActive;
    if (sandstormActive) {
      for (let i = 0; i < rig.stormRings.length; i++) {
        const ring = rig.stormRings[i];
        ring.rotation.z = elapsed * (7.5 + i * 2.1) + i * 1.2;
        const pulse = 1 + Math.sin(elapsed * 9 + i) * 0.06;
        ring.scale.set(pulse, pulse, 1);
      }
      if (rig.stormMat) {
        const flicker = sandstormRemaining < 0.6 ? 0.55 + 0.45 * Math.sin(elapsed * 30) : 1.0;
        rig.stormMat.opacity = 0.68 * flicker;
      }
    }
  }
}

export function disposeCamelRig(rig: CamelRig): void {
  for (const g of rig.disposableGeos) g.dispose();
  for (const m of rig.disposableMats) m.dispose();
  for (const tx of rig.disposableTexs) tx.dispose();
}
