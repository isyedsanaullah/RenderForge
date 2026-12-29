import * as THREE from 'three';
import { TEAM_RAIL_Z } from './railCurve';

/**
 * Single-mesh, fixed-pose curved standing portrait statue anchored on the
 * far-right side of the Team / About Me presenting rail (+X).
 *
 * Tunable constants exported below:
 * - STATUE_HEIGHT, STATUE_ASPECT, STATUE_SEGMENTS_X, STATUE_SEGMENTS_Y: sizing & tessellation
 * - DEPTH_SCALE, CURVE_BEND_DEPTH: face Z-bulge + gentle horizontal cylindrical curve
 * - STATUE_DESKTOP_BASE, STATUE_MOBILE_POSE: far-right placement & mobile fallback
 * - STATUE_FIXED_ROTATION_Y: right edge tilted 3D outward toward viewer, left edge inside
 * - STATUE_REVEAL_RANGE: scroll progress [start, end] where the statue fades in during the turn
 * - STATUE_SKIN_TINT_STRENGTH, STATUE_BRAND_CRIMSON: optional skin tint strength (0 = natural)
 */

export const STATUE_HEIGHT = 6.35;
export const STATUE_ASPECT = 1024 / 1282;
export const STATUE_SEGMENTS_X = 96;
export const STATUE_SEGMENTS_Y = 120;

export const DEPTH_SCALE = 0.44;
export const CURVE_BEND_DEPTH = 0.34;
export const BULGE_CENTER_U = 0.5;
export const BULGE_CENTER_V = 0.62; // 50% X, 38% from top in UV space (V = 1 - 0.38)
export const BULGE_RADIUS_U = 0.44;
export const BULGE_RADIUS_V = 0.52;

export const STATUE_DESKTOP_BASE = {
  x: 31.5,
  y: 2.02,
  railZ: TEAM_RAIL_Z,
  cameraDistance: 8.5,
  scale: 1.0,
} as const;
export const STATUE_MOBILE_POSE = { x: 31.5, y: 3.15, z: TEAM_RAIL_Z, scale: 0.56 } as const;

// -pi/2 faces -X toward camera; extra -0.34 rad pulls screen-right edge 3D outward & left edge inward
export const STATUE_FIXED_ROTATION_Y = -Math.PI / 2 - 0.34;
export const STATUE_FIXED_ROTATION_X = 0;

export const STATUE_REVEAL_RANGE = {
  start: 0.88,
  end: 0.94,
} as const;

export const STATUE_SKIN_TINT_STRENGTH = 0.0;
export const STATUE_BRAND_CRIMSON = [220 / 255, 38 / 255, 38 / 255] as const; // #dc2626

export interface StatueMeshHandle {
  mesh: THREE.Mesh;
  update: (progress: number, isNarrow: boolean, aspect: number) => void;
  dispose: () => void;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-6)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes far-right Z placement along the Team rail (+Z is screen-right when
 * looking down +X) so the portrait fills the right edge cleanly on 16:9 and 16:10.
 */
export function computeDesktopStatueZ(aspect: number): number {
  const clampedAspect = Math.min(2.15, Math.max(1.33, aspect));
  const halfH = STATUE_DESKTOP_BASE.cameraDistance * Math.tan((46 * Math.PI) / 360);
  const halfW = halfH * clampedAspect;
  const offsetRight = Math.max(2.6, halfW - 2.65);
  return STATUE_DESKTOP_BASE.railZ + offsetRight;
}

/**
 * Computes statue opacity across normalized 10-stop rail progress p in [0, 1].
 * Hidden on #opening (00) and Projects 01..07; fades in smoothly around the
 * 90-degree right turn into Station 09 (#team).
 */
export function getStatueVisibility(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return smoothstep(STATUE_REVEAL_RANGE.start, STATUE_REVEAL_RANGE.end, p);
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

    const nx = (u - 0.5) * 2;
    const curveBend = Math.max(0, 1 - nx * nx);

    pos.setZ(i, (DEPTH_SCALE * bulge + CURVE_BEND_DEPTH * curveBend) * alpha);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function createStatueMesh(): StatueMeshHandle {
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
    uSkinTint: { value: STATUE_SKIN_TINT_STRENGTH },
    uOpacity: { value: 0 },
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
      uniform float uOpacity;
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

        vec3 base = toSrgb(baseLinear.rgb);
        float skin = texture2D(skinMask, vUv).r;
        float lum = dot(base, vec3(0.299, 0.587, 0.114));

        vec3 crimson = uBrandCrimson * (0.25 + 0.75 * lum);
        vec3 tinted = mix(base, crimson, clamp(uSkinTint * skin, 0.0, 1.0));

        float keyShade = 0.94 + 0.08 * max(dot(normalize(vNormalDir), normalize(vec3(0.25, 0.35, 1.0))), 0.0);
        gl_FragColor = vec4(clamp(tinted * keyShade, 0.0, 1.0), baseLinear.a * uOpacity);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sanaullah-statue';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.rotation.set(STATUE_FIXED_ROTATION_X, STATUE_FIXED_ROTATION_Y, 0);
  mesh.position.set(
    STATUE_DESKTOP_BASE.x,
    STATUE_DESKTOP_BASE.y,
    computeDesktopStatueZ(16 / 9)
  );
  mesh.scale.setScalar(STATUE_DESKTOP_BASE.scale);

  let lastProgress = -1;
  let lastNarrow: boolean | null = null;
  let lastAspect = -1;

  function update(progress: number, isNarrow: boolean, aspect: number) {
    if (Math.abs(progress - lastProgress) > 1e-4) {
      lastProgress = progress;
      const opacity = getStatueVisibility(progress);
      uniforms.uOpacity.value = opacity;
      mesh.visible = opacity > 0.005;
    }

    if (isNarrow !== lastNarrow || Math.abs(aspect - lastAspect) > 1e-3) {
      lastNarrow = isNarrow;
      lastAspect = aspect;
      if (isNarrow) {
        mesh.position.set(STATUE_MOBILE_POSE.x, STATUE_MOBILE_POSE.y, STATUE_MOBILE_POSE.z);
        mesh.scale.setScalar(STATUE_MOBILE_POSE.scale);
      } else {
        mesh.position.set(
          STATUE_DESKTOP_BASE.x,
          STATUE_DESKTOP_BASE.y,
          computeDesktopStatueZ(aspect)
        );
        mesh.scale.setScalar(STATUE_DESKTOP_BASE.scale);
      }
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
