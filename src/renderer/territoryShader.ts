import * as THREE from 'three';

export const MAX_TERRITORY_OWNERS = 32;

export interface TerritoryUniforms {
  uOwnerTex: { value: THREE.DataTexture };
  uOwnerColors: { value: THREE.Color[] };
  uGridRes: { value: number };
  uRippleCenter: { value: THREE.Vector2 };
  uRippleProgress: { value: number };
  uRippleOwnerId: { value: number };
  uSweepCenter: { value: THREE.Vector2 };
  uSweepProgress: { value: number };
  uSweepOwnerId: { value: number };
}

const TERRITORY_FRAGMENT_HELPERS = /* glsl */ `
  uniform sampler2D uOwnerTex;
  uniform vec3 uOwnerColors[32];
  uniform float uGridRes;
  uniform vec2 uRippleCenter;
  uniform float uRippleProgress;
  uniform int uRippleOwnerId;
  uniform vec2 uSweepCenter;
  uniform float uSweepProgress;
  uniform int uSweepOwnerId;

  varying vec2 vTerrUv;

  int sampleOwner(vec2 gridUv) {
    if (gridUv.x < 0.0 || gridUv.x > 1.0 || gridUv.y < 0.0 || gridUv.y > 1.0) {
      return 0;
    }
    return int(floor(texture2D(uOwnerTex, clamp(gridUv, 0.0, 1.0)).r * 255.0 + 0.5));
  }

  vec3 getOwnerColor(int id) {
    for (int i = 1; i < 32; i++) {
      if (i == id) return uOwnerColors[i];
    }
    return vec3(0.0);
  }
`;

/**
 * Builds a PBR MeshStandardMaterial for the raised 3D territory slab (y = 0.14)
 * with subtle checker/grain micro-pattern, beveled side-skirt shading, and a
 * neon-tinted outer border rim (emissiveIntensity: 0.7).
 */
export function createTerritoryMaterial(
  ownerDataTexture: THREE.DataTexture,
  ownerColors: THREE.Color[],
  gridRes: number
): { material: THREE.MeshStandardMaterial; uniforms: TerritoryUniforms } {
  const uniforms: TerritoryUniforms = {
    uOwnerTex: { value: ownerDataTexture },
    uOwnerColors: { value: ownerColors },
    uGridRes: { value: gridRes },
    uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uRippleProgress: { value: 1.0 },
    uRippleOwnerId: { value: 0 },
    uSweepCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uSweepProgress: { value: 0.0 },
    uSweepOwnerId: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.12,
    transparent: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec2 vTerrUv;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvTerrUv = uv;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TERRITORY_FRAGMENT_HELPERS}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>

        vec2 gridUv = vec2(vTerrUv.x, 1.0 - vTerrUv.y);
        float invRes = 1.0 / uGridRes;

        vec2 txCoord = gridUv * uGridRes - 0.5;
        vec2 center = floor(txCoord + 0.5);

        float totalWeight = 0.0;
        float ownedWeight = 0.0;

        int id1 = 0; float w1 = 0.0;
        int id2 = 0; float w2 = 0.0;
        int id3 = 0; float w3 = 0.0;

        for (int oy = -1; oy <= 1; oy++) {
          for (int ox = -1; ox <= 1; ox++) {
            vec2 tapCell = center + vec2(float(ox), float(oy));
            vec2 tapUv = (tapCell + 0.5) * invRes;
            float dist = length(tapCell - txCoord);
            float w = smoothstep(1.75, 0.0, dist);
            totalWeight += w;

            int oid = sampleOwner(tapUv);
            if (oid > 0) {
              ownedWeight += w;
              if (oid == id1) {
                w1 += w;
              } else if (id1 == 0) {
                id1 = oid;
                w1 = w;
              } else if (oid == id2) {
                w2 += w;
              } else if (id2 == 0) {
                id2 = oid;
                w2 = w;
              } else if (oid == id3) {
                w3 += w;
              } else if (id3 == 0) {
                id3 = oid;
                w3 = w;
              }
            }
          }
        }

        float coverage = ownedWeight / max(totalWeight, 0.0001);
        float edgeAlpha = smoothstep(0.42, 0.58, coverage);

        int domId = id1;
        float domWeight = w1;
        if (w2 > domWeight) {
          domId = id2;
          domWeight = w2;
        }
        if (w3 > domWeight) {
          domId = id3;
          domWeight = w3;
        }

        vec3 baseCol = domId > 0 ? getOwnerColor(domId) : vec3(0.0);
        float domFrac = ownedWeight > 0.001 ? domWeight / ownedWeight : 1.0;

        // Crisp 2-tone checker pattern on top cap + bright beveled top rim
        vec2 microCell = floor(gridUv * uGridRes * 0.45);
        float microChecker = mod(microCell.x + microCell.y, 2.0);
        vec3 slabCol = baseCol * (0.91 + 0.11 * microChecker);

        float topRim = smoothstep(0.44, 0.56, coverage) * (1.0 - smoothstep(0.58, 0.76, coverage));
        float seamRim = ownedWeight > 0.01 ? (1.0 - smoothstep(0.50, 0.74, domFrac)) : 0.0;
        slabCol = mix(slabCol, mix(baseCol, vec3(1.0), 0.26), topRim * 0.85);
        slabCol = mix(slabCol, baseCol * 0.62, seamRim * 0.65);

        // Capture radial ripple
        if (uRippleProgress > 0.0 && uRippleProgress < 1.0 && domId == uRippleOwnerId) {
          float rippleDist = length(gridUv - uRippleCenter);
          float waveRadius = uRippleProgress * 0.36;
          float ringGlow = smoothstep(0.14, 0.0, abs(rippleDist - waveRadius));
          float innerFlash = smoothstep(waveRadius + 0.06, 0.0, rippleDist) * 0.35;
          float fade = 1.0 - uRippleProgress;
          float rippleAmt = clamp((ringGlow * 0.72 + innerFlash) * fade, 0.0, 0.85);
          slabCol = mix(slabCol, vec3(1.0), rippleAmt);
        }

        // Conquest Sweep auto-fill wave (~500ms)
        if (uSweepProgress > 0.0 && uSweepOwnerId > 0) {
          float sweepDist = length(gridUv - uSweepCenter);
          float waveRadius = uSweepProgress * 1.48;
          float sweepMask = 1.0 - smoothstep(waveRadius - 0.06, waveRadius, sweepDist);
          if (sweepMask > 0.001) {
            vec3 sweepCol = getOwnerColor(uSweepOwnerId);
            float frontGlow = smoothstep(0.085, 0.0, abs(sweepDist - waveRadius)) * (1.0 - uSweepProgress * 0.4);
            sweepCol = mix(sweepCol, vec3(1.0), clamp(frontGlow * 0.8, 0.0, 0.85));
            slabCol = mix(slabCol, sweepCol, sweepMask);
            edgeAlpha = mix(edgeAlpha, 1.0, sweepMask);
          }
        }

        if (edgeAlpha <= 0.45) {
          discard;
        }

        diffuseColor = vec4(slabCol, 1.0);
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        #include <emissivemap_fragment>
        // Warm neon-tinted raised outer border rim (emissiveIntensity: 0.7)
        float neonRimMask = smoothstep(0.45, 0.56, coverage) * (1.0 - smoothstep(0.58, 0.72, coverage));
        vec3 neonTint = mix(baseCol, vec3(1.0, 0.98, 0.9), 0.38);
        totalEmissiveRadiance += neonTint * neonRimMask * 0.7 * edgeAlpha;
        `
      );
  };

  return { material, uniforms };
}

/**
 * Darker solid side-skirt material used across stacked vertical extrusion slices
 * (y = 0.03 .. 0.174) beneath the top territory cap so curved edges show real 3D walls.
 */
export function createTerritorySkirtMaterial(
  ownerDataTexture: THREE.DataTexture,
  ownerColors: THREE.Color[],
  gridRes: number
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.06,
    transparent: false,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOwnerTex = { value: ownerDataTexture };
    shader.uniforms.uOwnerColors = { value: ownerColors };
    shader.uniforms.uGridRes = { value: gridRes };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vTerrUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTerrUv = uv;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TERRITORY_FRAGMENT_HELPERS}`)
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 gridUv = vec2(vTerrUv.x, 1.0 - vTerrUv.y);
        float invRes = 1.0 / uGridRes;
        vec2 txCoord = gridUv * uGridRes - 0.5;
        vec2 center = floor(txCoord + 0.5);

        float totalWeight = 0.0;
        float ownedWeight = 0.0;
        int id1 = 0; float w1 = 0.0;

        for (int oy = -1; oy <= 1; oy++) {
          for (int ox = -1; ox <= 1; ox++) {
            vec2 tapCell = center + vec2(float(ox), float(oy));
            vec2 tapUv = (tapCell + 0.5) * invRes;
            float w = smoothstep(1.75, 0.0, length(tapCell - txCoord));
            totalWeight += w;
            int oid = sampleOwner(tapUv);
            if (oid > 0) {
              ownedWeight += w;
              if (id1 == 0 || oid == id1) {
                id1 = oid;
                w1 += w;
              }
            }
          }
        }

        float coverage = ownedWeight / max(totalWeight, 0.0001);
        if (coverage < 0.46 || id1 == 0) {
          discard;
        }

        vec3 skirtCol = getOwnerColor(id1) * 0.64;
        diffuseColor = vec4(skirtCol, 1.0);
        `
      );
  };

  return material;
}

/**
 * Thin contact-shadow material rendered on the grass right beneath the extruded slab.
 */
export function createTerritoryShadowMaterial(
  ownerDataTexture: THREE.DataTexture,
  gridRes: number
): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color: 0x040914,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uOwnerTex = { value: ownerDataTexture };
    shader.uniforms.uGridRes = { value: gridRes };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vTerrUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTerrUv = uv;`);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform sampler2D uOwnerTex;
        uniform float uGridRes;
        varying vec2 vTerrUv;
        int sampleShadowOwner(vec2 gridUv) {
          if (gridUv.x < 0.0 || gridUv.x > 1.0 || gridUv.y < 0.0 || gridUv.y > 1.0) return 0;
          return int(floor(texture2D(uOwnerTex, clamp(gridUv, 0.0, 1.0)).r * 255.0 + 0.5));
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        #include <color_fragment>
        vec2 gridUv = vec2(vTerrUv.x, 1.0 - vTerrUv.y);
        float invRes = 1.0 / uGridRes;
        float cov =
          (sampleShadowOwner(gridUv) > 0 ? 0.5 : 0.0) +
          (sampleShadowOwner(gridUv + vec2(invRes, 0.0)) > 0 ? 0.25 : 0.0) +
          (sampleShadowOwner(gridUv + vec2(0.0, invRes)) > 0 ? 0.25 : 0.0);
        float alpha = smoothstep(0.2, 0.75, cov);
        if (alpha <= 0.01) discard;
        diffuseColor.a *= alpha;
        `
      );
  };

  return material;
}
