import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildCollegesHub: StationBuilderFn = (compactMode) => {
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
