import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildGifto: StationBuilderFn = (compactMode) => {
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
