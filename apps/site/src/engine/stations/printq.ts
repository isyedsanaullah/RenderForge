import * as THREE from 'three';
import {
  createQrTexture,
  createTracker,
  finalizeStationHandle,
  makeStandardSet,
  type StationBuilderFn,
} from './shared';

export const buildPrintQ: StationBuilderFn = (compactMode) => {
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
