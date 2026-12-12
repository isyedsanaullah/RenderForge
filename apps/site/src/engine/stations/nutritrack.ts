import * as THREE from 'three';
import {
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildNutriTrack: StationBuilderFn = (compactMode) => {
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
