import * as THREE from 'three';
import gsap from 'gsap';

export interface KapStationHandle {
  root: THREE.Group;
  layers: {
    screen: THREE.Group;
    api: THREE.Group;
    database: THREE.Group;
  };
  interactiveMeshes: THREE.Object3D[];
  setExploded: (exploded: boolean, instant?: boolean) => void;
  update: (elapsed: number, animate: boolean) => void;
  dispose: () => void;
}

interface VaultUnit {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  targetX: number;
  targetZ: number;
  coreMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

interface PacketPulse {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  phase: number;
}

function createScreenGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle crimson top header bar representing KAP POS UI
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(24, 22, 118, 8);
    ctx.fillStyle = '#27272f';
    ctx.fillRect(156, 22, 220, 8);
    ctx.fillRect(402, 22, 86, 8);

    // Three abstract ledger rows (inventory, POS cart, FIFO batch)
    for (let row = 0; row < 5; row++) {
      const y = 58 + row * 46;
      ctx.fillStyle = row % 2 === 0 ? '#14141c' : '#101016';
      ctx.fillRect(24, y, 464, 34);
      ctx.fillStyle = row === 0 ? 'rgba(239,68,68,0.65)' : '#3f3f4a';
      ctx.fillRect(38, y + 12, 130 + (row % 3) * 35, 8);
      ctx.fillStyle = '#272730';
      ctx.fillRect(340, y + 12, 60, 8);
      ctx.fillStyle = row === 0 ? '#ef4444' : '#52525e';
      ctx.fillRect(420, y + 12, 52, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createKapStationObject(compactMode = false): KapStationHandle {
  const root = new THREE.Group();
  root.name = 'kap-station-object';

  const screenGroup = new THREE.Group();
  screenGroup.name = 'kap-screen-layer';
  const apiGroup = new THREE.Group();
  apiGroup.name = 'kap-api-layer';
  const dbGroup = new THREE.Group();
  dbGroup.name = 'kap-database-layer';

  root.add(dbGroup, apiGroup, screenGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials
  const darkIronMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x16161d,
      metalness: 0.78,
      roughness: 0.34,
    })
  );
  const obsidianMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x0d0d12,
      metalness: 0.65,
      roughness: 0.28,
    })
  );
  const vaultSteelMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f1f28,
      metalness: 0.84,
      roughness: 0.28,
    })
  );
  const crimsonGlowMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 1.45,
      metalness: 0.3,
      roughness: 0.25,
    })
  );
  const amberAccentMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.0,
      metalness: 0.25,
      roughness: 0.3,
    })
  );

  // Invisible generous hit target for easy click/tap on both desktop & touchscreens
  const hitMesh = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(3.8, 4.0, 4.8, 16)),
    regMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    )
  );
  hitMesh.position.y = 1.4;
  hitMesh.userData.stationId = 'kap';
  root.add(hitMesh);
  interactiveMeshes.push(hitMesh);

  // =========================================================
  // 1. DATABASE LAYER — 3 Separate Shop Vaults, Separate DBs
  // =========================================================
  const ASSEMBLED_DB_Y = -0.35;
  const EXPLODED_DB_Y = -1.75;
  dbGroup.position.y = ASSEMBLED_DB_Y;

  const vaultPositions = [
    { angle: -Math.PI / 2, isFlagship: true }, // Center-front flagship vault
    { angle: (Math.PI * 5) / 6, isFlagship: false }, // Rear-left tenant vault
    { angle: Math.PI / 6, isFlagship: false }, // Rear-right tenant vault
  ];
  const baseRadius = 2.05;
  const explodedRadius = 3.05;

  const vaults: VaultUnit[] = [];
  const vaultBodyGeo = regGeo(new THREE.BoxGeometry(1.55, 1.35, 1.55));
  const vaultCapGeo = regGeo(new THREE.BoxGeometry(1.66, 0.14, 1.66));
  const dbCoreGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.92, compactMode ? 12 : 20));
  const vaultRingGeo = regGeo(new THREE.TorusGeometry(0.62, 0.045, 8, compactMode ? 24 : 36));
  const shieldPillarGeo = regGeo(new THREE.BoxGeometry(0.14, 1.42, 0.14));

  for (const cfg of vaultPositions) {
    const unit = new THREE.Group();
    const baseX = Math.cos(cfg.angle) * baseRadius;
    const baseZ = Math.sin(cfg.angle) * baseRadius;
    const targetX = Math.cos(cfg.angle) * explodedRadius;
    const targetZ = Math.sin(cfg.angle) * explodedRadius;

    unit.position.set(baseX, 0, baseZ);

    // Armored vault base chassis
    const body = new THREE.Mesh(vaultBodyGeo, obsidianMat);
    body.position.y = 0.68;
    body.userData.stationId = 'kap';
    unit.add(body);
    interactiveMeshes.push(body);

    const topCap = new THREE.Mesh(vaultCapGeo, vaultSteelMat);
    topCap.position.y = 1.38;
    unit.add(topCap);

    // 4 Corner isolation armor ribs
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.74, 0.74]) {
        const rib = new THREE.Mesh(shieldPillarGeo, darkIronMat);
        rib.position.set(sx, 0.71, sz);
        unit.add(rib);
      }
    }

    // Isolated glowing DB core visible inside/above vault aperture
    const coreMat = cfg.isFlagship ? crimsonGlowMat : amberAccentMat;
    const coreMesh = new THREE.Mesh(dbCoreGeo, coreMat);
    coreMesh.position.y = 0.86;
    coreMesh.userData.stationId = 'kap';
    unit.add(coreMesh);
    interactiveMeshes.push(coreMesh);

    const ringMesh = new THREE.Mesh(vaultRingGeo, cfg.isFlagship ? crimsonGlowMat : vaultSteelMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 1.48;
    unit.add(ringMesh);

    dbGroup.add(unit);
    vaults.push({ group: unit, baseX, baseZ, targetX, targetZ, coreMesh, ringMesh });
  }

  // =========================================================
  // 2. API LAYER — Express Shop Router & Isolated Conduits
  // =========================================================
  const ASSEMBLED_API_Y = 1.55;
  const EXPLODED_API_Y = 1.75;
  apiGroup.position.y = ASSEMBLED_API_Y;

  const hubCylinder = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.95, 1.1, 0.44, compactMode ? 16 : 28)),
    vaultSteelMat
  );
  hubCylinder.userData.stationId = 'kap';
  apiGroup.add(hubCylinder);
  interactiveMeshes.push(hubCylinder);

  const hubGlowRing = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(1.18, 0.045, 10, compactMode ? 28 : 48)),
    crimsonGlowMat
  );
  hubGlowRing.rotation.x = Math.PI / 2;
  apiGroup.add(hubGlowRing);

  const packets: PacketPulse[] = [];
  const packetGeo = regGeo(new THREE.SphereGeometry(0.11, 10, 10));

  // Build 3 independent conduits radiating strictly toward the 3 vaults
  vaultPositions.forEach((cfg, idx) => {
    const start = new THREE.Vector3(Math.cos(cfg.angle) * 0.9, 0, Math.sin(cfg.angle) * 0.9);
    const end = new THREE.Vector3(
      Math.cos(cfg.angle) * baseRadius,
      -0.62,
      Math.sin(cfg.angle) * baseRadius
    );
    const mid = start.clone().lerp(end, 0.5);
    const len = start.distanceTo(end);

    const conduit = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.035, 0.035, len, 8)),
      obsidianMat
    );
    conduit.position.copy(mid);
    conduit.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      end.clone().sub(start).normalize()
    );
    apiGroup.add(conduit);

    const packet = new THREE.Mesh(packetGeo, cfg.isFlagship ? crimsonGlowMat : amberAccentMat);
    apiGroup.add(packet);
    packets.push({ mesh: packet, start, end, phase: idx * 0.33 });
  });

  // =========================================================
  // 3. SCREEN LAYER — KAP PWA Terminal Slate
  // =========================================================
  const ASSEMBLED_SCREEN_Y = 2.85;
  const EXPLODED_SCREEN_Y = 4.65;
  screenGroup.position.y = ASSEMBLED_SCREEN_Y;

  const frameMesh = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(3.2, 1.95, 0.12)),
    darkIronMat
  );
  frameMesh.rotation.x = -0.18;
  frameMesh.userData.stationId = 'kap';
  screenGroup.add(frameMesh);
  interactiveMeshes.push(frameMesh);

  const screenTex = createScreenGridTexture();
  textures.push(screenTex);
  const faceMesh = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(2.96, 1.72)),
    regMat(
      new THREE.MeshBasicMaterial({
        map: screenTex,
        transparent: true,
        opacity: 0.95,
      })
    )
  );
  faceMesh.position.set(0, 0.015, 0.068);
  faceMesh.rotation.x = -0.18;
  faceMesh.userData.stationId = 'kap';
  screenGroup.add(faceMesh);
  interactiveMeshes.push(faceMesh);

  const bezelGlow = new THREE.Mesh(
    regGeo(new THREE.BoxGeometry(3.24, 0.05, 0.14)),
    crimsonGlowMat
  );
  bezelGlow.position.set(0, -0.96, 0.17);
  bezelGlow.rotation.x = -0.18;
  screenGroup.add(bezelGlow);

  // Exploded tween controller
  let currentTimeline: gsap.core.Timeline | null = null;

  function setExploded(exploded: boolean, instant = false) {
    currentTimeline?.kill();
    const dur = instant ? 0 : 0.85;
    const ease = 'power3.inOut';

    const tl = gsap.timeline();
    tl.to(
      screenGroup.position,
      { y: exploded ? EXPLODED_SCREEN_Y : ASSEMBLED_SCREEN_Y, duration: dur, ease },
      0
    );
    tl.to(
      apiGroup.position,
      { y: exploded ? EXPLODED_API_Y : ASSEMBLED_API_Y, duration: dur, ease },
      0
    );
    tl.to(
      dbGroup.position,
      { y: exploded ? EXPLODED_DB_Y : ASSEMBLED_DB_Y, duration: dur, ease },
      0
    );

    for (const v of vaults) {
      tl.to(
        v.group.position,
        {
          x: exploded ? v.targetX : v.baseX,
          z: exploded ? v.targetZ : v.baseZ,
          duration: dur,
          ease,
        },
        0
      );
    }

    currentTimeline = tl;
  }

  function update(elapsed: number, animate: boolean) {
    if (!animate) return;
    screenGroup.position.x = Math.sin(elapsed * 0.7) * 0.04;
    hubGlowRing.rotation.z = elapsed * 0.45;

    vaults.forEach((v, idx) => {
      v.coreMesh.rotation.y = elapsed * 0.65 + idx;
      v.ringMesh.rotation.z = -elapsed * 0.5 + idx;
    });

    for (const p of packets) {
      const t = (elapsed * 0.55 + p.phase) % 1;
      p.mesh.position.lerpVectors(p.start, p.end, t);
    }
  }

  function dispose() {
    currentTimeline?.kill();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }

  return {
    root,
    layers: {
      screen: screenGroup,
      api: apiGroup,
      database: dbGroup,
    },
    interactiveMeshes,
    setExploded,
    update,
    dispose,
  };
}
