import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildItrcWorkforce: StationBuilderFn = (compactMode) => {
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
