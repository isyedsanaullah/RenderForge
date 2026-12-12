import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildItrcWebsite: StationBuilderFn = () => {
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
