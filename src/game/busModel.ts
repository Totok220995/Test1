import * as THREE from 'three';
import {
  createBusBumpTexture,
  createBusLiveryTexture,
  createContactShadowTexture,
  createDashboardTexture,
  createHeadlightBeamTexture,
  createHeadlightGroundPoolTexture,
  createLedSignTexture,
  createLightPoolTexture,
  createPlateTexture,
  createWindowGridAlphaTexture,
} from './textures';
import { LIVERIES, type BlinkerMode, type LiveryId } from './types';

export interface BusRig {
  root: THREE.Group;
  body: THREE.Group;
  wheelsFrontLeft: THREE.Group;
  wheelsFrontRight: THREE.Group;
  wheelSpins: THREE.Object3D[];
  steeringWheel: THREE.Group;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  headlightBeams: THREE.Mesh[];
  headlightMats: THREE.MeshStandardMaterial[];
  brakeLightMat: THREE.MeshStandardMaterial;
  tailLightMat: THREE.MeshStandardMaterial;
  leftBlinkerMat: THREE.MeshStandardMaterial;
  rightBlinkerMat: THREE.MeshStandardMaterial;
  interiorLedMat: THREE.MeshStandardMaterial;
  sideBodyMat: THREE.MeshPhysicalMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshPhysicalMaterial;
  ledSignMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshStandardMaterial;
  teloletGlowMat: THREE.MeshStandardMaterial;
  headlightSpotLeft: THREE.SpotLight;
  headlightSpotRight: THREE.SpotLight;
  setCustomGlb: (model: THREE.Group | null) => void;
  applyLivery: (id: LiveryId) => void;
  updateVisuals: (opts: {
    dt: number;
    time: number;
    speedMs: number;
    steerAngle: number;
    pitch: number;
    roll: number;
    lightsOn: boolean;
    highBeam: boolean;
    braking: boolean;
    wipersOn: boolean;
    blinker: BlinkerMode;
    blinkerPulse: boolean;
    isDark: boolean;
    teloletActive: boolean;
  }) => void;
  dispose: () => void;
}

/**
 * Helper: Build a smooth rounded 2D rectangle shape in XY.
 */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/**
 * Helper: Build a smooth sculpted tire cross-section using LatheGeometry.
 */
function createSculptedTireGeo(outerR: number, innerR: number, width: number): THREE.LatheGeometry {
  const hw = width / 2;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(innerR, -hw + 0.03),
    new THREE.Vector2(innerR + 0.08, -hw),
    new THREE.Vector2(outerR - 0.08, -hw),
    new THREE.Vector2(outerR - 0.025, -hw + 0.025),
    new THREE.Vector2(outerR, -hw + 0.065),
    new THREE.Vector2(outerR, hw - 0.065),
    new THREE.Vector2(outerR - 0.025, hw - 0.025),
    new THREE.Vector2(outerR - 0.08, hw),
    new THREE.Vector2(innerR + 0.08, hw),
    new THREE.Vector2(innerR, hw - 0.03),
    new THREE.Vector2(innerR, -hw + 0.03),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI / 2); // Align axle along X
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: Build a concave machined Alcoa dish rim using LatheGeometry.
 */
function createAlcoaRimGeo(radius: number, width: number): THREE.LatheGeometry {
  const hw = width / 2;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.06, -hw * 0.4),
    new THREE.Vector2(0.11, -hw * 0.4),
    new THREE.Vector2(0.14, hw * 0.2),
    new THREE.Vector2(radius * 0.72, hw * 0.65),
    new THREE.Vector2(radius * 0.9, hw * 0.88),
    new THREE.Vector2(radius, hw * 0.92),
    new THREE.Vector2(radius, hw * 0.68),
    new THREE.Vector2(radius * 0.85, hw * 0.55),
    new THREE.Vector2(radius * 0.7, -hw * 0.5),
    new THREE.Vector2(0.06, -hw * 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 32);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: Build a flared acoustic Telolet Basuri trumpet bell using LatheGeometry.
 */
function createTrumpetBellGeo(length: number, bellR: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.015, 0),
    new THREE.Vector2(0.018, length * 0.35),
    new THREE.Vector2(0.025, length * 0.62),
    new THREE.Vector2(0.042, length * 0.82),
    new THREE.Vector2(bellR * 0.85, length * 0.94),
    new THREE.Vector2(bellR, length),
    new THREE.Vector2(bellR - 0.008, length),
    new THREE.Vector2(0.012, length * 0.35),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.rotateX(-Math.PI / 2); // Point forward along -Z
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build a seamless, deeply beveled SHD coach hull side profile (facing -Z after rotateY).
 * Shape is drawn in XY where +X = rear (+Z in world), -X = front (-Z in world), +Y = up.
 */
function createCoachHullGeo(width: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Start at front bottom chin (left = -X = world -Z)
  s.moveTo(-5.85, 0.54);

  // Front wheel arch cutout (around x = -3.55)
  s.lineTo(-4.26, 0.54);
  s.absarc(-3.55, 0.52, 0.67, Math.PI, 0, true);

  // Lower body skirt to rear dual-axle wheel arch cutout (x = +2.45 .. +3.85)
  s.lineTo(1.74, 0.54);
  s.absarc(2.45, 0.52, 0.67, Math.PI, 0, true);
  s.lineTo(3.16, 0.54);
  s.absarc(3.85, 0.52, 0.67, Math.PI, 0, true);

  // Rear lower skirt up into sculpted rear diffuser & tail fascia
  s.lineTo(5.65, 0.56);
  s.quadraticCurveTo(6.02, 0.62, 6.02, 1.02);
  s.lineTo(6.02, 3.16);
  s.bezierCurveTo(6.02, 3.58, 5.74, 3.74, 5.2, 3.74);

  // Smooth aerodynamic arched SHD roof crown
  s.lineTo(-4.45, 3.74);
  s.bezierCurveTo(-5.25, 3.74, -5.68, 3.52, -5.84, 3.04);

  // Raked double-glass panoramic front windshield slope
  s.bezierCurveTo(-5.98, 2.55, -6.08, 2.02, -6.08, 1.48);

  // Sculpted rounded front nose curving cleanly into lower bumper chin
  s.bezierCurveTo(-6.08, 0.85, -6.06, 0.56, -5.85, 0.54);

  const depth = width - 0.36; // account for left+right bevel thickness
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSegments: 7,
    steps: 2,
    bevelSize: 0.14,
    bevelThickness: 0.18,
    curveSegments: 28,
  });

  // Center along Z (extrusion depth) then rotate Y by -PI/2 so shape -X points to world -Z!
  // Wait: rotating Y by +PI/2 maps +X -> -Z, whereas -PI/2 maps +X -> +Z and -X -> -Z!
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a curved aerodynamic AC pod geometry via beveled ExtrudeGeometry.
 */
function createAeroAcPodGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-1.35, 0);
  s.lineTo(1.35, 0);
  s.quadraticCurveTo(1.52, 0.04, 1.45, 0.22);
  s.quadraticCurveTo(1.22, 0.34, 0.85, 0.34);
  s.lineTo(-0.85, 0.34);
  s.quadraticCurveTo(-1.32, 0.34, -1.48, 0.16);
  s.quadraticCurveTo(-1.52, 0.02, -1.35, 0);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.56,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.07,
    bevelThickness: 0.08,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.78);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createIndonesianBus(maxAniso: number, initialLivery: LiveryId): BusRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const W = 2.52;
  const L = 12.0;

  const initConfig = LIVERIES[initialLivery];
  let currentLiveryTex = createBusLiveryTexture(initConfig, maxAniso);
  let currentLedTex = createLedSignTexture(initConfig.destination, maxAniso);
  let currentPlateTex = createPlateTexture(initConfig.plate, maxAniso);
  const windowGridTex = track(createWindowGridAlphaTexture(maxAniso));
  const dashTex = track(createDashboardTexture(maxAniso));
  const shadowTex = track(createContactShadowTexture());
  const busBumpTex = track(createBusBumpTexture(maxAniso));
  const headlightPoolTex = track(createLightPoolTexture('rgba(255,244,205,0.55)', 'rgba(255,220,150,0.18)'));
  const brakePoolTex = track(createLightPoolTexture('rgba(255,48,48,0.58)', 'rgba(220,38,38,0.18)'));

  // Ground AO Contact Shadow & Wet-Road Headlight/Brake Reflection Pools
  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W * 1.54, L * 1.24)),
    track(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8 })),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const headGroundTex = track(createHeadlightGroundPoolTexture());
  const headPoolMat = track(
    new THREE.MeshBasicMaterial({
      map: headGroundTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.52,
    }),
  );
  const headPool = new THREE.Mesh(track(new THREE.PlaneGeometry(10.8, 28)), headPoolMat);
  headPool.rotation.x = -Math.PI / 2;
  headPool.position.set(0, 0.052, -L / 2 - 13.8);
  root.add(headPool);

  const brakePoolMat = track(
    new THREE.MeshBasicMaterial({
      map: brakePoolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.4,
    }),
  );
  const brakePool = new THREE.Mesh(track(new THREE.PlaneGeometry(5.8, 8.8)), brakePoolMat);
  brakePool.rotation.x = -Math.PI / 2;
  brakePool.position.set(0, 0.038, L / 2 + 3.8);
  root.add(brakePool);

  // Automotive Clearcoat PBR Materials (Blender Cycles car-paint inspired!)
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initConfig.primary,
      metalness: 0.44,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.75,
    }),
  );

  const sideBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      map: currentLiveryTex,
      bumpMap: busBumpTex,
      bumpScale: 0.016,
      metalness: 0.36,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.045,
      envMapIntensity: 1.65,
    }),
  );

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initConfig.secondary,
      metalness: 0.54,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0a1424,
      metalness: 0.22,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.78,
    }),
  );

  const sideGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      map: windowGridTex,
      color: 0x162638,
      metalness: 0.24,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.95,
    }),
  );

  const chromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xedf2f7,
      metalness: 0.98,
      roughness: 0.08,
      clearcoat: 0.6,
      envMapIntensity: 1.85,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14171f,
      metalness: 0.28,
      roughness: 0.55,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x141519,
      metalness: 0.06,
      roughness: 0.84,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5db, emissiveIntensity: 3.4, roughness: 0.08 }),
  );
  const fogLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xffd275, emissiveIntensity: 2.4, roughness: 0.12 }),
  );
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 1.2, roughness: 0.18 }),
  );
  const tailLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xdc2626, emissiveIntensity: 1.6, roughness: 0.18 }),
  );
  const leftBlinkerMat = track(
    new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0.0, roughness: 0.22 }),
  );
  const rightBlinkerMat = track(
    new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0.0, roughness: 0.22 }),
  );
  const interiorLedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffedd5, emissive: 0xfbbf24, emissiveIntensity: 0.3, roughness: 0.25 }),
  );
  const ledSignMat = track(
    new THREE.MeshStandardMaterial({
      map: currentLedTex,
      emissiveMap: currentLedTex,
      emissive: 0xffaa22,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
  );
  const plateMat = track(new THREE.MeshStandardMaterial({ map: currentPlateTex, roughness: 0.3, metalness: 0.2 }));
  const teloletGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 0.0, roughness: 0.2 }),
  );

  // 1. SINGLE SEAMLESS SCULPTED BEVELED HULL (no boxy stacked bricks!)
  const mainHull = new THREE.Mesh(track(createCoachHullGeo(W)), paintMat);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  body.add(mainHull);

  // Smooth dark recessed chassis underbody between wheel axles
  const underBody = new THREE.Mesh(
    track(new THREE.ExtrudeGeometry(createRoundedRectShape(W - 0.32, 0.28, 0.1), { depth: 10.6, bevelEnabled: false })),
    darkTrimMat,
  );
  underBody.position.set(0, 0.56, -5.3);
  body.add(underBody);

  // Seamless flush side livery skin panels along both coach flanks (follows body beltline cleanly)
  const sidePanelGeo = track(new THREE.PlaneGeometry(11.1, 1.56));
  const sidePanelLeft = new THREE.Mesh(sidePanelGeo, sideBodyMat);
  sidePanelLeft.position.set(-W / 2 - 0.008, 1.54, 0.08);
  sidePanelLeft.rotation.y = -Math.PI / 2;
  body.add(sidePanelLeft);

  const sidePanelRight = new THREE.Mesh(sidePanelGeo, sideBodyMat);
  sidePanelRight.position.set(W / 2 + 0.008, 1.54, 0.08);
  sidePanelRight.rotation.y = Math.PI / 2;
  body.add(sidePanelRight);

  // Curved tinted panoramic passenger side windows with rounded corners
  const sideWinGeo = track(new THREE.ShapeGeometry(createRoundedRectShape(10.65, 1.12, 0.26), 16));
  // Remap UVs to 0..1 across shape width/height
  const uv = sideWinGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) + 5.325) / 10.65, (uv.getY(i) + 0.56) / 1.12);
  }
  const sideWinL = new THREE.Mesh(sideWinGeo, sideGlassMat);
  sideWinL.position.set(-W / 2 - 0.012, 2.94, 0.12);
  sideWinL.rotation.y = -Math.PI / 2;
  body.add(sideWinL);

  const sideWinR = new THREE.Mesh(sideWinGeo, sideGlassMat);
  sideWinR.position.set(W / 2 + 0.012, 2.94, 0.12);
  sideWinR.rotation.y = Math.PI / 2;
  body.add(sideWinR);

  // Sleek continuous chrome window beltline trim molding wrapping both flanks
  for (const sx of [-1, 1]) {
    const beltCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (W / 2 + 0.015), 2.34, -5.55),
      new THREE.Vector3(sx * (W / 2 + 0.015), 2.38, -2.5),
      new THREE.Vector3(sx * (W / 2 + 0.015), 2.38, 4.9),
      new THREE.Vector3(sx * (W / 2 + 0.015), 2.52, 5.75),
    ]);
    const beltTube = new THREE.Mesh(track(new THREE.TubeGeometry(beltCurve, 28, 0.024, 8, false)), chromeMat);
    body.add(beltTube);

    // Sculpted wheel-arch fender flare collars wrapping all 3 wheels per side!
    for (const wz of [-3.55, 2.45, 3.85]) {
      const flare = new THREE.Mesh(track(new THREE.TorusGeometry(0.68, 0.048, 10, 24, Math.PI)), darkTrimMat);
      flare.rotation.y = Math.PI / 2;
      flare.position.set(sx * (W / 2 - 0.02), 0.52, wz);
      body.add(flare);
    }

    // Smooth curved lower accent side-skirt molding
    const skirtBar = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (W / 2 + 0.012), 0.72, -2.75),
        new THREE.Vector3(sx * (W / 2 + 0.012), 0.72, 1.65),
      ]), 8, 0.032, 8, false)),
      accentMat,
    );
    body.add(skirtBar);
  }

  // 2. Sculpted Curved Double-Glass Front Windshield & Iconic "Topi Jetbus 5" Visor
  // Slightly curved glass planes via extruded curved arc
  const curvedGlassArc = (width: number, height: number, curveDepth: number) => {
    const g = new THREE.PlaneGeometry(width, height, 20, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const nx = x / (width / 2);
      const zCurve = (1 - nx * nx) * curveDepth;
      pos.setZ(i, zCurve);
    }
    g.computeVertexNormals();
    return g;
  };

  const lowerWindshield = new THREE.Mesh(track(curvedGlassArc(W - 0.24, 1.04, 0.16)), glassMat);
  lowerWindshield.position.set(0, 2.18, -L / 2 - 0.04);
  lowerWindshield.rotation.y = Math.PI;
  lowerWindshield.rotation.x = 0.06;
  body.add(lowerWindshield);

  const upperWindshield = new THREE.Mesh(track(curvedGlassArc(W - 0.28, 0.68, 0.18)), glassMat);
  upperWindshield.position.set(0, 3.16, -L / 2 + 0.12);
  upperWindshield.rotation.y = Math.PI;
  upperWindshield.rotation.x = 0.22;
  body.add(upperWindshield);

  // Curved sculpted "Topi" visor band wrapping across front face
  const topiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W / 2 - 0.01, 2.74, -5.68),
    new THREE.Vector3(-0.7, 2.79, -6.16),
    new THREE.Vector3(0, 2.81, -6.24),
    new THREE.Vector3(0.7, 2.79, -6.16),
    new THREE.Vector3(W / 2 + 0.01, 2.74, -5.68),
  ]);
  const topiVisor = new THREE.Mesh(track(new THREE.TubeGeometry(topiCurve, 28, 0.115, 14, false)), accentMat);
  topiVisor.scale.set(1, 0.9, 1.15);
  topiVisor.castShadow = true;
  body.add(topiVisor);

  // Glowing chrome eyebrow bar running neatly under the Topi
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W / 2 + 0.08, 2.66, -5.82),
    new THREE.Vector3(-0.6, 2.70, -6.23),
    new THREE.Vector3(0, 2.72, -6.30),
    new THREE.Vector3(0.6, 2.70, -6.23),
    new THREE.Vector3(W / 2 - 0.08, 2.66, -5.82),
  ]);
  body.add(new THREE.Mesh(track(new THREE.TubeGeometry(browCurve, 24, 0.022, 10, false)), chromeMat));

  // Front LED destination matrix sign behind curved upper glass
  const ledSign = new THREE.Mesh(track(curvedGlassArc(1.52, 0.26, 0.08)), ledSignMat);
  ledSign.position.set(0, 3.28, -L / 2 + 0.02);
  ledSign.rotation.y = Math.PI;
  ledSign.rotation.x = 0.2;
  body.add(ledSign);

  // Rounded front bumper lip & layered curved chrome grille slats
  const bumperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W / 2 + 0.04, 0.56, -5.78),
    new THREE.Vector3(-0.75, 0.55, -6.18),
    new THREE.Vector3(0, 0.54, -6.25),
    new THREE.Vector3(0.75, 0.55, -6.18),
    new THREE.Vector3(W / 2 - 0.04, 0.56, -5.78),
  ]);
  body.add(new THREE.Mesh(track(new THREE.TubeGeometry(bumperLipCurve, 28, 0.12, 12, false)), darkTrimMat));

  for (const [gy, gw, gz] of [
    [1.04, 1.48, -6.24],
    [0.86, 1.24, -6.26],
    [0.70, 0.98, -6.26],
  ]) {
    const gc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-gw / 2, gy, gz + 0.08),
      new THREE.Vector3(0, gy, gz),
      new THREE.Vector3(gw / 2, gy, gz + 0.08),
    ]);
    body.add(new THREE.Mesh(track(new THREE.TubeGeometry(gc, 16, 0.02, 8, false)), chromeMat));
  }

  // Front & Rear Indonesian Plates
  const frontPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.56, 0.17)), plateMat);
  frontPlate.position.set(0, 0.58, -6.34);
  frontPlate.rotation.y = Math.PI;
  body.add(frontPlate);

  const rearPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.56, 0.17)), plateMat);
  rearPlate.position.set(0, 0.78, 6.21);
  body.add(rearPlate);

  // 3. Detailed Interior Cockpit (visible in Kokpit camera & through front glass!)
  const interiorGroup = new THREE.Group();
  body.add(interiorGroup);

  const dashGeo = track(new THREE.ExtrudeGeometry(createRoundedRectShape(W - 0.36, 0.52, 0.12), {
    depth: 0.72,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.05,
    bevelThickness: 0.05,
  }));
  const dashBase = new THREE.Mesh(dashGeo, darkTrimMat);
  dashBase.position.set(0, 1.88, -L / 2 + 0.25);
  interiorGroup.add(dashBase);

  const dashCluster = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.86, 0.28)),
    track(new THREE.MeshBasicMaterial({ map: dashTex })),
  );
  dashCluster.position.set(0.58, 2.04, -L / 2 + 1.03);
  dashCluster.rotation.x = -0.35;
  interiorGroup.add(dashCluster);

  // Right-hand-drive steering wheel (+X side!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.62, 2.14, -L / 2 + 1.2);
  steeringWheel.rotation.x = -0.68;
  steeringWheel.add(new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.026, 14, 32)), darkTrimMat));
  const wheelHub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.068, 0.048, 20)), darkTrimMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheel.add(wheelHub);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.21, 0.022)), chromeMat);
    const a = (i * Math.PI * 2) / 3 + Math.PI / 2;
    spoke.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
    spoke.rotation.z = a + Math.PI / 2;
    steeringWheel.add(spoke);
  }
  interiorGroup.add(steeringWheel);

  // Warm ambient interior ceiling light strips
  for (const sx of [-0.78, 0.78]) {
    const strip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 8.8, 8)), interiorLedMat);
    strip.rotation.x = Math.PI / 2;
    strip.position.set(sx, 3.52, 0.4);
    interiorGroup.add(strip);
  }

  // 4. Sculpted Exterior Details: Curved Tubular "Tanduk" Mirrors, Aero AC Pods, Flared Telolet Horns
  for (const sx of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (W / 2 - 0.04), 2.74, -5.5),
      new THREE.Vector3(sx * (W / 2 + 0.24), 2.9, -5.75),
      new THREE.Vector3(sx * (W / 2 + 0.34), 2.76, -5.85),
    ]);
    body.add(new THREE.Mesh(track(new THREE.TubeGeometry(armCurve, 18, 0.028, 10, false)), darkTrimMat));

    const mirrorHousing = new THREE.Mesh(
      track(
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.16, 0.56, 0.06), {
          depth: 0.14,
          bevelEnabled: true,
          bevelSegments: 4,
          bevelSize: 0.03,
          bevelThickness: 0.03,
        }),
      ),
      paintMat,
    );
    mirrorHousing.position.set(sx * (W / 2 + 0.34), 2.48, -5.92);
    mirrorHousing.castShadow = true;
    body.add(mirrorHousing);

    const mirrorBlink = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    mirrorBlink.position.set(sx * (W / 2 + 0.43), 2.48, -5.85);
    body.add(mirrorBlink);
  }

  // Dual animated windshield wipers
  const makeWiper = (x: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, 1.72, -L / 2 - 0.17);
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.018, 0.72, 8)), darkTrimMat);
    arm.position.y = 0.34;
    grp.add(arm);
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.024, 0.54, 0.022)), darkTrimMat);
    blade.position.set(0.04, 0.58, -0.01);
    grp.add(blade);
    body.add(grp);
    return grp;
  };
  const wiperLeft = makeWiper(-0.56);
  const wiperRight = makeWiper(0.32);

  // Sculpted aerodynamic rounded AC condenser pods
  const acPodGeo = track(createAeroAcPodGeo());
  for (const az of [-2.1, 2.55]) {
    const acPod = new THREE.Mesh(acPodGeo, paintMat);
    acPod.position.set(0, 3.85, az);
    acPod.castShadow = true;
    body.add(acPod);
  }

  // Flared Acoustic Chrome Klakson Telolet Basuri Trumpets (LatheGeometry!)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const len = 0.48 + i * 0.15;
      const bellGeo = track(createTrumpetBellGeo(len, 0.068));
      const horn = new THREE.Mesh(bellGeo, chromeMat);
      horn.position.set(side * (0.4 + i * 0.15), 3.92, -L / 2 + 1.1);
      body.add(horn);
      const mouthRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.064, 0.008, 10, 20)), teloletGlowMat);
      mouthRing.position.set(side * (0.4 + i * 0.15), 3.92, -L / 2 + 1.1 - len);
      body.add(mouthRing);
    }
  }

  // Curved rear spoiler wing
  const spoilerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W / 2 + 0.1, 3.74, 5.75),
    new THREE.Vector3(0, 3.84, 5.95),
    new THREE.Vector3(W / 2 - 0.1, 3.74, 5.75),
  ]);
  body.add(new THREE.Mesh(track(new THREE.TubeGeometry(spoilerCurve, 22, 0.075, 10, false)), accentMat));

  // Rear curved smoked upper glass
  const rearGlass = new THREE.Mesh(track(curvedGlassArc(W - 0.44, 0.72, -0.09)), glassMat);
  rearGlass.position.set(0, 3.04, 6.18);
  body.add(rearGlass);

  // Twin flared chrome exhaust pipes
  for (const ex of [-0.88, -0.72]) {
    const pipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.06, 0.36, 16)), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.38, 6.18);
    body.add(pipe);
  }

  // 5. Sculpted Headlights, Fog Lamps, Soft Feathered Light Beams & Rear Sequential Taillights
  const headlightBeams: THREE.Mesh[] = [];
  const beamGradTex = track(createHeadlightBeamTexture());
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      map: beamGradTex,
      color: 0xfff5d8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  for (const sx of [-1, 1]) {
    // Sleek angled LED headlamp bezel & glowing DRL blade
    const pod = new THREE.Mesh(
      track(
        new THREE.ExtrudeGeometry(createRoundedRectShape(0.56, 0.22, 0.09), {
          depth: 0.08,
          bevelEnabled: true,
          bevelSegments: 3,
          bevelSize: 0.02,
          bevelThickness: 0.02,
        }),
      ),
      darkTrimMat,
    );
    pod.position.set(sx * 0.88, 0.94, -6.22);
    pod.rotation.y = sx * -0.18;
    body.add(pod);

    const drl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8)), headlightMat);
    drl.rotation.z = Math.PI / 2 + sx * -0.14;
    drl.rotation.y = sx * -0.18;
    drl.position.set(sx * 0.88, 1.02, -6.27);
    body.add(drl);

    const projRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.072, 0.012, 10, 20)), chromeMat);
    projRing.position.set(sx * 0.82, 0.91, -6.28);
    projRing.rotation.y = sx * -0.18;
    body.add(projRing);

    const projLens = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 16, 12)), headlightMat);
    projLens.scale.set(1, 1, 0.45);
    projLens.position.set(sx * 0.82, 0.91, -6.26);
    body.add(projLens);

    const fogLens = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 14, 10)), fogLightMat);
    fogLens.scale.set(1, 1, 0.45);
    fogLens.position.set(sx * 0.96, 0.56, -6.24);
    body.add(fogLens);

    // Front amber blinker
    const fBlink = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.052, 12, 8)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    fBlink.scale.set(1.7, 0.7, 0.45);
    fBlink.position.set(sx * 1.06, 0.92, -6.20);
    body.add(fBlink);

    // Soft feathered headlight glare planes (crossed flat + gently angled, zero sharp triangle edges!)
    const beamPlaneGeo = track(new THREE.PlaneGeometry(2.6, 15.5, 1, 1));
    // Taper base near lamp to narrow lens width, widen forward toward -Z
    const bp = beamPlaneGeo.attributes.position;
    bp.setX(0, -2.1); // far top-left
    bp.setX(1, 2.1);  // far top-right
    bp.setX(2, -0.32); // near lamp bottom-left
    bp.setX(3, 0.32);  // near lamp bottom-right
    bp.needsUpdate = true;
    beamPlaneGeo.translate(0, 7.75, 0);
    beamPlaneGeo.rotateX(-Math.PI / 2 - 0.052);

    const beamH = new THREE.Mesh(beamPlaneGeo, beamMat);
    beamH.position.set(sx * 0.86, 0.86, -6.28);
    body.add(beamH);
    headlightBeams.push(beamH);

    // Subtle soft headlamp halo disc right in front of the lens
    const haloGeo = track(new THREE.PlaneGeometry(0.92, 0.92));
    const haloMat = track(
      new THREE.MeshBasicMaterial({
        map: headlightPoolTex,
        color: 0xfff4cf,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(sx * 0.82, 0.91, -6.34);
    halo.rotation.y = Math.PI;
    body.add(halo);
    headlightBeams.push(halo);

    // Curved rear vertical LED taillight blades
    const tailBladeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 1.08, 0.94, 6.18),
      new THREE.Vector3(sx * 1.12, 1.38, 6.21),
      new THREE.Vector3(sx * 1.04, 1.82, 6.19),
    ]);
    body.add(new THREE.Mesh(track(new THREE.TubeGeometry(tailBladeCurve, 14, 0.042, 10, false)), tailLightMat));

    const brakeBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 10)), brakeLightMat);
    brakeBar.position.set(sx * 0.94, 1.62, 6.20);
    body.add(brakeBar);

    const rBlink = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 10)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    rBlink.position.set(sx * 0.94, 1.16, 6.20);
    body.add(rBlink);
  }

  // High-mount sleek center brake LED strip
  const centerBrake = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 0.96, 10)), brakeLightMat);
  centerBrake.rotation.z = Math.PI / 2;
  centerBrake.position.set(0, 3.74, 6.02);
  body.add(centerBrake);

  // Subtle roof clearance marker lamps (iconic Indonesian coach detail)
  for (let i = -2; i <= 2; i++) {
    const marker = new THREE.Mesh(track(new THREE.SphereGeometry(0.034, 10, 8)), fogLightMat);
    marker.position.set(i * 0.42, 3.68, -5.82 + Math.abs(i) * 0.04);
    body.add(marker);
  }

  // Dynamic headlight SpotLights
  const headlightSpotLeft = new THREE.SpotLight(0xfff0cc, 35, 95, Math.PI / 5.2, 0.65, 1.4);
  headlightSpotLeft.position.set(-0.85, 0.92, -6.3);
  headlightSpotLeft.target.position.set(-0.5, 0.0, -42);
  body.add(headlightSpotLeft);
  body.add(headlightSpotLeft.target);

  const headlightSpotRight = new THREE.SpotLight(0xfff0cc, 35, 95, Math.PI / 5.2, 0.65, 1.4);
  headlightSpotRight.position.set(0.85, 0.92, -6.3);
  headlightSpotRight.target.position.set(0.5, 0.0, -42);
  body.add(headlightSpotRight);
  body.add(headlightSpotRight.target);

  // 6. Sculpted Deep-Dish Alcoa Wheels (LatheGeometry rubber sidewalls + machined rims!)
  const wheelSpins: THREE.Object3D[] = [];
  const wheelRadius = 0.52;
  const tireGeo = track(createSculptedTireGeo(wheelRadius, 0.31, 0.36));
  const rimGeo = track(createAlcoaRimGeo(0.32, 0.3));
  const hubGeo = track(new THREE.CylinderGeometry(0.11, 0.12, 0.34, 18));
  hubGeo.rotateZ(Math.PI / 2);

  const makeWheelMesh = (isRightSide: boolean) => {
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spin.add(tire);

    const rim = new THREE.Mesh(rimGeo, chromeMat);
    if (!isRightSide) rim.rotation.y = Math.PI;
    spin.add(rim);

    const hub = new THREE.Mesh(hubGeo, darkTrimMat);
    spin.add(hub);

    // Ventilation holes / chrome lug bolts around concave Alcoa dish
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const lug = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 8, 8)), chromeMat);
      lug.position.set(isRightSide ? 0.12 : -0.12, Math.sin(a) * 0.21, Math.cos(a) * 0.21);
      spin.add(lug);
    }

    wheelSpins.push(spin);
    return spin;
  };

  const wheelsFrontLeft = new THREE.Group();
  wheelsFrontLeft.position.set(-1.12, wheelRadius, -3.55);
  wheelsFrontLeft.add(makeWheelMesh(false));
  root.add(wheelsFrontLeft);

  const wheelsFrontRight = new THREE.Group();
  wheelsFrontRight.position.set(1.12, wheelRadius, -3.55);
  wheelsFrontRight.add(makeWheelMesh(true));
  root.add(wheelsFrontRight);

  const wheelGroups: THREE.Group[] = [wheelsFrontLeft, wheelsFrontRight];
  for (const rz of [2.45, 3.85]) {
    for (const sx of [-1, 1]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(sx * 1.12, wheelRadius, rz);
      wGrp.add(makeWheelMesh(sx > 0));
      root.add(wGrp);
      wheelGroups.push(wGrp);
    }
  }

  const defaultBodyVisuals = body.children.filter(
    (c) => !(c instanceof THREE.Light) && c !== headlightSpotLeft.target && c !== headlightSpotRight.target,
  );
  let customGlbGroup: THREE.Group | null = null;

  const setCustomGlb = (model: THREE.Group | null) => {
    if (customGlbGroup) {
      body.remove(customGlbGroup);
      customGlbGroup = null;
    }
    const useCustom = model !== null;
    for (const child of defaultBodyVisuals) {
      child.visible = !useCustom;
    }
    for (const wg of wheelGroups) {
      wg.visible = !useCustom;
    }
    if (model) {
      customGlbGroup = model;
      body.add(model);
    }
  };

  const applyLivery = (id: LiveryId) => {
    const cfg = LIVERIES[id];
    const nextLivery = createBusLiveryTexture(cfg, maxAniso);
    const nextLed = createLedSignTexture(cfg.destination, maxAniso);
    const nextPlate = createPlateTexture(cfg.plate, maxAniso);

    currentLiveryTex.dispose();
    currentLedTex.dispose();
    currentPlateTex.dispose();

    currentLiveryTex = nextLivery;
    currentLedTex = nextLed;
    currentPlateTex = nextPlate;

    sideBodyMat.map = currentLiveryTex;
    sideBodyMat.needsUpdate = true;
    paintMat.color.set(cfg.primary);
    accentMat.color.set(cfg.secondary);
    ledSignMat.map = currentLedTex;
    ledSignMat.emissiveMap = currentLedTex;
    ledSignMat.needsUpdate = true;
    plateMat.map = currentPlateTex;
    plateMat.needsUpdate = true;
  };

  let wiperPhase = 0;

  const updateVisuals: BusRig['updateVisuals'] = (opts) => {
    body.rotation.x = opts.pitch;
    body.rotation.z = opts.roll;
    body.position.y = Math.sin(opts.time * 9.5) * Math.min(0.012, Math.abs(opts.speedMs) * 0.0005);

    const steerVisual = opts.steerAngle * 0.42;
    wheelsFrontLeft.rotation.y = steerVisual;
    wheelsFrontRight.rotation.y = steerVisual;
    const spinDelta = (opts.speedMs * opts.dt) / wheelRadius;
    for (const ws of wheelSpins) {
      ws.rotation.x -= spinDelta;
    }

    steeringWheel.rotation.z = -opts.steerAngle * 2.1;

    if (opts.wipersOn) {
      wiperPhase += opts.dt * 5.2;
      const sweep = Math.sin(wiperPhase) * 0.85;
      wiperLeft.rotation.z = -0.25 + sweep * 0.9;
      wiperRight.rotation.z = -0.25 + sweep * 0.9;
    } else {
      wiperLeft.rotation.z = THREE.MathUtils.damp(wiperLeft.rotation.z, -1.05, 8, opts.dt);
      wiperRight.rotation.z = THREE.MathUtils.damp(wiperRight.rotation.z, -1.05, 8, opts.dt);
    }

    const beamIntensity = opts.lightsOn ? (opts.highBeam ? 56 : 32) : 0;
    const spotDist = opts.highBeam ? 130 : 90;
    headlightSpotLeft.intensity = opts.isDark ? beamIntensity * 1.45 : beamIntensity * 0.35;
    headlightSpotRight.intensity = headlightSpotLeft.intensity;
    headlightSpotLeft.distance = spotDist;
    headlightSpotRight.distance = spotDist;
    headlightMat.emissiveIntensity = opts.lightsOn ? (opts.highBeam ? 4.8 : 2.8) : 0.05;
    fogLightMat.emissiveIntensity = opts.lightsOn ? 2.4 : 0.1;

    const showBeams = opts.lightsOn && (opts.isDark || opts.highBeam);
    beamMat.opacity = opts.isDark ? (opts.highBeam ? 0.34 : 0.22) : 0.07;
    for (const b of headlightBeams) {
      b.visible = !customGlbGroup && showBeams;
    }

    headPool.visible = opts.lightsOn;
    headPoolMat.opacity = opts.isDark ? (opts.highBeam ? 0.72 : 0.50) : 0.14;
    brakePool.visible = opts.lightsOn || opts.braking;
    brakePoolMat.opacity = opts.braking ? 0.82 : opts.isDark ? 0.36 : 0.12;

    interiorLedMat.emissiveIntensity = opts.isDark ? 1.75 : 0.35;
    tailLightMat.emissiveIntensity = opts.lightsOn ? 2.1 : 0.35;
    brakeLightMat.emissiveIntensity = opts.braking ? 5.2 : opts.lightsOn ? 1.1 : 0.15;

    const leftOn = (opts.blinker === 'left' || opts.blinker === 'hazard') && opts.blinkerPulse;
    const rightOn = (opts.blinker === 'right' || opts.blinker === 'hazard') && opts.blinkerPulse;
    leftBlinkerMat.emissiveIntensity = leftOn ? 4.5 : 0.0;
    rightBlinkerMat.emissiveIntensity = rightOn ? 4.5 : 0.0;

    teloletGlowMat.emissiveIntensity = opts.teloletActive
      ? 2.8 + Math.sin(opts.time * 28) * 1.8
      : 0.0;
  };

  const dispose = () => {
    currentLiveryTex.dispose();
    currentLedTex.dispose();
    currentPlateTex.dispose();
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    body,
    wheelsFrontLeft,
    wheelsFrontRight,
    wheelSpins,
    steeringWheel,
    wiperLeft,
    wiperRight,
    headlightBeams,
    headlightMats: [headlightMat, fogLightMat],
    brakeLightMat,
    tailLightMat,
    leftBlinkerMat,
    rightBlinkerMat,
    interiorLedMat,
    sideBodyMat,
    paintMat,
    accentMat,
    ledSignMat,
    plateMat,
    teloletGlowMat,
    headlightSpotLeft,
    headlightSpotRight,
    setCustomGlb,
    applyLivery,
    updateVisuals,
    dispose,
  };
}
