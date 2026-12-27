import * as THREE from 'three';
import {
  createBusLiveryTexture,
  createContactShadowTexture,
  createDashboardTexture,
  createLedSignTexture,
  createPlateTexture,
  createWindowGridAlphaTexture,
} from './textures';
import { LIVERIES, type BlinkerMode, type LiveryId } from './types';

export interface BusRig {
  root: THREE.Group;
  body: THREE.Group; // pitches/rolls on air suspension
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

export function createIndonesianBus(maxAniso: number, initialLivery: LiveryId): BusRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Dimensions (realistic SHD coach scale in meters, facing -Z)
  const W = 2.52;
  const H = 3.85;
  const L = 12.0;

  const initConfig = LIVERIES[initialLivery];
  let currentLiveryTex = createBusLiveryTexture(initConfig, maxAniso);
  let currentLedTex = createLedSignTexture(initConfig.destination, maxAniso);
  let currentPlateTex = createPlateTexture(initConfig.plate, maxAniso);
  const windowGridTex = track(createWindowGridAlphaTexture(maxAniso));
  const dashTex = track(createDashboardTexture(maxAniso));
  const shadowTex = track(createContactShadowTexture());

  // Soft ambient occlusion contact shadow flush on road
  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W * 1.45, L * 1.18)),
    track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    ),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // High-gloss automotive PBR materials
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initConfig.primary,
      metalness: 0.35,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const sideBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      map: currentLiveryTex,
      metalness: 0.32,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initConfig.secondary,
      metalness: 0.42,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1524,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.76,
    }),
  );

  const sideGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      map: windowGridTex,
      color: 0x162638,
      metalness: 0.18,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.75,
    }),
  );

  const chromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe5e9f0,
      metalness: 0.96,
      roughness: 0.12,
      clearcoat: 0.5,
      envMapIntensity: 1.6,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14171d,
      metalness: 0.22,
      roughness: 0.68,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x15161a,
      metalness: 0.05,
      roughness: 0.86,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff5db,
      emissiveIntensity: 3.2,
      roughness: 0.1,
    }),
  );

  const fogLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xffd275,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
  );

  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    }),
  );

  const tailLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xdc2626,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
  );

  const leftBlinkerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x78350f,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    }),
  );

  const rightBlinkerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x78350f,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.25,
    }),
  );

  const interiorLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.3,
      roughness: 0.3,
    }),
  );

  const ledSignMat = track(
    new THREE.MeshStandardMaterial({
      map: currentLedTex,
      emissiveMap: currentLedTex,
      emissive: 0xffaa22,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );

  const plateMat = track(
    new THREE.MeshStandardMaterial({
      map: currentPlateTex,
      roughness: 0.35,
      metalness: 0.2,
    }),
  );

  const teloletGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    }),
  );

  // 1. Primary Chassis Hull (Sculpted beveled SHD silhouette)
  const hullY = 0.56;
  const sideHullGeo = track(new THREE.BoxGeometry(W, 2.02, L - 0.14));
  const mainHull = new THREE.Mesh(sideHullGeo, [
    sideBodyMat, // +x right
    sideBodyMat, // -x left
    paintMat, // +y top
    darkTrimMat, // -y bottom
    accentMat, // +z rear
    paintMat, // -z front
  ]);
  mainHull.position.set(0, hullY + 1.01, 0);
  mainHull.castShadow = true;
  mainHull.receiveShadow = true;
  body.add(mainHull);

  // Dark underbody skirt & wheel well arches
  const skirt = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.06, 0.34, L - 0.5)), darkTrimMat);
  skirt.position.set(0, 0.44, 0.1);
  skirt.castShadow = true;
  body.add(skirt);

  // Sculpted upper cabin shell (taller SHD passenger deck)
  const upperCabin = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.04, 1.18, L - 0.38)), [
    sideGlassMat,
    sideGlassMat,
    paintMat,
    darkTrimMat,
    accentMat,
    darkTrimMat,
  ]);
  upperCabin.position.set(0, 2.98, 0.12);
  upperCabin.castShadow = true;
  body.add(upperCabin);

  // Rear pillar & engine cowling cap
  const rearCap = new THREE.Mesh(track(new THREE.BoxGeometry(W, 3.12, 0.55)), accentMat);
  rearCap.position.set(0, 2.1, L / 2 - 0.26);
  rearCap.castShadow = true;
  body.add(rearCap);

  // Sculpted rounded aerodynamic roof crown
  const roofCurve = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.08, 0.28, L - 0.32)), paintMat);
  roofCurve.position.set(0, 3.66, 0.1);
  roofCurve.castShadow = true;
  body.add(roofCurve);

  // Front aerodynamic rounded nose fairing (Jetbus 5 curve)
  const frontNose = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.01, 1.38, 0.42)), paintMat);
  frontNose.position.set(0, 1.16, -L / 2 + 0.08);
  frontNose.castShadow = true;
  body.add(frontNose);

  // Chrome & dark lower bumper fascia
  const frontBumper = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.04, 0.48, 0.28)), darkTrimMat);
  frontBumper.position.set(0, 0.56, -L / 2 - 0.02);
  body.add(frontBumper);

  const grilleChromeTop = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.62, 0.06, 0.08)), chromeMat);
  grilleChromeTop.position.set(0, 0.96, -L / 2 - 0.13);
  body.add(grilleChromeTop);
  const grilleChromeMid = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.5, 0.045, 0.08)), chromeMat);
  grilleChromeMid.position.set(0, 0.78, -L / 2 - 0.13);
  body.add(grilleChromeMid);
  const grilleChromeBot = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.4, 0.04, 0.08)), chromeMat);
  grilleChromeBot.position.set(0, 0.62, -L / 2 - 0.13);
  body.add(grilleChromeBot);

  // 2. Iconic SHD Double-Glass Panoramic Windshield + "Topi" Visor
  const lowerWindshield = new THREE.Mesh(track(new THREE.PlaneGeometry(W - 0.18, 1.02)), glassMat);
  lowerWindshield.position.set(0, 2.26, -L / 2 - 0.06);
  lowerWindshield.rotation.y = Math.PI;
  lowerWindshield.rotation.x = 0.06;
  body.add(lowerWindshield);

  const upperWindshield = new THREE.Mesh(track(new THREE.PlaneGeometry(W - 0.22, 0.72)), glassMat);
  upperWindshield.position.set(0, 3.24, -L / 2 + 0.04);
  upperWindshield.rotation.y = Math.PI;
  upperWindshield.rotation.x = 0.14;
  body.add(upperWindshield);

  // Iconic painted visor bar ("Topi Jetbus") dividing double glass
  const topiBar = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.04, 0.22, 0.48)), accentMat);
  topiBar.position.set(0, 2.86, -L / 2 + 0.06);
  topiBar.castShadow = true;
  body.add(topiBar);

  // Glowing front eyebrow chrome / LED accent along the topi
  const topiTrim = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.18, 0.045, 0.06)), chromeMat);
  topiTrim.position.set(0, 2.78, -L / 2 - 0.18);
  body.add(topiTrim);

  // Side pillars framing windshield
  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.05, 0.34)), darkTrimMat);
    pillar.position.set(sx * (W / 2 - 0.06), 2.7, -L / 2 + 0.08);
    pillar.rotation.x = -0.05;
    body.add(pillar);
  }

  // Front LED destination matrix sign visible through top glass
  const ledSign = new THREE.Mesh(track(new THREE.PlaneGeometry(1.55, 0.28)), ledSignMat);
  ledSign.position.set(0, 3.38, -L / 2 - 0.01);
  ledSign.rotation.y = Math.PI;
  body.add(ledSign);

  // Front & Rear Indonesian License Plates
  const frontPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.56, 0.18)), plateMat);
  frontPlate.position.set(0, 0.56, -L / 2 - 0.17);
  frontPlate.rotation.y = Math.PI;
  body.add(frontPlate);

  const rearPlate = new THREE.Mesh(track(new THREE.PlaneGeometry(0.56, 0.18)), plateMat);
  rearPlate.position.set(0, 0.72, L / 2 + 0.03);
  body.add(rearPlate);

  // 3. Detailed Interior Cockpit (visible in Kokpit camera & through front glass!)
  const interiorGroup = new THREE.Group();
  body.add(interiorGroup);

  const floorDeck = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.25, 0.12, 3.2)), darkTrimMat);
  floorDeck.position.set(0, 1.48, -L / 2 + 1.8);
  interiorGroup.add(floorDeck);

  // Dashboard console
  const dashBase = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.3, 0.58, 0.78)), darkTrimMat);
  dashBase.position.set(0, 1.84, -L / 2 + 0.62);
  interiorGroup.add(dashBase);

  const dashCluster = new THREE.Mesh(track(new THREE.PlaneGeometry(0.86, 0.30)), track(new THREE.MeshBasicMaterial({ map: dashTex })));
  dashCluster.position.set(0.58, 2.02, -L / 2 + 0.99);
  dashCluster.rotation.x = -0.35;
  interiorGroup.add(dashCluster);

  // Indonesian right-hand-drive steering wheel (+X side!)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.62, 2.12, -L / 2 + 1.18);
  steeringWheel.rotation.x = -0.68;
  const wheelRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.025, 10, 28)), darkTrimMat);
  steeringWheel.add(wheelRim);
  const wheelHub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 16)), darkTrimMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheel.add(wheelHub);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.22, 0.022)), chromeMat);
    const a = (i * Math.PI * 2) / 3 + Math.PI / 2;
    spoke.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
    spoke.rotation.z = a + Math.PI / 2;
    steeringWheel.add(spoke);
  }
  interiorGroup.add(steeringWheel);

  // Warm interior ceiling LED strip (glows softly inside cabin at night)
  const ceilingStripL = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.04, 8.6)), interiorLedMat);
  ceilingStripL.position.set(-0.78, 3.48, 0.4);
  interiorGroup.add(ceilingStripL);
  const ceilingStripR = ceilingStripL.clone();
  ceilingStripR.position.x = 0.78;
  interiorGroup.add(ceilingStripR);

  // Subtle dashboard hood frame & driver visor edge (for crisp cockpit framing)
  const cockpitPillarL = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 1.5, 0.14)), darkTrimMat);
  cockpitPillarL.position.set(-1.12, 2.55, -L / 2 + 0.12);
  interiorGroup.add(cockpitPillarL);
  const cockpitPillarR = cockpitPillarL.clone();
  cockpitPillarR.position.x = 1.12;
  interiorGroup.add(cockpitPillarR);

  // 4. Exterior Details: Mirrors, Wipers, AC Pods, Telolet Basuri Trumpets, Spoiler
  // Iconic Indonesian "Tanduk" tall side mirrors on tubular chrome arms
  for (const sx of [-1, 1]) {
    const mirrorArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.06, 0.06)), darkTrimMat);
    mirrorArm.position.set(sx * (W / 2 + 0.14), 2.86, -L / 2 + 0.35);
    body.add(mirrorArm);
    const mirrorDrop = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.48, 0.06)), darkTrimMat);
    mirrorDrop.position.set(sx * (W / 2 + 0.28), 2.62, -L / 2 + 0.32);
    body.add(mirrorDrop);
    const mirrorHead = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.56, 0.14)), paintMat);
    mirrorHead.position.set(sx * (W / 2 + 0.28), 2.56, -L / 2 + 0.36);
    mirrorHead.castShadow = true;
    body.add(mirrorHead);
    // Tiny mirror-mounted blinker dot
    const mirrorBlink = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.03, 0.14, 0.08)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    mirrorBlink.position.set(sx * (W / 2 + 0.36), 2.48, -L / 2 + 0.35);
    body.add(mirrorBlink);
  }

  // Dual animated windshield wipers
  const makeWiper = (x: number) => {
    const grp = new THREE.Group();
    grp.position.set(x, 1.80, -L / 2 - 0.11);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.035, 0.72, 0.035)), darkTrimMat);
    arm.position.y = 0.34;
    grp.add(arm);
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.56, 0.025)), darkTrimMat);
    blade.position.set(0.04, 0.58, -0.01);
    grp.add(blade);
    body.add(grp);
    return grp;
  };
  const wiperLeft = makeWiper(-0.56);
  const wiperRight = makeWiper(0.32);

  // Rooftop AC condenser pods
  for (const az of [-2.2, 2.6]) {
    const acPod = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.28, 2.45)), paintMat);
    acPod.position.set(0, 3.88, az);
    acPod.castShadow = true;
    body.add(acPod);
    const acVent = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.06, 1.8)), darkTrimMat);
    acVent.position.set(0, 4.02, az);
    body.add(acVent);
  }

  // Twin Chrome Klakson Telolet Basuri Trumpet Clusters on roof brow!
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const len = 0.42 + i * 0.14;
      const horn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.026, 0.055, len, 12)), chromeMat);
      horn.rotation.x = Math.PI / 2;
      horn.position.set(side * (0.42 + i * 0.14), 3.86, -L / 2 + 0.65);
      body.add(horn);
      const mouthRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.052, 0.008, 8, 16)), teloletGlowMat);
      mouthRing.position.set(side * (0.42 + i * 0.14), 3.86, -L / 2 + 0.65 - len / 2);
      body.add(mouthRing);
    }
  }

  // Rear aerodynamic spoiler wing
  const rearSpoiler = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.16, 0.14, 0.44)), accentMat);
  rearSpoiler.position.set(0, 3.74, L / 2 - 0.12);
  rearSpoiler.rotation.x = 0.18;
  body.add(rearSpoiler);

  // Rear upper smoked window
  const rearGlass = new THREE.Mesh(track(new THREE.PlaneGeometry(W - 0.4, 0.72)), glassMat);
  rearGlass.position.set(0, 2.98, L / 2 + 0.03);
  body.add(rearGlass);

  // Twin chrome exhaust pipes at rear lower left
  for (const ex of [-0.88, -0.72]) {
    const pipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.35, 14)), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, L / 2 + 0.05);
    body.add(pipe);
  }

  // 5. Headlights, Fog Lamps, Volumetric Light Cones, Taillights & Blinkers
  const headlightBeams: THREE.Mesh[] = [];
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff1cc,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  for (const sx of [-1, 1]) {
    // Dual sculpted LED projector lamps
    const lampHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.22, 0.08)), darkTrimMat);
    lampHousing.position.set(sx * 0.92, 0.92, -L / 2 - 0.12);
    body.add(lampHousing);

    const drl = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.055, 0.06)), headlightMat);
    drl.position.set(sx * 0.92, 1.0, -L / 2 - 0.15);
    body.add(drl);

    const proj = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16)), headlightMat);
    proj.rotation.x = Math.PI / 2;
    proj.position.set(sx * 0.84, 0.89, -L / 2 - 0.15);
    body.add(proj);

    const fog = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 14)), fogLightMat);
    fog.rotation.x = Math.PI / 2;
    fog.position.set(sx * 0.96, 0.52, -L / 2 - 0.16);
    body.add(fog);

    // Front amber blinker
    const fBlink = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.18, 0.08, 0.06)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    fBlink.position.set(sx * 1.12, 0.92, -L / 2 - 0.14);
    body.add(fBlink);

    // Volumetric headlight cone mesh pointing forward (-Z)
    const coneGeo = track(new THREE.ConeGeometry(4.2, 26, 20, 1, true));
    coneGeo.translate(0, -13, 0);
    coneGeo.rotateX(-Math.PI / 2 + 0.08);
    const beam = new THREE.Mesh(coneGeo, beamMat);
    beam.position.set(sx * 0.86, 0.88, -L / 2 - 0.2);
    body.add(beam);
    headlightBeams.push(beam);

    // Rear tall vertical LED taillight blade + brake bar + amber blinker
    const rearHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.96, 0.07)), darkTrimMat);
    rearHousing.position.set(sx * 1.02, 1.38, L / 2 + 0.01);
    body.add(rearHousing);

    const tailBlade = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.82, 0.05)), tailLightMat);
    tailBlade.position.set(sx * 1.08, 1.38, L / 2 + 0.04);
    body.add(tailBlade);

    const brakeBlade = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.34, 0.05)), brakeLightMat);
    brakeBlade.position.set(sx * 0.94, 1.62, L / 2 + 0.04);
    body.add(brakeBlade);

    const rBlink = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.12, 0.22, 0.05)),
      sx < 0 ? leftBlinkerMat : rightBlinkerMat,
    );
    rBlink.position.set(sx * 0.94, 1.18, L / 2 + 0.04);
    body.add(rBlink);
  }

  // High-mount rear center brake light bar
  const centerBrake = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.06, 0.06)), brakeLightMat);
  centerBrake.position.set(0, 3.66, L / 2 + 0.06);
  body.add(centerBrake);

  // Subtle marker clearance lights across upper front visor (iconic Indonesian bus style!)
  for (let i = -2; i <= 2; i++) {
    const marker = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), fogLightMat);
    marker.position.set(i * 0.42, 3.68, -L / 2 + 0.02);
    body.add(marker);
  }

  // Real dynamic headlights (SpotLights) illuminating the wet asphalt ahead
  const headlightSpotLeft = new THREE.SpotLight(0xfff0cc, 35, 95, Math.PI / 5.2, 0.65, 1.4);
  headlightSpotLeft.position.set(-0.85, 0.92, -L / 2 - 0.15);
  headlightSpotLeft.target.position.set(-0.5, 0.0, -L / 2 - 36);
  body.add(headlightSpotLeft);
  body.add(headlightSpotLeft.target);

  const headlightSpotRight = new THREE.SpotLight(0xfff0cc, 35, 95, Math.PI / 5.2, 0.65, 1.4);
  headlightSpotRight.position.set(0.85, 0.92, -L / 2 - 0.15);
  headlightSpotRight.target.position.set(0.5, 0.0, -L / 2 - 36);
  body.add(headlightSpotRight);
  body.add(headlightSpotRight.target);

  // 6. Articulated Wheels (2 steerable front + 4 rear dual-axle wheels)
  const wheelSpins: THREE.Object3D[] = [];
  const wheelRadius = 0.52;

  const makeWheelMesh = () => {
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(track(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.34, 28)), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spin.add(tire);

    // Chrome Alcoa metallic rim
    const rim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.36, 22)), chromeMat);
    rim.rotation.z = Math.PI / 2;
    spin.add(rim);

    // Dark recessed wheel hub cap + lug nut ring
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 12)), darkTrimMat);
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const lug = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, 0.39, 6)), darkTrimMat);
      lug.rotation.z = Math.PI / 2;
      lug.position.set(0, Math.sin(a) * 0.21, Math.cos(a) * 0.21);
      spin.add(lug);
    }

    wheelSpins.push(spin);
    return spin;
  };

  // Front steerable axles
  const wheelsFrontLeft = new THREE.Group();
  wheelsFrontLeft.position.set(-1.12, wheelRadius, -3.55);
  wheelsFrontLeft.add(makeWheelMesh());
  root.add(wheelsFrontLeft);

  const wheelsFrontRight = new THREE.Group();
  wheelsFrontRight.position.set(1.12, wheelRadius, -3.55);
  wheelsFrontRight.add(makeWheelMesh());
  root.add(wheelsFrontRight);

  // Rear dual-axle (twin rear axles like authentic heavy Indonesian tronton SHD!)
  for (const rz of [2.45, 3.85]) {
    for (const sx of [-1, 1]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(sx * 1.12, wheelRadius, rz);
      wGrp.add(makeWheelMesh());
      root.add(wGrp);
    }
  }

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
    // Suspension pitch & roll on the body group
    body.rotation.x = opts.pitch;
    body.rotation.z = opts.roll;
    body.position.y = Math.sin(opts.time * 9.5) * Math.min(0.012, Math.abs(opts.speedMs) * 0.0005);

    // Wheel steering & rotation synced to real vehicle speed
    const steerVisual = opts.steerAngle * 0.42;
    wheelsFrontLeft.rotation.y = steerVisual;
    wheelsFrontRight.rotation.y = steerVisual;
    const spinDelta = (opts.speedMs * opts.dt) / wheelRadius;
    for (const ws of wheelSpins) {
      ws.rotation.x -= spinDelta;
    }

    // Rotate interior cockpit steering wheel
    steeringWheel.rotation.z = -opts.steerAngle * 2.1;

    // Animated windshield wipers
    if (opts.wipersOn) {
      wiperPhase += opts.dt * 5.2;
      const sweep = Math.sin(wiperPhase) * 0.85;
      wiperLeft.rotation.z = -0.25 + sweep * 0.9;
      wiperRight.rotation.z = -0.25 + sweep * 0.9;
    } else {
      wiperLeft.rotation.z = THREE.MathUtils.damp(wiperLeft.rotation.z, -1.05, 8, opts.dt);
      wiperRight.rotation.z = THREE.MathUtils.damp(wiperRight.rotation.z, -1.05, 8, opts.dt);
    }

    // Headlight & volumetric beam states
    const beamIntensity = opts.lightsOn ? (opts.highBeam ? 56 : 32) : 0;
    const spotDist = opts.highBeam ? 130 : 90;
    headlightSpotLeft.intensity = opts.isDark ? beamIntensity * 1.45 : beamIntensity * 0.35;
    headlightSpotRight.intensity = headlightSpotLeft.intensity;
    headlightSpotLeft.distance = spotDist;
    headlightSpotRight.distance = spotDist;
    headlightMat.emissiveIntensity = opts.lightsOn ? (opts.highBeam ? 4.8 : 2.8) : 0.05;
    fogLightMat.emissiveIntensity = opts.lightsOn ? 2.4 : 0.1;

    const showBeams = opts.lightsOn && (opts.isDark || opts.highBeam);
    beamMat.opacity = opts.isDark ? (opts.highBeam ? 0.16 : 0.11) : 0.035;
    for (const b of headlightBeams) {
      b.visible = showBeams;
    }

    // Interior warm glow visible at night / dusk
    interiorLedMat.emissiveIntensity = opts.isDark ? 1.75 : 0.35;

    // Taillights & bright brake lights
    tailLightMat.emissiveIntensity = opts.lightsOn ? 2.1 : 0.35;
    brakeLightMat.emissiveIntensity = opts.braking ? 5.2 : opts.lightsOn ? 1.1 : 0.15;

    // Blinkers / Hazard
    const leftOn = (opts.blinker === 'left' || opts.blinker === 'hazard') && opts.blinkerPulse;
    const rightOn = (opts.blinker === 'right' || opts.blinker === 'hazard') && opts.blinkerPulse;
    leftBlinkerMat.emissiveIntensity = leftOn ? 4.5 : 0.0;
    rightBlinkerMat.emissiveIntensity = rightOn ? 4.5 : 0.0;

    // Fun cyan-amber Telolet pulse on the roof trumpet rings!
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
    applyLivery,
    updateVisuals,
    dispose,
  };
}
