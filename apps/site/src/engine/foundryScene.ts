import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ACTIVE_STATIONS, TEAM_STATION } from '../data/forge';
import { createFoundryBackground } from './foundryBackground';
import { createOpeningStationObject } from './openingStationObject';
import { detectRenderProfile, type RenderProfile } from './quality';
import { TEAM_STATION_POS, sampleTeamTurnCamera } from './railCurve';
import { createStationObject, type StationObjectHandle } from './stations';
import { createStatueMesh, smoothstep } from './statueMesh';

gsap.registerPlugin(ScrollTrigger);

export type StationId = string;

const STATION_ORDER: StationId[] = [
  'opening',
  ...ACTIVE_STATIONS.map((s) => s.id),
  TEAM_STATION.id,
];
const STATION_POS_MAP: Record<string, { x: number; z: number }> = {
  opening: { x: 0, z: 0 },
  ...Object.fromEntries(ACTIVE_STATIONS.map((s) => [s.id, { x: 0, z: s.zPosition }])),
  [TEAM_STATION.id]: { x: TEAM_STATION_POS.x, z: TEAM_STATION_POS.z },
};

export interface FoundryCallbacks {
  onStationChange?: (stationId: StationId) => void;
  onExplodedChange?: (stationId: StationId | null) => void;
  onProfile?: (profile: RenderProfile) => void;
}

export interface FoundryController {
  flyToStation: (id: StationId) => void;
  stepStation: (delta: number) => void;
  setExploded: (exploded: boolean) => void;
  getProfile: () => RenderProfile;
  dispose: () => void;
}

function checkWebGLAvailable(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      testCanvas.getContext('webgl2') ||
      testCanvas.getContext('webgl') ||
      testCanvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

function getStationProgress(id: StationId): number {
  const idx = STATION_ORDER.indexOf(id);
  if (idx <= 0) return 0;
  return idx / Math.max(STATION_ORDER.length - 1, 1);
}

function createFallbackController(
  scrollTriggerEl: HTMLElement,
  profile: RenderProfile,
  callbacks: FoundryCallbacks
): FoundryController {
  let active: StationId = 'opening';
  let exploded: StationId | null = null;

  const flyToStation = (id: StationId) => {
    const ratio = getStationProgress(id);
    const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
    window.scrollTo({ top: maxScroll * ratio, behavior: 'auto' });
    active = id;
    callbacks.onStationChange?.(id);
  };

  return {
    flyToStation,
    stepStation: (delta) => {
      const idx = Math.max(0, STATION_ORDER.indexOf(active));
      const nextIdx = Math.min(STATION_ORDER.length - 1, Math.max(0, idx + delta));
      flyToStation(STATION_ORDER[nextIdx]);
    },
    setExploded: (on) => {
      exploded = on && active !== 'opening' && active !== TEAM_STATION.id ? active : null;
      callbacks.onExplodedChange?.(exploded);
    },
    getProfile: () => profile,
    dispose: () => {},
  };
}

export function initFoundryScene(
  canvas: HTMLCanvasElement,
  scrollTriggerEl: HTMLElement,
  callbacks: FoundryCallbacks = {}
): FoundryController {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const navWithMem = navigator as Navigator & { deviceMemory?: number };
  const profile = detectRenderProfile({
    reducedMotion,
    width: window.innerWidth,
    deviceMemory: navWithMem.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    webglSupported: checkWebGLAvailable(),
  });

  callbacks.onProfile?.(profile);

  if (!profile.enableWebGL) {
    return createFallbackController(scrollTriggerEl, profile, callbacks);
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: profile.antialias,
      powerPreference: 'high-performance',
      alpha: false,
    });
  } catch {
    const fallbackProfile: RenderProfile = { ...profile, enableWebGL: false, tier: 'fallback' };
    callbacks.onProfile?.(fallbackProfile);
    return createFallbackController(scrollTriggerEl, fallbackProfile, callbacks);
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    window.innerWidth < 768 ? 54 : 46,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    180
  );

  // Separate foundry background animation module
  const background = createFoundryBackground(scene, profile);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 1.3,
      roughness: 0.25,
      metalness: 0.4,
    })
  );

  // Separate main opening shot animation module (Station 00)
  const openingStation = createOpeningStationObject(profile.tier === 'mobile', ringMat);
  scene.add(openingStation.root);

  // Fixed-pose standing portrait statue on the Team / About Me rail (Station 09)
  const statue = createStatueMesh();
  scene.add(statue.mesh);

  // Per-project station animations placed along the crimson rail
  const stationEntries = new Map<string, { z: number; handle: StationObjectHandle }>();
  const stationRingGeo = trackGeo(
    new THREE.TorusGeometry(3.45, 0.055, 8, profile.tier === 'mobile' ? 24 : 44)
  );
  const clickableObjects: THREE.Object3D[] = [openingStation.interactiveMesh];

  for (const station of ACTIVE_STATIONS) {
    const padGroup = new THREE.Group();
    padGroup.position.set(0, 0, station.zPosition);

    const padRing = new THREE.Mesh(stationRingGeo, ringMat);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = -1.46;
    padGroup.add(padRing);

    const handle = createStationObject(station.id, profile.tier === 'mobile');
    padGroup.add(handle.root);
    scene.add(padGroup);

    stationEntries.set(station.id, { z: station.zPosition, handle });
    clickableObjects.push(...handle.interactiveMeshes);
  }

  // Station 09 crimson floor pad ring on the perpendicular Team presenting rail (+X)
  const teamPadRing = new THREE.Mesh(stationRingGeo, ringMat);
  teamPadRing.rotation.x = Math.PI / 2;
  teamPadRing.position.set(TEAM_STATION_POS.x, -1.46, TEAM_STATION_POS.z);
  scene.add(teamPadRing);

  // Rail camera state & ScrollTrigger integration
  const railState = { progress: 0 };
  const inspectBlend = { value: 0 };
  const pointerOffset = { x: 0, y: 0, targetX: 0, targetY: 0 };

  let activeStation: StationId = 'opening';
  let explodedStation: StationId | null = null;
  let activeScrollTween: gsap.core.Tween | null = null;

  function setExploded(exploded: boolean) {
    if (exploded && activeStation === TEAM_STATION.id) return;
    const targetId = exploded
      ? activeStation === 'opening'
        ? ACTIVE_STATIONS[0]?.id ?? null
        : activeStation
      : null;

    if (explodedStation === targetId) return;

    if (explodedStation) {
      stationEntries.get(explodedStation)?.handle.setExploded(false, !profile.ambientAnimation);
    }

    explodedStation = targetId;

    if (targetId) {
      stationEntries.get(targetId)?.handle.setExploded(true, !profile.ambientAnimation);
    }

    gsap.to(inspectBlend, {
      value: targetId ? 1 : 0,
      duration: profile.ambientAnimation ? 0.85 : 0,
      ease: 'power3.inOut',
    });
    callbacks.onExplodedChange?.(targetId);
  }

  function syncUrlHashForStation(id: StationId) {
    if (id === 'opening') {
      if (window.location.hash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return;
    }
    const targetHash = `#${id}`;
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
  }

  function updateStationFromProgress(progress: number) {
    let next: StationId;
    if (progress >= 0.965) {
      next = TEAM_STATION.id;
    } else {
      const projIdx = Math.min(
        ACTIVE_STATIONS.length,
        Math.max(0, Math.round((progress / 0.965) * ACTIVE_STATIONS.length))
      );
      next = STATION_ORDER[projIdx];
    }
    if (next !== activeStation) {
      activeStation = next;
      if (explodedStation && next !== explodedStation) {
        setExploded(false);
      }
      syncUrlHashForStation(next);
      callbacks.onStationChange?.(next);
    }
  }

  const scrollTween = gsap.to(railState, {
    progress: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: scrollTriggerEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: profile.ambientAnimation ? 0.55 : true,
      onUpdate: (self) => {
        updateStationFromProgress(self.progress);
      },
    },
  });

  function flyToStation(id: StationId) {
    if (!STATION_ORDER.includes(id)) return;
    if (explodedStation && id !== explodedStation) setExploded(false);

    const ratio = getStationProgress(id);
    const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
    const targetY = maxScroll * ratio;

    syncUrlHashForStation(id);

    activeScrollTween?.kill();

    if (!profile.ambientAnimation) {
      window.scrollTo({ top: targetY, behavior: 'auto' });
      railState.progress = ratio;
      ScrollTrigger.update();
      updateStationFromProgress(ratio);
      return;
    }

    const scrollProxy = { y: window.scrollY };
    activeScrollTween = gsap.to(scrollProxy, {
      y: targetY,
      duration: 1.0,
      ease: 'power3.inOut',
      onUpdate: () => {
        window.scrollTo(0, scrollProxy.y);
        ScrollTrigger.update();
      },
      onComplete: () => {
        activeScrollTween = null;
        railState.progress = ratio;
        ScrollTrigger.update();
        updateStationFromProgress(ratio);
      },
    });
  }

  function stepStation(delta: number) {
    const idx = Math.max(0, STATION_ORDER.indexOf(activeStation));
    const nextIdx = Math.min(STATION_ORDER.length - 1, Math.max(0, idx + delta));
    flyToStation(STATION_ORDER[nextIdx]);
  }

  // Deep link handling (root / has no hash; stations use #kap .. #itrc-website, #team)
  const initialHash = window.location.hash.replace('#', '');
  if (initialHash === 'opening') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  } else if (initialHash && STATION_ORDER.includes(initialHash)) {
    requestAnimationFrame(() => {
      const ratio = getStationProgress(initialHash);
      const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
      window.scrollTo(0, maxScroll * ratio);
      railState.progress = ratio;
      activeStation = initialHash;
      callbacks.onStationChange?.(initialHash);
      ScrollTrigger.refresh();
    });
  }

  const onHashChange = () => {
    const h = window.location.hash.replace('#', '');
    if (!h) {
      flyToStation('opening');
      return;
    }
    if (STATION_ORDER.includes(h)) {
      flyToStation(h);
    }
  };
  window.addEventListener('hashchange', onHashChange);

  // Raycasting tap-to-explode on project 3D objects
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  const onPointerMove = (e: PointerEvent) => {
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    pointerOffset.targetX = nx * 0.42;
    pointerOffset.targetY = ny * 0.22;

    if (profile.tier === 'desktop') {
      ndc.set(nx, ny);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(clickableObjects, false);
      const hitStation = hits[0]?.object?.userData?.stationId as StationId | undefined;
      document.body.style.cursor = hitStation && hitStation !== 'opening' ? 'pointer' : '';
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return;

    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = -(e.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(clickableObjects, false);
    const hitStation = hits[0]?.object?.userData?.stationId as StationId | undefined;

    if (hitStation && hitStation !== 'opening') {
      if (activeStation !== hitStation) {
        flyToStation(hitStation);
        window.setTimeout(() => setExploded(true), 700);
      } else {
        setExploded(explodedStation !== hitStation);
      }
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  canvas.addEventListener('pointerup', onPointerUp);

  const onResize = () => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.fov = w < 768 ? 54 : 46;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    ScrollTrigger.refresh();
  };
  window.addEventListener('resize', onResize);

  let disposed = false;
  let rafId = 0;
  const clock = new THREE.Clock();

  const tempCamPos = new THREE.Vector3();
  const tempLookAt = new THREE.Vector3();
  const railPos = new THREE.Vector3();
  const railLook = new THREE.Vector3();
  const inspectPos = new THREE.Vector3();
  const inspectLook = new THREE.Vector3();

  const lastProjectZ = ACTIVE_STATIONS[ACTIVE_STATIONS.length - 1]?.zPosition ?? -192;
  const projectEndProgress = ACTIVE_STATIONS.length / Math.max(STATION_ORDER.length - 1, 1);

  const renderFrame = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderFrame);
    if (document.hidden) return;

    const elapsed = clock.getElapsedTime();
    const p = railState.progress;
    const isNarrow = window.innerWidth < 820;

    const projectP = Math.min(1, p / Math.max(projectEndProgress, 1e-6));
    const turnT =
      p > projectEndProgress
        ? (p - projectEndProgress) / Math.max(1 - projectEndProgress, 1e-6)
        : 0;

    let camX = 0;
    let camY: number;
    let camZ: number;
    let lookX = 0;
    let lookY: number;
    let lookZ: number;

    if (turnT <= 0) {
      const camOffsetZ = isNarrow ? 13.0 : 11.4;
      const startCamZ = isNarrow ? 7.8 : 6.2;
      camZ = THREE.MathUtils.lerp(startCamZ, lastProjectZ + camOffsetZ, projectP);
      camY =
        projectP < 0.125
          ? THREE.MathUtils.lerp(1.9, isNarrow ? 2.7 : 2.35, projectP / 0.125)
          : isNarrow
            ? 2.7
            : 2.35;
      lookZ = THREE.MathUtils.lerp(-4.8, lastProjectZ, projectP);
      lookY = THREE.MathUtils.lerp(1.55, 1.15, Math.min(projectP * 8, 1));
    } else {
      const turnPose = sampleTeamTurnCamera(turnT, isNarrow);
      camX = turnPose.camPos.x;
      camY = turnPose.camPos.y;
      camZ = turnPose.camPos.z;
      lookX = turnPose.lookPos.x;
      lookY = turnPose.lookPos.y;
      lookZ = turnPose.lookPos.z;
    }

    const activePos = STATION_POS_MAP[activeStation] ?? { x: lookX, z: lookZ };
    background.update(elapsed, p, activePos.x, activePos.z);
    statue.update(p, isNarrow, camera.aspect);

    if (Math.abs(camZ) < 38 && Math.abs(camX) < 10) {
      openingStation.update(elapsed, profile.ambientAnimation);
    }

    for (const entry of stationEntries.values()) {
      if (Math.abs(entry.z - camZ) < 52 && Math.abs(camX) < 18) {
        entry.handle.update(elapsed, profile.ambientAnimation);
      }
    }

    pointerOffset.x += (pointerOffset.targetX - pointerOffset.x) * 0.06;
    pointerOffset.y += (pointerOffset.targetY - pointerOffset.y) * 0.06;
    const damp =
      profile.tier === 'desktop'
        ? (1 - inspectBlend.value) * (1 - smoothstep(0, 0.35, turnT))
        : 0;

    railPos.set(camX + pointerOffset.x * damp, camY + pointerOffset.y * damp * 0.6, camZ);
    railLook.set(lookX, lookY, lookZ);

    const inspectPosObj = STATION_POS_MAP[explodedStation ?? activeStation] ?? { x: 0, z: -24 };
    if (isNarrow) {
      inspectPos.set(inspectPosObj.x + 0.2, 2.0, inspectPosObj.z + 13.0);
      inspectLook.set(inspectPosObj.x, 1.1, inspectPosObj.z);
    } else {
      inspectPos.set(inspectPosObj.x + 0.7, 1.9, inspectPosObj.z + 11.2);
      inspectLook.set(inspectPosObj.x, 1.1, inspectPosObj.z);
    }

    tempCamPos.copy(railPos).lerp(inspectPos, inspectBlend.value);
    tempLookAt.copy(railLook).lerp(inspectLook, inspectBlend.value);

    camera.position.copy(tempCamPos);
    camera.lookAt(tempLookAt);
    renderer.render(scene, camera);
  };

  renderFrame();

  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    activeScrollTween?.kill();
    scrollTween.scrollTrigger?.kill();
    scrollTween.kill();
    window.removeEventListener('hashchange', onHashChange);
    window.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('resize', onResize);
    document.body.style.cursor = '';

    background.dispose();
    openingStation.dispose();
    statue.dispose();
    for (const entry of stationEntries.values()) {
      entry.handle.dispose();
    }
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
    renderer.dispose();
  }

  return {
    flyToStation,
    stepStation,
    setExploded,
    getProfile: () => profile,
    dispose,
  };
}
