import * as THREE from 'three';
import { isPointNearAnyRoad } from './jakartaMap';
import {
  RAIL_LINES,
  RAIL_STATIONS,
  STATION_MAP,
  type RailLineDef,
  type RailLineId,
  type RailStation,
  type TrainVariant,
} from './railNetwork';
import {
  createBallastTexture,
  createHighwaySignTexture,
  createTrainFrontTexture,
  createTrainSideTexture,
} from './textures';
import type { WeatherConfig } from './types';

export interface ActiveTrain {
  lineDef: RailLineDef;
  curve: THREE.CatmullRomCurve3;
  length: number;
  cars: THREE.Group[];
  carSpacing: number;
  distance: number; // head position along curve (meters)
  dir: 1 | -1;
  speedMs: number;
  isPlayer: boolean;
  doorsOpen: boolean;
  doorMeshPairs: Array<[THREE.Mesh, THREE.Mesh]>;
}

export interface TrainHudState {
  lineId: RailLineId;
  lineName: string;
  speedKmh: number;
  direction: 1 | -1;
  x: number;
  z: number;
  heading: number;
  nextStationName: string;
  nextStationDistM: number;
  atStation: boolean;
  doorsOpen: boolean;
  stopsServed: number;
  passengers: number;
}

export interface JakartaRailController {
  lineCurves: Map<RailLineId, { curve: THREE.CatmullRomCurve3; length: number; def: RailLineDef }>;
  playerTrain: ActiveTrain | null;
  getPlayerCameraAnchor: (
    mode: 'chase' | 'cockpit' | 'cinematic' | 'overhead',
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
    time: number,
  ) => void;
  setPlayerLine: (lineId: RailLineId) => void;
  setPlayerEnabled: (enabled: boolean) => void;
  setCustomTrainGlb: (template: THREE.Group | null) => void;
  toggleDoors: () => boolean;
  update: (
    dt: number,
    time: number,
    weather: WeatherConfig,
    playerInput?: { throttle: boolean; brake: boolean; reverseToggle?: boolean },
  ) => TrainHudState;
  dispose: () => void;
}

const ELEVATED_Y = 12.8;

function getStationTrackY(_st: RailStation, _line: RailLineDef): number {
  // Elevate rail corridors at 12.8m cleanly above streetlamps, Semanggi (7.4m), JPOs (9.5m), and chase camera sightlines
  return ELEVATED_Y;
}

function createRoundedTrainBodyGeo(
  width: number,
  height: number,
  length: number,
  isCab: boolean,
  cabDir: 1 | -1,
): THREE.BufferGeometry {
  // Cross-section rounded top roof profile (extruded along Z length)
  const hw = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + 0.14, 0.52);
  s.lineTo(hw - 0.14, 0.52);
  s.quadraticCurveTo(hw + 0.08, 0.56, hw + 0.08, 0.96);
  s.lineTo(hw + 0.08, height - 0.42);
  s.quadraticCurveTo(hw + 0.06, height + 0.12, hw - 0.46, height + 0.18);
  s.quadraticCurveTo(0, height + 0.34, -hw + 0.46, height + 0.18);
  s.quadraticCurveTo(-hw - 0.06, height + 0.12, -hw - 0.08, height - 0.42);
  s.lineTo(-hw - 0.08, 0.96);
  s.quadraticCurveTo(-hw - 0.08, 0.56, -hw + 0.14, 0.52);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: isCab,
    bevelThickness: isCab ? 0.42 : 0.08,
    bevelSize: isCab ? 0.12 : 0.04,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.translate(0, 0, -length * 0.5);

  if (isCab) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const isFrontFace = cabDir > 0 ? z > length * 0.38 : z < -length * 0.38;
      if (isFrontFace) {
        const heightNorm = Math.max(0, (y - 0.6) / (height - 0.5));
        const slope = heightNorm * heightNorm * 0.72;
        pos.setZ(i, z - cabDir * slope);
        const squeeze = 1 - heightNorm * 0.055;
        pos.setX(i, pos.getX(i) * squeeze);
      }
    }
    geo.computeVertexNormals();
  }
  return geo;
}

export function createJakartaRailSystem(
  scene: THREE.Scene,
  maxAniso: number,
  initialWeather: WeatherConfig,
): JakartaRailController {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared PBR Materials & Procedural Textures
  const ballastTex = track(createBallastTexture(maxAniso));
  const ballastMat = track(
    new THREE.MeshStandardMaterial({
      map: ballastTex,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const viaductMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd2da,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const viaductCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb6c0cc,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const steelRailMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const catenaryMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x566270,
      roughness: 0.48,
      metalness: 0.7,
    }),
  );
  const roofPodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dee6,
      roughness: 0.42,
      metalness: 0.35,
    }),
  );
  const darkBogieMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      roughness: 0.78,
      metalness: 0.35,
    }),
  );
  const platformMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbac2cc,
      roughness: 0.82,
    }),
  );
  const tactileYellowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.65,
    }),
  );
  const stationGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8fd3f4,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff0c2,
      emissiveIntensity: initialWeather.defaultLightsOn ? 3.2 : 1.0,
    }),
  );
  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
    }),
  );

  // Per-variant procedural train texture sets (KRL, KAI, MRT)
  const trainTexSets: Record<
    TrainVariant,
    {
      side: THREE.MeshStandardMaterial;
      front: THREE.MeshStandardMaterial;
      shell: THREE.MeshPhysicalMaterial;
      door: THREE.MeshStandardMaterial;
    }
  > = {
    krl: {
      side: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainSideTexture('krl', maxAniso)),
          roughness: 0.28,
          metalness: 0.48,
        }),
      ),
      front: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainFrontTexture('krl', maxAniso)),
          roughness: 0.26,
          metalness: 0.38,
        }),
      ),
      shell: track(
        new THREE.MeshPhysicalMaterial({
          color: 0xd0d6de,
          roughness: 0.24,
          metalness: 0.72,
          clearcoat: 0.85,
        }),
      ),
      door: track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.4 })),
    },
    kai: {
      side: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainSideTexture('kai', maxAniso)),
          roughness: 0.26,
          metalness: 0.32,
        }),
      ),
      front: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainFrontTexture('kai', maxAniso)),
          roughness: 0.24,
          metalness: 0.3,
        }),
      ),
      shell: track(
        new THREE.MeshPhysicalMaterial({
          color: 0xf1f5f9,
          roughness: 0.22,
          metalness: 0.35,
          clearcoat: 0.9,
        }),
      ),
      door: track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.3 })),
    },
    mrt: {
      side: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainSideTexture('mrt', maxAniso)),
          roughness: 0.24,
          metalness: 0.62,
        }),
      ),
      front: track(
        new THREE.MeshStandardMaterial({
          map: track(createTrainFrontTexture('mrt', maxAniso)),
          roughness: 0.22,
          metalness: 0.5,
        }),
      ),
      shell: track(
        new THREE.MeshPhysicalMaterial({
          color: 0xe2e8f0,
          roughness: 0.2,
          metalness: 0.68,
          clearcoat: 0.95,
        }),
      ),
      door: track(new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.3, metalness: 0.5 })),
    },
  };

  // Shared train car geometries
  const carW = 2.95;
  const carH = 3.55;
  const carLen = 15.2;
  const frontCarGeo = track(createRoundedTrainBodyGeo(carW, carH, carLen, true, 1));
  const rearCarGeo = track(createRoundedTrainBodyGeo(carW, carH, carLen, true, -1));
  const midCarGeo = track(createRoundedTrainBodyGeo(carW, carH, carLen, false, 1));
  const sidePanelGeo = track(new THREE.PlaneGeometry(carLen - 0.6, carH - 0.96));
  const frontFaceGeo = track(new THREE.PlaneGeometry(carW - 0.28, carH - 0.88));
  const acPodGeo = track(new THREE.BoxGeometry(1.9, 0.36, 3.6));
  const bogieGeo = track(new THREE.BoxGeometry(2.3, 0.55, 2.4));
  const wheelGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12));
  const gangwayGeo = track(new THREE.BoxGeometry(2.15, 2.45, 1.35));

  let customTrainGlbTemplate: THREE.Group | null = null;

  const buildTrainCar = (
    variant: TrainVariant,
    role: 'front' | 'mid' | 'rear',
    useCustomGlb: boolean,
  ): { group: THREE.Group; doorPair: [THREE.Mesh, THREE.Mesh] } => {
    const g = new THREE.Group();
    const tex = trainTexSets[variant];

    // Hidden placeholder doors when custom GLB replaces car visuals
    const leftDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 1.82, 0.92)), tex.door);
    leftDoor.position.set(-carW * 0.5 - 0.1, 1.56, 0);
    const rightDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 1.82, 0.92)), tex.door);
    rightDoor.position.set(carW * 0.5 + 0.1, 1.56, 0);

    if (useCustomGlb && customTrainGlbTemplate) {
      const clone = customTrainGlbTemplate.clone();
      g.add(clone);
      leftDoor.visible = false;
      rightDoor.visible = false;
      g.add(leftDoor);
      g.add(rightDoor);
      return { group: g, doorPair: [leftDoor, rightDoor] };
    }

    const bodyGeo = role === 'front' ? frontCarGeo : role === 'rear' ? rearCarGeo : midCarGeo;
    const hull = new THREE.Mesh(bodyGeo, tex.shell);
    hull.castShadow = true;
    g.add(hull);

    // Textured passenger flank panels (windows, doors, livery stripes, metallic corrugation)
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(sidePanelGeo, tex.side);
      panel.position.set(sx * (carW * 0.5 + 0.095), 1.98, 0);
      panel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(panel);
    }

    g.add(leftDoor);
    g.add(rightDoor);

    if (role === 'front' || role === 'rear') {
      const dir = role === 'front' ? 1 : -1;
      const face = new THREE.Mesh(frontFaceGeo, tex.front);
      face.position.set(0, 1.98, dir * (carLen * 0.5 + 0.05));
      face.rotation.y = dir > 0 ? 0 : Math.PI;
      face.rotation.x = dir > 0 ? -0.14 : 0.14;
      g.add(face);

      const lampMat = role === 'front' ? headlightMat : taillightMat;
      for (const lx of [-0.92, 0.92]) {
        const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), lampMat);
        lamp.scale.set(1.2, 0.85, 0.5);
        lamp.position.set(lx, 1.25, dir * (carLen * 0.5 + 0.25));
        g.add(lamp);
      }
    }

    for (const az of [-3.6, 3.6]) {
      const ac = new THREE.Mesh(acPodGeo, roofPodMat);
      ac.position.set(0, carH + 0.34, az);
      g.add(ac);
    }
    if (role === 'mid' && variant !== 'kai') {
      const pantoBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.3, 0.14, 1.6)), catenaryMat);
      pantoBase.position.set(0, carH + 0.32, 0);
      g.add(pantoBase);
      for (const sz of [-0.55, 0.55]) {
        const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 6)), catenaryMat);
        arm.position.set(0, carH + 0.88, sz * 0.45);
        arm.rotation.x = sz > 0 ? -0.58 : 0.58;
        g.add(arm);
      }
      const contactBar = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 0.06, 0.12)), steelRailMat);
      contactBar.position.set(0, carH + 1.42, 0);
      g.add(contactBar);
    }

    if (role !== 'rear') {
      const gw = new THREE.Mesh(gangwayGeo, darkBogieMat);
      gw.position.set(0, 1.88, -carLen * 0.5 - 0.65);
      g.add(gw);
    }

    for (const bz of [-4.8, 4.8]) {
      const bogie = new THREE.Mesh(bogieGeo, darkBogieMat);
      bogie.position.set(0, 0.52, bz);
      g.add(bogie);
      for (const wz of [-0.82, 0.82]) {
        for (const wx of [-0.85, 0.85]) {
          const w = new THREE.Mesh(wheelGeo, steelRailMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.42, bz + wz);
          g.add(w);
        }
      }
    }

    return { group: g, doorPair: [leftDoor, rightDoor] };
  };

  const buildTrainSet = (
    lineDef: RailLineDef,
    curve: THREE.CatmullRomCurve3,
    length: number,
    isPlayer: boolean,
    initialDist: number,
  ): ActiveTrain => {
    const useCustom = isPlayer && customTrainGlbTemplate !== null;
    const numCars = isPlayer ? 4 : 3;
    const cars: THREE.Group[] = [];
    const doorMeshPairs: Array<[THREE.Mesh, THREE.Mesh]> = [];
    for (let i = 0; i < numCars; i++) {
      const role: 'front' | 'mid' | 'rear' =
        i === 0 ? 'front' : i === numCars - 1 ? 'rear' : 'mid';
      const built = buildTrainCar(lineDef.variant, role, useCustom);
      scene.add(built.group);
      cars.push(built.group);
      doorMeshPairs.push(built.doorPair);
    }
    return {
      lineDef,
      curve,
      length,
      cars,
      carSpacing: carLen + 1.25,
      distance: initialDist,
      dir: 1,
      speedMs: isPlayer ? 0 : lineDef.speedMs,
      isPlayer,
      doorsOpen: false,
      doorMeshPairs,
    };
  };

  // 1. Build 3D Rail Tracks (Elevated Box-Girder Viaducts, Tapered T-Piers, Steel Rails, Catenary Portals)
  const lineCurves = new Map<
    RailLineId,
    { curve: THREE.CatmullRomCurve3; length: number; def: RailLineDef }
  >();
  const builtStations = new Set<string>();
  const stationWorldPos: Array<{ st: RailStation; y: number; lineId: RailLineId }> = [];

  const poleGeo = track(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6));
  const armGeo = track(new THREE.BoxGeometry(4.4, 0.14, 0.14));
  const pierGeo = track(new THREE.CylinderGeometry(1.05, 1.45, ELEVATED_Y - 1.2, 12));
  const pierCapGeo = track(new THREE.CylinderGeometry(2.6, 1.15, 1.4, 8));
  pierCapGeo.rotateY(Math.PI / 8);

  for (const line of RAIL_LINES) {
    const pts: THREE.Vector3[] = [];
    for (const stId of line.stationIds) {
      const st = STATION_MAP[stId];
      if (!st) continue;
      const y = getStationTrackY(st, line);
      pts.push(new THREE.Vector3(st.x, y, st.z));
      stationWorldPos.push({ st, y, lineId: line.id });
    }
    if (pts.length < 2) continue;

    const curve = new THREE.CatmullRomCurve3(pts, Boolean(line.closedLoop), 'catmullrom', 0.35);
    const length = curve.getLength();
    lineCurves.set(line.id, { curve, length, def: line });

    const segStep = 14;
    const segCount = Math.max(8, Math.floor(length / segStep));
    for (let i = 0; i < segCount; i++) {
      const t0 = i / segCount;
      const t1 = (i + 1) / segCount;
      const p0 = curve.getPointAt(t0);
      const p1 = curve.getPointAt(t1);
      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const segLen = p0.distanceTo(p1);
      const ang = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      const isElevated = mid.y > 2.0;

      const sg = new THREE.Group();
      sg.position.copy(mid);
      sg.rotation.y = ang;

      if (isElevated) {
        // Tapered trapezoidal concrete box-girder viaduct + acoustic parapet walls
        const deck = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 0.72, segLen + 0.4)), viaductMat);
        deck.position.y = -0.38;
        sg.add(deck);
        const belly = new THREE.Mesh(track(new THREE.BoxGeometry(4.1, 0.68, segLen + 0.4)), viaductCapMat);
        belly.position.y = -1.04;
        sg.add(belly);
        for (const sx of [-2.75, 2.75]) {
          const wall = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.92, segLen + 0.4)), viaductMat);
          wall.position.set(sx, 0.35, 0);
          sg.add(wall);
        }
        // Strictly omit piers near roads (>= 6.2m from asphalt edge!) so zero piers clip streets
        if (i % 3 === 0 && !isPointNearAnyRoad(mid.x, mid.z, 6.2)) {
          const cap = new THREE.Mesh(pierCapGeo, viaductCapMat);
          cap.scale.set(1.3, 1.0, 0.75);
          cap.position.set(0, -1.9, 0);
          sg.add(cap);
          const pier = new THREE.Mesh(pierGeo, viaductMat);
          pier.position.set(0, -mid.y * 0.5 - 0.6, 0);
          sg.add(pier);
        }
      } else {
        const bed = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.24, segLen + 0.35)), ballastMat);
        bed.position.y = -0.1;
        sg.add(bed);
      }

      for (const rx of [-0.72, 0.72]) {
        const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.16, segLen + 0.3)), steelRailMat);
        rail.position.set(rx, 0.08, 0);
        sg.add(rail);
      }

      if (i % 4 === 0) {
        const mast = new THREE.Mesh(poleGeo, catenaryMat);
        mast.position.set(-2.35, 3.0, 0);
        sg.add(mast);
        const arm = new THREE.Mesh(armGeo, catenaryMat);
        arm.position.set(-0.2, 5.4, 0);
        sg.add(arm);
      }
      scene.add(sg);
    }

    const wirePts = curve.getPoints(segCount).map((v) => new THREE.Vector3(v.x, v.y + 5.15, v.z));
    const wireGeo = track(new THREE.BufferGeometry().setFromPoints(wirePts));
    scene.add(
      new THREE.Line(
        wireGeo,
        track(new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.6 })),
      ),
    );
  }

  // 2. Build Architectural Upright 3D Train Stations across Jakarta
  for (const item of stationWorldPos) {
    const { st, y, lineId } = item;
    if (builtStations.has(st.id)) continue;
    builtStations.add(st.id);

    const curveData = lineCurves.get(lineId);
    if (!curveData) continue;

    let bestT = 0;
    let bestD = Infinity;
    for (let s = 0; s <= 100; s++) {
      const p = curveData.curve.getPointAt(s / 100);
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d < bestD) {
        bestD = d;
        bestT = s / 100;
      }
    }
    const tan = curveData.curve.getTangentAt(bestT);
    const stAng = Math.atan2(tan.x, tan.z);

    const sg = new THREE.Group();
    sg.position.set(st.x, y, st.z);
    sg.rotation.y = stAng;

    const pLen = st.isMajor ? 58 : 34;
    const pWid = st.isMajor ? 5.2 : 3.4;
    const roofColor = st.isKai
      ? 0x1d4ed8
      : st.lines.includes('mrt_ns')
        ? 0x0284c7
        : st.lines.includes('krl_bogor')
          ? 0xb91c1c
          : 0x0f766e;

    // Side passenger platforms + beveled soffit support beams + yellow tactile edges
    for (const sx of [-1, 1]) {
      const plat = new THREE.Mesh(track(new THREE.BoxGeometry(pWid, 1.05, pLen)), platformMat);
      plat.position.set(sx * (2.6 + pWid * 0.5), 0.45, 0);
      sg.add(plat);
      const beam = new THREE.Mesh(track(new THREE.BoxGeometry(pWid * 0.72, 0.75, pLen - 1)), viaductCapMat);
      beam.position.set(sx * (2.6 + pWid * 0.42), -0.4, 0);
      sg.add(beam);
      const edge = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 1.08, pLen)), tactileYellowMat);
      edge.position.set(sx * 2.75, 0.46, 0);
      sg.add(edge);
      for (let cz = -pLen * 0.4; cz <= pLen * 0.4 + 0.1; cz += pLen * 0.4) {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.22, 5.2, 8)), catenaryMat);
        col.position.set(sx * (2.6 + pWid * 0.55), 3.3, cz);
        sg.add(col);
      }
    }

    // Upright Barrel-Vault Curved Arch Station Canopy (-Math.PI/2 maps +Z upward to +Y!)
    const archR = st.isMajor ? 10.6 : 7.8;
    const canopyGeo = track(
      new THREE.CylinderGeometry(
        archR,
        archR,
        pLen + 2,
        18,
        1,
        true,
        -0.86,
        1.72,
      ),
    );
    canopyGeo.rotateX(-Math.PI / 2);
    const canopyMat = track(
      new THREE.MeshStandardMaterial({
        color: roofColor,
        roughness: 0.34,
        metalness: 0.32,
        side: THREE.DoubleSide,
      }),
    );
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, -1.35, 0);
    canopy.castShadow = true;
    sg.add(canopy);

    // Sculptural curved steel arch truss ribs spanning over platforms
    for (let cz = -pLen * 0.45; cz <= pLen * 0.45 + 0.1; cz += pLen * 0.45) {
      const rib = new THREE.Mesh(
        track(new THREE.TorusGeometry(archR - 0.15, 0.18, 8, 22, 1.72)),
        catenaryMat,
      );
      rib.position.set(0, -1.35, cz);
      rib.rotation.z = Math.PI * 0.5 - 0.86;
      sg.add(rib);
    }

    // Translucent glass windbreak end gables & crisp Jakarta station signage
    if (st.isMajor) {
      for (const gz of [-pLen * 0.5, pLen * 0.5]) {
        const glass = new THREE.Mesh(track(new THREE.BoxGeometry(12.8, 3.0, 0.16)), stationGlassMat);
        glass.position.set(0, 6.2, gz);
        sg.add(glass);
      }
      const signTex = track(
        createHighwaySignTexture(
          `ST. ${st.name.toUpperCase()}`,
          st.isKai ? 'KAI ANTAR KOTA & KRL' : st.lines.includes('mrt_ns') ? 'MRT JAKARTA' : 'KRL COMMUTER LINE',
          st.isKai ? '#1e3a8a' : '#7f1d1d',
          maxAniso,
        ),
      );
      const signMat = track(new THREE.MeshBasicMaterial({ map: signTex }));
      for (const gz of [-pLen * 0.5 - 0.35, pLen * 0.5 + 0.35]) {
        const sign = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 2.5, 0.25)), signMat);
        sign.position.set(0, 7.6, gz);
        if (gz < 0) sign.rotation.y = Math.PI;
        sg.add(sign);
      }
    }

    // Architectural curved glass & concrete concourse elevator atrium (strictly off roads!)
    if (y > 2.0 && !isPointNearAnyRoad(st.x, st.z, 6.5)) {
      const lobbyCore = new THREE.Mesh(
        track(new THREE.CylinderGeometry(4.4, 5.2, y - 0.6, 12)),
        viaductCapMat,
      );
      lobbyCore.position.set(0, -y * 0.5 - 0.2, 0);
      sg.add(lobbyCore);
      const glassAtrium = new THREE.Mesh(
        track(new THREE.CylinderGeometry(4.8, 5.4, y * 0.62, 12, 1, true)),
        stationGlassMat,
      );
      glassAtrium.position.set(0, -y * 0.65, 0);
      sg.add(glassAtrium);
      const entranceRing = new THREE.Mesh(
        track(new THREE.CylinderGeometry(6.8, 7.2, 0.55, 16)),
        canopyMat,
      );
      entranceRing.position.set(0, -y + 3.4, 0);
      sg.add(entranceRing);
    }

    scene.add(sg);
  }

  // 3. Spawn Active Autonomous Multi-Car Trains across all 6 Jakarta rail lines
  const aiTrains: ActiveTrain[] = [];
  for (const line of RAIL_LINES) {
    const cd = lineCurves.get(line.id);
    if (!cd) continue;
    for (let i = 0; i < line.trainCount; i++) {
      const startDist = ((i + 0.25) / line.trainCount) * (cd.length * 0.82) + 25;
      const tr = buildTrainSet(line, cd.curve, cd.length, false, Math.min(cd.length - 30, startDist));
      tr.dir = i % 2 === 0 ? 1 : -1;
      aiTrains.push(tr);
    }
  }

  // 4. Dedicated Player-Controlled Train (for "1. Mode Kereta Api")
  let playerEnabled = false;
  let playerLineId: RailLineId = 'krl_bogor';
  let playerTrain: ActiveTrain | null = null;
  let playerStopsServed = 0;
  let playerPassengers = 42;
  let lastServedStationId = '';
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _carPos = new THREE.Vector3();
  const _carTan = new THREE.Vector3();

  const destroyTrain = (tr: ActiveTrain) => {
    for (const c of tr.cars) {
      scene.remove(c);
    }
  };

  const setPlayerLine = (lineId: RailLineId) => {
    playerLineId = lineId;
    const cd = lineCurves.get(lineId) || lineCurves.get('krl_bogor');
    if (!cd) return;
    if (playerTrain) destroyTrain(playerTrain);
    playerTrain = buildTrainSet(cd.def, cd.curve, cd.length, true, Math.min(cd.length * 0.26, 220));
    playerTrain.speedMs = 0;
    playerTrain.dir = 1;
    playerTrain.cars.forEach((c) => (c.visible = playerEnabled));
    lastServedStationId = '';
  };
  setPlayerLine('krl_bogor');

  const setPlayerEnabled = (enabled: boolean) => {
    playerEnabled = enabled;
    if (playerTrain) {
      playerTrain.cars.forEach((c) => (c.visible = enabled));
    }
  };

  const setCustomTrainGlb = (template: THREE.Group | null) => {
    customTrainGlbTemplate = template;
    const prevDist = playerTrain ? playerTrain.distance : 220;
    const prevDir = playerTrain ? playerTrain.dir : 1;
    const cd = lineCurves.get(playerLineId) || lineCurves.get('krl_bogor');
    if (!cd) return;
    if (playerTrain) destroyTrain(playerTrain);
    playerTrain = buildTrainSet(cd.def, cd.curve, cd.length, true, prevDist);
    playerTrain.dir = prevDir;
    playerTrain.cars.forEach((c) => (c.visible = playerEnabled));
  };

  const toggleDoors = (): boolean => {
    if (!playerTrain) return false;
    if (Math.abs(playerTrain.speedMs) > 1.2) return playerTrain.doorsOpen;
    playerTrain.doorsOpen = !playerTrain.doorsOpen;
    return playerTrain.doorsOpen;
  };

  const placeTrainCars = (tr: ActiveTrain) => {
    const isLoop = Boolean(tr.lineDef.closedLoop);
    for (let i = 0; i < tr.cars.length; i++) {
      const rawDist = tr.distance - tr.dir * i * tr.carSpacing;
      const carDist = isLoop
        ? ((rawDist % tr.length) + tr.length) % tr.length
        : THREE.MathUtils.clamp(rawDist, 1, tr.length - 1);
      const u = carDist / tr.length;
      tr.curve.getPointAt(u, _carPos);
      tr.curve.getTangentAt(u, _carTan);
      const car = tr.cars[i];
      car.position.copy(_carPos);
      const dirX = _carTan.x * tr.dir;
      const dirZ = _carTan.z * tr.dir;
      car.rotation.y = Math.atan2(dirX, dirZ);

      const [ld, rd] = tr.doorMeshPairs[i];
      const slide = tr.doorsOpen ? 0.65 : 0;
      ld.position.z = slide;
      rd.position.z = slide;
    }
  };

  const getNearestAheadStation = (
    tr: ActiveTrain,
  ): { station: RailStation | null; distM: number } => {
    const uHead = THREE.MathUtils.clamp(tr.distance / tr.length, 0, 1);
    tr.curve.getPointAt(uHead, _pos);
    let bestSt: RailStation | null = null;
    let bestD = Infinity;
    for (const id of tr.lineDef.stationIds) {
      const st = STATION_MAP[id];
      if (!st) continue;
      const d = Math.hypot(st.x - _pos.x, st.z - _pos.z);
      if (d < bestD) {
        bestD = d;
        bestSt = st;
      }
    }
    return { station: bestSt, distM: Math.round(bestD) };
  };

  const getPlayerCameraAnchor = (
    mode: 'chase' | 'cockpit' | 'cinematic' | 'overhead',
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
    time: number,
  ) => {
    if (!playerTrain) return;
    const u = THREE.MathUtils.clamp(playerTrain.distance / playerTrain.length, 0.01, 0.99);
    playerTrain.curve.getPointAt(u, _pos);
    playerTrain.curve.getTangentAt(u, _tan);
    const fx = _tan.x * playerTrain.dir;
    const fz = _tan.z * playerTrain.dir;
    const rx = -fz;
    const rz = fx;

    if (mode === 'cockpit') {
      outPos.set(_pos.x + fx * 6.8, _pos.y + 2.65, _pos.z + fz * 6.8);
      outLook.set(_pos.x + fx * 42, _pos.y + 2.0, _pos.z + fz * 42);
    } else if (mode === 'overhead') {
      outPos.set(_pos.x - fx * 12, _pos.y + 52, _pos.z - fz * 12);
      outLook.set(_pos.x + fx * 6, _pos.y + 1.5, _pos.z + fz * 6);
    } else if (mode === 'cinematic') {
      const sway = Math.sin(time * 0.35) * 6;
      outPos.set(_pos.x - fx * 16 + rx * (12 + sway * 0.5), _pos.y + 8.5, _pos.z - fz * 16 + rz * (12 + sway * 0.5));
      outLook.set(_pos.x + fx * 8, _pos.y + 2.4, _pos.z + fz * 8);
    } else {
      outPos.set(_pos.x - fx * 26 + rx * 4.2, _pos.y + 9.2, _pos.z - fz * 26 + rz * 4.2);
      outLook.set(_pos.x + fx * 12, _pos.y + 2.2, _pos.z + fz * 12);
    }
  };

  const update = (
    dt: number,
    _time: number,
    weather: WeatherConfig,
    playerInput?: { throttle: boolean; brake: boolean },
  ): TrainHudState => {
    headlightMat.emissiveIntensity = weather.defaultLightsOn ? 3.5 : 1.1;

    for (const tr of aiTrains) {
      if (tr.lineDef.closedLoop) {
        tr.distance = ((tr.distance + tr.dir * tr.speedMs * dt) % tr.length + tr.length) % tr.length;
      } else {
        const trainSpan = tr.carSpacing * Math.max(0, tr.cars.length - 1);
        const pad = 10;
        const minHead = tr.dir === 1 ? trainSpan + pad : pad;
        const maxHead = tr.dir === 1 ? tr.length - pad : tr.length - trainSpan - pad;
        tr.distance += tr.dir * tr.speedMs * dt;
        if (tr.dir === 1 && tr.distance >= maxHead) {
          tr.distance = Math.max(pad, maxHead - trainSpan);
          tr.dir = -1;
        } else if (tr.dir === -1 && tr.distance <= minHead) {
          tr.distance = Math.min(tr.length - pad, minHead + trainSpan);
          tr.dir = 1;
        }
      }
      placeTrainCars(tr);
    }

    let headX = 0;
    let headZ = 0;
    let headAng = 0;
    let nextName = 'Gambir';
    let nextDist = 0;
    let atStation = false;

    if (playerTrain) {
      if (playerEnabled && playerInput) {
        const accel = playerTrain.doorsOpen ? 0 : 7.8;
        if (playerInput.throttle && !playerTrain.doorsOpen) {
          playerTrain.speedMs = Math.min(34, playerTrain.speedMs + accel * dt);
        } else if (playerInput.brake) {
          playerTrain.speedMs = Math.max(0, playerTrain.speedMs - 14.5 * dt);
        } else {
          playerTrain.speedMs = Math.max(0, playerTrain.speedMs - 2.1 * dt);
        }

        playerTrain.distance += playerTrain.dir * playerTrain.speedMs * dt;
        if (playerTrain.lineDef.closedLoop) {
          playerTrain.distance =
            ((playerTrain.distance % playerTrain.length) + playerTrain.length) % playerTrain.length;
        } else {
          const trainSpan = playerTrain.carSpacing * Math.max(0, playerTrain.cars.length - 1);
          const pad = 6;
          if (playerTrain.dir === 1 && playerTrain.distance >= playerTrain.length - pad) {
            playerTrain.distance = Math.max(pad, playerTrain.length - pad - trainSpan);
            playerTrain.speedMs = 0;
            playerTrain.dir = -1;
          } else if (playerTrain.dir === -1 && playerTrain.distance <= pad) {
            playerTrain.distance = Math.min(playerTrain.length - pad, pad + trainSpan);
            playerTrain.speedMs = 0;
            playerTrain.dir = 1;
          }
        }
      }
      placeTrainCars(playerTrain);

      const u = THREE.MathUtils.clamp(playerTrain.distance / playerTrain.length, 0, 1);
      playerTrain.curve.getPointAt(u, _pos);
      playerTrain.curve.getTangentAt(u, _tan);
      headX = _pos.x;
      headZ = _pos.z;
      headAng = Math.atan2(-_tan.x * playerTrain.dir, -_tan.z * playerTrain.dir);

      const near = getNearestAheadStation(playerTrain);
      if (near.station) {
        nextName = near.station.name;
        nextDist = near.distM;
        atStation = near.distM < 36;
        if (
          atStation &&
          playerTrain.doorsOpen &&
          Math.abs(playerTrain.speedMs) < 0.8 &&
          lastServedStationId !== near.station.id
        ) {
          lastServedStationId = near.station.id;
          playerStopsServed += 1;
          playerPassengers += 18 + Math.floor(Math.random() * 24);
        }
      }
    }

    return {
      lineId: playerLineId,
      lineName: playerTrain ? playerTrain.lineDef.name : 'KRL Lin Bogor',
      speedKmh: playerTrain ? Math.round(playerTrain.speedMs * 3.6) : 0,
      direction: playerTrain ? playerTrain.dir : 1,
      x: headX,
      z: headZ,
      heading: headAng,
      nextStationName: nextName,
      nextStationDistM: nextDist,
      atStation,
      doorsOpen: playerTrain ? playerTrain.doorsOpen : false,
      stopsServed: playerStopsServed,
      passengers: playerPassengers,
    };
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
  };

  return {
    lineCurves,
    playerTrain,
    getPlayerCameraAnchor,
    setPlayerLine,
    setPlayerEnabled,
    setCustomTrainGlb,
    toggleDoors,
    update,
    dispose,
  };
}
