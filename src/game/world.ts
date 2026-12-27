import * as THREE from 'three';
import {
  createBillboardTexture,
  createContactShadowTexture,
  createGroundTexture,
  createHighwaySignTexture,
  createRoadTextures,
} from './textures';
import type { WeatherConfig } from './types';

export const CHUNK_LEN = 80;
export const NUM_CHUNKS = 9;
export const TOTAL_LOOP_LEN = CHUNK_LEN * NUM_CHUNKS;

// Indonesian left-hand driving toll road:
// Player drives forward (-Z) on X in [-9.2, -1.2] (left side of concrete divider)
// Lanes: Left slow = -6.8, Right fast = -3.3; Oncoming (+Z) = +3.3, +6.8
export const PLAYER_MIN_X = -8.2;
export const PLAYER_MAX_X = -2.0;

export type TrafficKind = 'mpv' | 'truck' | 'bus';

export interface TrafficVehicle {
  group: THREE.Group;
  kind: TrafficKind;
  laneX: number;
  dir: -1 | 1; // -1 moves forward (-Z, same as player), +1 oncoming (+Z)
  speedMs: number;
  halfWidth: number;
  halfLength: number;
  overtaken: boolean;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshPhysicalMaterial;
}

export interface LandmarkInfo {
  name: string;
  z: number;
}

export interface WorldController {
  skyMesh: THREE.Mesh;
  mountainsGroup: THREE.Group;
  roadMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  rainLines: THREE.LineSegments;
  traffic: TrafficVehicle[];
  applyWeather: (w: WeatherConfig) => void;
  update: (busZ: number, busX: number, busSpeedMs: number, dt: number, time: number, weather: WeatherConfig) => void;
  getNextLandmark: (busZ: number) => { name: string; distM: number };
  resetTraffic: (busZ: number) => void;
  dispose: () => void;
}

const LANDMARKS = [
  'Jak-Tim · Terminal Kp. Rambutan',
  'Jak-Sel · Tol TB Simatupang',
  'Jak-Sel · Simpang Semanggi',
  'Jak-Pus · Bundaran HI – Sudirman',
  'Jak-Pus · Monumen Nasional (Monas)',
  'Jak-Bar · Slipi – Grogol',
  'Jak-Bar · Kawasan Kota Tua',
  'Jak-Ut · Ancol – Tj. Priok',
  'Jak-Tim · Cawang – Halim',
];

const SIGN_PAIRS: Array<[string, string, string]> = [
  ['TOL DALAM KOTA', 'SEMANGGI  •  BUNDARAN HI  ↑', '#0f5c35'],
  ['ARAH MONAS – KOTA', 'SUDIRMAN  •  EXIT THAMRIN', '#0c4a6e'],
  ['TOL JORR SELATAN', 'TB SIMATUPANG  •  KP. RAMBUTAN', '#0f5c35'],
  ['ARAH TANJUNG PRIOK', 'CAWANG  •  ANCOL  •  EXIT 14', '#14532d'],
];

export function createIndonesianWorld(scene: THREE.Scene, maxAniso: number, initialWeather: WeatherConfig): WorldController {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Atmospheric Gradient Sky Dome Shader (with solar disc glow)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(initialWeather.skyTop) },
    uMidColor: { value: new THREE.Color(initialWeather.skyMid) },
    uHorizonColor: { value: new THREE.Color(initialWeather.skyHorizon) },
    uSunColor: { value: new THREE.Color(initialWeather.sunGlowColor) },
    uSunDir: { value: new THREE.Vector3(...initialWeather.sunPos).normalize() },
  };
  const skyMat = track(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          // Glowing sun / horizon scattering halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 8.0) * 0.45;
          float disc = smoothstep(0.9965, 0.9992, sunDot) * 1.4;
          col += uSunColor * (halo + disc);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyMesh = new THREE.Mesh(track(new THREE.SphereGeometry(520, 32, 20)), skyMat);
  scene.add(skyMesh);

  // 2. Layered Indonesian Volcanic Mountains (Merapi / Semeru / Salak silhouettes)
  const mountainsGroup = new THREE.Group();
  const mountainMatFar = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4858,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const mountainMatNear = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c4230,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const mountainDefs = [
    { x: -165, z: -260, r: 120, h: 118, mat: mountainMatFar },
    { x: 145, z: -310, r: 140, h: 142, mat: mountainMatFar },
    { x: -20, z: -370, r: 165, h: 156, mat: mountainMatFar },
    { x: -115, z: -135, r: 85, h: 52, mat: mountainMatNear },
    { x: 135, z: -165, r: 95, h: 64, mat: mountainMatNear },
    { x: -155, z: 45, r: 90, h: 58, mat: mountainMatNear },
    { x: 150, z: 65, r: 88, h: 54, mat: mountainMatNear },
    { x: 18, z: 320, r: 140, h: 115, mat: mountainMatFar },
  ];
  for (const m of mountainDefs) {
    const cone = new THREE.Mesh(track(new THREE.ConeGeometry(m.r, m.h, 11, 2)), m.mat);
    cone.position.set(m.x, m.h * 0.42 - 4, m.z);
    cone.rotation.y = m.x * 0.05;
    mountainsGroup.add(cone);
  }

  // DKI Jakarta Sudirman-Thamrin Skyline + Monas Monument Silhouette
  const towerGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x243447,
      roughness: 0.22,
      metalness: 0.72,
      emissive: 0x3b4d66,
      emissiveIntensity: 0.28,
    }),
  );
  const monasMarbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xebe6dc,
      roughness: 0.55,
      metalness: 0.1,
    }),
  );
  const monasGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.18,
      metalness: 0.85,
    }),
  );

  // Cluster of Jakarta high-rise skyscrapers along left & right horizons
  const towers: Array<[number, number, number, number, number]> = [
    [-72, -230, 18, 92, 16],
    [-96, -245, 22, 128, 18],
    [-118, -220, 16, 76, 15],
    [-55, -255, 20, 108, 18],
    [68, -240, 20, 118, 18],
    [94, -260, 24, 146, 20],
    [118, -228, 18, 86, 16],
    [52, -270, 16, 94, 16],
    [-78, -140, 14, 62, 14],
    [82, -155, 16, 74, 14],
  ];
  const towerCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    }),
  );
  for (const [tx, tz, tw, th, td] of towers) {
    const tMesh = new THREE.Mesh(track(new THREE.BoxGeometry(tw, th, td)), towerGlassMat);
    tMesh.position.set(tx, th * 0.5 - 1, tz);
    mountainsGroup.add(tMesh);
    // Rooftop lit beacon rim
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(tw + 0.6, 1.4, td + 0.6)), towerCapMat);
    cap.position.set(tx, th - 0.5, tz);
    mountainsGroup.add(cap);
  }

  // Iconic Monumen Nasional (Monas) silhouette slightly left of forward horizon
  const monas = new THREE.Group();
  monas.position.set(-28, 0, -255);
  const monasCup = new THREE.Mesh(track(new THREE.BoxGeometry(28, 14, 28)), monasMarbleMat);
  monasCup.position.y = 7;
  monas.add(monasCup);
  const monasObelisk = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 6.2, 82, 4)), monasMarbleMat);
  monasObelisk.position.y = 54;
  monasObelisk.rotation.y = Math.PI / 4;
  monas.add(monasObelisk);
  const monasDeck = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 4.5, 10.5)), monasMarbleMat);
  monasDeck.position.y = 95;
  monas.add(monasDeck);
  const monasFlame = new THREE.Mesh(track(new THREE.ConeGeometry(4.2, 14, 12)), monasGoldMat);
  monasFlame.position.y = 104;
  monas.add(monasFlame);
  mountainsGroup.add(monas);

  scene.add(mountainsGroup);

  // 3. Shared Procedural Textures & Materials
  const roadTex = createRoadTextures(maxAniso);
  track(roadTex.albedo);
  track(roadTex.roughness);
  track(roadTex.bump);
  const groundTex = track(createGroundTexture(maxAniso));
  const shadowTex = track(createContactShadowTexture());

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTex.albedo,
      roughnessMap: roadTex.roughness,
      bumpMap: roadTex.bump,
      bumpScale: 0.028,
      roughness: initialWeather.roadRoughness,
      metalness: 0.14,
      envMapIntensity: 1.25,
    }),
  );

  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa3ae,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7a8594,
      roughness: 0.42,
      metalness: 0.72,
    }),
  );

  const trunkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c432c,
      roughness: 0.92,
    }),
  );

  const palmLeafMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2e6126,
      roughness: 0.72,
      side: THREE.DoubleSide,
    }),
  );

  const canopyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x285224,
      roughness: 0.84,
      flatShading: true,
    }),
  );

  const lampBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffe29c,
      emissive: 0xffaa3b,
      emissiveIntensity: initialWeather.defaultLightsOn ? 3.5 : 0.2,
      roughness: 0.2,
    }),
  );

  const chevronRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    }),
  );

  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );

  const warungWallMat = track(new THREE.MeshStandardMaterial({ color: 0xe6dac3, roughness: 0.86 }));
  const roofClayMat = track(new THREE.MeshStandardMaterial({ color: 0x9b442c, roughness: 0.78 }));
  const spbuRedMat = track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.2 }));
  const spbuWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }));

  const billboardTextures = [
    track(createBillboardTexture('DKI JAKARTA', 'Tol Dalam Kota • Sudirman – Monas', '#3b1d0f', '#f59e0b', maxAniso)),
    track(createBillboardTexture('TELOLET BASURI', 'Festival Bus Jakarta 2026', '#0c2747', '#38bdf8', maxAniso)),
    track(createBillboardTexture('HALTE & REST', 'Blok M • Semanggi • Kota Tua', '#0f3622', '#34d399', maxAniso)),
  ];

  const signTextures = SIGN_PAIRS.map(([t, s, c]) => track(createHighwaySignTexture(t, s, c, maxAniso)));

  // Shared Geometries for Chunks
  const roadGeo = track(new THREE.PlaneGeometry(21.4, CHUNK_LEN));
  const groundGeo = track(new THREE.PlaneGeometry(280, CHUNK_LEN));
  const barrierGeo = track(new THREE.BoxGeometry(0.95, 1.05, CHUNK_LEN));
  const guardrailGeo = track(new THREE.BoxGeometry(0.18, 0.34, CHUNK_LEN));
  const postGeo = track(new THREE.BoxGeometry(0.14, 0.9, 0.14));
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.1, 0.14, 9.2, 8));
  const lampArmGeo = track(new THREE.BoxGeometry(2.6, 0.14, 0.14));
  const lampHeadGeo = track(new THREE.BoxGeometry(0.85, 0.16, 0.42));
  const trunkGeo = track(new THREE.CylinderGeometry(0.14, 0.28, 7.6, 7));
  const frondGeo = track(new THREE.BoxGeometry(0.55, 0.08, 3.6));
  const treeTrunkGeo = track(new THREE.CylinderGeometry(0.22, 0.36, 4.2, 7));
  const treeCrownGeo = track(new THREE.IcosahedronGeometry(2.8, 0));

  const buildPalm = (scale: number): THREE.Group => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 3.8;
    trunk.rotation.z = (Math.random() - 0.5) * 0.16;
    g.add(trunk);
    const crown = new THREE.Group();
    crown.position.set(-Math.sin(trunk.rotation.z) * 3.6, 7.4, 0);
    for (let i = 0; i < 7; i++) {
      const frond = new THREE.Mesh(frondGeo, palmLeafMat);
      const a = (i * Math.PI * 2) / 7;
      frond.rotation.y = a;
      frond.rotation.x = 0.38;
      frond.position.set(Math.sin(a) * 1.45, -0.35, Math.cos(a) * 1.45);
      crown.add(frond);
    }
    g.add(crown);
    g.scale.setScalar(scale);
    return g;
  };

  const buildShadeTree = (scale: number): THREE.Group => {
    const g = new THREE.Group();
    const t = new THREE.Mesh(treeTrunkGeo, trunkMat);
    t.position.y = 2.1;
    g.add(t);
    const c1 = new THREE.Mesh(treeCrownGeo, canopyMat);
    c1.position.set(0, 5.2, 0);
    c1.scale.set(1.25, 0.72, 1.25);
    g.add(c1);
    const c2 = new THREE.Mesh(treeCrownGeo, canopyMat);
    c2.position.set(1.3, 4.6, 0.8);
    c2.scale.set(0.75, 0.55, 0.75);
    g.add(c2);
    g.scale.setScalar(scale);
    return g;
  };

  const buildRoadsideWarung = (): THREE.Group => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 4.1, 6.2)), warungWallMat);
    base.position.y = 2.05;
    g.add(base);
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(7.2, 2.4, 4)), roofClayMat);
    roof.position.y = 5.2;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.05, 1, 0.76);
    g.add(roof);
    const awning = new THREE.Mesh(track(new THREE.BoxGeometry(9.8, 0.25, 2.2)), spbuRedMat);
    awning.position.set(0, 2.8, 3.6);
    awning.rotation.x = 0.2;
    g.add(awning);
    const windowGlow = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 1.5, 0.14)), lampBulbMat);
    windowGlow.position.set(0, 1.45, 3.12);
    g.add(windowGlow);
    return g;
  };

  const buildMiniSpbu = (): THREE.Group => {
    const g = new THREE.Group();
    const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(12, 1.0, 16)), spbuWhiteMat);
    canopy.position.y = 6.2;
    g.add(canopy);
    const fascia = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 0.52, 16.2)), spbuRedMat);
    fascia.position.y = 6.72;
    g.add(fascia);
    for (const px of [-4.2, 4.2]) {
      for (const pz of [-5.2, 5.2]) {
        const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 6.0, 0.65)), spbuWhiteMat);
        pillar.position.set(px, 3.0, pz);
        g.add(pillar);
      }
    }
    const underLight = new THREE.Mesh(track(new THREE.BoxGeometry(8, 0.1, 12)), lampBulbMat);
    underLight.position.y = 5.65;
    g.add(underLight);
    return g;
  };

  const buildTollGantry = (signTex: THREE.CanvasTexture): THREE.Group => {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.38, 8.6, 10)), steelMat);
      col.position.set(sx * 11.4, 4.3, 0);
      g.add(col);
    }
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(23.6, 0.9, 0.8)), steelMat);
    beam.position.set(0, 8.1, 0);
    g.add(beam);

    // Indonesian green highway overhead sign facing approaching driver (+Z)
    const signBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.6, 2.65, 0.25)),
      [
        steelMat,
        steelMat,
        steelMat,
        steelMat,
        track(new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0x334433, emissiveIntensity: 0.45, roughness: 0.38 })),
        steelMat,
      ],
    );
    signBoard.position.set(-4.6, 8.2, 0.46);
    g.add(signBoard);

    const signBoardOpp = new THREE.Mesh(
      track(new THREE.BoxGeometry(6.8, 2.1, 0.22)),
      steelMat,
    );
    signBoardOpp.position.set(5.4, 8.1, 0.42);
    g.add(signBoardOpp);

    // Amber hazard beacons
    for (const bx of [-9.8, 0, 9.8]) {
      const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 10, 10)), beaconMat);
      beacon.position.set(bx, 8.85, 0.3);
      g.add(beacon);
    }
    return g;
  };

  // 4. Create Endless Looping Road Chunks
  interface RoadChunk {
    group: THREE.Group;
    z: number;
    index: number;
  }
  const chunks: RoadChunk[] = [];

  for (let i = 0; i < NUM_CHUNKS; i++) {
    const g = new THREE.Group();
    const z = -(i - 2) * CHUNK_LEN;
    g.position.z = z;

    // Ground terrain planes
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.18;
    ground.receiveShadow = true;
    g.add(ground);

    // 4-lane asphalt road deck
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0;
    road.receiveShadow = true;
    g.add(road);

    // Center Jersey divider barrier
    const barrier = new THREE.Mesh(barrierGeo, concreteMat);
    barrier.position.set(0, 0.52, 0);
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    g.add(barrier);

    // Red/white chevron reflectors on center barrier
    for (let rz = -CHUNK_LEN / 2 + 8; rz < CHUNK_LEN / 2; rz += 16) {
      const ref = new THREE.Mesh(track(new THREE.BoxGeometry(1.02, 0.22, 0.55)), chevronRedMat);
      ref.position.set(0, 0.88, rz);
      g.add(ref);
    }

    // Steel W-beam outer guardrails + posts
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(guardrailGeo, steelMat);
      rail.position.set(sx * 10.65, 0.62, 0);
      g.add(rail);
      for (let pz = -CHUNK_LEN / 2 + 5; pz < CHUNK_LEN / 2; pz += 10) {
        const post = new THREE.Mesh(postGeo, steelMat);
        post.position.set(sx * 10.75, 0.45, pz);
        g.add(post);
      }
    }

    // Highway streetlamps (2 pairs per chunk)
    for (const lz of [-20, 20]) {
      for (const sx of [-1, 1]) {
        const lampGrp = new THREE.Group();
        lampGrp.position.set(sx * 11.4, 0, lz);
        const pole = new THREE.Mesh(lampPoleGeo, steelMat);
        pole.position.y = 4.6;
        lampGrp.add(pole);
        const arm = new THREE.Mesh(lampArmGeo, steelMat);
        arm.position.set(-sx * 1.25, 9.1, 0);
        lampGrp.add(arm);
        const head = new THREE.Mesh(lampHeadGeo, lampBulbMat);
        head.position.set(-sx * 2.35, 8.95, 0);
        lampGrp.add(head);
        g.add(lampGrp);
      }
    }

    // Tropical palms & shade trees framing both sides
    for (let tz = -CHUNK_LEN / 2 + 7; tz < CHUNK_LEN / 2; tz += 18) {
      for (const sx of [-1, 1]) {
        const dist = 16 + ((i * 7 + Math.abs(tz) + (sx > 0 ? 5 : 0)) % 14);
        const scale = 0.85 + ((i * 13 + Math.abs(tz)) % 4) * 0.14;
        const tree = ((i + Math.round(tz)) % 2 === 0) ? buildPalm(scale) : buildShadeTree(scale * 0.92);
        tree.position.set(sx * dist, -0.15, tz);
        g.add(tree);
      }
    }

    // Overhead Indonesian Toll Gate gantry every 3 chunks
    if (i % 3 === 1) {
      const sign = buildTollGantry(signTextures[Math.floor(i / 3) % signTextures.length]);
      sign.position.z = -10;
      g.add(sign);
    }

    // Roadside Warung / Mini SPBU / Billboard landmarks
    if (i % 3 === 2) {
      const spbu = buildMiniSpbu();
      spbu.position.set(-22, -0.15, 0);
      spbu.rotation.y = Math.PI / 2;
      g.add(spbu);
    } else if (i % 3 === 0) {
      const warung = buildRoadsideWarung();
      warung.position.set(20, -0.15, 12);
      warung.rotation.y = -Math.PI / 2;
      g.add(warung);
    }

    if (i % 2 === 0) {
      const bTex = billboardTextures[i % billboardTextures.length];
      const bPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 7.2, 8)), steelMat);
      bPole.position.set(-16.5, 3.6, -24);
      g.add(bPole);
      const bBoard = new THREE.Mesh(
        track(new THREE.BoxGeometry(8.2, 4.1, 0.28)),
        [
          steelMat,
          steelMat,
          steelMat,
          steelMat,
          track(new THREE.MeshBasicMaterial({ map: bTex })),
          steelMat,
        ],
      );
      bBoard.position.set(-16.5, 8.2, -24);
      bBoard.rotation.y = 0.24;
      g.add(bBoard);
    }

    scene.add(g);
    chunks.push({ group: g, z, index: i });
  }

  // 5. AI Traffic Vehicles (Composite Indonesian MPV, Truck Box, Rival Bus)
  const carColors = [0xd6dce5, 0x1e293b, 0x991b1b, 0x1d4ed8, 0x0f766e, 0xd97706];
  const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.75 }));
  const carGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d1a2c,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    }),
  );

  const buildTraffic = (kind: TrafficKind, laneX: number, dir: -1 | 1, startZ: number, idx: number): TrafficVehicle => {
    const grp = new THREE.Group();
    const color = carColors[idx % carColors.length];
    const bodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color,
        metalness: kind === 'truck' ? 0.18 : 0.45,
        roughness: kind === 'truck' ? 0.48 : 0.25,
        clearcoat: kind === 'truck' ? 0.2 : 0.9,
      }),
    );
    const headlightMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c2, emissiveIntensity: 2.2 }),
    );
    const taillightMat = track(
      new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.9 }),
    );

    let hw = 0.95;
    let hl = 2.25;
    let baseSpeed = 16;

    if (kind === 'mpv') {
      hw = 0.96;
      hl = 2.25;
      baseSpeed = 16 + (idx % 4) * 2.2;
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(1.82, 0.72, 4.35)), bodyMat);
      hull.position.y = 0.68;
      hull.castShadow = true;
      grp.add(hull);
      const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.66, 0.62, 2.55)), carGlassMat);
      cabin.position.set(0, 1.3, 0.22);
      grp.add(cabin);
      const roof = new THREE.Mesh(track(new THREE.BoxGeometry(1.64, 0.08, 2.38)), bodyMat);
      roof.position.set(0, 1.62, 0.22);
      grp.add(roof);
      for (const sx of [-0.62, 0.62]) {
        const hlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.16, 0.08)), headlightMat);
        hlM.position.set(sx, 0.74, -2.18);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.18, 0.08)), taillightMat);
        tlM.position.set(sx, 0.78, 2.18);
        grp.add(tlM);
      }
      for (const wx of [-0.84, 0.84]) {
        for (const wz of [-1.35, 1.35]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.34, wz);
          grp.add(w);
        }
      }
    } else if (kind === 'truck') {
      hw = 1.15;
      hl = 3.45;
      baseSpeed = 12 + (idx % 3) * 1.4;
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 1.9, 1.95)), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42, metalness: 0.2 }));
      cab.position.set(0, 1.45, -2.35);
      cab.castShadow = true;
      grp.add(cab);
      const cabGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(1.9, 0.75)), carGlassMat);
      cabGlass.position.set(0, 1.85, -3.34);
      cabGlass.rotation.y = Math.PI;
      grp.add(cabGlass);
      const cargo = new THREE.Mesh(track(new THREE.BoxGeometry(2.26, 2.35, 4.6)), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.62 }));
      cargo.position.set(0, 1.85, 1.0);
      cargo.castShadow = true;
      grp.add(cargo);
      for (const sx of [-0.72, 0.72]) {
        const hlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.18, 0.08)), headlightMat);
        hlM.position.set(sx, 0.85, -3.34);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.2, 0.08)), taillightMat);
        tlM.position.set(sx, 0.82, 3.32);
        grp.add(tlM);
      }
      for (const wx of [-1.02, 1.02]) {
        for (const wz of [-2.3, 1.65]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.44, wz);
          grp.add(w);
        }
      }
    } else {
      // Rival Indonesian bus
      hw = 1.24;
      hl = 5.4;
      baseSpeed = 19 + (idx % 2) * 2.5;
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(2.42, 2.65, 10.6)), bodyMat);
      hull.position.y = 1.85;
      hull.castShadow = true;
      grp.add(hull);
      const band = new THREE.Mesh(track(new THREE.BoxGeometry(2.46, 0.92, 9.8)), carGlassMat);
      band.position.y = 2.68;
      grp.add(band);
      for (const sx of [-0.88, 0.88]) {
        const hlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.2, 0.08)), headlightMat);
        hlM.position.set(sx, 0.9, -5.32);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.72, 0.08)), taillightMat);
        tlM.position.set(sx, 1.35, 5.32);
        grp.add(tlM);
      }
      for (const wx of [-1.08, 1.08]) {
        for (const wz of [-3.2, 3.0]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 16)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.48, wz);
          grp.add(w);
        }
      }
    }

    // Contact shadow plane grounded on road
    const shadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(hw * 2.8, hl * 2.35)),
      track(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.65,
        }),
      ),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    grp.add(shadow);

    grp.position.set(laneX, 0, startZ);
    grp.rotation.y = dir === -1 ? 0 : Math.PI;
    scene.add(grp);

    return {
      group: grp,
      kind,
      laneX,
      dir,
      speedMs: baseSpeed,
      halfWidth: hw,
      halfLength: hl,
      overtaken: false,
      headlightMat,
      taillightMat,
      bodyMat,
    };
  };

  const traffic: TrafficVehicle[] = [
    // Forward lanes (-Z direction, same as player)
    buildTraffic('mpv', -6.8, -1, -55, 0),
    buildTraffic('truck', -3.4, -1, -135, 1),
    buildTraffic('mpv', -3.4, -1, -215, 2),
    buildTraffic('bus', -6.8, -1, -295, 3),
    buildTraffic('mpv', -6.8, -1, -385, 4),
    // Oncoming lanes (+Z direction on right side of concrete divider)
    buildTraffic('mpv', 3.4, 1, -45, 5),
    buildTraffic('bus', 6.8, 1, -145, 6),
    buildTraffic('truck', 3.4, 1, -245, 7),
    buildTraffic('mpv', 6.8, 1, -330, 8),
  ];

  // 6. Rain Particle System (diagonal high-speed streaks for Malam Hujan)
  const rainCount = 1500;
  const rainPos = new Float32Array(rainCount * 6);
  const rainVel = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    const x = (Math.random() - 0.5) * 60;
    const y = Math.random() * 28;
    const z = (Math.random() - 0.5) * 90;
    rainPos[i * 6] = x;
    rainPos[i * 6 + 1] = y;
    rainPos[i * 6 + 2] = z;
    rainPos[i * 6 + 3] = x - 0.08;
    rainPos[i * 6 + 4] = y - 1.35;
    rainPos[i * 6 + 5] = z + 0.55;
    rainVel[i] = 28 + Math.random() * 14;
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = track(
    new THREE.LineBasicMaterial({
      color: 0xaad0f5,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = initialWeather.hasRain;
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  const applyWeather = (w: WeatherConfig) => {
    skyUniforms.uTopColor.value.set(w.skyTop);
    skyUniforms.uMidColor.value.set(w.skyMid);
    skyUniforms.uHorizonColor.value.set(w.skyHorizon);
    skyUniforms.uSunColor.value.set(w.sunGlowColor);
    skyUniforms.uSunDir.value.set(...w.sunPos).normalize();

    roadMat.roughness = w.roadRoughness;
    roadMat.metalness = w.roadWetness > 0.5 ? 0.36 : 0.14;
    roadMat.envMapIntensity = w.roadWetness > 0.5 ? 2.1 : 1.1;
    roadMat.needsUpdate = true;

    lampBulbMat.emissiveIntensity = w.defaultLightsOn ? 3.8 : 0.25;
    rainLines.visible = w.hasRain;

    for (const tv of traffic) {
      tv.headlightMat.emissiveIntensity = w.defaultLightsOn ? 3.0 : 0.4;
      tv.taillightMat.emissiveIntensity = w.defaultLightsOn ? 2.6 : 0.8;
    }
  };

  const resetTraffic = (busZ: number) => {
    const offsets = [-62, -135, -210, -285, -365, -45, -140, -240, -330];
    traffic.forEach((tv, idx) => {
      tv.group.position.z = busZ + offsets[idx % offsets.length];
      tv.overtaken = false;
    });
  };

  const update = (busZ: number, busX: number, busSpeedMs: number, dt: number, time: number, weather: WeatherConfig) => {
    // Keep sky dome & distant volcanic mountains anchored to bus horizon
    skyMesh.position.set(busX, 0, busZ);
    mountainsGroup.position.set(busX * 0.65, 0, busZ);

    // Subtle pulsing amber gantry beacons
    beaconMat.emissiveIntensity = 1.1 + Math.abs(Math.sin(time * 3.8)) * 2.2;

    // Recycle road chunks seamlessly ahead/behind bus
    for (const c of chunks) {
      if (c.group.position.z > busZ + CHUNK_LEN * 2.4) {
        c.group.position.z -= TOTAL_LOOP_LEN;
      } else if (c.group.position.z < busZ - CHUNK_LEN * (NUM_CHUNKS - 2.4)) {
        c.group.position.z += TOTAL_LOOP_LEN;
      }
    }

    // Move AI traffic & recycle ahead of bus
    for (const tv of traffic) {
      tv.group.position.z += tv.dir * tv.speedMs * dt;
      if (tv.dir === -1) {
        if (tv.group.position.z > busZ + 55) {
          tv.group.position.z = busZ - 320 - Math.random() * 140;
          tv.overtaken = false;
        } else if (tv.group.position.z < busZ - 480) {
          tv.group.position.z = busZ + 38;
        }
      } else {
        if (tv.group.position.z > busZ + 85) {
          tv.group.position.z = busZ - 340 - Math.random() * 160;
        }
      }
    }

    // Animate rain streaks around the bus viewport
    if (weather.hasRain) {
      rainLines.position.set(busX, 0, busZ - 14);
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const zDrift = Math.max(8, busSpeedMs * 1.15);
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        let y = arr[idx + 1] - rainVel[i] * dt;
        let z = arr[idx + 2] + zDrift * dt;
        if (y < 0) y = 26 + Math.random() * 4;
        if (z > 42) z -= 88;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        arr[idx + 4] = y - 1.35;
        arr[idx + 5] = z + 0.55 + Math.min(1.8, busSpeedMs * 0.045);
      }
      posAttr.needsUpdate = true;
    }
  };

  const getNextLandmark = (busZ: number) => {
    const distDriven = Math.max(0, -busZ);
    const segment = 450;
    const idx = Math.floor(distDriven / segment) % LANDMARKS.length;
    const nextZ = (Math.floor(distDriven / segment) + 1) * segment;
    return {
      name: LANDMARKS[idx],
      distM: Math.max(0, Math.round(nextZ - distDriven)),
    };
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    skyMesh,
    mountainsGroup,
    roadMat,
    lampBulbMat,
    beaconMat,
    rainLines,
    traffic,
    applyWeather,
    update,
    getNextLandmark,
    resetTraffic,
    dispose,
  };
}
