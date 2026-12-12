import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createKapStationObject, type KapStationHandle } from './kapStationObject';
import { detectRenderProfile, type RenderProfile } from './quality';

gsap.registerPlugin(ScrollTrigger);

export type StationId = 'opening' | 'kap';

export interface FoundryCallbacks {
  onStationChange?: (stationId: StationId) => void;
  onExplodedChange?: (stationId: StationId | null) => void;
  onMapChange?: (open: boolean) => void;
  onProfile?: (profile: RenderProfile) => void;
}

export interface FoundryController {
  flyToStation: (id: StationId) => void;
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

function createOpeningPlateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#07070b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle dark brushed border
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Top crimson foundry label
    ctx.fillStyle = '#ef4444';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STATION 00  //  THE FORGE LINE', canvas.width / 2, 86);

    // Main built-into-scene headline: "Sanaullah"
    ctx.fillStyle = '#f4f4f6';
    ctx.font = '700 108px "Space Grotesk", sans-serif';
    ctx.fillText('SANAULLAH', canvas.width / 2, 224);

    // Crimson underline accent
    const grad = ctx.createLinearGradient(260, 0, canvas.width - 260, 0);
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(0.5, '#ef4444');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(260, 250, canvas.width - 520, 4);

    // Subtitle: "Full-Stack MERN Developer"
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
        // vUv.y runs along rail length
        float flow = fract(vUv.y * 10.0 - uTime * 0.45);
        float pulse = smoothstep(0.0, 0.25, flow) * smoothstep(0.65, 0.25, flow);

        // Edge core intensity across rail width
        float center = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float core = pow(clamp(center, 0.0, 1.0), 1.6);

        // Active travel spotlight tracking current camera progress
        float distToActive = abs((1.0 - vUv.y) - uProgress);
        float activeGlow = smoothstep(0.28, 0.0, distToActive);

        vec3 baseCrimson = vec3(0.52, 0.04, 0.06);
        vec3 hotCrimson = vec3(0.96, 0.22, 0.18);
        vec3 moltenCore = vec3(1.0, 0.56, 0.34);

        vec3 col = mix(baseCrimson, hotCrimson, core * (0.55 + 0.45 * pulse));
        col += moltenCore * (core * activeGlow * 0.65);

        gl_FragColor = vec4(col, 0.98);
      }
    `,
    transparent: false,
  });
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

  // Clean degraded fallback when WebGL is completely unavailable
  if (!profile.enableWebGL) {
    return {
      flyToStation: (id) => {
        const target = id === 'kap' ? document.documentElement.scrollHeight - window.innerHeight : 0;
        window.scrollTo({ top: target, behavior: 'auto' });
        callbacks.onStationChange?.(id);
      },
      setExploded: (exploded) => callbacks.onExplodedChange?.(exploded ? 'kap' : null),
      setMapOpen: (open) => callbacks.onMapChange?.(open),
      getProfile: () => profile,
      dispose: () => {},
    };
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
    return {
      flyToStation: (id) => callbacks.onStationChange?.(id),
      setExploded: (exploded) => callbacks.onExplodedChange?.(exploded ? 'kap' : null),
      setMapOpen: (open) => callbacks.onMapChange?.(open),
      getProfile: () => fallbackProfile,
      dispose: () => {},
    };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.dpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060609);
  scene.fog = new THREE.FogExp2(0x060609, 0.022);

  const camera = new THREE.PerspectiveCamera(
    window.innerWidth < 768 ? 54 : 46,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    140
  );

  // =========================================================
  // Lighting — Moody Obsidian + Forge Crimson Glow
  // =========================================================
  const ambient = new THREE.AmbientLight(0xd4d4e0, 0.55);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(6, 12, 8);
  scene.add(keyLight);

  const openingLight = new THREE.PointLight(0xef4444, 16, 22, 1.5);
  openingLight.position.set(0, 2.2, -1.5);
  scene.add(openingLight);

  const kapLight = new THREE.PointLight(0xef4444, 22, 26, 1.4);
  kapLight.position.set(0, 3.2, -23);
  scene.add(kapLight);

  const kapRimLight = new THREE.PointLight(0xf97316, 10, 18, 1.6);
  kapRimLight.position.set(-4.5, 1.8, -26);
  scene.add(kapRimLight);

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
  // Dark Foundry Floor & Structural Tunnel Ribs
  // =========================================================
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09090d,
      metalness: 0.72,
      roughness: 0.45,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 76)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.55, -14);
  scene.add(floor);

  const grid = new THREE.GridHelper(64, 48, 0x2b1215, 0x13131b);
  grid.position.set(0, -1.53, -14);
  scene.add(grid);

  // Subtle metallic gantry ribs framing the forge tunnel
  const ribMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13131a,
      metalness: 0.85,
      roughness: 0.35,
    })
  );
  const ribLegGeo = trackGeo(new THREE.BoxGeometry(0.32, 9.5, 0.48));
  const ribBeamGeo = trackGeo(new THREE.BoxGeometry(15.2, 0.36, 0.54));

  for (const rz of [2, -8, -16, -24, -32]) {
    const ribGroup = new THREE.Group();
    ribGroup.position.set(0, -1.55, rz);

    const leftLeg = new THREE.Mesh(ribLegGeo, ribMat);
    leftLeg.position.set(-7.4, 4.75, 0);
    const rightLeg = new THREE.Mesh(ribLegGeo, ribMat);
    rightLeg.position.set(7.4, 4.75, 0);
    const beam = new THREE.Mesh(ribBeamGeo, ribMat);
    beam.position.set(0, 9.45, 0);

    ribGroup.add(leftLeg, rightLeg, beam);
    scene.add(ribGroup);
  }

  // =========================================================
  // THE GLOWING CRIMSON RAIL (Z = +8 to Z = -34)
  // =========================================================
  const railMat = trackMat(createRailShaderMaterial());
  const railLength = 42;
  const railMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.46, railLength, 1, 64)),
    railMat
  );
  railMesh.rotation.x = -Math.PI / 2;
  railMesh.position.set(0, -1.49, -13);
  scene.add(railMesh);

  // Flanking dark steel rail channels
  const sideBarGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, railLength));
  for (const sx of [-0.34, 0.34]) {
    const bar = new THREE.Mesh(sideBarGeo, ribMat);
    bar.position.set(sx, -1.46, -13);
    scene.add(bar);
  }

  // =========================================================
  // STATION 00 — Opening Shot ("Sanaullah, Full-Stack MERN Developer")
  // =========================================================
  const openingGroup = new THREE.Group();
  openingGroup.position.set(0, 0, -4.2);

  const openingRingMat = trackMat(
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
    openingRingMat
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
  // STATION 01 — KAP Inventory & POS (z = -24)
  // =========================================================
  const kapPadGroup = new THREE.Group();
  kapPadGroup.position.set(0, 0, -24);

  const kapRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.45, 0.055, 8, profile.tier === 'mobile' ? 32 : 56)),
    openingRingMat
  );
  kapRing.rotation.x = Math.PI / 2;
  kapRing.position.y = -1.46;
  kapPadGroup.add(kapRing);

  const kapStation: KapStationHandle = createKapStationObject(profile.tier === 'mobile');
  kapPadGroup.add(kapStation.root);
  scene.add(kapPadGroup);

  // =========================================================
  // Subtle Foundry Embers (Scaled by GPU tier)
  // =========================================================
  let emberMaterial: THREE.ShaderMaterial | null = null;
  if (profile.emberCount > 0) {
    const count = profile.emberCount;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = -1.4 + Math.random() * 6.5;
      positions[i * 3 + 2] = 4 - Math.random() * 38;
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

  const clickableObjects: THREE.Object3D[] = [openingInteractive, ...kapStation.interactiveMeshes];

  function updateStationFromProgress(progress: number) {
    const next: StationId = progress >= 0.55 ? 'kap' : 'opening';
    if (next !== activeStation) {
      activeStation = next;
      if (explodedStation && next !== explodedStation) {
        setExploded(false);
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
      scrub: profile.ambientAnimation ? 0.65 : true,
      onUpdate: (self) => {
        railMat.uniforms.uProgress.value = self.progress;
        updateStationFromProgress(self.progress);
      },
    },
  });

  function setExploded(exploded: boolean) {
    if (exploded && isMapOpen) {
      setMapOpen(false);
    }
    const next: StationId | null = exploded ? 'kap' : null;
    if (explodedStation === next) return;
    explodedStation = next;
    kapStation.setExploded(exploded, !profile.ambientAnimation);
    gsap.to(inspectBlend, {
      value: exploded ? 1 : 0,
      duration: profile.ambientAnimation ? 0.85 : 0,
      ease: 'power3.inOut',
    });
    callbacks.onExplodedChange?.(next);
  }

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
    if (isMapOpen) setMapOpen(false);
    if (explodedStation && id !== explodedStation) setExploded(false);

    const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
    const targetY = id === 'kap' ? maxScroll : 0;

    if (window.location.hash !== `#${id}`) {
      history.replaceState(null, '', `#${id}`);
    }

    if (!profile.ambientAnimation) {
      window.scrollTo({ top: targetY, behavior: 'auto' });
      railState.progress = id === 'kap' ? 1 : 0;
      railMat.uniforms.uProgress.value = railState.progress;
      updateStationFromProgress(railState.progress);
      return;
    }

    const scrollProxy = { y: window.scrollY };
    gsap.to(scrollProxy, {
      y: targetY,
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => window.scrollTo(0, scrollProxy.y),
    });
  }

  // Handle initial deep link (#kap)
  const initialHash = window.location.hash.replace('#', '');
  if (initialHash === 'kap') {
    requestAnimationFrame(() => {
      const maxScroll = Math.max(scrollTriggerEl.scrollHeight - window.innerHeight, 0);
      window.scrollTo(0, maxScroll);
      railState.progress = 1;
      railMat.uniforms.uProgress.value = 1;
      activeStation = 'kap';
      callbacks.onStationChange?.('kap');
      ScrollTrigger.refresh();
    });
  }

  const onHashChange = () => {
    const h = window.location.hash.replace('#', '');
    if (h === 'kap' || h === 'opening') {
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
        hitStation === 'kap' || (isMapOpen && hitStation) ? 'pointer' : '';
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: PointerEvent) => {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // Ignore scroll/swipe drags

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

    if (hitStation === 'kap') {
      if (activeStation !== 'kap') {
        flyToStation('kap');
        window.setTimeout(() => setExploded(true), 650);
      } else {
        setExploded(!explodedStation);
      }
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  canvas.addEventListener('pointerup', onPointerUp);

  // =========================================================
  // Resize & Tab Visibility
  // =========================================================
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
  const mapPos = new THREE.Vector3(0, 26, -13);
  const mapLook = new THREE.Vector3(0, -1.0, -13);

  const renderFrame = () => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderFrame);
    if (document.hidden) return;

    const elapsed = clock.getElapsedTime();
    railMat.uniforms.uTime.value = elapsed;
    if (emberMaterial) {
      emberMaterial.uniforms.uTime.value = elapsed;
    }

    kapStation.update(elapsed, profile.ambientAnimation);

    // Subtle cursor damping on desktop rail view
    pointerOffset.x += (pointerOffset.targetX - pointerOffset.x) * 0.06;
    pointerOffset.y += (pointerOffset.targetY - pointerOffset.y) * 0.06;
    const damp = profile.tier === 'desktop' ? 1 - Math.max(inspectBlend.value, mapBlend.value) : 0;

    const isNarrow = window.innerWidth < 820;
    const p = railState.progress;

    // Camera travels smoothly along the crimson rail from Opening Shot (p=0) to KAP Station (p=1)
    const startCamZ = isNarrow ? 7.8 : 6.2;
    const endCamZ = isNarrow ? -10.8 : -12.8;
    const camZ = THREE.MathUtils.lerp(startCamZ, endCamZ, p);
    const camY = THREE.MathUtils.lerp(1.9, isNarrow ? 2.7 : 2.35, p);

    railPos.set(pointerOffset.x * damp, camY + pointerOffset.y * damp * 0.6, camZ);
    railLook.set(0, THREE.MathUtils.lerp(1.55, 1.35, p), THREE.MathUtils.lerp(-5.0, -24.0, p));

    // Exploded view inspection camera keeping KAP centered while 3 layers separate vertically
    if (isNarrow) {
      inspectPos.set(0.25, 2.1, -10.8);
      inspectLook.set(0, 1.35, -24);
    } else {
      inspectPos.set(0.8, 2.0, -12.6);
      inspectLook.set(0, 1.35, -24);
    }

    tempCamPos.copy(railPos).lerp(inspectPos, inspectBlend.value);
    tempLookAt.copy(railLook).lerp(inspectLook, inspectBlend.value);

    // Aerial pull-back map camera looking down over the entire Forge Line
    tempCamPos.lerp(mapPos, mapBlend.value);
    tempLookAt.lerp(mapLook, mapBlend.value);

    camera.position.copy(tempCamPos);
    camera.lookAt(tempLookAt);
    renderer.render(scene, camera);
  };

  renderFrame();

  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    scrollTween.scrollTrigger?.kill();
    scrollTween.kill();
    window.removeEventListener('hashchange', onHashChange);
    window.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('resize', onResize);
    document.body.style.cursor = '';

    kapStation.dispose();
    disposableGeometries.forEach((g) => g.dispose());
    disposableMaterials.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
    renderer.dispose();
  }

  return {
    flyToStation,
    setExploded,
    setMapOpen,
    getProfile: () => profile,
    dispose,
  };
}
