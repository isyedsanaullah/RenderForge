import * as THREE from 'three';

/**
 * Single-mesh, scroll-driven portrait statue alongside The Forge Line crimson rail.
 *
 * Tunable constants exported below:
 * - STATUE_HEIGHT, STATUE_ASPECT, STATUE_SEGMENTS_X, STATUE_SEGMENTS_Y: plane sizing & tessellation
 * - DEPTH_SCALE, BULGE_CENTER_U, BULGE_CENTER_V, BULGE_RADIUS_U, BULGE_RADIUS_V: smooth 3D bulge
 * - STATUE_DESKTOP_OFFSET, STATUE_MOBILE_OFFSET: rail-following placement without blocking models/cards
 * - STATUE_PHASES: scroll progress thresholds (sideEnd -> turnEnd -> tintEnd -> 1.0 hold)
 * - STATUE_SIDE_ROTATION_Y, STATUE_MAX_WOBBLE_X: side-to-front turn angles in radians
 * - STATUE_SKIN_TINT_STRENGTH, STATUE_BRAND_CRIMSON: final skin tint intensity & #dc2626 brand red
 */

export const STATUE_HEIGHT = 1.54;
export const STATUE_ASPECT = 1024 / 1282;
export const STATUE_SEGMENTS_X = 96;
export const STATUE_SEGMENTS_Y = 120;

export const DEPTH_SCALE = 0.25;
export const BULGE_CENTER_U = 0.5;
export const BULGE_CENTER_V = 0.62; // 50% X, 38% from top in UV space (V = 1 - 0.38)
export const BULGE_RADIUS_U = 0.44;
export const BULGE_RADIUS_V = 0.52;

export const STATUE_DESKTOP_OFFSET = { x: 1.5, y: 1.08, leadZ: 4.5 } as const;
export const STATUE_MOBILE_OFFSET = { x: 0.78, y: 1.5, leadZ: 5.8 } as const;

export const STATUE_SIDE_ROTATION_Y = -0.9; // ~ -51.5 deg turned toward rail side
export const STATUE_MAX_WOBBLE_X = 0.05;
export const STATUE_PHASES = {
  sideEnd: 0.2,
  turnEnd: 0.6,
  tintEnd: 0.85,
} as const;

export const STATUE_SKIN_TINT_STRENGTH = 1.0;
export const STATUE_BRAND_CRIMSON = [220 / 255, 38 / 255, 38 / 255] as const; // #dc2626

export interface StatueState {
  rotationY: number;
  rotationX: number;
  skinTint: number;
}

export interface StatueMeshHandle {
  mesh: THREE.Mesh;
  update: (progress: number, camZ: number, isNarrow: boolean) => void;
  dispose: () => void;
}

export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure scroll-phase curve mapping normalized rail progress p in [0, 1]
 * to statue orientation and skin-only crimson tint weight.
 */
export function getStatueState(progress: number): StatueState {
  const p = Math.min(1, Math.max(0, progress));
  const { sideEnd, turnEnd, tintEnd } = STATUE_PHASES;

  if (p <= sideEnd) {
    return {
      rotationY: STATUE_SIDE_ROTATION_Y,
      rotationX: 0,
      skinTint: 0,
    };
  }

  if (p < turnEnd) {
    const t = (p - sideEnd) / (turnEnd - sideEnd);
    const eased = easeInOutCubic(t);
    return {
      rotationY: STATUE_SIDE_ROTATION_Y * (1 - eased),
      rotationX: Math.sin(t * Math.PI) * STATUE_MAX_WOBBLE_X,
      skinTint: 0,
    };
  }

  if (p < tintEnd) {
    return {
      rotationY: 0,
      rotationX: 0,
      skinTint: smoothstep(turnEnd, tintEnd, p) * STATUE_SKIN_TINT_STRENGTH,
    };
  }

  return {
    rotationY: 0,
    rotationX: 0,
    skinTint: STATUE_SKIN_TINT_STRENGTH,
  };
}

function applyPortraitDepthBulge(geometry: THREE.PlaneGeometry, image: HTMLImageElement): void {
  const sampleW = 128;
  const sampleH = 160;
  const offscreen = document.createElement('canvas');
  offscreen.width = sampleW;
  offscreen.height = sampleH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, sampleW, sampleH);
  if ('filter' in ctx) {
    ctx.filter = 'blur(4px)';
  }
  ctx.drawImage(image, 0, 0, sampleW, sampleH);
  if ('filter' in ctx) {
    ctx.filter = 'none';
  }
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const uv = geometry.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);

    const px = Math.min(sampleW - 1, Math.max(0, Math.floor(u * (sampleW - 1))));
    const py = Math.min(sampleH - 1, Math.max(0, Math.floor((1 - v) * (sampleH - 1))));
    const alpha = data[(py * sampleW + px) * 4 + 3] / 255;

    const dx = (u - BULGE_CENTER_U) / BULGE_RADIUS_U;
    const dy = (v - BULGE_CENTER_V) / BULGE_RADIUS_V;
    const bulge = Math.max(0, 1 - (dx * dx + dy * dy));

    pos.setZ(i, DEPTH_SCALE * bulge * alpha);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function createStatueMesh(reducedMotion: boolean): StatueMeshHandle {
  const geometry = new THREE.PlaneGeometry(
    STATUE_HEIGHT * STATUE_ASPECT,
    STATUE_HEIGHT,
    STATUE_SEGMENTS_X,
    STATUE_SEGMENTS_Y
  );

  const loader = new THREE.TextureLoader();

  const cutoutTexture = loader.load('/images/sanaullah-cutout.png', (tex) => {
    const img = tex.image as HTMLImageElement | undefined;
    if (img) {
      applyPortraitDepthBulge(geometry, img);
    }
  });
  cutoutTexture.colorSpace = THREE.SRGBColorSpace;
  cutoutTexture.minFilter = THREE.LinearMipmapLinearFilter;
  cutoutTexture.magFilter = THREE.LinearFilter;

  const skinMaskTexture = loader.load('/images/sanaullah-skin-mask.png');
  skinMaskTexture.colorSpace = THREE.NoColorSpace;
  skinMaskTexture.minFilter = THREE.LinearFilter;
  skinMaskTexture.magFilter = THREE.LinearFilter;
  skinMaskTexture.generateMipmaps = false;

  const uniforms = {
    map: { value: cutoutTexture },
    skinMask: { value: skinMaskTexture },
    uSkinTint: { value: reducedMotion ? STATUE_SKIN_TINT_STRENGTH : 0 },
    uAlphaTest: { value: 0.4 },
    uBrandCrimson: {
      value: new THREE.Vector3(
        STATUE_BRAND_CRIMSON[0],
        STATUE_BRAND_CRIMSON[1],
        STATUE_BRAND_CRIMSON[2]
      ),
    },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    depthWrite: true,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      void main() {
        vUv = uv;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D map;
      uniform sampler2D skinMask;
      uniform float uSkinTint;
      uniform float uAlphaTest;
      uniform vec3 uBrandCrimson;

      varying vec2 vUv;
      varying vec3 vNormalDir;

      vec3 toSrgb(vec3 linearRgb) {
        vec3 cutoff = step(linearRgb, vec3(0.0031308));
        vec3 low = linearRgb * 12.92;
        vec3 high = 1.055 * pow(max(linearRgb, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
        return mix(high, low, cutoff);
      }

      void main() {
        vec4 baseLinear = texture2D(map, vUv);
        if (baseLinear.a < uAlphaTest) discard;

        // Decode GPU sRGB-sampled PNG back to sRGB so original dark hair/shirt/logo and #dc2626 stay true
        vec3 base = toSrgb(baseLinear.rgb);
        float skin = texture2D(skinMask, vUv).r;
        float lum = dot(base, vec3(0.299, 0.587, 0.114));

        vec3 crimson = uBrandCrimson * (0.25 + 0.75 * lum);
        vec3 tinted = mix(base, crimson, clamp(uSkinTint * skin, 0.0, 1.0));

        // Subtle frontal key shading so the 3D bulge reads cleanly without darkening dark hair/shirt
        float keyShade = 0.94 + 0.08 * max(dot(normalize(vNormalDir), normalize(vec3(0.25, 0.35, 1.0))), 0.0);
        gl_FragColor = vec4(clamp(tinted * keyShade, 0.0, 1.0), baseLinear.a);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sanaullah-statue';
  mesh.frustumCulled = false;

  const initialState = getStatueState(reducedMotion ? 1 : 0);
  mesh.rotation.set(initialState.rotationX, initialState.rotationY, 0);
  mesh.position.set(
    STATUE_DESKTOP_OFFSET.x,
    STATUE_DESKTOP_OFFSET.y,
    6.2 - STATUE_DESKTOP_OFFSET.leadZ
  );

  let lastProgress = -1;
  let lastCamZ = Number.NaN;
  let lastNarrow: boolean | null = null;

  function update(progress: number, camZ: number, isNarrow: boolean) {
    const effectiveP = reducedMotion ? 1 : progress;
    const progressChanged = Math.abs(effectiveP - lastProgress) > 1e-4;
    const camChanged = Math.abs(camZ - lastCamZ) > 1e-4 || isNarrow !== lastNarrow;

    if (progressChanged) {
      lastProgress = effectiveP;
      const state = getStatueState(effectiveP);
      mesh.rotation.y = state.rotationY;
      mesh.rotation.x = state.rotationX;
      uniforms.uSkinTint.value = state.skinTint;
    }

    if (camChanged) {
      lastCamZ = camZ;
      lastNarrow = isNarrow;
      const offset = isNarrow ? STATUE_MOBILE_OFFSET : STATUE_DESKTOP_OFFSET;
      mesh.position.set(offset.x, offset.y, camZ - offset.leadZ);
      const scale = isNarrow ? 0.72 : 1.0;
      mesh.scale.setScalar(scale);
    }
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    cutoutTexture.dispose();
    skinMaskTexture.dispose();
  }

  return { mesh, update, dispose };
}
