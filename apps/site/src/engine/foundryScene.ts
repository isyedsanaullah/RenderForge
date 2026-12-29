import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ACTIVE_STATIONS, TEAM_STATION } from '../data/forge';
import { createFoundryBackground } from './foundryBackground';
import { createOpeningStationObject } from './openingStationObject';
import { detectRenderProfile, type RenderProfile } from './quality';
import { createStationObject, type StationObjectHandle } from './stations';
import { createStatueMesh, smoothstep } from './statueMesh';

gsap.registerPlugin(ScrollTrigger);

export type StationId = string;

const STATION_ORDER: StationId[] = [
  'opening',
  ...ACTIVE_STATIONS.map((s) => s.id),
  TEAM_STATION.id,
];
const STATION_Z_MAP: Record<string, number> = {
  opening: 0,
  ...Object.fromEntries(ACTIVE_STATIONS.map((s) => [s.id, s.zPosition])),
  [TEAM_STATION.id]: TEAM_STATION.zPosition,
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

  // Station 09 crimson floor pad ring on the continuous rail
  const teamPadRing = new THREE.Mesh(stationRingGeo, ringMat);
  teamPadRing.rotation.x = Math.PI / 2;
  teamPadRing.position.set(0, -1.46, TEAM_STATION.zPosition);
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

  function updateStationFromProgress(progress: number) {
    const idx = Math.min(
      STATION_ORDER.length - 1,
      Math.max(0, Math.round(progress * (STATION_ORDER.length - 1)))
    );
    const next = STATION_ORDER[idx];
    if (next !== activeStation) {
      activeStation = next;
      if (explodedStation && next !== explodedStation) {
        setExploded(false);
      }
      if (window.location.hash !== `#${next}`) {
        history.replaceState(null, '', `#${next}`);
      }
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

    if (window.location.hash !== `#${id}`) {
      history.replaceState(null, '', `#${id}`);
    }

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

  // Deep link handling (#opening, #kap .. #itrc-website)
  const initialHash = window.location.hash.replace('#', '');
  if (initialHash && STATION_ORDER.includes(initialHash) && initialHash !== 'opening') {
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
    const teamBlend = smoothstep(projectEndProgress, 1.0, p);

    const baseLookZ = THREE.MathUtils.lerp(-4.8, lastProjectZ, projectP);
    const camOffsetZ = isNarrow ? 13.0 : 11.4;
    const startCamZ = isNarrow ? 7.8 : 6.2;
    const baseCamZ = THREE.MathUtils.lerp(startCamZ, lastProjectZ + camOffsetZ, projectP);
    const baseCamY =
      projectP < 0.125
        ? THREE.MathUtils.lerp(1.9, isNarrow ? 2.7 : 2.35, projectP / 0.125)
        : isNarrow
          ? 2.7
          : 2.35;
    const baseLookY = THREE.MathUtils.lerp(1.55, 1.15, Math.min(projectP * 8, 1));

    const teamCamZ = isNarrow ? -203.0 : -205.0;
    const teamCamY = isNarrow ? 2.5 : 2.1;
    const teamLookY = 1.95;

    const camZ = THREE.MathUtils.lerp(baseCamZ, teamCamZ, teamBlend);
    const camY = THREE.MathUtils.lerp(baseCamY, teamCamY, teamBlend);
    const lookZ = THREE.MathUtils.lerp(baseLookZ, TEAM_STATION.zPosition, teamBlend);
    const lookY = THREE.MathUtils.lerp(baseLookY, teamLookY, teamBlend);

    const activeZ = STATION_Z_MAP[activeStation] ?? lookZ;
    background.update(elapsed, p, activeZ);
    statue.update(p, isNarrow);

    if (Math.abs(camZ) < 38) {
      openingStation.update(elapsed, profile.ambientAnimation);
    }

    for (const entry of stationEntries.values()) {
      if (Math.abs(entry.z - camZ) < 52) {
        entry.handle.update(elapsed, profile.ambientAnimation);
      }
    }

    pointerOffset.x += (pointerOffset.targetX - pointerOffset.x) * 0.06;
    pointerOffset.y += (pointerOffset.targetY - pointerOffset.y) * 0.06;
    const damp =
      profile.tier === 'desktop' ? (1 - inspectBlend.value) * (1 - teamBlend) : 0;

    railPos.set(pointerOffset.x * damp, camY + pointerOffset.y * damp * 0.6, camZ);
    railLook.set(0, lookY, lookZ);

    const inspectZ = STATION_Z_MAP[explodedStation ?? activeStation] ?? -24;
    if (isNarrow) {
      inspectPos.set(0.2, 2.0, inspectZ + 13.0);
      inspectLook.set(0, 1.1, inspectZ);
    } else {
      inspectPos.set(0.7, 1.9, inspectZ + 11.2);
      inspectLook.set(0, 1.1, inspectZ);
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
