import * as THREE from 'three';
import gsap from 'gsap';
import { createKapStationObject, type KapStationHandle } from './kapStationObject';

export type StationObjectHandle = KapStationHandle;

type StationBuilderFn = (compactMode: boolean) => StationObjectHandle;

interface ResourceTracker {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  registerInteractive: (obj: THREE.Object3D, stationId: string) => void;
  disposeAll: () => void;
}

function createTracker(interactiveMeshes: THREE.Object3D[]): ResourceTracker {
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

function makeStandardSet(tracker: ResourceTracker) {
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

function finalizeStationHandle(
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

function createQrTexture(tracker: ResourceTracker): THREE.CanvasTexture {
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

const buildPrintQ: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);
  const seg = compactMode ? 12 : 20;

  // Database layer: S3 bucket cylinders + Postgres base plinth
  const basePlate = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.75, 1.9, 0.24, seg)),
    mats.darkMat
  );
  basePlate.position.y = -1.0;
  databaseLayer.add(basePlate);
  tracker.registerInteractive(basePlate, 'printq');

  const bucketGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.36, 0.4, 0.65, seg));
  [-0.95, 0, 0.95].forEach((x) => {
    const bucket = new THREE.Mesh(bucketGeo, mats.steelMat);
    bucket.position.set(x, -0.58, -0.45);
    databaseLayer.add(bucket);
    tracker.registerInteractive(bucket, 'printq');
  });

  // API layer: rotary print drum spool + Fastify/BullMQ bridge frame
  const drum = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.9, seg)),
    mats.crimsonMat
  );
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.15, 0.1);
  apiLayer.add(drum);
  tracker.registerInteractive(drum, 'printq');

  const frame = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(2.3, 0.22, 1.15)),
    mats.steelMat
  );
  frame.position.set(0, -0.15, 0.1);
  apiLayer.add(frame);
  tracker.registerInteractive(frame, 'printq');

  // Screen layer: QR scanner placard + cascading glowing pages
  const qrMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      map: createQrTexture(tracker),
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.2,
    })
  );
  const qrTablet = new THREE.Mesh(tracker.trackGeo(new THREE.BoxGeometry(1.05, 1.05, 0.1)), qrMat);
  qrTablet.position.set(-1.05, 0.95, 0.35);
  qrTablet.rotation.y = 0.3;
  screenLayer.add(qrTablet);
  tracker.registerInteractive(qrTablet, 'printq');

  const sheetGeo = tracker.trackGeo(new THREE.BoxGeometry(0.68, 0.04, 0.9));
  const sheets: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i += 1) {
    const sheet = new THREE.Mesh(sheetGeo, i % 2 === 0 ? mats.cyanGlassMat : mats.emberMat);
    sheet.position.set(0.35 + i * 0.18, 0.88 - i * 0.18, 0.25);
    sheet.rotation.z = -0.26;
    screenLayer.add(sheet);
    tracker.registerInteractive(sheet, 'printq');
    sheets.push(sheet);
  }

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.45, apiY: 0, databaseY: -1.3 },
    (elapsed, animate) => {
      if (!animate) return;
      drum.rotation.x = elapsed * 1.4;
      sheets.forEach((s, idx) => {
        s.position.y = 0.88 - ((elapsed * 0.55 + idx * 0.25) % 1.0) * 0.72;
      });
    }
  );
};

const buildCollegesHub: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);
  const seg = compactMode ? 12 : 20;

  // Database layer: Prisma Postgres ring + Chroma vector spire
  const dbRing = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(1.55, 0.1, 10, compactMode ? 24 : 36)),
    mats.steelMat
  );
  dbRing.rotation.x = Math.PI / 2;
  dbRing.position.y = -0.95;
  databaseLayer.add(dbRing);
  tracker.registerInteractive(dbRing, 'collegeshub');

  const spire = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.45, 0.7, 0.7, seg)),
    mats.darkMat
  );
  spire.position.y = -0.85;
  databaseLayer.add(spire);
  tracker.registerInteractive(spire, 'collegeshub');

  // API layer: 20-domain octagonal core + AI crimson gem
  const hubCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.68, 0)),
    mats.crimsonMat
  );
  hubCore.position.y = 0.2;
  apiLayer.add(hubCore);
  tracker.registerInteractive(hubCore, 'collegeshub');

  // Screen layer: orbiting Next.js portal pods
  const podOrbit = new THREE.Group();
  podOrbit.position.y = 0.85;
  screenLayer.add(podOrbit);
  const podGeo = tracker.trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.12));
  const podCount = 6;
  for (let i = 0; i < podCount; i += 1) {
    const angle = (i / podCount) * Math.PI * 2;
    const pod = new THREE.Mesh(podGeo, i === 0 ? mats.emberMat : mats.cyanGlassMat);
    pod.position.set(Math.cos(angle) * 1.45, Math.sin(angle * 2) * 0.16, Math.sin(angle) * 1.45);
    pod.lookAt(0, pod.position.y, 0);
    podOrbit.add(pod);
    tracker.registerInteractive(pod, 'collegeshub');
  }

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.5, apiY: 0, databaseY: -1.35 },
    (elapsed, animate) => {
      if (!animate) return;
      hubCore.rotation.y = elapsed * 0.65;
      podOrbit.rotation.y = -elapsed * 0.42;
    }
  );
};

const buildItrcWorkforce: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);
  const seg = compactMode ? 12 : 18;

  // Database layer: 16-collection ledger plinth
  const plinth = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(2.8, 0.28, 1.6)),
    mats.darkMat
  );
  plinth.position.y = -1.0;
  databaseLayer.add(plinth);
  tracker.registerInteractive(plinth, 'itrc-workforce');

  // API layer: twin industrial turnstile pillars + Puppeteer A4 stack
  const pillarGeo = tracker.trackGeo(new THREE.BoxGeometry(0.38, 1.65, 0.55));
  [-1.05, 1.05].forEach((x) => {
    const pillar = new THREE.Mesh(pillarGeo, mats.steelMat);
    pillar.position.set(x, 0.05, 0);
    apiLayer.add(pillar);
    tracker.registerInteractive(pillar, 'itrc-workforce');
  });

  const scannerBar = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 1.75, seg)),
    mats.crimsonMat
  );
  scannerBar.rotation.z = Math.PI / 2;
  scannerBar.position.y = 0.2;
  apiLayer.add(scannerBar);
  tracker.registerInteractive(scannerBar, 'itrc-workforce');

  // Screen layer: sweeping laser curtain + A4 plate
  const laserPlane = new THREE.Mesh(
    tracker.trackGeo(new THREE.PlaneGeometry(1.7, 0.08)),
    mats.emberMat
  );
  laserPlane.position.y = 0.5;
  screenLayer.add(laserPlane);
  tracker.registerInteractive(laserPlane, 'itrc-workforce');

  const a4Plate = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.95, 1.15, 0.06)),
    mats.cyanGlassMat
  );
  a4Plate.position.set(0, 1.15, -0.45);
  screenLayer.add(a4Plate);
  tracker.registerInteractive(a4Plate, 'itrc-workforce');

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.45, apiY: 0, databaseY: -1.35 },
    (elapsed, animate) => {
      if (!animate) return;
      laserPlane.position.y = 0.25 + Math.sin(elapsed * 2.1) * 0.45;
    }
  );
};

const buildUvems: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);

  // Database layer: block checkpoints grid
  const blockGeo = tracker.trackGeo(new THREE.BoxGeometry(0.55, 0.22, 0.55));
  for (let gx = -1; gx <= 1; gx += 1) {
    for (let gz = -1; gz <= 1; gz += 1) {
      if (gx === 0 && gz === 0) continue;
      const b = new THREE.Mesh(blockGeo, mats.steelMat);
      b.position.set(gx * 0.85, -0.95, gz * 0.72);
      databaseLayer.add(b);
      tracker.registerInteractive(b, 'uvems');
    }
  }

  // API layer: outer biometric halo ring
  const halo = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(1.15, 0.07, 10, compactMode ? 24 : 36)),
    mats.crimsonMat
  );
  halo.position.y = 0.25;
  apiLayer.add(halo);
  tracker.registerInteractive(halo, 'uvems');

  // Screen layer: geodesic wireframe biometric face core
  const wireMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf87171,
      wireframe: true,
      transparent: true,
      opacity: 0.9,
    })
  );
  const faceMesh = new THREE.Mesh(
    tracker.trackGeo(new THREE.IcosahedronGeometry(0.68, compactMode ? 1 : 2)),
    wireMat
  );
  faceMesh.scale.set(0.85, 1.15, 0.9);
  faceMesh.position.y = 0.35;
  screenLayer.add(faceMesh);
  tracker.registerInteractive(faceMesh, 'uvems');

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.5, apiY: 0, databaseY: -1.3 },
    (elapsed, animate) => {
      if (!animate) return;
      faceMesh.rotation.y = elapsed * 0.6;
      halo.rotation.x = Math.sin(elapsed * 0.7) * 0.35;
    }
  );
};

const buildGifto: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);
  const seg = compactMode ? 12 : 18;

  // Database layer: Sequelize + Mongo dual plinth
  const dualBase = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(2.3, 0.26, 2.0)),
    mats.darkMat
  );
  dualBase.position.y = -0.98;
  databaseLayer.add(dualBase);
  tracker.registerInteractive(dualBase, 'gifto');

  // API layer: open crimson-rimmed gift crate
  const crate = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.35, 0.9, 1.35)),
    mats.steelMat
  );
  crate.position.y = -0.1;
  apiLayer.add(crate);
  tracker.registerInteractive(crate, 'gifto');

  const ribbonX = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.42, 0.94, 0.2)),
    mats.crimsonMat
  );
  ribbonX.position.y = -0.1;
  apiLayer.add(ribbonX);
  tracker.registerInteractive(ribbonX, 'gifto');

  // Screen layer: floating modular bundle cubes + Socket.IO beacon
  const giftCubes: THREE.Mesh[] = [];
  const cubeGeo = tracker.trackGeo(new THREE.BoxGeometry(0.4, 0.4, 0.4));
  const offsets: Array<[number, number, number]> = [
    [-0.75, 0.85, 0.25],
    [0.75, 0.95, -0.2],
    [0, 1.25, 0],
  ];
  offsets.forEach(([x, y, z], idx) => {
    const c = new THREE.Mesh(cubeGeo, idx === 2 ? mats.emberMat : mats.cyanGlassMat);
    c.position.set(x, y, z);
    screenLayer.add(c);
    tracker.registerInteractive(c, 'gifto');
    giftCubes.push(c);
  });

  const beacon = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(0.18, seg, seg)),
    mats.crimsonMat
  );
  beacon.position.set(0, 1.7, 0);
  screenLayer.add(beacon);
  tracker.registerInteractive(beacon, 'gifto');

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.45, apiY: 0, databaseY: -1.25 },
    (elapsed, animate) => {
      if (!animate) return;
      giftCubes.forEach((c, idx) => {
        c.rotation.y = elapsed * (0.6 + idx * 0.2);
        c.position.y += Math.sin(elapsed * 1.8 + idx) * 0.0025;
      });
    }
  );
};

const buildNutriTrack: StationBuilderFn = (compactMode) => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);
  const seg = compactMode ? 12 : 22;

  // Database layer: regional table pad
  const pad = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.5, 1.7, 0.24, seg)),
    mats.darkMat
  );
  pad.position.y = -0.98;
  databaseLayer.add(pad);
  tracker.registerInteractive(pad, 'nutritrack');

  // API layer: luminous Gemini core
  const core = new THREE.Mesh(
    tracker.trackGeo(new THREE.OctahedronGeometry(0.45, 1)),
    mats.amberMat
  );
  core.position.y = 0.25;
  apiLayer.add(core);
  tracker.registerInteractive(core, 'nutritrack');

  // Screen layer: 3 gyroscopic macro rings
  const ringSeg = compactMode ? 24 : 40;
  const ring1 = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(0.85, 0.055, 8, ringSeg)),
    mats.crimsonMat
  );
  const ring2 = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(1.12, 0.05, 8, ringSeg)),
    mats.steelMat
  );
  const ring3 = new THREE.Mesh(
    tracker.trackGeo(new THREE.TorusGeometry(1.38, 0.045, 8, ringSeg)),
    mats.cyanGlassMat
  );
  [ring1, ring2, ring3].forEach((r, idx) => {
    r.position.y = 0.3;
    r.rotation.x = 0.6 + idx * 0.45;
    screenLayer.add(r);
    tracker.registerInteractive(r, 'nutritrack');
  });

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.5, apiY: 0, databaseY: -1.3 },
    (elapsed, animate) => {
      if (!animate) return;
      ring1.rotation.y = elapsed * 0.9;
      ring2.rotation.z = -elapsed * 0.65;
      ring3.rotation.x = elapsed * 0.5;
      core.rotation.y = -elapsed * 0.8;
    }
  );
};

const buildItrcWebsite: StationBuilderFn = () => {
  const root = new THREE.Group();
  const screenLayer = new THREE.Group();
  const apiLayer = new THREE.Group();
  const databaseLayer = new THREE.Group();
  root.add(databaseLayer, apiLayer, screenLayer);

  const interactiveMeshes: THREE.Object3D[] = [];
  const tracker = createTracker(interactiveMeshes);
  const mats = makeStandardSet(tracker);

  // Database layer: architectural foundation slab
  const slab = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(2.6, 0.28, 1.5)),
    mats.darkMat
  );
  slab.position.y = -1.0;
  databaseLayer.add(slab);
  tracker.registerInteractive(slab, 'itrc-website');

  // API layer: twin brushed-steel wings + glowing 1952 crimson spine
  const wingGeo = tracker.trackGeo(new THREE.BoxGeometry(0.45, 2.2, 0.9));
  [-0.75, 0.75].forEach((x) => {
    const wing = new THREE.Mesh(wingGeo, mats.steelMat);
    wing.position.set(x, 0.25, 0);
    apiLayer.add(wing);
    tracker.registerInteractive(wing, 'itrc-website');
  });

  const spine = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(0.16, 2.45, 0.3)),
    mats.crimsonMat
  );
  spine.position.set(0, 0.3, 0);
  apiLayer.add(spine);
  tracker.registerInteractive(spine, 'itrc-website');

  // Screen layer: dark glass architectural blade
  const glassPane = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(1.9, 1.65, 0.08)),
    mats.cyanGlassMat
  );
  glassPane.position.set(0, 0.55, 0.42);
  screenLayer.add(glassPane);
  tracker.registerInteractive(glassPane, 'itrc-website');

  return finalizeStationHandle(
    root,
    screenLayer,
    apiLayer,
    databaseLayer,
    interactiveMeshes,
    tracker,
    { screenY: 1.5, apiY: 0, databaseY: -1.35 },
    (elapsed, animate) => {
      if (!animate) return;
      glassPane.position.y = 0.55 + Math.sin(elapsed * 0.9) * 0.06;
    }
  );
};

const BUILDERS: Record<string, StationBuilderFn> = {
  kap: createKapStationObject,
  printq: buildPrintQ,
  collegeshub: buildCollegesHub,
  'itrc-workforce': buildItrcWorkforce,
  uvems: buildUvems,
  gifto: buildGifto,
  nutritrack: buildNutriTrack,
  'itrc-website': buildItrcWebsite,
};

export function createStationObject(id: string, compactMode: boolean): StationObjectHandle {
  const builder = BUILDERS[id] ?? createKapStationObject;
  return builder(compactMode);
}
