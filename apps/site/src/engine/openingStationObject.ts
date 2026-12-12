import * as THREE from 'three';

export interface OpeningStationHandle {
  root: THREE.Group;
  interactiveMesh: THREE.Object3D;
  update: (elapsed: number, animate: boolean) => void;
  dispose: () => void;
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

/**
 * Station 00 opening monolith ("Sanaullah, Full-Stack MERN Developer").
 */
export function createOpeningStationObject(
  compactMode: boolean,
  ringMat: THREE.Material
): OpeningStationHandle {
  const root = new THREE.Group();
  root.position.set(0, 0, -4.2);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const pad = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.4, 0.045, 8, compactMode ? 28 : 48)),
    ringMat
  );
  pad.rotation.x = Math.PI / 2;
  pad.position.y = -1.46;
  root.add(pad);

  const monolith = new THREE.Group();
  root.add(monolith);

  const frame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 2.9, 0.22)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101016,
        metalness: 0.85,
        roughness: 0.28,
      })
    )
  );
  frame.position.y = 1.65;
  monolith.add(frame);

  const plateTex = createOpeningPlateTexture();
  textures.push(plateTex);
  const plateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.45, 2.65)),
    trackMat(new THREE.MeshBasicMaterial({ map: plateTex }))
  );
  plateMesh.position.set(0, 1.65, 0.125);
  monolith.add(plateMesh);

  const interactiveMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 3.6, 12)),
    trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  interactiveMesh.position.y = 0.4;
  interactiveMesh.userData.stationId = 'opening';
  root.add(interactiveMesh);

  return {
    root,
    interactiveMesh,
    update(elapsed: number, animate: boolean) {
      if (!animate) return;
      monolith.position.y = Math.sin(elapsed * 0.9) * 0.06;
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
