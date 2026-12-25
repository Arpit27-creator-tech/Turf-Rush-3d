import * as THREE from 'three';
import type { ArenaPolygonData, Vec2 } from '../game/polygonGeometry';

export interface CountryArenaBuildParams {
  polygon: ArenaPolygonData;
  floorMat: THREE.Material;
  rimMat: THREE.Material;
  borderMat: THREE.Material;
  borderGlowMat: THREE.Material;
  borderLineMat: THREE.LineBasicMaterial;
  dropMat: THREE.Material;
  beachMat: THREE.Material;
  foamMat: THREE.Material;
  cyberTrimMat: THREE.Material;
  cyberLowerMat: THREE.Material;
  pylonBaseMat: THREE.Material;
  cyberPylonGlowMat: THREE.Material;
  cyberDepthMat: THREE.Material;
}

export interface CountryArenaBuildResult {
  arenaGroup: THREE.Group;
  cyberDecoGroup: THREE.Group;
  territoryGeo: THREE.BufferGeometry;
  disposableGeometries: THREE.BufferGeometry[];
}

/**
 * Computes averaged outward unit normals at each vertex for mitered perimeter ribbons.
 */
function computeVertexOutwardNormals(verts: readonly Vec2[]): Vec2[] {
  const n = verts.length;
  const normals: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = verts[(i - 1 + n) % n];
    const curr = verts[i];
    const next = verts[(i + 1) % n];

    const dx1 = curr.x - prev.x;
    const dz1 = curr.z - prev.z;
    const l1 = Math.hypot(dx1, dz1) || 1;
    const n1x = dz1 / l1;
    const n1z = -dx1 / l1;

    const dx2 = next.x - curr.x;
    const dz2 = next.z - curr.z;
    const l2 = Math.hypot(dx2, dz2) || 1;
    const n2x = dz2 / l2;
    const n2z = -dx2 / l2;

    let nx = n1x + n2x;
    let nz = n1z + n2z;
    const nl = Math.hypot(nx, nz);
    if (nl < 1e-4) {
      nx = n2x;
      nz = n2z;
    } else {
      nx /= nl;
      nz /= nl;
    }
    // Clamp miter scale to avoid spikes at sharp bends
    const dot = Math.max(0.45, nx * n2x + nz * n2z);
    const miter = Math.min(1.85, 1 / dot);
    normals.push({ x: nx * miter, z: nz * miter });
  }
  return normals;
}

/**
 * Builds a closed horizontal/beveled perimeter ribbon geometry following the country polygon.
 */
function buildPerimeterRibbonGeo(
  verts: readonly Vec2[],
  normals: readonly Vec2[],
  innerOffset: number,
  outerOffset: number,
  yInner: number,
  yOuter: number
): THREE.BufferGeometry {
  const n = verts.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const v = verts[idx];
    const nm = normals[idx];
    const base = i * 6;

    positions[base] = v.x + nm.x * innerOffset;
    positions[base + 1] = yInner;
    positions[base + 2] = v.z + nm.z * innerOffset;

    positions[base + 3] = v.x + nm.x * outerOffset;
    positions[base + 4] = yOuter;
    positions[base + 5] = v.z + nm.z * outerOffset;
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = (i + 1) * 2;
    const d = c + 1;
    // Counter-clockwise top-facing winding (+Y normal) so FrontSide never culls
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 3D extruded country floor, glowing border rim, LineLoop outline,
 * silhouette drop shadow, and perimeter Cyber Grid pylons.
 */
export function buildCountryArenaMeshes(
  params: CountryArenaBuildParams
): CountryArenaBuildResult {
  const {
    polygon,
    floorMat,
    rimMat,
    borderMat,
    borderGlowMat,
    borderLineMat,
    dropMat,
    beachMat,
    foamMat,
    cyberTrimMat,
    cyberLowerMat,
    pylonBaseMat,
    cyberPylonGlowMat,
    cyberDepthMat,
  } = params;

  const arenaGroup = new THREE.Group();
  const cyberDecoGroup = new THREE.Group();
  const disposableGeometries: THREE.BufferGeometry[] = [];
  const verts = polygon.vertices;
  const normals = computeVertexOutwardNormals(verts);

  // Build THREE.Shape in (x, -z) so rotateX(-PI/2) aligns directly with world (x, z)
  const shape = new THREE.Shape();
  shape.moveTo(verts[0].x, -verts[0].z);
  for (let i = 1; i < verts.length; i++) {
    shape.lineTo(verts[i].x, -verts[i].z);
  }
  shape.closePath();

  // 1. Extruded country landmass slab (~1.4 depth) + beveled biome cliff skirt
  const extrudeDepth = 1.45;
  const bevelThickness = 0.22;
  const floorGeo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.36,
    bevelSegments: 2,
    curveSegments: 1,
  });
  floorGeo.rotateX(-Math.PI / 2);
  // Top beveled cap sits cleanly at y = 0
  floorGeo.translate(0, -(extrudeDepth + bevelThickness), 0);

  // Normalize UVs across [-gridHalfExtent, +gridHalfExtent] for consistent biome tiling
  const posAttr = floorGeo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = floorGeo.getAttribute('uv') as THREE.BufferAttribute;
  const span = polygon.gridHalfExtent * 2;
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);
    uvAttr.setXY(i, (wx + polygon.gridHalfExtent) / span, 1 - (wz + polygon.gridHalfExtent) / span);
  }
  uvAttr.needsUpdate = true;

  const floorMesh = new THREE.Mesh(floorGeo, [floorMat, rimMat]);
  floorMesh.receiveShadow = true;
  arenaGroup.add(floorMesh);
  disposableGeometries.push(floorGeo);

  // 2. Crisp elevated glowing perimeter border rim + LineLoop coastline
  const borderTopGeo = buildPerimeterRibbonGeo(verts, normals, -0.22, 0.72, 0.36, 0.36);
  const borderTop = new THREE.Mesh(borderTopGeo, borderMat);
  arenaGroup.add(borderTop);
  disposableGeometries.push(borderTopGeo);

  const borderInnerWallGeo = buildPerimeterRibbonGeo(verts, normals, -0.22, -0.22, 0.0, 0.36);
  const borderInnerWall = new THREE.Mesh(borderInnerWallGeo, borderMat);
  arenaGroup.add(borderInnerWall);
  disposableGeometries.push(borderInnerWallGeo);

  const borderOuterWallGeo = buildPerimeterRibbonGeo(verts, normals, 0.72, 0.72, 0.36, -0.25);
  const borderOuterWall = new THREE.Mesh(borderOuterWallGeo, borderMat);
  arenaGroup.add(borderOuterWall);
  disposableGeometries.push(borderOuterWallGeo);

  const borderGlowGeo = buildPerimeterRibbonGeo(verts, normals, -0.65, 1.85, 0.09, 0.09);
  const borderGlow = new THREE.Mesh(borderGlowGeo, borderGlowMat);
  arenaGroup.add(borderGlow);
  disposableGeometries.push(borderGlowGeo);

  const linePositions = new Float32Array(verts.length * 3);
  for (let i = 0; i < verts.length; i++) {
    linePositions[i * 3] = verts[i].x;
    linePositions[i * 3 + 1] = 0.42;
    linePositions[i * 3 + 2] = verts[i].z;
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const borderLine = new THREE.LineLoop(lineGeo, borderLineMat);
  arenaGroup.add(borderLine);
  disposableGeometries.push(lineGeo);

  // 2b. Country-clipped territory overlay geometry matching worldToGrid UVs
  const territoryGeo = new THREE.ShapeGeometry(shape);
  territoryGeo.rotateX(-Math.PI / 2);
  const tPosAttr = territoryGeo.getAttribute('position') as THREE.BufferAttribute;
  const tUvAttr = territoryGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < tPosAttr.count; i++) {
    const wx = tPosAttr.getX(i);
    const wz = tPosAttr.getZ(i);
    tUvAttr.setXY(
      i,
      (wx + polygon.gridHalfExtent) / span,
      1 - (wz + polygon.gridHalfExtent) / span
    );
  }
  tUvAttr.needsUpdate = true;
  disposableGeometries.push(territoryGeo);

  // 3. Soft ambient-occlusion shadow + sandy wet beach + pulsing sea foam around island perimeter
  const dropGeo = new THREE.ShapeGeometry(shape);
  dropGeo.rotateX(-Math.PI / 2);
  const dropMesh = new THREE.Mesh(dropGeo, dropMat);
  dropMesh.position.y = -1.76;
  dropMesh.scale.set(1.038, 1, 1.038);
  arenaGroup.add(dropMesh);
  disposableGeometries.push(dropGeo);

  const beachGeo = buildPerimeterRibbonGeo(verts, normals, 0.72, 4.6, -1.68, -1.96);
  const beachMesh = new THREE.Mesh(beachGeo, beachMat);
  beachMesh.receiveShadow = true;
  arenaGroup.add(beachMesh);
  disposableGeometries.push(beachGeo);

  const foamGeo = buildPerimeterRibbonGeo(verts, normals, 4.2, 5.7, -1.94, -2.0);
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  arenaGroup.add(foamMesh);
  disposableGeometries.push(foamGeo);

  // 4. Cyber Grid perimeter depth, trim & arc-length-sampled coastal pylons
  const cyberDepthGeo = new THREE.ShapeGeometry(shape);
  cyberDepthGeo.rotateX(-Math.PI / 2);
  const cPosAttr = cyberDepthGeo.getAttribute('position') as THREE.BufferAttribute;
  const cUvAttr = cyberDepthGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < cPosAttr.count; i++) {
    const wx = cPosAttr.getX(i);
    const wz = cPosAttr.getZ(i);
    cUvAttr.setXY(
      i,
      (wx + polygon.gridHalfExtent) / span,
      1 - (wz + polygon.gridHalfExtent) / span
    );
  }
  cUvAttr.needsUpdate = true;
  const cyberDepthMesh = new THREE.Mesh(cyberDepthGeo, cyberDepthMat);
  cyberDepthMesh.position.y = 0.008;
  cyberDepthMesh.renderOrder = 0;
  cyberDecoGroup.add(cyberDepthMesh);
  disposableGeometries.push(cyberDepthGeo);

  const cyberTrimGeo = buildPerimeterRibbonGeo(verts, normals, -0.05, 0.3, 0.38, 0.38);
  const cyberTrim = new THREE.Mesh(cyberTrimGeo, cyberTrimMat);
  cyberDecoGroup.add(cyberTrim);
  disposableGeometries.push(cyberTrimGeo);

  const cyberLowerGeo = buildPerimeterRibbonGeo(verts, normals, 2.0, 2.6, -1.75, -1.75);
  const cyberLower = new THREE.Mesh(cyberLowerGeo, cyberLowerMat);
  cyberDecoGroup.add(cyberLower);
  disposableGeometries.push(cyberLowerGeo);

  // Sample 24 evenly spaced pylons along the polygon coastline
  const segLens: number[] = [];
  let totalPerim = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    segLens.push(len);
    totalPerim += len;
  }

  const pylonCount = 24;
  const pylonBaseGeo = new THREE.BoxGeometry(1.4, 2.2, 1.4);
  const pylonGlowGeo = new THREE.BoxGeometry(0.65, 1.65, 0.65);
  const pylonBases = new THREE.InstancedMesh(pylonBaseGeo, pylonBaseMat, pylonCount);
  const pylonGlows = new THREE.InstancedMesh(pylonGlowGeo, cyberPylonGlowMat, pylonCount);
  const dummy = new THREE.Object3D();

  let segIdx = 0;
  let segAccum = 0;
  for (let pIdx = 0; pIdx < pylonCount; pIdx++) {
    const targetDist = (pIdx / pylonCount) * totalPerim;
    while (segIdx < segLens.length - 1 && segAccum + segLens[segIdx] < targetDist) {
      segAccum += segLens[segIdx];
      segIdx++;
    }
    const a = verts[segIdx];
    const b = verts[(segIdx + 1) % verts.length];
    const len = segLens[segIdx] || 1;
    const t = Math.max(0, Math.min(1, (targetDist - segAccum) / len));
    const outX = (b.z - a.z) / len;
    const outZ = -(b.x - a.x) / len;
    const px = a.x + (b.x - a.x) * t + outX * 2.8;
    const pz = a.z + (b.z - a.z) * t + outZ * 2.8;
    const yaw = Math.atan2(outX, outZ);

    dummy.position.set(px, 0.1, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pylonBases.setMatrixAt(pIdx, dummy.matrix);

    dummy.position.set(px, 1.35, pz);
    dummy.updateMatrix();
    pylonGlows.setMatrixAt(pIdx, dummy.matrix);
  }
  pylonBases.instanceMatrix.needsUpdate = true;
  pylonGlows.instanceMatrix.needsUpdate = true;
  cyberDecoGroup.add(pylonBases, pylonGlows);
  disposableGeometries.push(pylonBaseGeo, pylonGlowGeo);

  arenaGroup.add(cyberDecoGroup);

  return {
    arenaGroup,
    cyberDecoGroup,
    territoryGeo,
    disposableGeometries,
  };
}
