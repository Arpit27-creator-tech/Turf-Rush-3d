import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface YetiRigOptions {
  /** 'negZ' for in-game arena characters, 'posZ' for CharacterUnlockModal turntable */
  facing?: 'negZ' | 'posZ';
  /** Optional shared plane refs; if omitted, clippingPlanes stay empty unless synced */
  trueClipPlanes?: THREE.Plane[];
  silClipPlanes?: THREE.Plane[];
  /** Cast shadows in the main arena scene (disable in lightweight modal preview if desired) */
  castShadow?: boolean;
  /** Include the frosted-ice Glacial Veil bubble shell */
  includeVeilBubble?: boolean;
}

export interface YetiRig {
  rootGroup: THREE.Group;
  colorGroup: THREE.Group;
  silGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  tailGroup: THREE.Group;
  veilBubble: THREE.Group | null;
  veilShellMat: THREE.MeshStandardMaterial | null;
  veilWireMat: THREE.MeshBasicMaterial | null;
  veilRingMesh: THREE.Mesh | null;
  colorMaterials: THREE.Material[];
  silMaterials: THREE.Material[];
  furMat: THREE.MeshStandardMaterial;
  underFurMat: THREE.MeshStandardMaterial;
  hornsMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshBasicMaterial;
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

/**
 * Generates a crisp 256x256 transparent face decal texture for Frost Fang:
 * glossy dark eyes with crisp white catchlights, soft rosy-blue cheeks,
 * and a wide cheerful grin with two tiny upward fangs.
 */
export function createYetiFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);

    // Subtle rosy-blue cheeks
    const leftCheek = ctx.createRadialGradient(60, 152, 4, 60, 152, 26);
    leftCheek.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    leftCheek.addColorStop(0.55, 'rgba(96, 165, 250, 0.36)');
    leftCheek.addColorStop(1, 'rgba(96, 165, 250, 0)');
    ctx.fillStyle = leftCheek;
    ctx.beginPath();
    ctx.ellipse(60, 152, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    const rightCheek = ctx.createRadialGradient(196, 152, 4, 196, 152, 26);
    rightCheek.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    rightCheek.addColorStop(0.55, 'rgba(96, 165, 250, 0.36)');
    rightCheek.addColorStop(1, 'rgba(96, 165, 250, 0)');
    ctx.fillStyle = rightCheek;
    ctx.beginPath();
    ctx.ellipse(196, 152, 26, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft expressive eyebrows
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(78, 86, 18, Math.PI * 1.15, Math.PI * 1.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(178, 86, 18, Math.PI * 1.28, Math.PI * 1.85);
    ctx.stroke();

    // Glossy dark eyes
    const drawEye = (ex: number, ey: number) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 16, 19, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main white specular catchlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex + 5, ey - 6, 5.8, 6.6, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // Secondary glint
      ctx.beginPath();
      ctx.arc(ex - 5, ey + 7, 2.8, 0, Math.PI * 2);
      ctx.fill();
    };
    drawEye(78, 114);
    drawEye(178, 114);

    // Tiny cute icy nose dot
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(128, 134, 8.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wide cheerful open grin
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(82, 160);
    ctx.quadraticCurveTo(128, 168, 174, 160);
    ctx.quadraticCurveTo(168, 200, 128, 202);
    ctx.quadraticCurveTo(88, 200, 82, 160);
    ctx.closePath();
    ctx.fill();

    // Warm tongue tint inside grin
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(128, 190, 22, 8.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Crisp mouth outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(80, 159);
    ctx.quadraticCurveTo(128, 168, 176, 159);
    ctx.stroke();

    // Two tiny upward fangs anchored on the lower lip
    const drawFang = (fx: number, lean: number) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(fx - 9, 186);
      ctx.lineTo(fx + lean, 163);
      ctx.lineTo(fx + 9, 184);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    drawFang(98, 2);
    drawFang(158, -2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the complete Frost Fang Yeti rig (plus dark matte silhouette mirror for 0%-90%
 * character reveal clipping and optional frosted-ice Glacial Veil bubble).
 */
export function createYetiRig(options: YetiRigOptions = {}): YetiRig {
  const {
    facing = 'negZ',
    trueClipPlanes = [],
    silClipPlanes = [],
    castShadow = true,
    includeVeilBubble = true,
  } = options;

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  const colorMaterials: THREE.Material[] = [];
  const silMaterials: THREE.Material[] = [];

  const rootGroup = new THREE.Group();
  const orientGroup = new THREE.Group();
  // Local geometry faces -Z (game convention). Flip PI for turntable +Z cameras.
  orientGroup.rotation.y = facing === 'posZ' ? Math.PI : 0;
  rootGroup.add(orientGroup);

  const colorGroup = new THREE.Group();
  const silGroup = new THREE.Group();
  orientGroup.add(colorGroup, silGroup);

  // Materials
  const furMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.64,
    metalness: 0.04,
    clippingPlanes: trueClipPlanes,
  });
  const underFurMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.56,
    metalness: 0.06,
    clippingPlanes: trueClipPlanes,
  });
  const maskMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.44,
    metalness: 0.05,
    clippingPlanes: trueClipPlanes,
  });
  const hornsMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.16,
    metalness: 0.12,
    emissive: 0x0284c7,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.9,
    clippingPlanes: trueClipPlanes,
  });
  const faceTex = createYetiFaceTexture();
  disposableTexs.push(faceTex);
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceTex,
    transparent: true,
    depthWrite: false,
    clippingPlanes: trueClipPlanes,
  });
  const silMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.58,
    metalness: 0.14,
    clippingPlanes: silClipPlanes,
  });

  colorMaterials.push(furMat, underFurMat, maskMat, hornsMat, faceMat);
  silMaterials.push(silMat);
  disposableMats.push(furMat, underFurMat, maskMat, hornsMat, faceMat, silMat);

  // Shared Geometries
  const torsoGeo = new RoundedBoxGeometry(1.76, 1.72, 1.56, 5, 0.46);
  const bellySkirtGeo = new RoundedBoxGeometry(1.88, 0.72, 1.68, 4, 0.28);
  const chestPatchGeo = new RoundedBoxGeometry(1.28, 0.76, 0.36, 4, 0.22);
  const tuftGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const earGeo = new THREE.SphereGeometry(0.27, 12, 10);
  const faceMaskGeo = new RoundedBoxGeometry(1.26, 0.96, 0.22, 4, 0.24);
  const facePlaneGeo = new THREE.PlaneGeometry(1.16, 0.94);

  // Tapered curved horn built via Lathe/Tube along an outward-curving spline
  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.16, 0.2, 0.04),
    new THREE.Vector3(0.24, 0.44, 0.14),
    new THREE.Vector3(0.14, 0.62, 0.24),
  ]);
  const hornGeo = new THREE.TubeGeometry(hornCurve, 14, 0.13, 10, false);
  // Taper tube vertices smoothly toward the horn tip
  const hornPos = hornGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hornPos.count; i++) {
    const vx = hornPos.getX(i);
    const vy = hornPos.getY(i);
    const vz = hornPos.getZ(i);
    const t = Math.min(1, Math.max(0, vy / 0.62));
    const center = hornCurve.getPoint(t);
    const radiusScale = Math.max(0.18, 1.08 - t * 0.88);
    hornPos.setXYZ(
      i,
      center.x + (vx - center.x) * radiusScale,
      center.y + (vy - center.y) * radiusScale,
      center.z + (vz - center.z) * radiusScale
    );
  }
  hornGeo.computeVertexNormals();

  const armUpperGeo = new RoundedBoxGeometry(0.46, 0.72, 0.46, 4, 0.18);
  const pawGeo = new THREE.SphereGeometry(0.24, 12, 10);
  const footGeo = new RoundedBoxGeometry(0.54, 0.34, 0.68, 4, 0.14);
  const tailGeo = new THREE.SphereGeometry(0.32, 12, 10);

  disposableGeos.push(
    torsoGeo,
    bellySkirtGeo,
    chestPatchGeo,
    tuftGeo,
    earGeo,
    faceMaskGeo,
    facePlaneGeo,
    hornGeo,
    armUpperGeo,
    pawGeo,
    footGeo,
    tailGeo
  );

  // Helper to spawn matched true-color and silhouette static meshes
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

  // Core stocky fur body + under-shaded icy lower coat
  addDualPart(torsoGeo, furMat, [0, 0.04, 0]);
  addDualPart(bellySkirtGeo, underFurMat, [0, -0.52, 0]);
  addDualPart(chestPatchGeo, underFurMat, [0, -0.42, -0.66]);

  // Fluffy head crest + side cheek tufts for sculpted fur silhouette
  addDualPart(tuftGeo, furMat, [-0.18, 0.94, -0.14], [0, 0, 0.25], [1.1, 0.78, 1.0]);
  addDualPart(tuftGeo, furMat, [0.16, 0.96, -0.04], [0, 0, -0.22], [1.0, 0.85, 0.95]);
  addDualPart(tuftGeo, furMat, [0.0, 0.91, 0.16], [0, 0, 0], [0.95, 0.72, 0.9]);
  addDualPart(tuftGeo, furMat, [-0.88, -0.18, -0.34], [0, 0, 0.3], [0.85, 1.05, 0.85]);
  addDualPart(tuftGeo, furMat, [0.88, -0.18, -0.34], [0, 0, -0.3], [0.85, 1.05, 0.85]);

  // Side ears (white outer + soft icy inner tint)
  addDualPart(earGeo, furMat, [-0.94, 0.44, -0.1], [0, 0, 0.25], [0.95, 1.05, 0.7]);
  addDualPart(earGeo, furMat, [0.94, 0.44, -0.1], [0, 0, -0.25], [0.95, 1.05, 0.7]);
  addDualPart(earGeo, underFurMat, [-0.96, 0.43, -0.18], [0, 0, 0.25], [0.55, 0.62, 0.4]);
  addDualPart(earGeo, underFurMat, [0.96, 0.43, -0.18], [0, 0, -0.25], [0.55, 0.62, 0.4]);

  // Two curved translucent ice-blue horns
  const leftHorn = new THREE.Mesh(hornGeo, hornsMat);
  leftHorn.position.set(-0.48, 0.78, -0.14);
  leftHorn.scale.set(-1, 1, 1);
  leftHorn.castShadow = castShadow;
  colorGroup.add(leftHorn);
  const leftSilHorn = new THREE.Mesh(hornGeo, silMat);
  leftSilHorn.position.copy(leftHorn.position);
  leftSilHorn.scale.copy(leftHorn.scale);
  silGroup.add(leftSilHorn);

  const rightHorn = new THREE.Mesh(hornGeo, hornsMat);
  rightHorn.position.set(0.48, 0.78, -0.14);
  rightHorn.castShadow = castShadow;
  colorGroup.add(rightHorn);
  const rightSilHorn = new THREE.Mesh(hornGeo, silMat);
  rightSilHorn.position.copy(rightHorn.position);
  silGroup.add(rightSilHorn);

  // Soft blue face mask pad + expressive Yeti face plane (facing -Z)
  addDualPart(faceMaskGeo, maskMat, [0, 0.14, -0.75]);
  const faceMesh = new THREE.Mesh(facePlaneGeo, faceMat);
  faceMesh.position.set(0, 0.14, -0.875);
  faceMesh.rotation.y = Math.PI;
  colorGroup.add(faceMesh);

  // Animated stubby arms (mirror pivots on colorGroup & silGroup synchronized via rig refs?
  // Even cleaner: animate leftArm/rightArm and sync sil counterparts or keep limbs inside unified sub-groups?
  // Wait: colorGroup & silGroup separate materials, so we store animatable pivots and sync in updateYetiRigAnimation.
  // Actually let's nest sil meshes on a mirrored pivot? No, userData or direct refs on rig is tiny & clean!)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.98, 0.04, -0.08);
  const leftArmSil = new THREE.Group();
  leftArmSil.position.copy(leftArm.position);
  colorGroup.add(leftArm);
  silGroup.add(leftArmSil);
  addDualPart(armUpperGeo, furMat, [-0.08, -0.26, 0], [0, 0, -0.22], [1, 1, 1], leftArm, leftArmSil);
  addDualPart(pawGeo, underFurMat, [-0.14, -0.58, -0.02], [0, 0, 0], [1.05, 0.85, 1.05], leftArm, leftArmSil);
  leftArm.userData.silMirror = leftArmSil;

  const rightArm = new THREE.Group();
  rightArm.position.set(0.98, 0.04, -0.08);
  const rightArmSil = new THREE.Group();
  rightArmSil.position.copy(rightArm.position);
  colorGroup.add(rightArm);
  silGroup.add(rightArmSil);
  addDualPart(armUpperGeo, furMat, [0.08, -0.26, 0], [0, 0, 0.22], [1, 1, 1], rightArm, rightArmSil);
  addDualPart(pawGeo, underFurMat, [0.14, -0.58, -0.02], [0, 0, 0], [1.05, 0.85, 1.05], rightArm, rightArmSil);
  rightArm.userData.silMirror = rightArmSil;

  // Sturdy feet near base (y ~ -0.88)
  const leftFoot = new THREE.Group();
  leftFoot.position.set(-0.46, -0.88, -0.1);
  const leftFootSil = new THREE.Group();
  leftFootSil.position.copy(leftFoot.position);
  colorGroup.add(leftFoot);
  silGroup.add(leftFootSil);
  addDualPart(footGeo, underFurMat, [0, 0, 0], [0, 0.12, 0], [1, 1, 1], leftFoot, leftFootSil);
  leftFoot.userData.silMirror = leftFootSil;

  const rightFoot = new THREE.Group();
  rightFoot.position.set(0.46, -0.88, -0.1);
  const rightFootSil = new THREE.Group();
  rightFootSil.position.copy(rightFoot.position);
  colorGroup.add(rightFoot);
  silGroup.add(rightFootSil);
  addDualPart(footGeo, underFurMat, [0, 0, 0], [0, -0.12, 0], [1, 1, 1], rightFoot, rightFootSil);
  rightFoot.userData.silMirror = rightFootSil;

  // Short fluffy pom-pom tail at rear (+Z)
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.44, 0.86);
  const tailSilGroup = new THREE.Group();
  tailSilGroup.position.copy(tailGroup.position);
  colorGroup.add(tailGroup);
  silGroup.add(tailSilGroup);
  addDualPart(tailGeo, furMat, [0, 0, 0.08], [0, 0, 0], [1.1, 1.0, 1.15], tailGroup, tailSilGroup);
  addDualPart(tailGeo, underFurMat, [0, -0.05, 0.14], [0, 0, 0], [0.7, 0.65, 0.7], tailGroup, tailSilGroup);
  tailGroup.userData.silMirror = tailSilGroup;

  // Optional [E] Glacial Veil translucent frosted-ice bubble
  let veilBubble: THREE.Group | null = null;
  let veilShellMat: THREE.MeshStandardMaterial | null = null;
  let veilWireMat: THREE.MeshBasicMaterial | null = null;
  let veilRingMesh: THREE.Mesh | null = null;

  if (includeVeilBubble) {
    veilBubble = new THREE.Group();
    veilBubble.visible = false;

    const veilShellGeo = new THREE.SphereGeometry(2.12, 28, 20);
    veilShellMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.12,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const veilShell = new THREE.Mesh(veilShellGeo, veilShellMat);
    veilShell.position.y = 0.12;
    veilShell.renderOrder = 4;
    veilBubble.add(veilShell);

    const veilWireGeo = new THREE.TorusGeometry(2.08, 0.068, 8, 36);
    veilWireMat = new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const veilTiltRing = new THREE.Mesh(veilWireGeo, veilWireMat);
    veilTiltRing.position.y = 0.12;
    veilTiltRing.rotation.set(Math.PI / 3, 0.45, 0);
    veilTiltRing.renderOrder = 5;
    veilBubble.add(veilTiltRing);

    const veilRingGeo = new THREE.TorusGeometry(2.2, 0.085, 10, 40);
    const veilRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    veilRingMesh = new THREE.Mesh(veilRingGeo, veilRingMat);
    veilRingMesh.position.y = 0.12;
    veilRingMesh.rotation.x = Math.PI / 2;
    veilRingMesh.renderOrder = 5;
    veilBubble.add(veilRingMesh);

    const shardGeo = new THREE.OctahedronGeometry(0.24, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.1,
      metalness: 0.2,
    });
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const shard = new THREE.Mesh(shardGeo, shardMat);
      shard.position.set(
        Math.cos(ang) * 2.18,
        0.12 + (s % 2 === 0 ? 0.32 : -0.28),
        Math.sin(ang) * 2.18
      );
      shard.scale.set(0.85, 1.45, 0.85);
      shard.rotation.z = s * 0.5;
      veilBubble.add(shard);
    }

    disposableGeos.push(veilShellGeo, veilWireGeo, veilRingGeo, shardGeo);
    disposableMats.push(veilShellMat, veilWireMat, veilRingMat, shardMat);

    orientGroup.add(veilBubble);
  }

  return {
    rootGroup,
    colorGroup,
    silGroup,
    leftArm,
    rightArm,
    leftFoot,
    rightFoot,
    tailGroup,
    veilBubble,
    veilShellMat,
    veilWireMat,
    veilRingMesh,
    colorMaterials,
    silMaterials,
    furMat,
    underFurMat,
    hornsMat,
    faceMat,
    disposableGeos,
    disposableMats,
    disposableTexs,
  };
}

/**
 * Animates Frost Fang's arms, waddle feet, fluffy tail, and Glacial Veil bubble cleanly
 * with zero per-frame allocations.
 */
export function animateYetiRig(
  rig: YetiRig,
  elapsed: number,
  phaseOffset: number,
  speedNorm: number,
  veilActive: boolean,
  veilRemaining = 0,
  stunned = false
): void {
  const t = elapsed * (stunned ? 0 : 7.5) + phaseOffset;
  const amp = stunned ? 0 : 0.16 + speedNorm * 0.24;

  const armSwing = Math.sin(t) * amp;
  rig.leftArm.rotation.x = armSwing;
  rig.rightArm.rotation.x = -armSwing;
  rig.leftArm.rotation.z = 0.08 + Math.abs(Math.sin(t)) * 0.08;
  rig.rightArm.rotation.z = -0.08 - Math.abs(Math.sin(t)) * 0.08;

  const footStep = Math.sin(t) * (0.14 + speedNorm * 0.18);
  rig.leftFoot.position.z = -0.1 + footStep;
  rig.rightFoot.position.z = -0.1 - footStep;
  rig.leftFoot.position.y = -0.88 + Math.max(0, Math.cos(t)) * 0.08 * speedNorm;
  rig.rightFoot.position.y = -0.88 + Math.max(0, -Math.cos(t)) * 0.08 * speedNorm;

  const tailWag = Math.sin(elapsed * 8.2 + phaseOffset) * 0.22;
  rig.tailGroup.rotation.y = tailWag;
  rig.tailGroup.rotation.x = 0.12 + Math.cos(elapsed * 8.2 + phaseOffset) * 0.06;

  // Keep silhouette mirror limbs aligned for 10%-90% progressive reveals
  const syncMirror = (src: THREE.Group) => {
    const mirror = src.userData.silMirror as THREE.Group | undefined;
    if (mirror) {
      mirror.position.copy(src.position);
      mirror.rotation.copy(src.rotation);
    }
  };
  if (rig.silGroup.visible) {
    syncMirror(rig.leftArm);
    syncMirror(rig.rightArm);
    syncMirror(rig.leftFoot);
    syncMirror(rig.rightFoot);
    syncMirror(rig.tailGroup);
  }

  if (rig.veilBubble) {
    rig.veilBubble.visible = veilActive;
    if (veilActive) {
      const pulse = 1 + Math.sin(elapsed * 10) * 0.03;
      rig.veilBubble.scale.set(pulse, pulse, pulse);
      rig.veilBubble.rotation.y = elapsed * 1.9;
      if (rig.veilRingMesh) {
        rig.veilRingMesh.rotation.z = -elapsed * 2.6;
        rig.veilRingMesh.rotation.y = Math.sin(elapsed * 3.1) * 0.35;
      }
      if (rig.veilShellMat && rig.veilWireMat) {
        // Gentle shimmer warning in the final 0.55s of the 2.5s Glacial Veil
        const flicker = veilRemaining < 0.55 ? 0.6 + 0.4 * Math.sin(elapsed * 34) : 1.0;
        rig.veilShellMat.opacity = 0.38 * flicker;
        rig.veilWireMat.opacity = 0.85 * flicker;
      }
    }
  }
}

export function disposeYetiRig(rig: YetiRig): void {
  for (const g of rig.disposableGeos) g.dispose();
  for (const m of rig.disposableMats) m.dispose();
  for (const tx of rig.disposableTexs) tx.dispose();
}
