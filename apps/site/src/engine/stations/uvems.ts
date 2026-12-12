import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildUvems: StationBuilderFn = (compactMode) => {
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
