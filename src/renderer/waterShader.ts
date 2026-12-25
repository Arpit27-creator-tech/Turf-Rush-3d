import * as THREE from 'three';

export interface OceanWaterUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: { value: number };
  uIslandRadius: { value: number };
}

const WATER_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  uniform float uTime;
  uniform float uIslandRadius;

  varying vec3 vWorldPos;

  // Lightweight procedural wave height for dual-scrolling normal perturbation
  float waveHeight(vec2 p, float t) {
    float w1 = sin(p.x * 0.24 + p.y * 0.14 + t * 1.45);
    float w2 = cos(p.x * 0.18 - p.y * 0.28 - t * 1.15);
    float w3 = sin((p.x + p.y) * 0.42 + t * 2.1) * 0.45;
    return (w1 + w2 + w3) * 0.35;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float dist = length(p);
    float shoreFactor = smoothstep(uIslandRadius * 0.85, uIslandRadius * 2.6, dist);

    // Depth color gradient: pale turquoise/aqua near shore -> deep teal ocean further out
    vec3 shallowCol = vec3(0.49, 0.83, 0.98); // #7dd3fc
    vec3 midCol = vec3(0.18, 0.76, 0.74);     // aqua-teal
    vec3 deepCol = vec3(0.05, 0.46, 0.43);    // #0f766e

    vec3 waterCol = mix(shallowCol, midCol, smoothstep(0.0, 0.45, shoreFactor));
    waterCol = mix(waterCol, deepCol, smoothstep(0.38, 1.0, shoreFactor));

    // Dual-scrolling normal perturbation for sunlit specular sparkles
    float eps = 0.22;
    float hC = waveHeight(p, uTime);
    float hX = waveHeight(p + vec2(eps, 0.0), uTime);
    float hZ = waveHeight(p + vec2(0.0, eps), uTime);
    vec3 normal = normalize(vec3(hC - hX, 1.65, hC - hZ));

    vec3 sunDir = normalize(vec3(0.48, 0.82, 0.28));
    vec3 viewDir = normalize(vec3(0.0, 0.85, 0.52));
    vec3 halfVec = normalize(sunDir + viewDir);

    float spec = pow(max(dot(normal, halfVec), 0.0), 88.0);
    float shimmer = pow(max(dot(normal, halfVec), 0.0), 22.0) * 0.14;

    // Softly pulsing shoreline foam ripples
    float foamWave = sin(dist * 0.85 - uTime * 2.3 + sin(p.x * 0.18) * 1.6);
    float shoreBand = 1.0 - smoothstep(uIslandRadius * 0.85, uIslandRadius * 1.48, dist);
    float foam = smoothstep(0.48, 0.92, foamWave) * shoreBand * 0.42;

    vec3 finalCol = waterCol + vec3(1.0, 0.98, 0.88) * (spec * 0.75 + shimmer);
    finalCol = mix(finalCol, vec3(0.97, 0.98, 0.99), foam);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export function createOceanWaterMaterial(islandRadius: number): {
  material: THREE.ShaderMaterial;
  uniforms: OceanWaterUniforms;
} {
  const uniforms: OceanWaterUniforms = {
    uTime: { value: 0 },
    uIslandRadius: { value: islandRadius },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERTEX_SHADER,
    fragmentShader: WATER_FRAGMENT_SHADER,
    depthWrite: true,
  });

  return { material, uniforms };
}
