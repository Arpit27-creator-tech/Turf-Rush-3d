import * as THREE from 'three';

export const MAX_TERRITORY_OWNERS = 32;

export const TERRITORY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const TERRITORY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uOwnerTex;
  uniform vec3 uOwnerColors[32];
  uniform float uGridRes;
  uniform vec2 uRippleCenter;
  uniform float uRippleProgress;
  uniform int uRippleOwnerId;
  uniform vec2 uSweepCenter;
  uniform float uSweepProgress;
  uniform int uSweepOwnerId;

  varying vec2 vUv;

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

  void main() {
    // Flip V so DataTexture row 0 (-Z world top) aligns with CircleGeometry orientation
    vec2 gridUv = vec2(vUv.x, 1.0 - vUv.y);
    float invRes = 1.0 / uGridRes;

    // 3x3 integer texel neighborhood weighted smoothly in continuous texel space
    vec2 txCoord = gridUv * uGridRes - 0.5;
    vec2 center = floor(txCoord + 0.5);

    float totalWeight = 0.0;
    float ownedWeight = 0.0;

    // Track local candidate owner IDs in registers so adjacent RGB colors never blend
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

    // Subtle ground drop shadow shifted opposite directional sunlight onto biome floor
    vec2 shadowUv = gridUv - vec2(2.6 * invRes, 2.6 * invRes);
    int shadowCenter = sampleOwner(shadowUv);
    int shadowTapA = sampleOwner(shadowUv - vec2(invRes, 0.0));
    int shadowTapB = sampleOwner(shadowUv - vec2(0.0, invRes));
    float shadowCov =
      (shadowCenter > 0 ? 0.5 : 0.0) +
      (shadowTapA > 0 ? 0.25 : 0.0) +
      (shadowTapB > 0 ? 0.25 : 0.0);
    float rawShadow = smoothstep(0.25, 0.75, shadowCov) * 0.25;

    float finalAlpha = edgeAlpha + rawShadow * (1.0 - edgeAlpha);

    // Winner-takes-all dominant ownerId guarantees zero RGB bleed between neighbors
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

    // Subtle darkened cutout rim/bevel across the 0.38..0.55 edge band & two-owner seams
    float outerRim = smoothstep(0.38, 0.47, coverage) * (1.0 - smoothstep(0.51, 0.65, coverage));
    float seamRim = ownedWeight > 0.01 ? (1.0 - smoothstep(0.50, 0.74, domFrac)) : 0.0;
    float bevel = clamp(max(outerRim * 0.88, seamRim * 0.82), 0.0, 1.0);

    vec3 slabCol = mix(baseCol, baseCol * 0.54, bevel * 0.86);
    slabCol *= 1.02 - 0.04 * bevel;

    // Brief radial white-tinted capture brightness ripple over ~250ms
    if (uRippleProgress > 0.0 && uRippleProgress < 1.0 && domId == uRippleOwnerId) {
      float rippleDist = length(gridUv - uRippleCenter);
      float waveRadius = uRippleProgress * 0.36;
      float ringGlow = smoothstep(0.14, 0.0, abs(rippleDist - waveRadius));
      float innerFlash = smoothstep(waveRadius + 0.06, 0.0, rippleDist) * 0.35;
      float fade = 1.0 - uRippleProgress;
      float rippleAmt = clamp((ringGlow * 0.72 + innerFlash) * fade, 0.0, 0.85);
      slabCol = mix(slabCol, vec3(1.0), rippleAmt);
    }

    // Conquest Sweep auto-fill wave (~500ms) across remaining inside-polygon cells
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
        finalAlpha = max(finalAlpha, sweepMask);
      }
    }

    if (finalAlpha <= 0.001) {
      discard;
    }

    vec3 shadowCol = vec3(0.008, 0.014, 0.025);
    vec3 finalCol = (slabCol * edgeAlpha + shadowCol * rawShadow * (1.0 - edgeAlpha)) / max(finalAlpha, 0.0001);

    gl_FragColor = vec4(finalCol, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createTerritoryShaderMaterial(
  ownerDataTexture: THREE.DataTexture,
  ownerColors: THREE.Color[],
  gridRes: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOwnerTex: { value: ownerDataTexture },
      uOwnerColors: { value: ownerColors },
      uGridRes: { value: gridRes },
      uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uRippleProgress: { value: 1.0 },
      uRippleOwnerId: { value: 0 },
      uSweepCenter: { value: new THREE.Vector2(0.5, 0.5) },
      uSweepProgress: { value: 0.0 },
      uSweepOwnerId: { value: 0 },
    },
    vertexShader: TERRITORY_VERTEX_SHADER,
    fragmentShader: TERRITORY_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });
}
