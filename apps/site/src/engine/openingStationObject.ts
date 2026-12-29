import * as THREE from 'three';

export interface OpeningStationHandle {
  root: THREE.Group;
  interactiveMesh: THREE.Object3D;
  update: (elapsed: number, animate: boolean) => void;
  dispose: () => void;
}

function drawVectorRfFallback(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const r = size * 0.45;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = size * 0.08;
  ctx.lineJoin = 'miter';

  // Left half white 'R' hex arc
  ctx.strokeStyle = '#f4f4f6';
  ctx.beginPath();
  ctx.moveTo(-4, -r);
  ctx.lineTo(-r * 0.88, -r * 0.48);
  ctx.lineTo(-r * 0.88, r * 0.48);
  ctx.lineTo(-4, r);
  ctx.stroke();

  // Right half crimson 'F' hex arc
  ctx.strokeStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(4, -r);
  ctx.lineTo(r * 0.88, -r * 0.48);
  ctx.lineTo(r * 0.88, r * 0.48);
  ctx.lineTo(4, r);
  ctx.stroke();
  ctx.restore();
}

function paintOpeningPlate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  logoImg: HTMLImageElement | null
) {
  ctx.fillStyle = '#07070b';
  ctx.fillRect(0, 0, width, height);

  // Subtle crimson inner glow band
  const bgGlow = ctx.createRadialGradient(205, height * 0.5, 20, 205, height * 0.5, 260);
  bgGlow.addColorStop(0, 'rgba(220, 38, 38, 0.22)');
  bgGlow.addColorStop(1, 'rgba(7, 7, 11, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(0, 0, width, height);

  // Crisp crimson foundry frame
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // RenderForge RF hexagon logo on left of monolith
  const logoSize = 236;
  if (logoImg) {
    ctx.drawImage(logoImg, 78, (height - logoSize) / 2, logoSize, logoSize);
  } else {
    drawVectorRfFallback(ctx, 196, height / 2, logoSize);
  }

  // Right typography stack
  const tx = 356;
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ef4444';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('00  //  THE FORGE LINE', tx, 116);

  ctx.fillStyle = '#f4f4f6';
  ctx.font = '700 84px "Space Grotesk", sans-serif';
  ctx.fillText('RenderForge', tx, 212);

  const grad = ctx.createLinearGradient(tx, 0, width - 58, 0);
  grad.addColorStop(0, '#ef4444');
  grad.addColorStop(0.75, 'rgba(220, 38, 38, 0.35)');
  grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(tx, 236, width - tx - 58, 4);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 30px "Inter", sans-serif';
  ctx.fillText('Sanaullah — Full-Stack MERN Developer', tx, 288);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 19px "JetBrains Mono", monospace';
  ctx.fillText('SOFTWARE ENGINEERING STUDIO  •  PAKISTAN', tx, 336);
}

function createOpeningPlateTexture(): {
  texture: THREE.CanvasTexture;
  disposeImage: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 420;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintOpeningPlate(ctx, canvas.width, canvas.height, null);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  let active = true;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (!active || !ctx) return;
    paintOpeningPlate(ctx, canvas.width, canvas.height, img);
    tex.needsUpdate = true;
  };
  img.src = '/brand/renderforge-logo.png';

  return {
    texture: tex,
    disposeImage: () => {
      active = false;
      img.onload = null;
    },
  };
}

/**
 * Station 00 opening monolith showcasing the official RenderForge RF hexagon
 * logo, brand title, and founder credit.
 */
export function createOpeningStationObject(
  compactMode: boolean,
  ringMat: THREE.Material
): OpeningStationHandle {
  const root = new THREE.Group();
  root.position.set(0, 0, -4.2);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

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

  const { texture: plateTex, disposeImage } = createOpeningPlateTexture();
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
      disposeImage();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      plateTex.dispose();
    },
  };
}
