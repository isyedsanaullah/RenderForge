import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ACTIVE_STATIONS } from '../data/forge';
import { detectRenderProfile, type RenderProfile } from './quality';
import { createStationObject, type StationObjectHandle } from './stationObjects';

gsap.registerPlugin(ScrollTrigger);

export type StationId = string;

const STATION_ORDER: StationId[] = ['opening', ...ACTIVE_STATIONS.map((s) => s.id)];
const STATION_Z_MAP: Record<string, number> = {
  opening: 0,
  ...Object.fromEntries(ACTIVE_STATIONS.map((s) => [s.id, s.zPosition])),
};

export interface FoundryCallbacks {
  onStationChange?: (stationId: StationId) => void;
  onExplodedChange?: (stationId: StationId | null) => void;
  onMapChange?: (open: boolean) => void;
  onProfile?: (profile: RenderProfile) => void;
}

export interface FoundryController {
  flyToStation: (id: StationId) => void;
  stepStation: (delta: number) => void;
  setExploded: (exploded: boolean) => void;
  setMapOpen: (open: boolean) => void;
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

function createOpeningPlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07070b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = '#ef4444';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STATION 00  //  THE FORGE LINE', canvas.width / 2, 86);

    ctx.fillStyle = '#f4f4f6';
    ctx.font = '700 108px "Space Grotesk", sans-serif';
    ctx.fillText('SANAULLAH', canvas.width / 2, 224);

    const grad = ctx.createLinearGradient(260, 0, canvas.width - 260, 0);
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(0.5, '#ef4444');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(260, 250, canvas.width - 520, 4);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 38px "Inter", sans-serif';
    ctx.fillText('Full-Stack MERN Developer', canvas.width / 2, 318);

    ctx.fillStyle = '#71717a';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('RENDERFORGE FOUNDRY  •  PAKISTAN', canvas.width / 2, 368);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRailShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uProgress;
      varying vec2 vUv;

      void main() {
        float flow = fract(vUv.y * 42.0 - uTime * 0.55);
        float pulse = smoothstep(0.0, 0.25, flow) * smoothstep(0.65, 0.25, flow);

        float center = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float core = pow(clamp(center, 0.0, 1.0), 1.6);

        float distToActive = abs((1.0 - vUv.y) - uProgress);
        float activeGlow = smoothstep(0.14, 0.0, distToActive);

        vec3 baseCrimson = vec3(0.52, 0.04, 0.06);
        vec3 hotCrimson = vec3(0.96, 0.22, 0.18);
        vec3 moltenCore = vec3(1.0, 0.56, 0.34);

        vec3 col = mix(baseCrimson, hotCrimson, core * (0.55 + 0.45 * pulse));
        col += moltenCore * (core * activeGlow * 0.72);

        gl_FragColor = vec4(col, 0.98);
      }
    `,
    transparent: false,
  });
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
      exploded = on && active !== 'opening' ? active : null;
      callbacks.onExplodedChange?.(exploded);
    },
    setMapOpen: (open) => callbacks.onMapChange?.(open),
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
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060609);
  const baseFogDensity = 0.017;
  const fog = new THREE.FogExp2(0x060609, baseFogDensity);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(
    window.innerWidth < 768 ? 54 : 46,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    300
  );

  // =========================================================
  // Lighting — Ambient + Directional + Dynamic Station Rover Lights
  // =========================================================
  const ambient = new THREE.AmbientLight(0xd4d4e0, 0.58);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(8, 16, 10);
  scene.add(keyLight);

  const openingLight = new THREE.PointLight(0xef4444, 16, 24, 1.5);
  openingLight.position.set(0, 2.2, -1.5);
  scene.add(openingLight);

  const stationKeyLight = new THREE.PointLight(0xef4444, 24, 30, 1.4);
  stationKeyLight.position.set(0, 3.3, -23);
  scene.add(stationKeyLight);

  const stationRimLight = new THREE.PointLight(0xf97316, 12, 22, 1.5);
  stationRimLight.position.set(-4.5, 2.0, -26);
  scene.add(stationRimLight);

  const disposableGeometries: THREE.BufferGeometry[] = [];
  const disposableMaterials: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  // =========================================================
  // Dark Foundry Floor & Instanced Gantry Tunnel (Z = +10..-204)
  // =========================================================
  const railLength = 214;
  const railCenterZ = -97;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09090d,
      metalness: 0.72,
      roughness: 0.45,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 232)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.55, railCenterZ);
  scene.add(floor);

  const grid = new THREE.GridHelper(230, 84, 0x2b1215, 0x13131b);
  grid.position.set(0, -1.53, railCenterZ);
  scene.add(grid);

  const ribMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13131a,
      metalness: 0.85,
      roughness: 0.35,
    })
  );

  const ribZPositions: number[] = [];
  for (let z = 4; z >= -202; z -= 8) {
    ribZPositions.push(z);
  }
  const ribLegGeo = trackGeo(new THREE.BoxGeometry(0.32, 9.5, 0.48));
  const ribBeamGeo = trackGeo(new THREE.BoxGeometry(15.2, 0.36, 0.54));

  const leftLegs = new THREE.InstancedMesh(ribLegGeo, ribMat, ribZPositions.length);
  const rightLegs = new THREE.InstancedMesh(ribLegGeo, ribMat, ribZPositions.length);
  const beams = new THREE.InstancedMesh(ribBeamGeo, ribMat, ribZPositions.length);
  const dummy = new THREE.Object3D();

  ribZPositions.forEach((rz, idx) => {
    dummy.position.set(-7.4, 3.2, rz);
    dummy.updateMatrix();
    leftLegs.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(7.4, 3.2, rz);
    dummy.updateMatrix();
    rightLegs.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(0, 7.9, rz);
    dummy.updateMatrix();
    beams.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(leftLegs, rightLegs, beams);

  // =========================================================
  // THE GLOWING CRIMSON RAIL (Z = +10 to Z = -204)
  // =========================================================
  const railMat = trackMat(createRailShaderMaterial());
  const railMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.46, railLength, 1, 96)),
    railMat
  );
  railMesh.rotation.x = -Math.PI / 2;
  railMesh.position.set(0, -1.49, railCenterZ);
  scene.add(railMesh);

  const sideBarGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, railLength));
  for (const sx of [-0.34, 0.34]) {
    const bar = new THREE.Mesh(sideBarGeo, ribMat);
    bar.position.set(sx, -1.46, railCenterZ);
    scene.add(bar);
  }

  // =========================================================
  // STATION 00 — Opening Shot ("Sanaullah, Full-Stack MERN Developer")
  // =========================================================
  const openingGroup = new THREE.Group();
  openingGroup.position.set(0, 0, -4.2);

  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 1.3,
      roughness: 0.25,
      metalness: 0.4,
    })
  );
  const openingPad = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.4, 0.045, 8, profile.tier === 'mobile' ? 28 : 48)),
    ringMat
  );
  openingPad.rotation.x = Math.PI / 2;
  openingPad.position.y = -1.46;
  openingGroup.add(openingPad);

  const openingFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 2.9, 0.22)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101016,
        metalness: 0.85,
        roughness: 0.28,
      })
    )
  );
  openingFrame.position.y = 1.65;
  openingGroup.add(openingFrame);

  const plateTex = createOpeningPlateTexture();
  disposableTextures.push(plateTex);
  const plateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.45, 2.65)),
    trackMat(new THREE.MeshBasicMaterial({ map: plateTex }))
  );
  plateMesh.position.set(0, 1.65, 0.125);
  openingGroup.add(plateMesh);

  const openingInteractive = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 3.6, 12)),
    trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  openingInteractive.position.y = 0.4;
  openingInteractive.userData.stationId = 'opening';
  openingGroup.add(openingInteractive);

  scene.add(openingGroup);

  // =========================================================
  // STATIONS 01..08 — All Real Projects Along the Crimson Rail
  // =========================================================
  const stationEntries = new Map<
    string,
    { z: number; handle: StationObjectHandle }
  >();
  const stationRingGeo = trackGeo(
    new THREE.TorusGeometry(3.45, 0.055, 8, profile.tier === 'mobile' ? 24 : 44)
  );
  const clickableObjects: THREE.Object3D[] = [openingInteractive];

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

  // =========================================================
  // Subtle Foundry Embers Across the Rail
  // =========================================================
  let emberMaterial: THREE.ShaderMaterial | null = null;
  if (profile.emberCount > 0) {
    const count = profile.emberCount;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = -1.4 + Math.random() * 6.5;
      positions[i * 3 + 2] = 6 - Math.random() * 208;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    emberMaterial = trackMat(
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
          attribute float aPhase;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            vec3 pos = position;
            pos.y += mod(uTime * 0.45 + aPhase, 4.2) * 0.35;
            pos.x += sin(uTime * 0.7 + aPhase) * 0.14;
            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = clamp(24.0 / max(-mvPosition.z, 1.0), 1.5, 5.5);
            vAlpha = 0.25 + 0.35 * sin(uTime * 1.4 + aPhase);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float glow = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(0.95, 0.28, 0.22, glow * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    scene.add(new THREE.Points(geo, emberMaterial));
  }

  // =========================================================
  // Camera Choreography State (Rail + Exploded + Aerial Map)
  // =========================================================
  const railState = { progress: 0 };
  const inspectBlend = { value: 0 };
  const mapBlend = { value: 0 };
  const pointerOffset = { x: 0, y: 0, targetX: 0, targetY: 0 };

  let activeStation: StationId = 'opening';
  let explodedStation: StationId | null = null;
  let isMapOpen = false;
  let activeScrollTween: gsap.core.Tween | null = null;

  function setExploded(exploded: boolean) {
    if (exploded && isMapOpen) {
      setMapOpen(false);
    }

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

  // GSAP ScrollTrigger linking page scroll/swipe to rail progress
  const scrollTween = gsap.to(railState, {
    progress: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: scrollTriggerEl,
      start: 'top top',
      end: 'bottom bottom',
      scrub: profile.ambientAnimation ? 0.55 : true,
      onUpdate: (self) => {
        railMat.uniforms.uProgress.value = self.progress;
        updateStationFromProgress(self.progress);
      },
    },
  });

  function setMapOpen(open: boolean) {
    if (open && explodedStation) {
      setExploded(false);
    }
    if (isMapOpen === open) return;
    isMapOpen = open;
    gsap.to(mapBlend, {
      value: open ? 1 : 0,
      duration: profile.ambientAnimation ? 0.9 : 0,
      ease: 'power3.inOut',
    });
    callbacks.onMapChange?.(open);
  }

  function flyToStation(id: StationId) {
    if (!STATION_ORDER.includes(id)) return;
    if (isMapOpen) setMapOpen(false);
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
      railMat.uniforms.uProgress.value = ratio;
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
        railMat.uniforms.uProgress.value = ratio;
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

  // Handle initial deep link (#kap .. #itrc-website)
  const initialHash = window.location.hash.replace('#', '');
  if (initialHash && STATION_ORDER.includes(initialHash) && initialHash !== 'opening') {
    requestAnimationFrame(() => {
      const ratio = getStationProgress(initialHash);
      const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
      window.scrollTo(0, maxScroll * ratio);
      railState.progress = ratio;
      railMat.uniforms.uProgress.value = ratio;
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

  // =========================================================
  // Raycasting for Click/Tap on 3D Station Objects & Map Beacons
  // =========================================================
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
      document.body.style.cursor =
        (hitStation && hitStation !== 'opening') || (isMapOpen && hitStation) ? 'pointer' : '';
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

    if (isMapOpen && hitStation) {
      flyToStation(hitStation);
      return;
    }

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
  const mapPos = new THREE.Vector3(74, 112, -96);
  const mapLook = new THREE.Vector3(22, -1.0, -96);

  const lastStationZ = ACTIVE_STATIONS[ACTIVE_STATIONS.length - 1]?.zPosition ?? -192;

  const renderFrame = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderFrame);
    if (document.hidden) return;

    const elapsed = clock.getElapsedTime();
    railMat.uniforms.uTime.value = elapsed;
    if (emberMaterial) {
      emberMaterial.uniforms.uTime.value = elapsed;
    }

    const p = railState.progress;
    const isNarrow = window.innerWidth < 820;

    // Smoothly interpolate camera path from Z=0 (Opening) to Z=lastStationZ (-192)
    const lookZ = THREE.MathUtils.lerp(-4.8, lastStationZ, p);
    const camOffsetZ = isNarrow ? 13.0 : 11.4;
    const startCamZ = isNarrow ? 7.8 : 6.2;
    const camZ = THREE.MathUtils.lerp(startCamZ, lastStationZ + camOffsetZ, p);
    const camY = p < 0.125
      ? THREE.MathUtils.lerp(1.9, isNarrow ? 2.7 : 2.35, p / 0.125)
      : isNarrow
      ? 2.7
      : 2.35;

    // Move dynamic station key & rim lights along with camera focus
    const activeZ = STATION_Z_MAP[activeStation] ?? lookZ;
    stationKeyLight.position.z = THREE.MathUtils.lerp(stationKeyLight.position.z, activeZ + 1.2, 0.08);
    stationRimLight.position.z = THREE.MathUtils.lerp(stationRimLight.position.z, activeZ - 2.2, 0.08);

    // Animate only stations within camera range (Android GPU budget)
    for (const entry of stationEntries.values()) {
      if (Math.abs(entry.z - camZ) < 52) {
        entry.handle.update(elapsed, profile.ambientAnimation);
      }
    }

    pointerOffset.x += (pointerOffset.targetX - pointerOffset.x) * 0.06;
    pointerOffset.y += (pointerOffset.targetY - pointerOffset.y) * 0.06;
    const damp = profile.tier === 'desktop' ? 1 - Math.max(inspectBlend.value, mapBlend.value) : 0;

    railPos.set(pointerOffset.x * damp, camY + pointerOffset.y * damp * 0.6, camZ);
    railLook.set(0, THREE.MathUtils.lerp(1.55, 1.15, Math.min(p * 8, 1)), lookZ);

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

    tempCamPos.lerp(mapPos, mapBlend.value);
    tempLookAt.lerp(mapLook, mapBlend.value);

    // Clear distance fog subtly during aerial pull-back map
    fog.density = baseFogDensity * (1 - mapBlend.value * 0.74);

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

    for (const entry of stationEntries.values()) {
      entry.handle.dispose();
    }
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
    renderer.dispose();
  }

  return {
    flyToStation,
    stepStation,
    setExploded,
    setMapOpen,
    getProfile: () => profile,
    dispose,
  };
}
