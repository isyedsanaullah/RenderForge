import * as THREE from 'three';
import gsap from 'gsap';

export interface StationObjectHandle {
  root: THREE.Group;
  layers: {
    screen: THREE.Group;
    api: THREE.Group;
    database: THREE.Group;
  };
  interactiveMeshes: THREE.Object3D[];
  setExploded: (exploded: boolean, instant?: boolean) => void;
  update: (elapsed: number, animate: boolean) => void;
  dispose: () => void;
}

export type StationBuilderFn = (compactMode: boolean) => StationObjectHandle;

export interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  registerInteractive: (obj: THREE.Object3D, stationId: string) => void;
  disposeAll: () => void;
}

export function createTracker(interactiveMeshes: THREE.Object3D[]): ResourceTracker {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  return {
    trackGeo<T extends THREE.BufferGeometry>(g: T): T {
      geometries.push(g);
      return g;
    },
    trackMat<T extends THREE.Material>(m: T): T {
      materials.push(m);
      return m;
    },
    trackTex<T extends THREE.Texture>(t: T): T {
      textures.push(t);
      return t;
    },
    registerInteractive(obj: THREE.Object3D, stationId: string) {
      obj.userData.stationId = stationId;
      interactiveMeshes.push(obj);
    },
    disposeAll() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export function makeStandardSet(tracker: ResourceTracker) {
  return {
    steelMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x202736,
        metalness: 0.78,
        roughness: 0.3,
      })
    ),
    darkMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f141e,
        metalness: 0.65,
        roughness: 0.45,
      })
    ),
    crimsonMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0xb91c1c,
        emissiveIntensity: 1.5,
        metalness: 0.35,
        roughness: 0.28,
      })
    ),
    emberMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6b57,
        emissive: 0xef4444,
        emissiveIntensity: 1.3,
        metalness: 0.25,
        roughness: 0.3,
      })
    ),
    amberMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 1.15,
        metalness: 0.3,
        roughness: 0.32,
      })
    ),
    cyanGlassMat: tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x162235,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.38,
        metalness: 0.85,
        roughness: 0.16,
        transparent: true,
        opacity: 0.9,
      })
    ),
  };
}

export function finalizeStationHandle(
  root: THREE.Group,
  screenLayer: THREE.Group,
  apiLayer: THREE.Group,
  databaseLayer: THREE.Group,
  interactiveMeshes: THREE.Object3D[],
  tracker: ResourceTracker,
  targets: { screenY: number; apiY: number; databaseY: number },
  onTick: (elapsed: number, animate: boolean) => void
): StationObjectHandle {
  const assembled = { screenY: 0, apiY: 0, databaseY: 0 };
  let isExploded = false;

  function setExploded(exploded: boolean, instant = false) {
    isExploded = exploded;
    const duration = instant ? 0 : 0.9;
    const ease = 'power3.inOut';

    gsap.killTweensOf(screenLayer.position);
    gsap.killTweensOf(apiLayer.position);
    gsap.killTweensOf(databaseLayer.position);

    const yS = exploded ? targets.screenY : assembled.screenY;
    const yA = exploded ? targets.apiY : assembled.apiY;
    const yD = exploded ? targets.databaseY : assembled.databaseY;

    if (instant) {
      screenLayer.position.y = yS;
      apiLayer.position.y = yA;
      databaseLayer.position.y = yD;
      return;
    }

    gsap.to(screenLayer.position, { y: yS, duration, ease });
    gsap.to(apiLayer.position, { y: yA, duration, ease });
    gsap.to(databaseLayer.position, { y: yD, duration, ease });
  }

  return {
    root,
    layers: { screen: screenLayer, api: apiLayer, database: databaseLayer },
    interactiveMeshes,
    setExploded,
    update(elapsed: number, animate: boolean) {
      if (!isExploded && animate) {
        root.rotation.y = Math.sin(elapsed * 0.35) * 0.14;
      }
      onTick(elapsed, animate);
    },
    dispose() {
      gsap.killTweensOf(screenLayer.position);
      gsap.killTweensOf(apiLayer.position);
      gsap.killTweensOf(databaseLayer.position);
      tracker.disposeAll();
    },
  };
}

export function createQrTexture(tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d1119';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#f8fafc';
    const cells = 8;
    const size = 12;
    const pad = 16;
    for (let r = 0; r < cells; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        const corner =
          (r < 2 && c < 2) || (r < 2 && c > 5) || (r > 5 && c < 2);
        const hash = ((r * 7 + c * 13) % 5) < 2;
        if (corner || hash) {
          ctx.fillRect(pad + c * size, pad + r * size, size - 2, size - 2);
        }
      }
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);
  }
  const tex = tracker.trackTex(new THREE.CanvasTexture(canvas));
  tex.needsUpdate = true;
  return tex;
}
