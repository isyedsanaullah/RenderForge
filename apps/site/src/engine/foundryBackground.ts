import * as THREE from 'three';
import type { RenderProfile } from './quality';

export interface FoundryBackgroundHandle {
  update: (elapsed: number, progress: number, activeZ: number) => void;
  dispose: () => void;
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

/**
 * Builds the dark foundry environment, lighting rig, instanced gantry ribs,
 * GLSL flowing crimson rail, and ambient rising ember particles.
 */
export function createFoundryBackground(
  scene: THREE.Scene,
  profile: RenderProfile,
  railLength = 238,
  railCenterZ = -109
): FoundryBackgroundHandle {
  scene.background = new THREE.Color(0x060609);
  scene.fog = new THREE.FogExp2(0x060609, 0.017);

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

  // Lighting — ambient fill, crisp directional key, opening spotlight & rover station lights
  const ambient = new THREE.AmbientLight(0xd4d4e0, 0.58);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(8, 16, 10);

  const openingLight = new THREE.PointLight(0xef4444, 16, 24, 1.5);
  openingLight.position.set(0, 2.2, -1.5);

  const stationKeyLight = new THREE.PointLight(0xef4444, 24, 30, 1.4);
  stationKeyLight.position.set(0, 3.3, -23);

  const stationRimLight = new THREE.PointLight(0xf97316, 12, 22, 1.5);
  stationRimLight.position.set(-4.5, 2.0, -26);

  scene.add(ambient, keyLight, openingLight, stationKeyLight, stationRimLight);

  // Dark foundry floor + subtle steel grid
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x09090d,
      metalness: 0.72,
      roughness: 0.45,
    })
  );
  const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 256)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.55, railCenterZ);
  scene.add(floor);

  const grid = new THREE.GridHelper(256, 92, 0x2b1215, 0x13131b);
  grid.position.set(0, -1.53, railCenterZ);
  scene.add(grid);

  // Instanced structural gantry ribs along the entire tunnel
  const ribMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x13131a,
      metalness: 0.85,
      roughness: 0.35,
    })
  );

  const ribZPositions: number[] = [];
  for (let z = 4; z >= -226; z -= 8) {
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

  // Glowing Crimson Rail & steel flanking channels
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

  // Rising foundry embers across the rail
  let emberMaterial: THREE.ShaderMaterial | null = null;
  if (profile.emberCount > 0) {
    const count = profile.emberCount;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 1] = -1.4 + Math.random() * 6.5;
      positions[i * 3 + 2] = 6 - Math.random() * 232;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const emberGeo = trackGeo(new THREE.BufferGeometry());
    emberGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    emberGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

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

    scene.add(new THREE.Points(emberGeo, emberMaterial));
  }

  return {
    update(elapsed: number, progress: number, activeZ: number) {
      railMat.uniforms.uTime.value = elapsed;
      railMat.uniforms.uProgress.value = progress;
      if (emberMaterial) {
        emberMaterial.uniforms.uTime.value = elapsed;
      }
      stationKeyLight.position.z = THREE.MathUtils.lerp(
        stationKeyLight.position.z,
        activeZ + 1.2,
        0.08
      );
      stationRimLight.position.z = THREE.MathUtils.lerp(
        stationRimLight.position.z,
        activeZ - 2.2,
        0.08
      );
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
