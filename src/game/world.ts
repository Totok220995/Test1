import * as THREE from 'three';
import {
  BUNDARAN_HI,
  JAKARTA_LANDMARKS,
  JAKARTA_RIVER_PATHS,
  MONAS_PLAZA,
  NODE_MAP,
  PIK2_ISLAND_POLY,
  ROAD_NODES,
  ROAD_SEGMENTS,
  SEA_COAST_Z,
  SEMANGGI_CENTER,
  getAdjacency,
  isPointNearAnyRoad,
  type RoadSegment,
} from './jakartaMap';
import {
  createAvenueRoadTextures,
  createBarkTexture,
  createCityGroundTexture,
  createCloudLayerTexture,
  createCloudPuffTexture,
  createColonialFacadeTexture,
  createContactShadowTexture,
  createContainerTexture,
  createCrosswalkTexture,
  createFoliageClusterTexture,
  createGranitePlazaTexture,
  createHighwaySignTexture,
  createLightPoolTexture,
  createPalmFrondTexture,
  createPlainAsphaltTextures,
  createSkyscraperTextures,
  createWaterRippleTexture,
} from './textures';
import { RAIL_LINES, RAIL_STATIONS, STATION_MAP } from './railNetwork';
import { createJakartaRailSystem, type JakartaRailController } from './trainSystem';
import type { GraphicsQuality, WeatherConfig } from './types';

export type TrafficKind = 'mpv' | 'truck' | 'bus';

export interface TrafficVehicle {
  group: THREE.Group;
  kind: TrafficKind;
  x: number;
  z: number;
  heading: number;
  speedMs: number;
  halfWidth: number;
  halfLength: number;
  fromNodeId: string;
  toNodeId: string;
  segLen: number;
  progress: number; // 0..1 along current segment or ring arc
  onHiRing: boolean;
  hiAngle: number;
  hiTargetAngle: number;
  hiExitNodeId: string;
  overtaken: boolean;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshPhysicalMaterial;
}

export interface WorldController {
  skyMesh: THREE.Mesh;
  roadMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  rainLines: THREE.LineSegments;
  traffic: TrafficVehicle[];
  railSystem: JakartaRailController;
  applyWeather: (w: WeatherConfig) => void;
  applyQuality: (q: GraphicsQuality) => void;
  setActiveMarker: (x: number, z: number, colorHex: string, visible: boolean) => void;
  update: (
    busX: number,
    busZ: number,
    busSpeedMs: number,
    dt: number,
    time: number,
    weather: WeatherConfig,
  ) => void;
  resetTraffic: () => void;
  dispose: () => void;
}

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createJakartaWorld(
  scene: THREE.Scene,
  maxAniso: number,
  initialWeather: WeatherConfig,
  initialQuality: GraphicsQuality,
): WorldController {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rand = seededRand(20261227);

  // 1. Cinematic Atmospheric Rayleigh/Mie Sky Dome Shader + Night Starfield
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(initialWeather.skyTop) },
    uMidColor: { value: new THREE.Color(initialWeather.skyMid) },
    uHorizonColor: { value: new THREE.Color(initialWeather.skyHorizon) },
    uSunColor: { value: new THREE.Color(initialWeather.sunGlowColor) },
    uSunDir: { value: new THREE.Vector3(...initialWeather.sunPos).normalize() },
    uNight: { value: initialWeather.id === 'night_rain' ? 1.0 : 0.0 },
    uTime: { value: 0.0 },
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
        uniform float uNight;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rich multi-stop Rayleigh gradient with crisp atmospheric horizon haze band
          vec3 col = mix(uHorizonColor, uMidColor, pow(smoothstep(0.0, 0.32, h), 0.8));
          col = mix(col, uTopColor, smoothstep(0.26, 0.88, h));
          float hazeBand = exp(-h * 11.5) * 0.28;
          col = mix(col, uHorizonColor * 1.18, hazeBand);

          // Sun Mie forward scattering glow & sharp solar disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float wideGlow = pow(sunDot, 4.0) * 0.26 * (1.0 - uNight * 0.8);
          float corona = pow(sunDot, 24.0) * 0.55 * (1.0 - uNight * 0.7);
          float disc = smoothstep(0.9975, 0.9994, sunDot) * (1.5 - uNight * 0.9);
          col += uSunColor * (wideGlow + corona + disc);

          // Subtle twinkling starfield high in the night sky
          if (uNight > 0.05 && h > 0.08) {
            vec2 starUv = floor(dir.xz / (h + 0.15) * 140.0);
            float s = hash21(starUv);
            if (s > 0.994) {
              float tw = 0.55 + 0.45 * sin(uTime * 2.5 + s * 95.0);
              col += vec3(0.85, 0.92, 1.0) * tw * uNight * smoothstep(0.08, 0.3, h) * 0.9;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyMesh = new THREE.Mesh(track(new THREE.SphereGeometry(2200, 40, 24)), skyMat);
  scene.add(skyMesh);

  // Dual drifting tropical cloud canopy domes (Lower puffy cumulus + High wispy cirrus)
  const cloudTexHigh = track(createCloudLayerTexture());
  cloudTexHigh.repeat.set(5, 4);
  const cloudMatHigh = track(
    new THREE.MeshBasicMaterial({
      map: cloudTexHigh,
      color: initialWeather.id === 'sunset' ? 0xffcaa6 : initialWeather.id === 'night_rain' ? 0x2a3b58 : 0xffffff,
      transparent: true,
      depthWrite: false,
      opacity: initialWeather.hasRain ? 0.52 : 0.34,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  const cloudDomeHigh = new THREE.Mesh(
    track(new THREE.SphereGeometry(1960, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    cloudMatHigh,
  );
  scene.add(cloudDomeHigh);

  const cloudTexLow = track(createCloudPuffTexture());
  cloudTexLow.repeat.set(4, 3);
  const cloudMatLow = track(
    new THREE.MeshBasicMaterial({
      map: cloudTexLow,
      color: initialWeather.id === 'sunset' ? 0xffd2a8 : initialWeather.id === 'night_rain' ? 0x1e2c44 : 0xffffff,
      transparent: true,
      depthWrite: false,
      opacity: initialWeather.hasRain ? 0.62 : 0.46,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  const cloudDomeLow = new THREE.Mesh(
    track(new THREE.SphereGeometry(1680, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.46)),
    cloudMatLow,
  );
  scene.add(cloudDomeLow);

  // 2. Shared Procedural PBR Textures & Materials
  const roadTexBase = createAvenueRoadTextures(maxAniso);
  track(roadTexBase.albedo);
  track(roadTexBase.roughness);
  track(roadTexBase.bump);

  const cityGroundTex = track(createCityGroundTexture(maxAniso));
  const plazaTexCool = track(createGranitePlazaTexture(maxAniso, false));
  const plazaTexWarm = track(createGranitePlazaTexture(maxAniso, true));
  const waterTex = track(createWaterRippleTexture(maxAniso));
  const colonialTex = track(createColonialFacadeTexture(maxAniso));
  const crosswalkTex = track(createCrosswalkTexture(maxAniso));
  const shadowTex = track(createContactShadowTexture());
  const barkTex = track(createBarkTexture(maxAniso));
  const foliageTex = track(createFoliageClusterTexture(maxAniso));
  const palmFrondTex = track(createPalmFrondTexture(maxAniso));
  const skyTowerTex = createSkyscraperTextures(maxAniso);
  track(skyTowerTex.map);
  track(skyTowerTex.emissiveMap);

  const lampPoolTex = track(createLightPoolTexture('rgba(255,190,85,0.48)', 'rgba(245,158,11,0.14)'));

  // Base plain asphalt texture set matching road decks (zero contrast circles on intersections or Bundaran HI!)
  const plainRoadTex = createPlainAsphaltTextures(maxAniso);
  track(plainRoadTex.albedo);
  track(plainRoadTex.roughness);
  track(plainRoadTex.bump);

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: plainRoadTex.albedo,
      roughnessMap: plainRoadTex.roughness,
      bumpMap: plainRoadTex.bump,
      bumpScale: 0.025,
      roughness: initialWeather.roadRoughness,
      metalness: initialWeather.roadWetness > 0.5 ? 0.34 : 0.14,
      envMapIntensity: initialWeather.roadWetness > 0.5 ? 1.9 : 1.15,
    }),
  );

  // Cache repeat-scaled road segment materials by quantized length bucket
  const roadSegMats = new Map<number, THREE.MeshStandardMaterial>();
  const getRoadSegMat = (length: number): THREE.MeshStandardMaterial => {
    const rep = Math.max(1, Math.round(length / 26));
    const existing = roadSegMats.get(rep);
    if (existing) return existing;
    const aClone = track(roadTexBase.albedo.clone());
    aClone.needsUpdate = true;
    aClone.wrapS = THREE.ClampToEdgeWrapping;
    aClone.wrapT = THREE.RepeatWrapping;
    aClone.repeat.set(1, rep);
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: aClone,
        roughnessMap: roadTexBase.roughness,
        bumpMap: roadTexBase.bump,
        bumpScale: 0.028,
        roughness: initialWeather.roadRoughness,
        metalness: initialWeather.roadWetness > 0.5 ? 0.36 : 0.14,
        envMapIntensity: initialWeather.roadWetness > 0.5 ? 1.95 : 1.15,
      }),
    );
    roadSegMats.set(rep, mat);
    return mat;
  };

  const cityGroundMat = track(
    new THREE.MeshStandardMaterial({
      map: cityGroundTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const grassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2f5a2c,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa3ae,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );

  const plazaCoolMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTexCool,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );

  const plazaWarmMat = track(
    new THREE.MeshStandardMaterial({
      map: plazaTexWarm,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );

  const waterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d5c80,
      map: waterTex,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.94,
    }),
  );

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x768294,
      roughness: 0.38,
      metalness: 0.76,
    }),
  );

  const bronzeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8c6d46,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );

  const towerGlassMat = track(
    new THREE.MeshStandardMaterial({
      map: skyTowerTex.map,
      emissiveMap: skyTowerTex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: initialWeather.id === 'night_rain' ? 1.85 : initialWeather.id === 'sunset' ? 0.88 : 0.15,
      roughness: 0.2,
      metalness: 0.74,
    }),
  );

  const towerCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.7,
      roughness: 0.24,
    }),
  );

  const colonialMat = track(
    new THREE.MeshStandardMaterial({
      map: colonialTex,
      roughness: 0.8,
      metalness: 0.02,
    }),
  );

  const terracottaMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b442c,
      roughness: 0.8,
    }),
  );

  const monasMarbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xeee9df,
      roughness: 0.48,
      metalness: 0.08,
    }),
  );

  const monasGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.3,
      roughness: 0.16,
      metalness: 0.88,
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

  const lampPoolMat = track(
    new THREE.MeshBasicMaterial({
      map: lampPoolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: initialWeather.id === 'night_rain' ? 0.85 : initialWeather.id === 'sunset' ? 0.42 : 0.0,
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

  const crosswalkMat = track(
    new THREE.MeshBasicMaterial({
      map: crosswalkTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    }),
  );

  const cyanLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: initialWeather.defaultLightsOn ? 2.4 : 0.45,
      roughness: 0.25,
    }),
  );

  const trunkMat = track(
    new THREE.MeshStandardMaterial({
      map: barkTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const palmLeafMat = track(
    new THREE.MeshStandardMaterial({
      map: palmFrondTex,
      alphaTest: 0.42,
      roughness: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  const foliageCardMat = track(
    new THREE.MeshStandardMaterial({
      map: foliageTex,
      alphaTest: 0.4,
      roughness: 0.84,
      side: THREE.DoubleSide,
    }),
  );
  const coconutMat = track(new THREE.MeshStandardMaterial({ color: 0x4f351f, roughness: 0.9 }));

  // 3. Shared Organic Tree Geometries (curved feathered palms + branching Trembesi/Angsana trees)
  const makeArchingFrondGeo = () => {
    const g = new THREE.PlaneGeometry(1.7, 4.7, 2, 10);
    g.translate(0, 2.35, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = y / 4.7;
      // Gentle natural arch dropping downward toward frond tip
      p.setZ(i, -t * t * 1.95);
    }
    g.rotateX(Math.PI / 2 - 0.58);
    g.computeVertexNormals();
    return g;
  };
  const palmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.22, 2.6, 0.08),
    new THREE.Vector3(0.05, 5.4, 0.16),
    new THREE.Vector3(-0.32, 7.8, 0.1),
  ]);
  const palmTrunkGeo = track(new THREE.TubeGeometry(palmCurve, 12, 0.19, 8, false));
  const frondGeo = track(makeArchingFrondGeo());
  const coconutGeo = track(new THREE.SphereGeometry(0.18, 8, 6));

  const shadeTrunkGeo = track(new THREE.CylinderGeometry(0.2, 0.39, 3.6, 10));
  const branchGeo = track(new THREE.CylinderGeometry(0.08, 0.16, 2.8, 7));
  branchGeo.translate(0, 1.4, 0);
  const foliageCardGeo = track(new THREE.PlaneGeometry(3.4, 3.1));

  const buildPalm = (scale = 1): THREE.Group => {
    const g = new THREE.Group();
    const leanRot = rand() * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = leanRot;
    const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
    tr.castShadow = true;
    pivot.add(tr);

    const crown = new THREE.Group();
    crown.position.set(-0.32, 7.75, 0.1);
    for (let c = 0; c < 4; c++) {
      const ca = (c * Math.PI * 2) / 4;
      const nut = new THREE.Mesh(coconutGeo, coconutMat);
      nut.position.set(Math.cos(ca) * 0.24, -0.22, Math.sin(ca) * 0.24);
      crown.add(nut);
    }
    // 10 arching feathered palm fronds in two natural tiers
    for (let i = 0; i < 10; i++) {
      const f = new THREE.Mesh(frondGeo, palmLeafMat);
      const upper = i >= 6;
      f.rotation.y = (i * Math.PI * 2) / (upper ? 4 : 6) + (upper ? 0.38 : 0);
      f.rotation.x = upper ? -0.32 : 0.14 + (i % 2) * 0.14;
      const fs = upper ? 0.82 : 1.05;
      f.scale.set(fs, fs, fs);
      crown.add(f);
    }
    pivot.add(crown);
    g.add(pivot);
    g.scale.setScalar(scale);
    return g;
  };

  const buildShadeTree = (scale = 1): THREE.Group => {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(shadeTrunkGeo, trunkMat);
    tr.position.y = 1.8;
    tr.castShadow = true;
    g.add(tr);

    const branchDefs: Array<[number, number, number, number, number]> = [
      [0, 0.62, 1.35, 4.9, 0.0],
      [Math.PI * 0.52, 0.58, 0.0, 4.85, 1.25],
      [Math.PI * 1.04, 0.66, -1.3, 4.8, 0.0],
      [Math.PI * 1.54, 0.56, 0.0, 4.95, -1.2],
    ];
    for (const [ry, tilt, lx, ly, lz] of branchDefs) {
      const br = new THREE.Mesh(branchGeo, trunkMat);
      br.position.set(0, 3.05, 0);
      br.rotation.y = ry;
      br.rotation.z = tilt;
      g.add(br);

      // Crossed perforated leafy foliage cards around each branch tip (zero blob spheres!)
      for (let k = 0; k < 3; k++) {
        const card = new THREE.Mesh(foliageCardGeo, foliageCardMat);
        card.position.set(
          lx * (0.8 + k * 0.25) + (k - 1) * 0.45,
          ly + (k % 2) * 0.72,
          lz * (0.8 + k * 0.25) + ((k + 1) % 2 - 0.5) * 0.4,
        );
        card.rotation.y = ry + k * 1.05;
        card.rotation.x = -0.35 + k * 0.28;
        card.scale.setScalar(0.88 + (k % 2) * 0.24);
        g.add(card);
      }
    }
    // Crown apex leafy cap cards for full umbrella silhouette from top/chase views
    for (let k = 0; k < 3; k++) {
      const topCard = new THREE.Mesh(foliageCardGeo, foliageCardMat);
      topCard.position.set(0, 5.7 + k * 0.3, 0);
      topCard.rotation.x = -Math.PI / 2 + (k - 1) * 0.24;
      topCard.rotation.z = k * 1.05;
      topCard.scale.setScalar(1.32 - k * 0.14);
      g.add(topCard);
    }
    g.scale.setScalar(scale);
    return g;
  };

  // 4. Expanded Base Landmass (Greater DKI Jakarta) & Java Sea (Laut Jawa) + Distant Gunung Salak/Puncak Silhouettes
  const landGeo = track(new THREE.PlaneGeometry(4200, 3200));
  const land = new THREE.Mesh(landGeo, cityGroundMat);
  land.rotation.x = -Math.PI / 2;
  land.position.set(0, -0.18, 990); // spans z: -610 .. +2590
  land.receiveShadow = true;
  scene.add(land);

  // Vast shimmering Java Sea extending North beyond Ancol, PIK 2 & Tanjung Priok
  const seaGeo = track(new THREE.PlaneGeometry(4400, 1800));
  const sea = new THREE.Mesh(seaGeo, waterMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.85, SEA_COAST_Z - 900);
  scene.add(sea);

  // Concrete seawall along North Coast (leaves Ancol & PIK 2 beaches organic!)
  const seawall = new THREE.Mesh(track(new THREE.BoxGeometry(3600, 1.8, 8)), concreteMat);
  seawall.position.set(0, -0.6, SEA_COAST_Z + 1);
  scene.add(seawall);

  // Distant rolling silhouettes far to the South (Depok / Bogor / Gunung Salak / Puncak)
  const hillMat = track(new THREE.MeshStandardMaterial({ color: 0x2d4338, roughness: 0.96 }));
  const hillGeo = track(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const hills: Array<[number, number, number, number, number]> = [
    [-1080, 1480, 420, 130, 290],
    [-340, 1580, 520, 185, 340],
    [480, 1520, 460, 155, 310],
    [1180, 1400, 400, 120, 280],
    [-1420, 420, 320, 88, 380],
    [1420, 240, 340, 96, 400],
  ];
  for (const [hx, hz, rx, ry, rz] of hills) {
    const m = new THREE.Mesh(hillGeo, hillMat);
    m.scale.set(rx, ry, rz);
    m.position.set(hx, -4, hz);
    scene.add(m);
  }

  // Mount complete 3D Jakarta Railway, Viaducts, Stations & Articulated Textured Trains
  const railSystem = createJakartaRailSystem(scene, maxAniso, initialWeather);

  // 5. Render Connected 2D Road Network, Sidewalks, Lamps, Crosswalks & Traffic Lights
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.11, 0.15, 9.0, 8));
  const lampArmGeo = track(new THREE.BoxGeometry(2.6, 0.14, 0.14));
  const lampHeadGeo = track(new THREE.BoxGeometry(0.85, 0.18, 0.42));
  const lampPoolGeo = track(new THREE.PlaneGeometry(11.5, 11.5));

  const trafficLights: Array<{
    redNs: THREE.MeshStandardMaterial;
    yellowNs: THREE.MeshStandardMaterial;
    greenNs: THREE.MeshStandardMaterial;
    redEw: THREE.MeshStandardMaterial;
    yellowEw: THREE.MeshStandardMaterial;
    greenEw: THREE.MeshStandardMaterial;
    offset: number;
  }> = [];

  const roadGroup = new THREE.Group();

  // Pre-compute max road width & angle-aware junction trim clearance at every node
  const nodeMaxWidth: Record<string, number> = {};
  const nodeSegDirs: Record<string, Array<{ segId: string; ux: number; uz: number; outerHalf: number }>> = {};
  for (const n of ROAD_NODES) nodeSegDirs[n.id] = [];
  for (const s of ROAD_SEGMENTS) {
    const a = NODE_MAP[s.from];
    const b = NODE_MAP[s.to];
    nodeMaxWidth[s.from] = Math.max(nodeMaxWidth[s.from] || 0, s.width);
    nodeMaxWidth[s.to] = Math.max(nodeMaxWidth[s.to] || 0, s.width);
    if (!a || !b) continue;
    const len = Math.max(1e-4, Math.hypot(b.x - a.x, b.z - a.z));
    const ux = (b.x - a.x) / len;
    const uz = (b.z - a.z) / len;
    const outerHalf = s.width * 0.5 + (s.isBoulevard ? 5.2 : 3.4);
    nodeSegDirs[s.from].push({ segId: s.id, ux, uz, outerHalf });
    nodeSegDirs[s.to].push({ segId: s.id, ux: -ux, uz: -uz, outerHalf });
  }

  const computeEndTrim = (seg: RoadSegment, nodeId: string, segLen: number): number => {
    const swWidth = seg.isBoulevard ? 5.2 : 3.4;
    const selfOuter = seg.width * 0.5 + swWidth;
    let trim = Math.max(18, (nodeMaxWidth[nodeId] || seg.width) * 0.85);
    const list = nodeSegDirs[nodeId] || [];
    const selfDir = list.find((d) => d.segId === seg.id);
    if (selfDir) {
      for (const other of list) {
        if (other.segId === seg.id) continue;
        const dot = THREE.MathUtils.clamp(selfDir.ux * other.ux + selfDir.uz * other.uz, -1, 1);
        const theta = Math.acos(dot);
        if (theta < Math.PI - 0.15) {
          const sinT = Math.max(0.28, Math.sin(theta));
          const cosT = Math.max(0, Math.cos(theta));
          const needed = (other.outerHalf + selfOuter * cosT) / sinT + swWidth * 0.95;
          if (needed > trim) trim = needed;
        }
      }
    }
    const nPos = NODE_MAP[nodeId];
    if (nPos && selfDir) {
      for (const other of ROAD_SEGMENTS) {
        if (other.id === seg.id || other.from === nodeId || other.to === nodeId) continue;
        const oa = NODE_MAP[other.from];
        const ob = NODE_MAP[other.to];
        if (!oa || !ob) continue;
        const odx = ob.x - oa.x;
        const odz = ob.z - oa.z;
        const olen = Math.hypot(odx, odz) || 1;
        const l2 = olen * olen;
        const t = THREE.MathUtils.clamp(((nPos.x - oa.x) * odx + (nPos.z - oa.z) * odz) / l2, 0, 1);
        const distToNode = Math.hypot(nPos.x - (oa.x + t * odx), nPos.z - (oa.z + t * odz));
        if (distToNode < other.width * 0.5 + 24) {
          const oux = odx / olen;
          const ouz = odz / olen;
          const absCos = Math.abs(selfDir.ux * oux + selfDir.uz * ouz);
          const sinT = Math.max(0.28, Math.sqrt(Math.max(0, 1 - absCos * absCos)));
          const needed =
            (distToNode + other.width * 0.5 + selfOuter * absCos) / sinT + swWidth * 1.4;
          if (needed > trim) trim = needed;
        }
      }
    }
    return Math.min(segLen * 0.44, trim);
  };

  // Smooth plain asphalt material matching road decks identically (zero contrast circles!)
  const junctionAsphaltMat = roadMat;

  // Build every straight boulevard/avenue segment
  for (const seg of ROAD_SEGMENTS) {
    const a = NODE_MAP[seg.from];
    const b = NODE_MAP[seg.to];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;

    const trimA = computeEndTrim(seg, seg.from, len);
    const trimB = computeEndTrim(seg, seg.to, len);
    const cleanLen = Math.max(4, len - (trimA + trimB));
    const cleanShiftZ = (trimA - trimB) * 0.5;

    const segGrp = new THREE.Group();
    segGrp.position.set(mx, 0, mz);
    segGrp.rotation.y = angle;

    // Road asphalt deck
    const rMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(seg.width, len)), getRoadSegMat(len));
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.01;
    rMesh.receiveShadow = true;
    segGrp.add(rMesh);

    // Raised concrete curbs & sidewalks with smooth semicircular end-caps (zero jagged corners!)
    const swWidth = seg.isBoulevard ? 5.2 : 3.4;
    if (cleanLen > 6) {
      const swGeo = track(new THREE.BoxGeometry(swWidth, 0.24, cleanLen));
      const swCapGeo = track(new THREE.CylinderGeometry(swWidth * 0.5, swWidth * 0.5, 0.24, 14));
      for (const sx of [-1, 1]) {
        const swX = sx * (seg.width * 0.5 + swWidth * 0.5);
        const sw = new THREE.Mesh(swGeo, concreteMat);
        sw.position.set(swX, 0.04, cleanShiftZ);
        sw.receiveShadow = true;
        segGrp.add(sw);
        for (const endSign of [-1, 1]) {
          const cap = new THREE.Mesh(swCapGeo, concreteMat);
          cap.position.set(swX, 0.04, cleanShiftZ + endSign * cleanLen * 0.5);
          cap.receiveShadow = true;
          segGrp.add(cap);
        }
      }
    }

    // Center median divider planter on major boulevards cleanly rounded & trimmed back from crosswalks
    const medLen = cleanLen - 12;
    if (seg.hasDivider && medLen > 12) {
      const med = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.15, 0.32, medLen)),
        concreteMat,
      );
      med.position.set(0, 0.14, cleanShiftZ);
      segGrp.add(med);
      const medCapGeo = track(new THREE.CylinderGeometry(0.575, 0.575, 0.32, 10));
      for (const endSign of [-1, 1]) {
        const mc = new THREE.Mesh(medCapGeo, concreteMat);
        mc.position.set(0, 0.14, cleanShiftZ + endSign * medLen * 0.5);
        segGrp.add(mc);
      }
    }

    // Streetlamps & boulevard palms/trees spaced cleanly along sidewalk outside intersection aprons
    const spacing = seg.isBoulevard ? 46 : 62;
    const usableStart = -len * 0.5 + trimA + 8;
    const usableEnd = len * 0.5 - trimB - 8;
    if (usableEnd > usableStart) {
      const numPosts = Math.floor((usableEnd - usableStart) / spacing);
      for (let i = 0; i <= numPosts; i++) {
        const pz = usableStart + i * spacing;
        if (pz > usableEnd) break;
        for (const sx of [-1, 1]) {
          const lg = new THREE.Group();
          lg.position.set(sx * (seg.width * 0.5 + 1.15), 0.08, pz);
          const pole = new THREE.Mesh(lampPoleGeo, steelMat);
          pole.position.y = 4.5;
          lg.add(pole);
          const arm = new THREE.Mesh(lampArmGeo, steelMat);
          arm.position.set(-sx * 1.2, 8.9, 0);
          lg.add(arm);
          const head = new THREE.Mesh(lampHeadGeo, lampBulbMat);
          head.position.set(-sx * 2.2, 8.75, 0);
          lg.add(head);
          segGrp.add(lg);

          const pool = new THREE.Mesh(lampPoolGeo, lampPoolMat);
          pool.rotation.x = -Math.PI / 2;
          pool.position.set(sx * (seg.width * 0.34), 0.038, pz);
          segGrp.add(pool);

          if (seg.isBoulevard && i % 2 === 0 && pz + 16 < usableEnd) {
            const tree = (i + sx) % 3 === 0 ? buildPalm(0.95) : buildShadeTree(0.9);
            tree.position.set(sx * (seg.width * 0.5 + 3.2), 0.05, pz + 16);
            segGrp.add(tree);
          }
        }
      }
    }

    // Zebra crosswalks placed cleanly on trimmed straight section (never overlapping crossing roads!)
    if (cleanLen > 16) {
      const cwGeo = track(new THREE.PlaneGeometry(seg.width - 1.4, 4.0));
      const cwA = new THREE.Mesh(cwGeo, crosswalkMat);
      cwA.rotation.x = -Math.PI / 2;
      cwA.position.set(0, 0.036, cleanShiftZ - cleanLen * 0.5 + 2.2);
      segGrp.add(cwA);

      const cwB = new THREE.Mesh(cwGeo, crosswalkMat);
      cwB.rotation.x = -Math.PI / 2;
      cwB.position.set(0, 0.036, cleanShiftZ + cleanLen * 0.5 - 2.2);
      segGrp.add(cwB);
    }

    roadGroup.add(segGrp);
  }

  // Smooth Google-Maps-style circular intersection pads blending seamlessly with plain asphalt
  for (let idx = 0; idx < ROAD_NODES.length; idx++) {
    const n = ROAD_NODES[idx];
    const isHiJunction = n.id.startsWith('hi_');
    const padRadius = isHiJunction ? 18.5 : Math.max(21.0, (nodeMaxWidth[n.id] || 22) * 1.02);
    const pad = new THREE.Mesh(track(new THREE.CircleGeometry(padRadius, 36)), junctionAsphaltMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(n.x, isHiJunction ? 0.032 : 0.032, n.z);
    pad.receiveShadow = true;
    roadGroup.add(pad);

    if (n.hasTrafficLight) {
      const redNs = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.2 }));
      const yellowNs = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1 }));
      const greenNs = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.2 }));
      const redEw = track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.2 }));
      const yellowEw = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1 }));
      const greenEw = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.2 }));

      // Build outer curb mast arms clear of asphalt lanes
      const cOff = Math.max(16.2, padRadius - 2.4);
      const corners: Array<[number, number, number, boolean]> = [
        [-cOff, -cOff, 0, true],
        [cOff, cOff, Math.PI, true],
        [cOff, -cOff, -Math.PI / 2, false],
      ];
      for (const [cx, cz, rotY, isNs] of corners) {
        const tg = new THREE.Group();
        tg.position.set(n.x + cx, 0, n.z + cz);
        tg.rotation.y = rotY;
        const p = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.18, 6.8, 8)), steelMat);
        p.position.y = 3.4;
        tg.add(p);
        const arm = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.18, 0.18)), steelMat);
        arm.position.set(2.0, 6.6, 0);
        tg.add(arm);
        const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 1.35, 0.34)), steelMat);
        box.position.set(3.4, 6.5, 0);
        tg.add(box);
        const lensGeo = track(new THREE.CircleGeometry(0.15, 12));
        const rM = isNs ? redNs : redEw;
        const yM = isNs ? yellowNs : yellowEw;
        const gM = isNs ? greenNs : greenEw;
        [rM, yM, gM].forEach((lm, li) => {
          const l1 = new THREE.Mesh(lensGeo, lm);
          l1.position.set(3.4, 6.92 - li * 0.42, 0.19);
          tg.add(l1);
          const l2 = new THREE.Mesh(lensGeo, lm);
          l2.rotation.y = Math.PI;
          l2.position.set(3.4, 6.92 - li * 0.42, -0.19);
          tg.add(l2);
        });
        roadGroup.add(tg);
      }

      trafficLights.push({
        redNs,
        yellowNs,
        greenNs,
        redEw,
        yellowEw,
        greenEw,
        offset: idx * 2.1,
      });
    }
  }
  scene.add(roadGroup);

  // 6. ICONIC LANDMARK #1: BUNDARAN HI (Centerpiece Ring, Fountain, Welcome Statue & High-Rises)
  const hiGroup = new THREE.Group();
  hiGroup.position.set(BUNDARAN_HI.x, 0, BUNDARAN_HI.z);

  // Ring road asphalt raised cleanly above hi_n/hi_s/hi_w/hi_e junction pads
  const hiRing = new THREE.Mesh(
    track(new THREE.RingGeometry(BUNDARAN_HI.innerR, BUNDARAN_HI.outerR, 72)),
    roadMat,
  );
  hiRing.rotation.x = -Math.PI / 2;
  hiRing.position.y = 0.036;
  hiRing.receiveShadow = true;
  hiGroup.add(hiRing);

  // Dashed lane ring stripes on Bundaran HI (safely above ring asphalt, zero Z-fighting!)
  const hiLaneRing = new THREE.Mesh(
    track(new THREE.RingGeometry(39.7, 40.3, 72)),
    track(new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.72, depthWrite: false })),
  );
  hiLaneRing.rotation.x = -Math.PI / 2;
  hiLaneRing.position.y = 0.048;
  hiGroup.add(hiLaneRing);

  // Granite outer edge accent curb split into 4 clean quadrant arcs skipping avenue entrances
  for (let q = 0; q < 4; q++) {
    const gap = 0.33;
    const startA = q * Math.PI * 0.5 + gap;
    const arcLen = Math.PI * 0.5 - gap * 2;
    const hiOuterCurb = new THREE.Mesh(
      track(new THREE.RingGeometry(BUNDARAN_HI.outerR, BUNDARAN_HI.outerR + 3.2, 20, 1, startA, arcLen)),
      plazaCoolMat,
    );
    hiOuterCurb.rotation.x = -Math.PI / 2;
    hiOuterCurb.position.y = 0.02;
    hiGroup.add(hiOuterCurb);
  }

  // Raised circular fountain basin rim
  const basinWall = new THREE.Mesh(
    track(new THREE.CylinderGeometry(BUNDARAN_HI.innerR, BUNDARAN_HI.innerR + 0.6, 1.35, 64, 1, true)),
    plazaCoolMat,
  );
  basinWall.position.y = 0.67;
  hiGroup.add(basinWall);
  const basinRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(BUNDARAN_HI.innerR, 0.55, 12, 64)),
    monasMarbleMat,
  );
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 1.25;
  hiGroup.add(basinRim);

  // Sparkling animated pool water
  const hiPoolWater = new THREE.Mesh(
    track(new THREE.CircleGeometry(BUNDARAN_HI.innerR - 0.15, 64)),
    waterMat,
  );
  hiPoolWater.rotation.x = -Math.PI / 2;
  hiPoolWater.position.y = 0.92;
  hiGroup.add(hiPoolWater);

  // Sculpted multi-tiered marble Air Mancur Bundaran HI & Monumen Selamat Datang
  const pedProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(9.2, 0),
    new THREE.Vector2(9.2, 0.8),
    new THREE.Vector2(7.6, 1.3),
    new THREE.Vector2(8.6, 2.2),
    new THREE.Vector2(8.2, 2.6),
    new THREE.Vector2(4.4, 2.1),
    new THREE.Vector2(3.6, 3.6),
    new THREE.Vector2(5.4, 4.4),
    new THREE.Vector2(5.2, 4.7),
    new THREE.Vector2(3.1, 4.3),
    new THREE.Vector2(2.6, 9.8),
    new THREE.Vector2(2.15, 14.5),
    new THREE.Vector2(3.15, 15.2),
    new THREE.Vector2(2.85, 15.6),
    new THREE.Vector2(0, 15.6),
  ];
  const pedLathe = new THREE.Mesh(track(new THREE.LatheGeometry(pedProfile, 36)), monasMarbleMat);
  pedLathe.position.y = 0.6;
  pedLathe.castShadow = true;
  hiGroup.add(pedLathe);

  // Subtle turquoise glowing tier water ring inside lower bowl
  const lowerBowlWater = new THREE.Mesh(
    track(new THREE.RingGeometry(3.8, 8.1, 42)),
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.58 })),
  );
  lowerBowlWater.rotation.x = -Math.PI / 2;
  lowerBowlWater.position.y = 3.0;
  hiGroup.add(lowerBowlWater);

  // Refined twin bronze Selamat Datang figures waving toward Monas (North -Z)
  for (const fx of [-1.05, 1.05]) {
    const fig = new THREE.Group();
    fig.position.set(fx, 16.2, 0);
    // Striding legs
    for (const lx of [-0.2, 0.2]) {
      const leg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.16, 1.35, 6, 10)), bronzeMat);
      leg.position.set(lx, 0.85, lx * -0.5);
      leg.rotation.x = lx * 0.45;
      fig.add(leg);
    }
    const torso = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.38, 1.75, 8, 12)), bronzeMat);
    torso.position.y = 2.45;
    torso.rotation.x = -0.08;
    fig.add(torso);
    const shoulders = new THREE.Mesh(track(new THREE.CylinderGeometry(0.54, 0.36, 0.55, 12)), bronzeMat);
    shoulders.position.y = 3.15;
    fig.add(shoulders);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.36, 14, 12)), bronzeMat);
    head.position.set(0, 3.85, -0.06);
    fig.add(head);
    // Greeting waving raised arm
    const greetArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.12, 1.65, 6, 10)), bronzeMat);
    greetArm.position.set(fx * 0.62, 3.92, -0.45);
    greetArm.rotation.x = -0.62;
    greetArm.rotation.z = -fx * 0.34;
    fig.add(greetArm);
    // Inner holding flower/bouquet arm
    const innerArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.11, 1.15, 6, 10)), bronzeMat);
    innerArm.position.set(-fx * 0.42, 2.85, -0.35);
    innerArm.rotation.x = -0.9;
    innerArm.rotation.z = fx * 0.25;
    fig.add(innerArm);
    hiGroup.add(fig);
  }

  // Ambient fountain LED ring underwater glow
  const hiLedRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(19.2, 0.22, 8, 60)),
    cyanLedMat,
  );
  hiLedRing.rotation.x = Math.PI / 2;
  hiLedRing.position.y = 0.98;
  hiGroup.add(hiLedRing);

  // 16 sculpted parabolic arcing water jet tubes + splash foam rings on the pool!
  const fountainJets: THREE.Mesh[] = [];
  const splashRings: THREE.Mesh[] = [];
  const jetMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const foamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const arcPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 12; s++) {
    const u = s / 12;
    const r = 19.6 - u * 11.4; // arcs gracefully inward toward central tiered basin
    const y = 0.95 + Math.sin(u * Math.PI) * 5.8 + u * 1.4;
    arcPts.push(new THREE.Vector3(r, y, 0));
  }
  const arcGeo = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 20, 0.14, 7, false));
  const splashGeo = track(new THREE.RingGeometry(0.55, 1.35, 18));
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const j = new THREE.Mesh(arcGeo, jetMat);
    j.rotation.y = a;
    hiGroup.add(j);
    fountainJets.push(j);

    const ring = new THREE.Mesh(splashGeo, foamMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(Math.cos(a) * 19.6, 0.97, -Math.sin(a) * 19.6);
    hiGroup.add(ring);
    splashRings.push(ring);
  }
  // Upper bowl curtain jets cascading outward
  const innerArcPts: THREE.Vector3[] = [];
  for (let s = 0; s <= 8; s++) {
    const u = s / 8;
    innerArcPts.push(new THREE.Vector3(4.8 + u * 3.4, 4.9 - u * u * 2.1, 0));
  }
  const innerArcGeo = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(innerArcPts), 14, 0.1, 6, false));
  for (let i = 0; i < 12; i++) {
    const ij = new THREE.Mesh(innerArcGeo, jetMat);
    ij.rotation.y = (i * Math.PI * 2) / 12;
    hiGroup.add(ij);
    fountainJets.push(ij);
  }

  // Build flagship glass skyscraper helper with 4 distinct non-boxy Jakarta silhouettes
  const towerStylesMat = track(new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.42, metalness: 0.3 }));
  const buildSkyscraper = (w: number, h: number, d: number, accentHex = 0xf59e0b, styleIdx?: number): THREE.Group => {
    const tg = new THREE.Group();
    const style = styleIdx !== undefined ? styleIdx % 4 : Math.floor((w * 7 + h * 3 + d * 11) % 4);
    const bandMat = accentHex === 0x38bdf8 ? cyanLedMat : towerCapMat;
    const podH = Math.min(16, h * 0.14);

    // Podium base with crisp concrete cornice collar
    const podium = new THREE.Mesh(track(new THREE.BoxGeometry(w * 1.18, podH, d * 1.18)), towerStylesMat);
    podium.position.y = podH * 0.5;
    podium.receiveShadow = true;
    tg.add(podium);
    const podGlass = new THREE.Mesh(track(new THREE.BoxGeometry(w * 1.2, podH * 0.65, d * 1.2)), towerGlassMat);
    podGlass.position.y = podH * 0.48;
    tg.add(podGlass);

    if (style === 0) {
      // Chamfered octagonal SCBD corporate glass tower
      const rBot = Math.max(w, d) * 0.54;
      const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(rBot * 0.86, rBot, h * 0.82, 8)), towerGlassMat);
      shaft.rotation.y = Math.PI / 8;
      shaft.position.y = podH + h * 0.41;
      shaft.castShadow = true;
      tg.add(shaft);
      const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(rBot * 0.88, rBot * 0.88, 1.8, 8)), bandMat);
      collar.rotation.y = Math.PI / 8;
      collar.position.y = podH + h * 0.82;
      tg.add(collar);
      const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(rBot * 0.56, rBot * 0.78, h * 0.14, 8)), towerStylesMat);
      crown.rotation.y = Math.PI / 8;
      crown.position.y = podH + h * 0.89;
      tg.add(crown);
    } else if (style === 1) {
      // Sleek curved cylindrical/elliptical glass tower w/ slanted fin crown
      const r = Math.min(w, d) * 0.54;
      const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.92, r, h * 0.86, 20)), towerGlassMat);
      shaft.scale.set(1.12, 1.0, 0.88);
      shaft.position.y = podH + h * 0.43;
      shaft.castShadow = true;
      tg.add(shaft);
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r * 0.92, 0.55, 8, 20)), bandMat);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1.12, 0.88, 1.0);
      ring.position.y = podH + h * 0.86;
      tg.add(ring);
      const capFin = new THREE.Mesh(track(new THREE.BoxGeometry(r * 0.25, h * 0.18, r * 1.65)), towerStylesMat);
      capFin.position.y = podH + h * 0.92;
      capFin.rotation.x = -0.18;
      tg.add(capFin);
    } else if (style === 2) {
      // Twin-slab curtain-wall tower joined by glass core
      for (const sx of [-w * 0.24, w * 0.24]) {
        const slab = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.44, h * 0.88, d * 0.88)), towerGlassMat);
        slab.position.set(sx, podH + h * 0.44, 0);
        slab.castShadow = true;
        tg.add(slab);
      }
      const core = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.22, h * 0.94, d * 0.62)), towerStylesMat);
      core.position.y = podH + h * 0.47;
      tg.add(core);
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.92, 1.5, d * 0.9)), bandMat);
      cap.position.y = podH + h * 0.89;
      tg.add(cap);
    } else {
      // Stepped multi-tier setback tower w/ horizontal mechanical louvers & slim spire
      const s1 = new THREE.Mesh(track(new THREE.BoxGeometry(w, h * 0.52, d)), towerGlassMat);
      s1.position.y = podH + h * 0.26;
      s1.castShadow = true;
      tg.add(s1);
      const l1 = new THREE.Mesh(track(new THREE.BoxGeometry(w * 1.04, 1.8, d * 1.04)), towerStylesMat);
      l1.position.y = podH + h * 0.52;
      tg.add(l1);
      const s2 = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.78, h * 0.34, d * 0.78)), towerGlassMat);
      s2.position.y = podH + h * 0.69;
      tg.add(s2);
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.8, 1.4, d * 0.8)), bandMat);
      cap.position.y = podH + h * 0.86;
      tg.add(cap);
      const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.52, h * 0.16, 10)), towerStylesMat);
      spire.position.y = podH + h * 0.94;
      tg.add(spire);
    }
    return tg;
  };

  // Grand iconic REAL Jakarta towers framing Bundaran HI + Sudirman-Thamrin skyline (verified zero overlaps!)
  const whiteStoneMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.48, metalness: 0.14 }));
  const bluePrismGlassMat = track(new THREE.MeshPhysicalMaterial({ color: 0x0f3b5c, roughness: 0.12, metalness: 0.68, clearcoat: 1.0 }));
  const sleekTrimMat = track(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.6 }));

  // 1) Menara BCA (Bundaran HI NW) — signature glowing rectangular LED frame crown
  const bcaGrp = new THREE.Group();
  bcaGrp.position.set(-78, -0.1, -78);
  bcaGrp.rotation.y = Math.PI * 0.25;
  const bcaBase = new THREE.Mesh(track(new THREE.BoxGeometry(34, 18, 28)), whiteStoneMat);
  bcaBase.position.y = 9;
  bcaGrp.add(bcaBase);
  const bcaShaft = new THREE.Mesh(track(new THREE.BoxGeometry(28, 134, 22)), towerGlassMat);
  bcaShaft.position.y = 78;
  bcaShaft.castShadow = true;
  bcaGrp.add(bcaShaft);
  const frameL = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 22, 23.2)), sleekTrimMat);
  frameL.position.set(-13.8, 152, 0);
  bcaGrp.add(frameL);
  const frameR = frameL.clone();
  frameR.position.x = 13.8;
  bcaGrp.add(frameR);
  const frameTop = new THREE.Mesh(track(new THREE.BoxGeometry(29.8, 2.6, 23.4)), cyanLedMat);
  frameTop.position.set(0, 162, 0);
  bcaGrp.add(frameTop);
  hiGroup.add(bcaGrp);

  // 2) Hotel Indonesia Kempinski / Grand Indonesia (Bundaran HI SW) — iconic curved heritage wing
  const hiHotel = new THREE.Group();
  hiHotel.position.set(-134, -0.1, 74);
  hiHotel.rotation.y = -Math.PI * 0.25;
  const hiPodium = new THREE.Mesh(track(new THREE.BoxGeometry(40, 16, 22)), whiteStoneMat);
  hiPodium.position.y = 8;
  hiHotel.add(hiPodium);
  const hiMainWing = new THREE.Mesh(track(new THREE.CylinderGeometry(28, 28, 46, 24, 1, false, -0.58, 1.16)), whiteStoneMat);
  hiMainWing.scale.set(1.0, 1.0, 0.45);
  hiMainWing.position.set(0, 35, -4);
  hiMainWing.castShadow = true;
  hiHotel.add(hiMainWing);
  const hiWingGlass = new THREE.Mesh(track(new THREE.BoxGeometry(28, 36, 14)), towerGlassMat);
  hiWingGlass.position.set(0, 33, 5);
  hiHotel.add(hiWingGlass);
  hiGroup.add(hiHotel);

  // 3) Pullman / Wisma Nusantara (NE) & The Plaza / Plaza Indonesia (SE) — zero road/rail/tower overlap!
  const hiOthers: Array<[number, number, number, number, number, number, number]> = [
    [116, -78, 30, 128, 26, 0xf59e0b, 1],
    [64, 134, 28, 138, 26, 0x38bdf8, 0],
  ];
  for (const [tx, tz, tw, th, td, acc, sty] of hiOthers) {
    const t = buildSkyscraper(tw, th, td, acc, sty);
    t.position.set(tx, -0.1, tz);
    t.rotation.y = Math.atan2(tx, tz) + Math.PI / 4;
    hiGroup.add(t);
  }
  scene.add(hiGroup);

  // 7B. ICONIC REAL JAKARTA LANDMARKS (Mathematically verified open plots — ZERO overlaps!)
  // Wisma 46 ("Fountain Pen" / Pinisi Sail Spire) west of Sudirman
  const w46 = new THREE.Group();
  w46.position.set(-158, -0.1, 114);
  w46.rotation.y = 0.25;
  const w46Pod = new THREE.Mesh(track(new THREE.BoxGeometry(30, 22, 26)), whiteStoneMat);
  w46Pod.position.y = 11;
  w46.add(w46Pod);
  const w46Shaft = new THREE.Mesh(track(new THREE.BoxGeometry(22, 132, 20)), towerGlassMat);
  w46Shaft.position.y = 84;
  w46Shaft.castShadow = true;
  w46.add(w46Shaft);
  const nibShape = new THREE.Shape();
  nibShape.moveTo(-11, 0);
  nibShape.lineTo(11, 0);
  nibShape.quadraticCurveTo(10, 42, 1.5, 78);
  nibShape.lineTo(0, 84);
  nibShape.lineTo(-1.5, 78);
  nibShape.quadraticCurveTo(-10, 42, -11, 0);
  const nibGeo = track(new THREE.ExtrudeGeometry(nibShape, { depth: 6, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 2 }));
  nibGeo.translate(0, 0, -3);
  const nib = new THREE.Mesh(nibGeo, whiteStoneMat);
  nib.position.y = 148;
  w46.add(nib);
  const w46Spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.25, 0.85, 28, 10)), sleekTrimMat);
  w46Spire.position.y = 238;
  w46.add(w46Spire);
  scene.add(w46);

  // Autograph Tower (Thamrin Nine) — supertall slender faceted glass skyscraper w/ cantilevered observatory
  const autoGrp = new THREE.Group();
  autoGrp.position.set(-192, -0.1, 66);
  const autoBase = new THREE.Mesh(track(new THREE.BoxGeometry(30, 26, 28)), bluePrismGlassMat);
  autoBase.position.y = 13;
  autoGrp.add(autoBase);
  const autoLower = new THREE.Mesh(track(new THREE.BoxGeometry(24, 155, 24)), bluePrismGlassMat);
  autoLower.position.y = 100;
  autoLower.castShadow = true;
  autoGrp.add(autoLower);
  const autoUpper = new THREE.Mesh(track(new THREE.BoxGeometry(20, 62, 20)), towerGlassMat);
  autoUpper.position.set(2.5, 205, 0);
  autoGrp.add(autoUpper);
  const autoDeck = new THREE.Mesh(track(new THREE.BoxGeometry(25, 5, 25)), sleekTrimMat);
  autoDeck.position.set(2.5, 236, 0);
  autoGrp.add(autoDeck);
  const autoSpire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.65, 36, 10)), cyanLedMat);
  autoSpire.position.set(2.5, 254, 0);
  autoGrp.add(autoSpire);
  scene.add(autoGrp);

  // Gama Tower (Kuningan / Rasuna Said) — monolithic chamfered blue glass prism
  const gamaGrp = new THREE.Group();
  gamaGrp.position.set(118, -0.1, 162);
  const gamaGeo = track(new THREE.CylinderGeometry(14, 18.5, 198, 8));
  gamaGeo.rotateY(Math.PI / 8);
  const gamaBody = new THREE.Mesh(gamaGeo, bluePrismGlassMat);
  gamaBody.position.y = 99;
  gamaBody.castShadow = true;
  gamaGrp.add(gamaBody);
  const gamaCrown = new THREE.Mesh(track(new THREE.CylinderGeometry(13.6, 14.2, 12, 8)), towerCapMat);
  gamaCrown.rotation.y = Math.PI / 8;
  gamaCrown.position.y = 202;
  gamaGrp.add(gamaCrown);
  scene.add(gamaGrp);

  // Masjid Istiqlal (NE of Monas, clean of rail & roads!) — massive white hemisphere dome + tall steel minaret
  const istGrp = new THREE.Group();
  istGrp.position.set(44, 0, -451);
  const istBase = new THREE.Mesh(track(new THREE.BoxGeometry(58, 18, 50)), whiteStoneMat);
  istBase.position.y = 9;
  istBase.castShadow = true;
  istGrp.add(istBase);
  const istDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(19.5, 20.5, 8, 28)), whiteStoneMat);
  istDrum.position.set(-4, 21, 0);
  istGrp.add(istDrum);
  const istDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(19, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.28, metalness: 0.32 })),
  );
  istDome.position.set(-4, 24.5, 0);
  istDome.castShadow = true;
  istGrp.add(istDome);
  const istFinial = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.45, 7, 10)), sleekTrimMat);
  istFinial.position.set(-4, 46.5, 0);
  istGrp.add(istFinial);
  const istMinaret = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.85, 62, 16)), sleekTrimMat);
  istMinaret.position.set(22, 31, -16);
  istGrp.add(istMinaret);
  const istMinCap = new THREE.Mesh(track(new THREE.ConeGeometry(1.9, 6, 16)), sleekTrimMat);
  istMinCap.position.set(22, 65, -16);
  istGrp.add(istMinCap);
  scene.add(istGrp);

  // Stadion Utama Gelora Bung Karno (GBK, Senayan) — giant circular bowl + sweeping temu gelang ring canopy roof
  const gbkGrp = new THREE.Group();
  gbkGrp.position.set(-176, 0, 232);
  const gbkPitch = new THREE.Mesh(
    track(new THREE.CylinderGeometry(24, 24, 0.8, 36)),
    track(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.9 })),
  );
  gbkPitch.position.y = 0.2;
  gbkGrp.add(gbkPitch);
  const gbkBowlOuter = new THREE.Mesh(
    track(new THREE.CylinderGeometry(35, 31, 14, 40, 1, true)),
    whiteStoneMat,
  );
  gbkBowlOuter.position.y = 7;
  gbkBowlOuter.castShadow = true;
  gbkGrp.add(gbkBowlOuter);
  const gbkBowlInner = new THREE.Mesh(
    track(new THREE.CylinderGeometry(28, 23, 12, 36, 1, true)),
    track(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.85, side: THREE.BackSide })),
  );
  gbkBowlInner.position.y = 6;
  gbkGrp.add(gbkBowlInner);
  const gbkRoof = new THREE.Mesh(
    track(new THREE.TorusGeometry(30.5, 6.2, 12, 48)),
    track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36, metalness: 0.38 })),
  );
  gbkRoof.rotation.x = Math.PI / 2;
  gbkRoof.scale.set(1.0, 1.0, 0.36);
  gbkRoof.position.y = 14.8;
  gbkRoof.castShadow = true;
  gbkGrp.add(gbkRoof);
  const gbkRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(35.8, 0.55, 8, 48)),
    track(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 })),
  );
  gbkRim.rotation.x = Math.PI / 2;
  gbkRim.position.y = 13.6;
  gbkGrp.add(gbkRim);
  scene.add(gbkGrp);

  // 7. ICONIC LANDMARK #2: MONAS & MEDAN MERDEKA (Jakarta Pusat)
  const monasGrp = new THREE.Group();
  monasGrp.position.set(MONAS_PLAZA.x, 0, MONAS_PLAZA.z);

  const monasPark = new THREE.Mesh(
    track(new THREE.BoxGeometry(MONAS_PLAZA.halfW * 2.15, 0.3, MONAS_PLAZA.halfD * 2.3)),
    grassMat,
  );
  monasPark.position.y = 0.0;
  monasPark.receiveShadow = true;
  monasGrp.add(monasPark);

  // Crossed granite promenade paths
  const mPathX = new THREE.Mesh(track(new THREE.BoxGeometry(MONAS_PLAZA.halfW * 2.12, 0.34, 12)), plazaWarmMat);
  mPathX.position.y = 0.02;
  monasGrp.add(mPathX);
  const mPathZ = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.34, MONAS_PLAZA.halfD * 2.26)), plazaWarmMat);
  mPathZ.position.y = 0.02;
  monasGrp.add(mPathZ);
  const mCenterPad = new THREE.Mesh(track(new THREE.CylinderGeometry(24, 25, 0.45, 32)), plazaWarmMat);
  mCenterPad.position.y = 0.16;
  monasGrp.add(mCenterPad);

  // Sculpted Monas Monument Cup + Tapered Obelisk + Observation Deck + Lathe Gold Flame
  const mCupPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(17, 0),
    new THREE.Vector2(14, 5),
    new THREE.Vector2(19.5, 11.5),
    new THREE.Vector2(19.5, 13.5),
    new THREE.Vector2(7.2, 13.5),
  ];
  const mCup = new THREE.Mesh(track(new THREE.LatheGeometry(mCupPts, 4)), monasMarbleMat);
  mCup.rotation.y = Math.PI / 4;
  mCup.position.y = 0.3;
  mCup.castShadow = true;
  monasGrp.add(mCup);

  const mObelisk = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 6.2, 82, 4)), monasMarbleMat);
  mObelisk.rotation.y = Math.PI / 4;
  mObelisk.position.y = 54.5;
  mObelisk.castShadow = true;
  monasGrp.add(mObelisk);

  const mDeck = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 4.2, 10.8)), monasMarbleMat);
  mDeck.position.y = 95.5;
  monasGrp.add(mDeck);

  // Sculpted curved golden flame using LatheGeometry
  const flamePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.8, 1.5),
    new THREE.Vector2(4.2, 5.5),
    new THREE.Vector2(3.6, 9.8),
    new THREE.Vector2(1.8, 13.5),
    new THREE.Vector2(0.4, 16.5),
    new THREE.Vector2(0, 17.5),
  ];
  const mFlame = new THREE.Mesh(track(new THREE.LatheGeometry(flamePts, 20)), monasGoldMat);
  mFlame.position.y = 97.6;
  monasGrp.add(mFlame);

  // Monas perimeter trees
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const tx = Math.cos(a) * 58;
    const tz = Math.sin(a) * 40;
    const t = i % 2 === 0 ? buildShadeTree(1.1) : buildPalm(1.1);
    t.position.set(tx, 0.1, tz);
    monasGrp.add(t);
  }
  scene.add(monasGrp);

  // 8. ICONIC LANDMARK #3: SIMPANG SUSUN SEMANGGI (Sweeping Elevated Curved Flyover Ring!)
  const semGrp = new THREE.Group();
  semGrp.position.set(SEMANGGI_CENTER.x, 0, SEMANGGI_CENTER.z);

  const flyDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd1d7df,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  // Iconic glowing circular curved ring flyover overhead (radius 58m, y = 7.4m)
  const ringTube = new THREE.Mesh(
    track(new THREE.TorusGeometry(SEMANGGI_CENTER.loopRadius, 3.2, 12, 84)),
    flyDeckMat,
  );
  ringTube.scale.set(1, 1, 0.36); // flatten into wide sweeping bridge deck
  ringTube.rotation.x = Math.PI / 2;
  ringTube.position.y = SEMANGGI_CENTER.deckHeight;
  ringTube.castShadow = true;
  ringTube.receiveShadow = true;
  semGrp.add(ringTube);

  // Signature Semanggi night LED ribbon illuminating underside of curved ring
  const ringLed = new THREE.Mesh(
    track(new THREE.TorusGeometry(SEMANGGI_CENTER.loopRadius + 2.8, 0.25, 8, 84)),
    cyanLedMat,
  );
  ringLed.rotation.x = Math.PI / 2;
  ringLed.position.y = SEMANGGI_CENTER.deckHeight - 0.85;
  semGrp.add(ringLed);

  // 8 Sculptural concrete piers strictly placed in open quadrants clear of all street lanes
  for (let i = 0; i < 8; i++) {
    const baseA = ((i + 0.5) * Math.PI * 2) / 8;
    let chosenA: number | null = null;
    for (const delta of [0, 0.14, -0.14, 0.26, -0.26]) {
      const a = baseA + delta;
      const wx = SEMANGGI_CENTER.x + Math.cos(a) * SEMANGGI_CENTER.loopRadius;
      const wz = SEMANGGI_CENTER.z + Math.sin(a) * SEMANGGI_CENTER.loopRadius;
      if (!isPointNearAnyRoad(wx, wz, 4.5)) {
        chosenA = a;
        break;
      }
    }
    if (chosenA === null) continue;
    const px = Math.cos(chosenA) * SEMANGGI_CENTER.loopRadius;
    const pz = Math.sin(chosenA) * SEMANGGI_CENTER.loopRadius;
    const pier = new THREE.Mesh(track(new THREE.CylinderGeometry(1.15, 1.55, SEMANGGI_CENTER.deckHeight, 12)), concreteMat);
    pier.position.set(px, SEMANGGI_CENTER.deckHeight * 0.5, pz);
    pier.castShadow = true;
    semGrp.add(pier);
  }
  scene.add(semGrp);

  // Iconic curved JPO Phinisi-inspired Pedestrian Skybridges spanning Sudirman, Thamrin & Gatot Subroto
  const jpoRailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbfe6ff,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.48,
    }),
  );
  const buildJpoBridge = (x: number, z: number, span: number, rotY = 0) => {
    const jg = new THREE.Group();
    jg.position.set(x, 0, z);
    jg.rotation.y = rotY;
    const deckY = 6.35;
    const halfSpan = span * 0.5;
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.6, deckY, 12)), steelMat);
      col.position.set(sx * halfSpan, deckY * 0.5, 0);
      jg.add(col);
      // Elevator/staircase tower housing beside each pier
      const tower = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, deckY + 2.6, 3.2)), monasMarbleMat);
      tower.position.set(sx * (halfSpan + 2.1), (deckY + 2.6) * 0.5, 0);
      jg.add(tower);
    }
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(span + 2.0, 0.58, 3.8)), monasMarbleMat);
    deck.position.y = deckY;
    jg.add(deck);
    // Clean translucent glass balustrades running along both sides of the bridge
    for (const rz of [-1.75, 1.75]) {
      const rail = new THREE.Mesh(track(new THREE.BoxGeometry(span, 1.15, 0.1)), jpoRailMat);
      rail.position.set(0, deckY + 0.85, rz);
      jg.add(rail);
    }
    // Sleek sweeping Phinisi wave canopy ribbon running cleanly over the deck
    const canopyPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 16; s++) {
      const u = s / 16;
      const px = (u - 0.5) * (span + 0.6);
      const waveY = deckY + 2.6 + Math.sin(u * Math.PI) * 1.15;
      canopyPts.push(new THREE.Vector3(px, waveY, 0));
    }
    const canopyCurve = new THREE.CatmullRomCurve3(canopyPts);
    for (const rz of [-1.55, 1.55]) {
      const railTube = new THREE.Mesh(track(new THREE.TubeGeometry(canopyCurve, 24, 0.13, 8, false)), cyanLedMat);
      railTube.position.z = rz;
      jg.add(railTube);
    }
    // Low-profile horizontal roof slats connecting both sweeping rails
    for (let s = 1; s < 15; s += 2) {
      const pt = canopyCurve.getPoint(s / 16);
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.12, 3.35)), monasMarbleMat);
      bar.position.set(pt.x, pt.y, 0);
      jg.add(bar);
    }
    scene.add(jg);
  };
  // Align each JPO perpendicular to the actual road angle
  const jpoAlong = (fromId: string, toId: string, t: number, span: number) => {
    const a = NODE_MAP[fromId];
    const b = NODE_MAP[toId];
    if (!a || !b) return;
    const mx = a.x + (b.x - a.x) * t;
    const mz = a.z + (b.z - a.z) * t;
    const roadAng = Math.atan2(b.x - a.x, b.z - a.z);
    buildJpoBridge(mx, mz, span, roadAng);
  };
  jpoAlong('hi_n', 'monas_s', 0.55, 29);     // JPO Jl. MH Thamrin
  jpoAlong('hi_s', 'semanggi', 0.5, 29);     // JPO Phinisi Jl. Jend. Sudirman
  jpoAlong('semanggi', 'pancoran', 0.55, 27); // JPO Jl. Gatot Subroto

  // Decorative Kali Ciliwung & Banjir Kanal Barat rivers matching authentic Jakarta map
  for (const path of JAKARTA_RIVER_PATHS) {
    const pts = path.map(([rx, rz]) => new THREE.Vector3(rx, -0.3, rz));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 64, 5.2, 6, false));
    tubeGeo.scale(1, 0.08, 1);
    const river = new THREE.Mesh(tubeGeo, waterMat);
    river.position.y = -0.05;
    scene.add(river);
  }

  // 9. ICONIC LANDMARK #4: KOTA TUA FATAHILLAH (Jakarta Barat — authentic NNW of Monas)
  const ktGrp = new THREE.Group();
  ktGrp.position.set(-195, 0, -435);
  const ktPlaza = new THREE.Mesh(track(new THREE.BoxGeometry(84, 0.2, 58)), plazaWarmMat);
  ktPlaza.position.set(-36, 0.02, -46);
  ktPlaza.receiveShadow = true;
  ktGrp.add(ktPlaza);

  const buildColonialBuilding = (w: number, h: number, d: number, hasTower = false) => {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), colonialMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    bg.add(body);
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(w, d) * 0.68, 4.8, 4)), terracottaMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = h + 2.4;
    bg.add(roof);
    if (hasTower) {
      const tw = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 9, 5.5)), monasMarbleMat);
      tw.position.y = h + 6.5;
      bg.add(tw);
      const sp = new THREE.Mesh(track(new THREE.ConeGeometry(3.8, 7, 8)), terracottaMat);
      sp.position.y = h + 14.5;
      bg.add(sp);
    }
    return bg;
  };
  const fatahillah = buildColonialBuilding(42, 13, 18, true);
  fatahillah.position.set(-40, 0, -64);
  ktGrp.add(fatahillah);
  const b1 = buildColonialBuilding(28, 10, 14);
  b1.position.set(-78, 0, -38);
  b1.rotation.y = Math.PI / 2;
  ktGrp.add(b1);
  const b2 = buildColonialBuilding(26, 11, 14);
  b2.position.set(-4, 0, -44);
  b2.rotation.y = -Math.PI / 2;
  ktGrp.add(b2);
  scene.add(ktGrp);

  // 9B. ICONIC LANDMARK: PATUNG PANCORAN / TUGU DIRGANTARA (SE corner of Pancoran intersection)
  const pancoranGrp = new THREE.Group();
  pancoranGrp.position.set(148, 0, 248);
  const panBase = new THREE.Mesh(track(new THREE.CylinderGeometry(16, 17.5, 0.8, 32)), plazaCoolMat);
  panBase.position.y = 0.35;
  pancoranGrp.add(panBase);
  const panRing = new THREE.Mesh(track(new THREE.TorusGeometry(13.5, 0.2, 8, 48)), beaconMat);
  panRing.rotation.x = Math.PI / 2;
  panRing.position.y = 0.82;
  pancoranGrp.add(panRing);
  // Sweeping iconic 3-legged arched concrete pedestal cradling the aerospace figure
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + 0.3;
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 9.8, 0.6, Math.sin(ang) * 9.8),
      new THREE.Vector3(Math.cos(ang) * 6.8, 9.2, Math.sin(ang) * 6.8),
      new THREE.Vector3(Math.cos(ang) * 2.2, 17.5, Math.sin(ang) * 2.2),
      new THREE.Vector3(0, 22.8, 0),
    ]);
    const leg = new THREE.Mesh(track(new THREE.TubeGeometry(legCurve, 22, 1.05, 8, false)), monasMarbleMat);
    leg.castShadow = true;
    pancoranGrp.add(leg);
  }
  const panCollar = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 1.9, 1.4, 20)), monasMarbleMat);
  panCollar.position.y = 22.8;
  pancoranGrp.add(panCollar);

  // Dynamic sculpted bronze aerospace figure leaning skyward pointing East toward Halim
  const dirgantara = new THREE.Group();
  dirgantara.position.set(0, 23.8, 0);
  dirgantara.rotation.y = Math.PI * 0.42;
  dirgantara.rotation.z = -0.58;
  const dBody = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.95, 5.4, 10, 14)), bronzeMat);
  dBody.position.set(0, 3.6, 0);
  dirgantara.add(dBody);
  // Swept aerodynamic bronze cape / trail arc behind figure
  const capeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 5.2, 0),
    new THREE.Vector3(-2.6, 3.4, 0),
    new THREE.Vector3(-5.8, 1.1, 0),
  ]);
  const cape = new THREE.Mesh(track(new THREE.TubeGeometry(capeCurve, 14, 0.45, 8, false)), bronzeMat);
  dirgantara.add(cape);
  const dHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.88, 16, 12)), bronzeMat);
  dHead.position.set(0.35, 7.25, 0);
  dirgantara.add(dHead);
  // Outstretched right arm pointing ahead toward Halim airport
  const dArm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.32, 4.4, 8, 10)), bronzeMat);
  dArm.position.set(2.45, 7.45, 0.35);
  dArm.rotation.z = -1.18;
  dirgantara.add(dArm);
  // Swept-back trailing legs
  for (const lz of [-0.45, 0.45]) {
    const dLeg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.38, 3.6, 8, 10)), bronzeMat);
    dLeg.position.set(-1.1, 0.85, lz);
    dLeg.rotation.z = 0.48;
    dirgantara.add(dLeg);
  }
  pancoranGrp.add(dirgantara);
  scene.add(pancoranGrp);

  // 10. ICONIC LANDMARK #5: GOOGLE-MAPS-INSPIRED ANCOL (Dufan Bianglala, Sea World, Resort, Marina Yacht & Pantai!)
  const sandMat = track(new THREE.MeshStandardMaterial({ color: 0xe3cfab, roughness: 0.94, metalness: 0.0 }));
  const tealLagoonMat = track(new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.14, metalness: 0.12, clearcoat: 0.9, transparent: true, opacity: 0.88 }));
  const seaWorldBlueMat = track(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32, metalness: 0.35 }));
  const dufanWhiteMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 }));
  const gondolaColors = [0xef4444, 0xf59e0b, 0x22c55e, 0x06b6d4, 0x8b5cf6, 0xec4899];

  const ancolGrp = new THREE.Group();
  ancolGrp.position.set(15, 0, -562);

  // Wide sweeping golden-white Ancol beach & coastal promenade reaching into Teluk Jakarta
  const ancolSand = new THREE.Mesh(track(new THREE.BoxGeometry(290, 0.42, 46)), sandMat);
  ancolSand.position.set(0, -0.04, -22);
  ancolSand.receiveShadow = true;
  ancolGrp.add(ancolSand);
  const ancolPromenade = new THREE.Mesh(track(new THREE.BoxGeometry(296, 0.52, 16)), plazaWarmMat);
  ancolPromenade.position.set(0, 0.16, 4);
  ancolGrp.add(ancolPromenade);

  // --- (A) DUFAN (DUNIA FANTASI): Animated Giant Bianglala Ferris Wheel, Thrill Towers & Arch Gate ---
  const dufanGrp = new THREE.Group();
  dufanGrp.position.set(-88, 0, -34);
  const dufanPad = new THREE.Mesh(track(new THREE.CylinderGeometry(28, 30, 0.4, 32)), plazaWarmMat);
  dufanPad.position.y = 0.12;
  dufanGrp.add(dufanPad);
  // Giant Ferris Wheel A-frame legs
  for (const lz of [-4.2, 4.2]) {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.65, 31, 10)), dufanWhiteMat);
      leg.position.set(sx * 7.8, 13.5, lz);
      leg.rotation.z = sx * 0.48;
      dufanGrp.add(leg);
    }
  }
  const ferrisRotor = new THREE.Group();
  ferrisRotor.position.set(0, 26, 0);
  for (const rz of [-2.0, 2.0]) {
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(20, 0.48, 10, 40)), dufanWhiteMat);
    rim.position.z = rz;
    ferrisRotor.add(rim);
  }
  const innerLedRim = new THREE.Mesh(track(new THREE.TorusGeometry(19.2, 0.22, 8, 40)), cyanLedMat);
  ferrisRotor.add(innerLedRim);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI * 2) / 16;
    const spoke = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 40, 6)), steelMat);
    spoke.rotation.z = a;
    ferrisRotor.add(spoke);
    const gondola = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.45, 12, 10)),
      track(new THREE.MeshStandardMaterial({ color: gondolaColors[i % gondolaColors.length], roughness: 0.32, metalness: 0.22 })),
    );
    gondola.scale.set(1.1, 0.9, 1.5);
    gondola.position.set(Math.cos(a) * 20, Math.sin(a) * 20, 0);
    ferrisRotor.add(gondola);
  }
  dufanGrp.add(ferrisRotor);
  // Twin vertical Hysteria drop towers beside Bianglala
  for (const tx of [24, 30]) {
    const dt = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 34, 2.1)), track(new THREE.MeshStandardMaterial({ color: tx === 24 ? 0xef4444 : 0xf59e0b, roughness: 0.38, metalness: 0.45 })));
    dt.position.set(tx, 17, 6);
    dufanGrp.add(dt);
  }
  const dufanSignTex = track(createHighwaySignTexture('DUFAN ANCOL', 'DUNIA FANTASI JAKARTA', '#9d174d', maxAniso));
  const dufanGate = new THREE.Mesh(track(new THREE.BoxGeometry(16, 3.6, 0.6)), track(new THREE.MeshBasicMaterial({ map: dufanSignTex })));
  dufanGate.position.set(0, 7.2, 22);
  dufanGrp.add(dufanGate);
  ancolGrp.add(dufanGrp);

  // --- (B) SEA WORLD ANCOL & SAMUDRA (Iconic Curved Blue Wave Dome Roof) ---
  const swGrp = new THREE.Group();
  swGrp.position.set(4, 0, -24);
  const swBase = new THREE.Mesh(track(new THREE.BoxGeometry(48, 8.2, 28)), dufanWhiteMat);
  swBase.position.y = 4.1;
  swBase.castShadow = true;
  swGrp.add(swBase);
  const swDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(24, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.46)),
    seaWorldBlueMat,
  );
  swDome.scale.set(1.08, 0.38, 0.72);
  swDome.position.y = 7.4;
  swGrp.add(swDome);
  // Crisp cyan architectural skylight ribs across the dome
  for (const rx of [-12, 0, 12]) {
    const rib = new THREE.Mesh(track(new THREE.TorusGeometry(13.5, 0.32, 8, 28, Math.PI)), dufanWhiteMat);
    rib.position.set(rx, 8.0, 0);
    rib.rotation.y = Math.PI / 2;
    rib.scale.set(1.22, 0.68, 1);
    swGrp.add(rib);
  }
  const swSignTex = track(createHighwaySignTexture('SEA WORLD ANCOL', 'OCEAN DREAM SAMUDRA', '#0369a1', maxAniso));
  const swSign = new THREE.Mesh(track(new THREE.BoxGeometry(18, 3.2, 0.5)), track(new THREE.MeshBasicMaterial({ map: swSignTex })));
  swSign.position.set(0, 7.0, 14.3);
  swGrp.add(swSign);
  ancolGrp.add(swGrp);

  // --- (C) BEACHFRONT RESORT HOTEL (Discovery / Mercure Ancol) + Turquoise Lagoon Pool & Umbrellas ---
  const resortGrp = new THREE.Group();
  resortGrp.position.set(92, 0, -24);
  const hotelBase = new THREE.Mesh(track(new THREE.BoxGeometry(46, 20, 16)), dufanWhiteMat);
  hotelBase.position.y = 10;
  hotelBase.castShadow = true;
  resortGrp.add(hotelBase);
  const hotelGlass = new THREE.Mesh(track(new THREE.BoxGeometry(44, 15.5, 16.4)), towerGlassMat);
  hotelGlass.position.y = 10.6;
  resortGrp.add(hotelGlass);
  // Terraced stepped resort upper wing
  const hotelWing = new THREE.Mesh(track(new THREE.BoxGeometry(30, 8, 14)), dufanWhiteMat);
  hotelWing.position.set(-4, 24, 0);
  resortGrp.add(hotelWing);
  const hotelRoof = new THREE.Mesh(track(new THREE.BoxGeometry(31, 0.9, 14.8)), cyanLedMat);
  hotelRoof.position.set(-4, 28.2, 0);
  resortGrp.add(hotelRoof);
  // Sparkling turquoise resort lagoon swimming pool facing the sea
  const pool = new THREE.Mesh(track(new THREE.BoxGeometry(32, 0.25, 11)), tealLagoonMat);
  pool.position.set(0, 0.25, -16);
  resortGrp.add(pool);
  // Colorful resort beach umbrellas along white sand
  for (let ux = -22; ux <= 22; ux += 11) {
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 6)), steelMat);
    pole.position.set(ux, 1.4, -26);
    resortGrp.add(pole);
    const umb = new THREE.Mesh(track(new THREE.ConeGeometry(2.6, 1.1, 10)), track(new THREE.MeshStandardMaterial({ color: ux % 22 === 0 ? 0xf59e0b : 0x06b6d4, roughness: 0.72 })));
    umb.position.set(ux, 2.8, -26);
    resortGrp.add(umb);
  }
  ancolGrp.add(resortGrp);

  // --- (D) ANCOL MARINA PIER & BOBBING WHITE YACHTS / SAILBOATS ---
  const pier = new THREE.Mesh(track(new THREE.BoxGeometry(12, 0.65, 92)), plazaWarmMat);
  pier.position.set(4, 0.28, -82);
  ancolGrp.add(pier);
  const yachts: THREE.Group[] = [];
  const yachtPositions: Array<[number, number, number]> = [
    [-18, -92, 0.25],
    [22, -80, -0.3],
    [32, -108, 0.12],
  ];
  for (const [yx, yz, yr] of yachtPositions) {
    const yg = new THREE.Group();
    yg.position.set(yx, -0.1, yz);
    yg.rotation.y = yr;
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 1.7, 13.5)), dufanWhiteMat);
    hull.position.y = 0.4;
    yg.add(hull);
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 1.5, 5.8)), towerGlassMat);
    cabin.position.set(0, 1.7, 0.4);
    yg.add(cabin);
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, 12.5, 6)), steelMat);
    mast.position.set(0, 7.2, -1.6);
    yg.add(mast);
    const sail = new THREE.Mesh(track(new THREE.ConeGeometry(2.6, 9.8, 3)), dufanWhiteMat);
    sail.scale.set(0.18, 1, 1.1);
    sail.position.set(0, 6.8, 0.4);
    yg.add(sail);
    ancolGrp.add(yg);
    yachts.push(yg);
  }
  // Swaying realistic coastal coconut palms lining Ancol beach boulevard
  for (let px = -132; px <= 132; px += 22) {
    const p = buildPalm(1.08 + (Math.abs(px) % 3) * 0.08);
    p.position.set(px, 0.28, -2);
    ancolGrp.add(p);
  }
  scene.add(ancolGrp);

  // --- (E) PIK 2 (PANTAI INDAH KAPUK 2): Reclaimed Island, Aloha White Sand, Towers & Cable-Stayed Bridge! ---
  const pik2Shape = new THREE.Shape();
  PIK2_ISLAND_POLY.forEach(([ix, iz], idx) => {
    if (idx === 0) pik2Shape.moveTo(ix, -iz);
    else pik2Shape.lineTo(ix, -iz);
  });
  pik2Shape.closePath();
  const pik2IslandGeo = track(new THREE.ExtrudeGeometry(pik2Shape, { depth: 1.4, bevelEnabled: false }));
  pik2IslandGeo.rotateX(-Math.PI / 2);
  const pik2Island = new THREE.Mesh(pik2IslandGeo, sandMat);
  pik2Island.position.y = -1.1;
  pik2Island.receiveShadow = true;
  scene.add(pik2Island);

  const pik2Grp = new THREE.Group();
  pik2Grp.position.set(-515, 0, -618);
  // Crystal turquoise Aloha Pasir Putih shallow lagoon strip along north coast
  const alohaLagoon = new THREE.Mesh(track(new THREE.BoxGeometry(156, 0.22, 24)), tealLagoonMat);
  alohaLagoon.position.set(-10, -0.1, -34);
  pik2Grp.add(alohaLagoon);
  // Aloha Pasir Putih beach archway & thatched wooden cabanas
  const alohaSignTex = track(createHighwaySignTexture('ALOHA PIK 2', 'PANTAI PASIR PUTIH', '#0f766e', maxAniso));
  const alohaSign = new THREE.Mesh(track(new THREE.BoxGeometry(16, 3.2, 0.5)), track(new THREE.MeshBasicMaterial({ map: alohaSignTex })));
  alohaSign.position.set(14, 6.2, -16);
  pik2Grp.add(alohaSign);
  for (const cx of [-42, -18, 38, 60]) {
    const cabana = new THREE.Mesh(track(new THREE.ConeGeometry(4.4, 2.8, 6)), track(new THREE.MeshStandardMaterial({ color: 0xb48a5a, roughness: 0.9 })));
    cabana.position.set(cx, 3.8, -22);
    pik2Grp.add(cabana);
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.2, 2.4, 6)), monasMarbleMat);
    base.position.set(cx, 1.2, -22);
    pik2Grp.add(base);
  }
  // Sleek Tokyo Riverside / Golf Island sculpted waterfront residential towers
  const pikTowers: Array<[number, number, number, number, number, number]> = [
    [-72, -18, 18, 56, 16, 0],
    [-46, -26, 20, 68, 16, 1],
    [68, -22, 18, 62, 16, 3],
    [92, -10, 16, 48, 16, 0],
  ];
  for (const [tx, tz, tw, th, td, sty] of pikTowers) {
    const twMesh = buildSkyscraper(tw, th, td, 0x38bdf8, sty);
    twMesh.position.set(tx, -0.1, tz);
    pik2Grp.add(twMesh);
  }
  for (let px = -85; px <= 85; px += 24) {
    const palm = buildPalm(1.1);
    palm.position.set(px, 0.35, -14);
    pik2Grp.add(palm);
  }
  scene.add(pik2Grp);

  // Iconic White Cable-Stayed Twin-Pylon Jembatan PIK 2 spanning Pluit -> PIK 2 across Teluk Jakarta
  const pA = NODE_MAP['pluit'];
  const pB = NODE_MAP['pik2'];
  if (pA && pB) {
    const mx = (pA.x + pB.x) * 0.5;
    const mz = (pA.z + pB.z) * 0.5;
    const ang = Math.atan2(pB.x - pA.x, pB.z - pA.z);
    const brGrp = new THREE.Group();
    brGrp.position.set(mx, 0, mz);
    brGrp.rotation.y = ang;
    for (const sx of [-11.5, 11.5]) {
      const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 34, 2.2)), dufanWhiteMat);
      pylon.position.set(sx, 17, 0);
      pylon.castShadow = true;
      brGrp.add(pylon);
      // Fan stay cables sweeping down cleanly along deck
      for (const cz of [-28, -18, 18, 28]) {
        const cCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, 31, 0),
          new THREE.Vector3(sx, 0.6, cz),
        ]);
        brGrp.add(new THREE.Mesh(track(new THREE.TubeGeometry(cCurve, 6, 0.14, 5, false)), cyanLedMat));
      }
    }
    const crossBeam = new THREE.Mesh(track(new THREE.BoxGeometry(24.5, 1.6, 2.0)), dufanWhiteMat);
    crossBeam.position.y = 26;
    brGrp.add(crossBeam);
    scene.add(brGrp);
  }

  // Tanjung Priok Container Port (Gantry Cranes & Colorful Stacked Containers)
  const priokGrp = new THREE.Group();
  priokGrp.position.set(345, 0, -575);
  const quay = new THREE.Mesh(track(new THREE.BoxGeometry(180, 1.4, 88)), concreteMat);
  quay.position.set(0, 0.1, -30);
  priokGrp.add(quay);

  const containerColors = ['#b91c1c', '#0369a1', '#047857', '#d97706', '#334155'];
  const containerMats = containerColors.map((hex) =>
    track(new THREE.MeshStandardMaterial({ map: createContainerTexture(hex, maxAniso), roughness: 0.65, metalness: 0.35 })),
  );
  const contGeo = track(new THREE.BoxGeometry(12, 3.2, 3.2));
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const stack = 1 + ((row + col) % 3);
      for (let s = 0; s < stack; s++) {
        const cm = new THREE.Mesh(contGeo, containerMats[(row * 3 + col + s) % containerMats.length]);
        cm.position.set(-60 + col * 14.5, 2.2 + s * 3.25, -18 - row * 5.2);
        cm.castShadow = true;
        priokGrp.add(cm);
      }
    }
  }
  const craneRedMat = track(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.42, metalness: 0.55 }));
  for (const cx of [-45, 28, 72]) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0.8, -58);
    for (const lx of [-5, 5]) {
      for (const lz of [-4, 4]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 34, 1.1)), craneRedMat);
        leg.position.set(lx, 17, lz);
        cg.add(leg);
      }
    }
    const cross = new THREE.Mesh(track(new THREE.BoxGeometry(12, 1.6, 10)), craneRedMat);
    cross.position.y = 33.5;
    cg.add(cross);
    const boom = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 1.8, 52)), craneRedMat);
    boom.position.set(0, 32, -16);
    boom.rotation.x = 0.08;
    cg.add(boom);
    priokGrp.add(cg);
  }
  const ship = new THREE.Group();
  ship.position.set(-140, 0.6, -145);
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-42, -10);
  hullShape.lineTo(26, -10);
  hullShape.quadraticCurveTo(44, -8, 49, 0);
  hullShape.quadraticCurveTo(44, 8, 26, 10);
  hullShape.lineTo(-42, 10);
  hullShape.quadraticCurveTo(-48, 6, -48, 0);
  hullShape.quadraticCurveTo(-48, -6, -42, -10);
  const hullGeo = track(new THREE.ExtrudeGeometry(hullShape, { depth: 9.5, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 2 }));
  hullGeo.rotateX(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58 })));
  hull.position.y = -1.5;
  ship.add(hull);
  const shipDeck = new THREE.Mesh(track(new THREE.BoxGeometry(52, 4, 15)), containerMats[1]);
  shipDeck.position.set(-4, 10, 0);
  ship.add(shipDeck);
  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(13, 21, 17)), monasMarbleMat);
  bridge.position.set(-30, 14, 0);
  ship.add(bridge);
  priokGrp.add(ship);
  scene.add(priokGrp);

  // 11. TERMINAL BLOK M & KAMPUNG RAMBUTAN + TRANSJAKARTA HALTE SHELTERS
  const buildTerminalCanopy = (x: number, z: number, accentHex: number, label: string) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0, z);
    const pad = new THREE.Mesh(track(new THREE.BoxGeometry(46, 0.3, 30)), plazaCoolMat);
    pad.position.y = 0.1;
    tg.add(pad);
    const roofGeo = track(new THREE.CylinderGeometry(24, 24, 46, 20, 1, true, -0.56, 1.12));
    roofGeo.rotateX(-Math.PI / 2);
    roofGeo.rotateY(Math.PI / 2);
    const roofMat = track(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.36, metalness: 0.35, side: THREE.DoubleSide }));
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, -13.0, 0);
    roof.castShadow = true;
    tg.add(roof);
    for (const px of [-16, 0, 16]) {
      const archRib = new THREE.Mesh(track(new THREE.TorusGeometry(23.7, 0.35, 8, 20, 1.12)), steelMat);
      archRib.position.set(px, -13.0, 0);
      archRib.rotation.y = Math.PI / 2;
      archRib.rotation.z = Math.PI * 0.5 - 0.56;
      tg.add(archRib);
      for (const pz of [-9, 9]) {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.45, 0.52, 8.8, 10)), steelMat);
        col.position.set(px, 4.4, pz);
        tg.add(col);
      }
    }
    const signTex = track(createHighwaySignTexture(label, 'TERMINAL BUS DKI JAKARTA', '#0f3d2e', maxAniso));
    const board = new THREE.Mesh(
      track(new THREE.BoxGeometry(16, 3.2, 0.4)),
      track(new THREE.MeshBasicMaterial({ map: signTex })),
    );
    board.position.set(0, 10.6, 11);
    tg.add(board);
    scene.add(tg);
  };
  buildTerminalCanopy(-225, 405, 0x7e22ce, 'TERMINAL BLOK M');
  buildTerminalCanopy(285, 530, 0x059669, 'KP. RAMBUTAN');

  // Fast rail-corridor clearance helper so NO building or halte shelter ever clips elevated tracks or stations
  const isNearAnyRail = (px: number, pz: number, clearance: number): boolean => {
    for (const st of RAIL_STATIONS) {
      if (Math.hypot(px - st.x, pz - st.z) < clearance + 18) return true;
    }
    for (const line of RAIL_LINES) {
      const ids = line.stationIds;
      const cnt = line.closedLoop ? ids.length : ids.length - 1;
      for (let i = 0; i < cnt; i++) {
        const a = STATION_MAP[ids[i]];
        const b = STATION_MAP[ids[(i + 1) % ids.length]];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l2 = dx * dx + dz * dz;
        const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2));
        if (Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz)) < clearance) return true;
      }
    }
    return false;
  };

  // Distance from point to nearest road asphalt edge (positive = clear of road)
  const getMinRoadEdgeDist = (px: number, pz: number): number => {
    let best = Infinity;
    for (const s of ROAD_SEGMENTS) {
      const a = NODE_MAP[s.from];
      const b = NODE_MAP[s.to];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz;
      const t = l2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2));
      const d = Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz)) - s.width * 0.5;
      if (d < best) best = d;
    }
    return best;
  };

  // Halte TransJakarta sleek dark-steel + glass shelters auto-placed on clearest roadside plot (ZERO asphalt overlaps!)
  const halteRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 }));
  const halteGlassMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.34 }),
  );
  for (const lm of JAKARTA_LANDMARKS) {
    let bestX = lm.stopX + Math.cos(lm.stopHeading) * 16;
    let bestZ = lm.stopZ - Math.sin(lm.stopHeading) * 16;
    let bestScore = -999;
    for (const radius of [15, 22, 30]) {
      for (let k = 0; k < 12; k++) {
        const ang = lm.stopHeading + (k * Math.PI * 2) / 12;
        const cx = lm.stopX + Math.cos(ang) * radius;
        const cz = lm.stopZ - Math.sin(ang) * radius;
        const rd = getMinRoadEdgeDist(cx, cz);
        const railClear = isNearAnyRail(cx, cz, 8) ? -30 : 0;
        const score = Math.min(rd, 12) + railClear - radius * 0.08;
        if (score > bestScore && rd >= 4.2) {
          bestScore = score;
          bestX = cx;
          bestZ = cz;
        }
      }
    }
    if (getMinRoadEdgeDist(bestX, bestZ) < 3.4) continue;
    const hg = new THREE.Group();
    hg.position.set(bestX, 0.1, bestZ);
    hg.rotation.y = Math.atan2(lm.stopX - bestX, lm.stopZ - bestZ) + Math.PI * 0.5;
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.38, 12.6)), concreteMat);
    hg.add(base);
    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 0.28, 13.4)), halteRoofMat);
    roof.position.y = 3.7;
    roof.castShadow = true;
    hg.add(roof);
    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 13.2)), cyanLedMat);
    trim.position.set(-2.18, 3.68, 0);
    hg.add(trim);
    const glassWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.4, 11.4)), halteGlassMat);
    glassWall.position.set(1.6, 1.5, 0);
    hg.add(glassWall);
    for (const pz of [-5.2, 5.2]) {
      const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 3.7, 8)), steelMat);
      col.position.set(0, 1.85, pz);
      hg.add(col);
    }
    scene.add(hg);
  }

  // 12. Active Mission / Waypoint Halte Beacon Ring (moves dynamically to active target!)
  const markerGrp = new THREE.Group();
  const markerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const markerRing = new THREE.Mesh(track(new THREE.RingGeometry(4.8, 6.2, 36)), markerMat);
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.position.y = 0.08;
  markerGrp.add(markerRing);
  const markerColMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const markerCol = new THREE.Mesh(track(new THREE.CylinderGeometry(5.2, 5.2, 28, 28, 1, true)), markerColMat);
  markerCol.position.y = 14;
  markerGrp.add(markerCol);
  markerGrp.visible = false;
  scene.add(markerGrp);

  const setActiveMarker = (x: number, z: number, colorHex: string, visible: boolean) => {
    markerGrp.visible = visible;
    if (visible) {
      markerGrp.position.set(x, 0, z);
      markerMat.color.set(colorHex);
      markerColMat.color.set(colorHex);
    }
  };

  // 13. Procedural District-Aware Jakarta Skyline Fill (ZERO overlap w/ roads, rail viaducts, or landmarks!)
  const rukoWallMat = track(new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.72 }));
  const rukoAccentMat = track(new THREE.MeshStandardMaterial({ color: 0x3f4a5a, roughness: 0.65 }));
  const cityFillGrp = new THREE.Group();
  const placedPositions: Array<[number, number, number]> = [];
  const tryPlaceBuilding = (bx: number, bz: number, bw: number, bh: number, bd: number, isTower: boolean) => {
    if (bz < SEA_COAST_Z + 52) return;
    const margin = Math.max(bw, bd) * 0.68 + 15;
    if (isPointNearAnyRoad(bx, bz, margin)) return;
    if (isNearAnyRail(bx, bz, margin + 8)) return;
    // Keep clear of Bundaran HI corner towers, real Jakarta landmarks, Kota Tua, Semanggi, Pancoran, Ancol, PIK 2 & terminals
    if (Math.hypot(bx, bz) < 142) return;
    if (Math.hypot(bx + 158, bz - 114) < 46) return; // Wisma 46
    if (Math.hypot(bx + 192, bz - 66) < 46) return;  // Autograph Tower
    if (Math.hypot(bx - 118, bz - 162) < 44) return; // Gama Tower
    if (Math.hypot(bx - 44, bz + 451) < 60) return;  // Masjid Istiqlal
    if (Math.hypot(bx + 176, bz - 232) < 58) return; // Stadion Utama GBK
    if (Math.hypot(bx + 195, bz + 435) < 96) return;
    if (Math.hypot(bx + 60, bz - 190) < 78) return;
    if (Math.hypot(bx - 148, bz - 248) < 38) return;
    if (Math.hypot(bx + 515, bz + 618) < 130) return;
    if (Math.hypot(bx + 225, bz - 405) < 55 || Math.hypot(bx - 285, bz - 530) < 55) return;
    for (const [px, pz, pr] of placedPositions) {
      if (Math.hypot(bx - px, bz - pz) < pr + margin * 0.78) return;
    }
    placedPositions.push([bx, bz, margin * 0.78]);
    if (isTower) {
      const tw = buildSkyscraper(bw, bh, bd, rand() > 0.5 ? 0xf59e0b : 0x38bdf8, Math.floor(rand() * 4));
      tw.position.set(bx, -0.1, bz);
      tw.rotation.y = rand() > 0.5 ? 0 : Math.PI * 0.25;
      cityFillGrp.add(tw);
    } else {
      // Realistic multi-style non-boxy Indonesian urban architecture (hipped terracotta roofs, chamfered modern bays & stepped art-deco blocks)
      const mg = new THREE.Group();
      mg.position.set(bx, 0, bz);
      const variant = Math.floor((Math.abs(bx * 3 + bz * 7)) % 3);
      const baseH = Math.min(4.6, bh * 0.28);
      const mainH = Math.max(6, bh - baseH);

      if (variant === 0) {
        // Pitched terracotta hip-roof Jakarta villa / shophouse arcade
        const base = new THREE.Mesh(track(new THREE.BoxGeometry(bw * 1.06, baseH, bd * 1.06)), rukoAccentMat);
        base.position.y = baseH * 0.5;
        mg.add(base);
        const body = new THREE.Mesh(track(new THREE.BoxGeometry(bw, mainH, bd)), colonialMat);
        body.position.y = baseH + mainH * 0.5;
        body.castShadow = bh > 20;
        body.receiveShadow = true;
        mg.add(body);
        const eave = new THREE.Mesh(track(new THREE.BoxGeometry(bw * 1.12, 0.65, bd * 1.12)), rukoAccentMat);
        eave.position.y = baseH + mainH + 0.15;
        mg.add(eave);
        const roof = new THREE.Mesh(track(new THREE.ConeGeometry(Math.max(bw, bd) * 0.74, 4.4, 4)), terracottaMat);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(bw / Math.max(bw, bd), 1, bd / Math.max(bw, bd));
        roof.position.y = baseH + mainH + 2.5;
        mg.add(roof);
      } else if (variant === 1) {
        // Chamfered octagonal modern mid-rise office / apartment block w/ louver crown
        const r = Math.max(bw, bd) * 0.54;
        const base = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 1.06, r * 1.08, baseH, 8)), rukoAccentMat);
        base.rotation.y = Math.PI / 8;
        base.position.y = baseH * 0.5;
        mg.add(base);
        const body = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.94, r, mainH, 8)), towerGlassMat);
        body.rotation.y = Math.PI / 8;
        body.position.y = baseH + mainH * 0.5;
        body.castShadow = bh > 20;
        mg.add(body);
        const pergola = new THREE.Mesh(track(new THREE.CylinderGeometry(r * 0.66, r * 0.86, 2.4, 8)), rukoWallMat);
        pergola.rotation.y = Math.PI / 8;
        pergola.position.y = baseH + mainH + 1.2;
        mg.add(pergola);
      } else {
        // Stepped modern-tropical commercial block w/ recessed corner balconies & terrace
        const lower = new THREE.Mesh(track(new THREE.BoxGeometry(bw * 1.04, baseH + mainH * 0.58, bd * 1.04)), rukoWallMat);
        lower.position.y = (baseH + mainH * 0.58) * 0.5;
        lower.castShadow = bh > 20;
        mg.add(lower);
        const upper = new THREE.Mesh(track(new THREE.BoxGeometry(bw * 0.78, mainH * 0.48, bd * 0.78)), towerGlassMat);
        upper.position.y = baseH + mainH * 0.8;
        mg.add(upper);
        const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(Math.min(bw, bd) * 0.32, Math.min(bw, bd) * 0.4, 2.2, 12)), terracottaMat);
        crown.position.y = baseH + mainH * 1.04 + 1.1;
        mg.add(crown);
      }
      cityFillGrp.add(mg);
    }
  };

  for (let i = 0; i < 250; i++) {
    const bx = (rand() - 0.5) * 1820;
    const bz = -500 + rand() * 1400;
    const nearSpine = Math.abs(bx) < 280 && bz > -260 && bz < 480;
    const isTower = nearSpine ? rand() < 0.7 : rand() < 0.24;
    const bw = isTower ? 18 + rand() * 18 : 16 + rand() * 18;
    const bd = isTower ? 18 + rand() * 18 : 16 + rand() * 18;
    const bh = isTower ? 46 + rand() * 92 : 12 + rand() * 28;
    tryPlaceBuilding(bx, bz, bw, bh, bd, isTower);
  }
  scene.add(cityFillGrp);

  // 14. Graph-Following AI Traffic (Indonesian Left-Hand Driving + Bundaran HI Loop)
  const carColors = [0xd6dce5, 0x1e293b, 0x991b1b, 0x1d4ed8, 0x0f766e, 0xd97706];
  const darkMat = track(new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.75 }));
  const carGlassMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x0d1a2c, roughness: 0.08, metalness: 0.2, clearcoat: 1.0 }),
  );
  const adj = getAdjacency();

  const buildTrafficMesh = (kind: TrafficKind, idx: number) => {
    const grp = new THREE.Group();
    const bodyMat = track(
      new THREE.MeshPhysicalMaterial({
        color: carColors[idx % carColors.length],
        metalness: kind === 'truck' ? 0.18 : 0.45,
        roughness: kind === 'truck' ? 0.48 : 0.25,
        clearcoat: kind === 'truck' ? 0.2 : 0.9,
      }),
    );
    const headlightMat = track(
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c2, emissiveIntensity: initialWeather.defaultLightsOn ? 2.6 : 0.4 }),
    );
    const taillightMat = track(
      new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: initialWeather.defaultLightsOn ? 2.2 : 0.8 }),
    );

    let hw = 0.96;
    let hl = 2.25;
    let speed = 13;

    if (kind === 'mpv') {
      speed = 13 + (idx % 4) * 2.1;
      const shape = new THREE.Shape();
      shape.moveTo(-2.1, 0.36);
      shape.lineTo(2.05, 0.36);
      shape.quadraticCurveTo(2.2, 0.42, 2.2, 0.72);
      shape.quadraticCurveTo(2.15, 1.46, 1.75, 1.62);
      shape.lineTo(-0.35, 1.66);
      shape.quadraticCurveTo(-0.95, 1.62, -1.28, 1.14);
      shape.quadraticCurveTo(-1.95, 1.06, -2.18, 0.78);
      shape.quadraticCurveTo(-2.24, 0.44, -2.1, 0.36);
      const geo = track(new THREE.ExtrudeGeometry(shape, { depth: 1.56, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.09, bevelThickness: 0.1, curveSegments: 12 }));
      geo.translate(0, 0, -0.78);
      geo.rotateY(-Math.PI / 2);
      grp.add(new THREE.Mesh(geo, bodyMat));
      const gh = track(new THREE.CylinderGeometry(0.76, 0.94, 0.44, 4, 1));
      gh.rotateY(Math.PI / 4);
      gh.scale(1.16, 1, 2.18);
      const cabin = new THREE.Mesh(gh, carGlassMat);
      cabin.position.set(0, 1.32, 0.38);
      grp.add(cabin);
      for (const sx of [-0.62, 0.62]) {
        const hlM = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), headlightMat);
        hlM.scale.set(1.5, 0.75, 0.45);
        hlM.position.set(sx, 0.76, -2.26);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.SphereGeometry(0.12, 8, 8)), taillightMat);
        tlM.scale.set(1.6, 0.75, 0.45);
        tlM.position.set(sx, 0.84, 2.26);
        grp.add(tlM);
      }
      for (const wx of [-0.84, 0.84]) {
        for (const wz of [-1.35, 1.35]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.34, wz);
          grp.add(w);
        }
      }
    } else if (kind === 'truck') {
      hw = 1.15;
      hl = 3.4;
      speed = 10 + (idx % 3) * 1.4;
      // Beveled modern Indonesian cab-over truck
      const cabShape = new THREE.Shape();
      cabShape.moveTo(-3.2, 0.52);
      cabShape.lineTo(-1.35, 0.52);
      cabShape.lineTo(-1.35, 2.38);
      cabShape.quadraticCurveTo(-2.3, 2.42, -2.72, 2.24);
      cabShape.quadraticCurveTo(-3.24, 1.88, -3.3, 1.24);
      cabShape.quadraticCurveTo(-3.34, 0.62, -3.2, 0.52);
      const cabGeo = track(new THREE.ExtrudeGeometry(cabShape, { depth: 1.88, bevelEnabled: true, bevelSegments: 3, bevelSize: 0.08, bevelThickness: 0.09, curveSegments: 12 }));
      cabGeo.translate(0, 0, -0.94);
      cabGeo.rotateY(-Math.PI / 2);
      const cab = new THREE.Mesh(cabGeo, track(new THREE.MeshPhysicalMaterial({ color: idx % 2 === 0 ? 0xeab308 : 0x0284c7, roughness: 0.28, metalness: 0.32, clearcoat: 0.7 })));
      cab.castShadow = true;
      grp.add(cab);
      const cabGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(1.74, 0.76)), carGlassMat);
      cabGlass.position.set(0, 1.84, -3.39);
      cabGlass.rotation.y = Math.PI;
      cabGlass.rotation.x = 0.12;
      grp.add(cabGlass);
      const cargo = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 2.32, 4.55)), track(new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.42, metalness: 0.18 })));
      cargo.position.set(0, 1.88, 0.98);
      cargo.castShadow = true;
      grp.add(cargo);
      // Chrome front grille strip
      const tGrille = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.26, 0.08)), steelMat);
      tGrille.position.set(0, 1.05, -3.38);
      grp.add(tGrille);
      for (const sx of [-0.72, 0.72]) {
        const hlM = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), headlightMat);
        hlM.position.set(sx, 0.88, -3.36);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.16, 0.08)), taillightMat);
        tlM.position.set(sx, 0.84, 3.28);
        grp.add(tlM);
      }
      for (const wx of [-1.02, 1.02]) {
        for (const wz of [-2.2, 1.65]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.44, wz);
          grp.add(w);
          const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12)), steelMat);
          hub.rotation.z = Math.PI / 2;
          hub.position.set(wx, 0.44, wz);
          grp.add(hub);
        }
      }
    } else {
      // Realistic rival Indonesian SHD Coach (NO diagonal wing bug!)
      hw = 1.24;
      hl = 5.35;
      speed = 14 + (idx % 2) * 2.2;
      const rShape = new THREE.Shape();
      rShape.moveTo(-5.1, 0.5);
      rShape.lineTo(5.05, 0.5);
      rShape.quadraticCurveTo(5.32, 0.55, 5.32, 0.94);
      rShape.lineTo(5.32, 3.08);
      rShape.quadraticCurveTo(5.26, 3.45, 4.82, 3.45);
      rShape.lineTo(-4.48, 3.45);
      rShape.quadraticCurveTo(-5.08, 3.4, -5.26, 2.72);
      rShape.lineTo(-5.34, 1.24);
      rShape.quadraticCurveTo(-5.34, 0.55, -5.1, 0.5);
      const rGeo = track(new THREE.ExtrudeGeometry(rShape, {
        depth: 2.12,
        bevelEnabled: true,
        bevelSegments: 4,
        bevelSize: 0.1,
        bevelThickness: 0.13,
        curveSegments: 16,
      }));
      rGeo.translate(0, 0, -1.06);
      rGeo.rotateY(-Math.PI / 2);
      const rHull = new THREE.Mesh(rGeo, bodyMat);
      rHull.castShadow = true;
      grp.add(rHull);

      // Flush side livery accent stripe on both flanks
      const stripeMat = track(
        new THREE.MeshStandardMaterial({
          color: idx % 2 === 0 ? 0xf8fafc : 0xfbbf24,
          roughness: 0.3,
          metalness: 0.35,
        }),
      );
      for (const sx of [-1.2, 1.2]) {
        const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.24, 9.6)), stripeMat);
        stripe.position.set(sx, 1.56, 0.1);
        grp.add(stripe);
        // Clean flush panoramic side windows (BoxGeometry aligned with Z axis — zero wings!)
        const winSide = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.92, 8.7)), carGlassMat);
        winSide.position.set(sx, 2.52, 0.28);
        grp.add(winSide);
        // Side mirror stalks ("Tanduk")
        const mirror = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.42, 0.12)), darkMat);
        mirror.position.set(sx * 1.12, 2.38, -4.98);
        grp.add(mirror);
        // Front headlights & rear vertical LED taillights
        const hlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.2, 0.08)), headlightMat);
        hlM.position.set(sx * 0.72, 0.92, -5.45);
        grp.add(hlM);
        const tlM = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.76, 0.08)), taillightMat);
        tlM.position.set(sx * 0.78, 1.38, 5.43);
        grp.add(tlM);
      }

      // Front double-glass windshield (SHD style) & rear window
      const ws = new THREE.Mesh(track(new THREE.BoxGeometry(2.04, 1.18, 0.08)), carGlassMat);
      ws.position.set(0, 2.58, -5.36);
      ws.rotation.x = 0.09;
      grp.add(ws);
      const wsDiv = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.12, 0.14)), bodyMat);
      wsDiv.position.set(0, 2.66, -5.42);
      grp.add(wsDiv);
      const rw = new THREE.Mesh(track(new THREE.BoxGeometry(1.94, 0.85, 0.06)), carGlassMat);
      rw.position.set(0, 2.54, 5.42);
      grp.add(rw);
      // Dual aerodynamic roof AC pods
      const acMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.2 }));
      for (const az of [-1.45, 1.65]) {
        const ac = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.26, 2.0)), acMat);
        ac.position.set(0, 3.62, az);
        grp.add(ac);
      }
      // Subtle front chrome grille
      const rGrille = new THREE.Mesh(track(new THREE.BoxGeometry(1.38, 0.3, 0.08)), steelMat);
      rGrille.position.set(0, 0.92, -5.46);
      grp.add(rGrille);
      // Wheels with metallic silver rims
      for (const wx of [-1.08, 1.08]) {
        for (const wz of [-3.15, 2.95]) {
          const w = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 18)), darkMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.48, wz);
          grp.add(w);
          const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 0.34, 14)), steelMat);
          rim.rotation.z = Math.PI / 2;
          rim.position.set(wx, 0.48, wz);
          grp.add(rim);
        }
      }
    }

    const shadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(hw * 2.8, hl * 2.3)),
      track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6 })),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    grp.add(shadow);
    scene.add(grp);

    return { grp, bodyMat, headlightMat, taillightMat, hw, hl, speed };
  };

  const traffic: TrafficVehicle[] = [];
  const validSegs: RoadSegment[] = ROAD_SEGMENTS.filter((s) => NODE_MAP[s.from] && NODE_MAP[s.to]);
  const spawnCount = 22;
  for (let i = 0; i < spawnCount; i++) {
    const kind: TrafficKind = i % 5 === 0 ? 'bus' : i % 3 === 0 ? 'truck' : 'mpv';
    const m = buildTrafficMesh(kind, i);
    const seg = validSegs[i % validSegs.length];
    const dirForward = i % 2 === 0;
    const fromId = dirForward ? seg.from : seg.to;
    const toId = dirForward ? seg.to : seg.from;
    const a = NODE_MAP[fromId];
    const b = NODE_MAP[toId];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    traffic.push({
      group: m.grp,
      kind,
      x: a.x,
      z: a.z,
      heading: Math.atan2(-(b.x - a.x), -(b.z - a.z)),
      speedMs: m.speed,
      halfWidth: m.hw,
      halfLength: m.hl,
      fromNodeId: fromId,
      toNodeId: toId,
      segLen,
      progress: (i * 0.37) % 0.9,
      onHiRing: i < 3, // first 3 cruise around Bundaran HI immediately on title showcase!
      hiAngle: (i * Math.PI * 2) / 3,
      hiTargetAngle: (i * Math.PI * 2) / 3 + Math.PI * 1.5,
      hiExitNodeId: 'hi_n',
      overtaken: false,
      headlightMat: m.headlightMat,
      taillightMat: m.taillightMat,
      bodyMat: m.bodyMat,
    });
  }

  const pickNextSegment = (tv: TrafficVehicle) => {
    const node = tv.toNodeId;
    const edges = (adj[node] || []).filter((e) => !e.seg.id.startsWith('ring_') && e.to !== tv.fromNodeId);
    if (edges.length === 0) {
      // Bounce back reverse direction
      const oldFrom = tv.fromNodeId;
      tv.fromNodeId = node;
      tv.toNodeId = oldFrom;
    } else {
      const next = edges[Math.floor(rand() * edges.length)];
      tv.fromNodeId = node;
      tv.toNodeId = next.to;
    }
    const a = NODE_MAP[tv.fromNodeId];
    const b = NODE_MAP[tv.toNodeId];
    tv.segLen = Math.max(10, Math.hypot(b.x - a.x, b.z - a.z));
    tv.progress = 0;
    tv.overtaken = false;
  };

  // 15. Rain Particle System
  const rainCount = initialQuality === 'ultra' ? 2200 : 1200;
  const maxRain = 2200;
  const rainPos = new Float32Array(maxRain * 6);
  const rainVel = new Float32Array(maxRain);
  for (let i = 0; i < maxRain; i++) {
    const x = (rand() - 0.5) * 68;
    const y = rand() * 30;
    const z = (rand() - 0.5) * 68;
    rainPos[i * 6] = x;
    rainPos[i * 6 + 1] = y;
    rainPos[i * 6 + 2] = z;
    rainPos[i * 6 + 3] = x - 0.08;
    rainPos[i * 6 + 4] = y - 1.35;
    rainPos[i * 6 + 5] = z + 0.45;
    rainVel[i] = 28 + rand() * 14;
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  rainGeo.setDrawRange(0, rainCount * 2);
  const rainMat = track(
    new THREE.LineBasicMaterial({ color: 0xaad0f5, transparent: true, opacity: 0.44, depthWrite: false }),
  );
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = initialWeather.hasRain;
  rainLines.frustumCulled = false;
  scene.add(rainLines);

  let currentQuality: GraphicsQuality = initialQuality;

  const applyQuality = (q: GraphicsQuality) => {
    currentQuality = q;
    rainGeo.setDrawRange(0, (q === 'ultra' ? 2200 : 1100) * 2);
    cityFillGrp.visible = true;
    waterMat.roughness = q === 'ultra' ? 0.12 : 0.22;
  };

  const applyWeather = (w: WeatherConfig) => {
    skyUniforms.uTopColor.value.set(w.skyTop);
    skyUniforms.uMidColor.value.set(w.skyMid);
    skyUniforms.uHorizonColor.value.set(w.skyHorizon);
    skyUniforms.uSunColor.value.set(w.sunGlowColor);
    skyUniforms.uSunDir.value.set(...w.sunPos).normalize();
    skyUniforms.uNight.value = w.id === 'night_rain' ? 1.0 : 0.0;

    const metal = w.roadWetness > 0.5 ? 0.36 : 0.14;
    const envI = w.roadWetness > 0.5 ? 1.95 : 1.15;
    roadMat.roughness = w.roadRoughness;
    roadMat.metalness = metal;
    roadMat.envMapIntensity = envI;
    roadMat.needsUpdate = true;
    roadSegMats.forEach((m) => {
      m.roughness = w.roadRoughness;
      m.metalness = metal;
      m.envMapIntensity = envI;
      m.needsUpdate = true;
    });

    lampBulbMat.emissiveIntensity = w.defaultLightsOn ? 3.8 : 0.25;
    lampPoolMat.opacity = w.id === 'night_rain' ? 0.85 : w.id === 'sunset' ? 0.42 : 0.0;
    towerGlassMat.emissiveIntensity = w.id === 'night_rain' ? 1.85 : w.id === 'sunset' ? 0.88 : 0.15;
    cyanLedMat.emissiveIntensity = w.defaultLightsOn ? 2.4 : 0.45;
    const cTint = w.id === 'sunset' ? 0xffcca6 : w.id === 'night_rain' ? 0x24344e : 0xffffff;
    cloudMatHigh.color.setHex(cTint);
    cloudMatLow.color.setHex(w.id === 'sunset' ? 0xffd2a8 : w.id === 'night_rain' ? 0x1e2c44 : 0xffffff);
    cloudMatHigh.opacity = w.hasRain ? 0.52 : 0.34;
    cloudMatLow.opacity = w.hasRain ? 0.62 : 0.46;
    rainLines.visible = w.hasRain;

    for (const tv of traffic) {
      tv.headlightMat.emissiveIntensity = w.defaultLightsOn ? 2.8 : 0.4;
      tv.taillightMat.emissiveIntensity = w.defaultLightsOn ? 2.4 : 0.8;
    }
  };

  const resetTraffic = () => {
    traffic.forEach((tv, i) => {
      if (i < 3) {
        tv.onHiRing = true;
        tv.hiAngle = (i * Math.PI * 2) / 3;
      } else {
        tv.onHiRing = false;
        tv.progress = (i * 0.29) % 0.85;
      }
      tv.overtaken = false;
    });
  };

  const update = (
    busX: number,
    busZ: number,
    busSpeedMs: number,
    dt: number,
    time: number,
    weather: WeatherConfig,
  ) => {
    skyMesh.position.set(busX, 0, busZ);
    cloudDomeHigh.position.set(busX, 0, busZ);
    cloudDomeLow.position.set(busX, 0, busZ);
    skyUniforms.uTime.value = time;
    cloudTexHigh.offset.x += dt * 0.0022;
    cloudTexLow.offset.x += dt * 0.0048;
    cloudTexLow.offset.y += dt * 0.0012;
    waterTex.offset.x += dt * 0.018;
    waterTex.offset.y += dt * 0.009;
    beaconMat.emissiveIntensity = 1.2 + Math.abs(Math.sin(time * 3.8)) * 2.2;

    // Pulse active waypoint beacon
    if (markerGrp.visible) {
      const s = 1 + Math.sin(time * 4.5) * 0.12;
      markerRing.scale.set(s, s, 1);
    }

    // Animate Bundaran HI parabolic fountain jets & splash foam rings
    for (let i = 0; i < fountainJets.length; i++) {
      const pulse = 0.9 + Math.sin(time * 4.4 + i * 0.75) * 0.12;
      fountainJets[i].scale.set(1, pulse, 1);
    }
    for (let i = 0; i < splashRings.length; i++) {
      const sp = 0.8 + ((time * 1.4 + i * 0.22) % 1) * 0.9;
      splashRings[i].scale.set(sp, sp, 1);
    }

    // Rotate Dufan giant Bianglala Ferris wheel & gently bob Ancol Marina yachts
    ferrisRotor.rotation.z = time * 0.18;
    for (let i = 0; i < yachts.length; i++) {
      yachts[i].position.y = -0.1 + Math.sin(time * 1.3 + i * 2.1) * 0.18;
      yachts[i].rotation.z = Math.sin(time * 1.0 + i * 1.7) * 0.035;
    }

    // Cycle intersection traffic lights (12s NS green, 2s yellow, 12s EW green, 2s yellow)
    for (const tl of trafficLights) {
      const c = (time + tl.offset) % 28;
      const nsGreen = c < 12;
      const nsYellow = c >= 12 && c < 14;
      const ewGreen = c >= 14 && c < 26;
      const ewYellow = c >= 26;
      tl.greenNs.emissiveIntensity = nsGreen ? 2.6 : 0.08;
      tl.yellowNs.emissiveIntensity = nsYellow ? 2.6 : 0.08;
      tl.redNs.emissiveIntensity = !nsGreen && !nsYellow ? 2.6 : 0.08;
      tl.greenEw.emissiveIntensity = ewGreen ? 2.6 : 0.08;
      tl.yellowEw.emissiveIntensity = ewYellow ? 2.6 : 0.08;
      tl.redEw.emissiveIntensity = !ewGreen && !ewYellow ? 2.6 : 0.08;
    }

    // Move graph-following AI traffic (Indonesian left-hand lane offset = 4.6m)
    const activeCount = currentQuality === 'ultra' ? traffic.length : Math.min(traffic.length, 16);
    for (let i = 0; i < traffic.length; i++) {
      const tv = traffic[i];
      tv.group.visible = i < activeCount;
      if (!tv.group.visible) continue;

      if (tv.onHiRing) {
        // Counter-clockwise Indonesian roundabout flow around Bundaran HI
        const ringR = 44.5;
        tv.hiAngle += (tv.speedMs / ringR) * dt;
        tv.x = Math.cos(tv.hiAngle) * ringR;
        tv.z = Math.sin(tv.hiAngle) * ringR;
        const tx = -Math.sin(tv.hiAngle);
        const tz = Math.cos(tv.hiAngle);
        tv.heading = Math.atan2(-tx, -tz);
      } else {
        tv.progress += (tv.speedMs / tv.segLen) * dt;
        if (tv.progress >= 1) {
          pickNextSegment(tv);
        }
        const a = NODE_MAP[tv.fromNodeId];
        const b = NODE_MAP[tv.toNodeId];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.max(1e-4, Math.hypot(dx, dz));
        const nx = dx / len;
        const nz = dz / len;
        // Indonesian left-hand side normal offset (to the LEFT of travel direction)
        const leftX = nz;
        const leftZ = -nx;
        const laneOff = 4.4;
        tv.x = a.x + dx * tv.progress + leftX * laneOff;
        tv.z = a.z + dz * tv.progress + leftZ * laneOff;
        tv.heading = Math.atan2(-nx, -nz);
      }
      tv.group.position.set(tv.x, 0, tv.z);
      tv.group.rotation.y = tv.heading;
    }

    // Rain streaks centered around bus viewport
    if (weather.hasRain) {
      rainLines.position.set(busX, 0, busZ);
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const count = currentQuality === 'ultra' ? 2200 : 1100;
      const drift = Math.min(1.8, Math.abs(busSpeedMs) * 0.045);
      for (let i = 0; i < count; i++) {
        const idx = i * 6;
        let y = arr[idx + 1] - rainVel[i] * dt;
        if (y < 0) y = 26 + rand() * 4;
        arr[idx + 1] = y;
        arr[idx + 4] = y - 1.35;
        arr[idx + 5] = arr[idx + 2] + 0.45 + drift;
      }
      posAttr.needsUpdate = true;
    }
  };

  const dispose = () => {
    railSystem.dispose();
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    skyMesh,
    roadMat,
    lampBulbMat,
    beaconMat,
    rainLines,
    traffic,
    railSystem,
    applyWeather,
    applyQuality,
    setActiveMarker,
    update,
    resetTraffic,
    dispose,
  };
}
