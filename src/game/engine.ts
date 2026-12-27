import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BusAudioEngine } from './audio';
import { createIndonesianBus, type BusRig } from './busModel';
import {
  BUNDARAN_HI,
  JAKARTA_LANDMARKS,
  SEA_COAST_Z,
  SOLID_OBSTACLES,
  WORLD_HALF_SIZE,
  computeRoutePoints,
  getNearestLandmark,
  getRoadHeightAt,
  queryRoadSurface,
} from './jakartaMap';
import { createEquirectEnvTexture } from './textures';
import { disposeObject3D, loadBlenderGlbFromFile } from './glbLoader';
import { createJakartaWorld, type WorldController } from './world';
import type { RailLineId } from './railNetwork';
import type { TrainHudState } from './trainSystem';
import {
  WEATHER_PRESETS,
  loadProgress,
  saveProgress,
  type BlinkerMode,
  type CameraMode,
  type GraphicsQuality,
  type HudSnapshot,
  type InputState,
  type JakartaDistrict,
  type LiveryId,
  type MissionMode,
  type PersistedProgress,
  type VehicleMode,
  type WeatherMode,
} from './types';

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

// Pre-allocated GC-free vectors
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _curLookAt = new THREE.Vector3(0, 2, 0);

const PASSENGER_ORDER = [
  'monas',
  'kota_tua',
  'ancol',
  'tanjung_priok',
  'cawang',
  'kp_rambutan',
  'semanggi',
  'blok_m',
  'bundaran_hi',
];

export class BusGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bus: BusRig;
  private world: WorldController;
  private audio: BusAudioEngine;
  private isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private pmremGenerator: THREE.PMREMGenerator;
  private pmremEnvTex: THREE.Texture;

  private rafId = 0;
  private lastTimestamp = 0;
  private disposed = false;
  private elapsedTime = 0;
  private hudEmitTimer = 0;
  private routeRefreshTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;

  // Game & UI state
  private progress: PersistedProgress;
  private isPlaying = false;
  private isCrashed = false;
  private isMapOpen = false;
  private vehicleMode: VehicleMode = 'bus';
  private customBusGlbName: string | null = null;
  private customTrainGlbName: string | null = null;
  private customBusTemplate: THREE.Group | null = null;
  private customTrainTemplate: THREE.Group | null = null;
  private lastTrainState: TrainHudState = {
    lineId: 'krl_bogor',
    lineName: 'KRL Lin Bogor / KAI Gambir',
    speedKmh: 0,
    direction: 1,
    x: -195,
    z: -458,
    heading: 0,
    nextStationName: 'Gambir',
    nextStationDistM: 0,
    atStation: false,
    doorsOpen: false,
    stopsServed: 0,
    passengers: 42,
  };
  private weather: WeatherMode;
  private livery: LiveryId;
  private missionMode: MissionMode;
  private quality: GraphicsQuality;
  private cameraMode: CameraMode = 'cinematic';
  private lightsOn = true;
  private highBeam = false;
  private wipersOn = false;
  private blinker: BlinkerMode = 'off';
  private blinkerTimer = 0;
  private blinkerPulse = false;
  private teloletActive = false;
  private muted = false;

  // 360° Vehicle Physics State (facing -Z at heading = 0)
  private busX = 40; // Bundaran HI ring road east side
  private busZ = 0;
  private busHeading = 0; // CCW radians; 0 = North (-Z)
  private showcaseAngle = 0;
  private busSpeedMs = 11.5;
  private steerAngle = 0; // -1 (right) .. +1 (left)
  private pitch = 0;
  private roll = 0;
  private distanceKm = 0;
  private fareRp = 25000;
  private overtakeCount = 0;
  private integrity = 100;
  private comboToast: string | null = null;
  private comboTimer = 0;
  private shakeAmp = 0;
  private collisionCooldown = 0;

  // Location & Navigation State
  private currentDistrict: JakartaDistrict = 'Jakarta Pusat';
  private currentStreet = 'Bundaran HI';
  private waypointLandmarkId: string | null = 'monas';
  private routePoints: Array<{ x: number; z: number }> = [];

  // Mission Manager State
  private missionOrderIdx = 0;
  private stopsCompleted = 0;
  private passengersCarried = 0;
  private boardingProgress = 0;
  private timeRemainingSec = 75;
  private timeExpired = false;

  public input: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
  };

  private keyState = new Set<string>();
  private keyDownHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;
  private saveTimer = 0;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.progress = loadProgress();
    this.weather = this.progress.weather;
    this.livery = this.progress.livery;
    this.missionMode = this.progress.missionMode;
    this.quality = this.progress.quality;
    this.muted = this.progress.muted;
    this.isSoftwareGl = detectSoftwareWebGL();

    const wCfg = WEATHER_PRESETS[this.weather];
    this.lightsOn = wCfg.defaultLightsOn;
    this.wipersOn = wCfg.hasRain;

    // 1. Renderer setup
    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = wCfg.exposure;
    renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, this.quality === 'ultra' ? 2 : 1.5),
    );
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 2. Scene, Fog & Weather-Matched HDRI-style PMREM Environment
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(wCfg.fogColor, wCfg.fogDensity);
    scene.background = new THREE.Color(wCfg.fogColor);
    this.scene = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rawEnv = createEquirectEnvTexture(
      wCfg.skyTop,
      wCfg.skyMid,
      wCfg.skyHorizon,
      wCfg.sunGlowColor,
      wCfg.id === 'night_rain',
    );
    const envTex = pmrem.fromEquirectangular(rawEnv).texture;
    rawEnv.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = wCfg.envIntensity;
    this.pmremGenerator = pmrem;
    this.pmremEnvTex = envTex;

    // 3. Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(56, aspect, 0.2, 2800);
    camera.position.set(this.busX + 16, 6, this.busZ + 18);
    this.camera = camera;

    // 4. Outdoor Lighting Rig
    const sunLight = new THREE.DirectionalLight(wCfg.sunColor, wCfg.sunIntensity);
    sunLight.position.set(...wCfg.sunPos);
    sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.quality === 'ultra' ? 2048 : 1024;
    sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 340;
    sunLight.shadow.camera.left = -85;
    sunLight.shadow.camera.right = 85;
    sunLight.shadow.camera.top = 85;
    sunLight.shadow.camera.bottom = -85;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.035;
    scene.add(sunLight);
    scene.add(sunLight.target);
    this.sunLight = sunLight;

    const hemiLight = new THREE.HemisphereLight(
      wCfg.hemiSky,
      wCfg.hemiGround,
      wCfg.hemiIntensity,
    );
    scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const rimLight = new THREE.DirectionalLight(wCfg.rimColor, wCfg.rimIntensity);
    rimLight.position.set(60, 40, 85);
    scene.add(rimLight);
    this.rimLight = rimLight;

    // 5. Build Open-World DKI Jakarta & Hero SHD Coach
    this.world = createJakartaWorld(scene, maxAniso, wCfg, this.quality);
    this.bus = createIndonesianBus(maxAniso, this.livery);
    this.bus.root.position.set(this.busX, 0, this.busZ);
    scene.add(this.bus.root);

    // 6. Audio
    this.audio = new BusAudioEngine();
    this.audio.setMuted(this.muted);

    // 7. Cinematic Post-Processing (GPU only)
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)),
        this.quality === 'ultra' ? 0.42 : 0.28,
        0.58,
        0.88,
      );
      composer.addPass(bloom);
      const vignette = new ShaderPass(VignetteShader);
      vignette.uniforms['offset'].value = 1.05;
      vignette.uniforms['darkness'].value = 0.82;
      composer.addPass(vignette);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      renderer.compile(scene, camera);
    }

    // 8. Listeners
    this.keyDownHandler = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.keyUpHandler = (e: KeyboardEvent) => this.handleKeyUp(e);
    this.resizeHandler = () => this.handleResize();
    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('resize', this.resizeHandler);
    renderer.domElement.addEventListener('webglcontextlost', this.contextLostHandler);

    this.refreshActiveRoute();
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(k)) {
      e.preventDefault();
    }
    this.audio.unlock();
    const isRepeat = this.keyState.has(k);
    this.keyState.add(k);

    if (isRepeat) return;
    if (k === 'KeyC' && !this.isMapOpen) this.cycleCamera();
    if (k === 'KeyL') this.toggleLights();
    if (k === 'KeyH' && this.isPlaying) this.hornStart();
    if (k === 'KeyT') this.triggerTelolet();
    if (k === 'KeyR') this.toggleWipers();
    if (k === 'KeyQ') this.toggleBlinker('left');
    if (k === 'KeyE') this.toggleBlinker('right');
    if (k === 'KeyX') this.toggleBlinker('hazard');
    if (k === 'KeyM') this.toggleMute();
    if (k === 'KeyB') this.hornStart();
    if ((k === 'KeyP' || k === 'Tab') && this.isPlaying) {
      this.setMapOpen(!this.isMapOpen);
    }
    if (k === 'Escape' && this.isMapOpen) {
      this.setMapOpen(false);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const k = e.code;
    this.keyState.delete(k);
    if (k === 'KeyH' || k === 'KeyB') this.hornStop();
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedTime += dt;

    this.fpsAccum += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.stepSimulation(dt);
    this.updateCamera(dt);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private getTargetLandmark() {
    if (!this.waypointLandmarkId) return null;
    return JAKARTA_LANDMARKS.find((l) => l.id === this.waypointLandmarkId) || null;
  }

  private refreshActiveRoute(): void {
    const lm = this.getTargetLandmark();
    if (lm) {
      this.routePoints = computeRoutePoints(this.busX, this.busZ, lm.id);
      const color = this.missionMode === 'time_attack' ? '#38bdf8' : lm.color;
      this.world.setActiveMarker(lm.stopX, lm.stopZ, color, this.isPlaying);
    } else {
      this.routePoints = [];
      this.world.setActiveMarker(0, 0, '#f59e0b', false);
    }
  }

  private stepSimulation(dt: number): void {
    const wCfg = WEATHER_PRESETS[this.weather];

    const throttle =
      !this.isMapOpen &&
      (this.input.throttle || this.keyState.has('KeyW') || this.keyState.has('ArrowUp'));
    const brake =
      !this.isMapOpen &&
      (this.input.brake || this.keyState.has('KeyS') || this.keyState.has('ArrowDown'));
    const left =
      !this.isMapOpen &&
      (this.input.left || this.keyState.has('KeyA') || this.keyState.has('ArrowLeft'));
    const right =
      !this.isMapOpen &&
      (this.input.right || this.keyState.has('KeyD') || this.keyState.has('ArrowRight'));
    const handbrake =
      !this.isMapOpen && (this.input.handbrake || this.keyState.has('Space'));

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboToast = null;
    }

    // Blinker pulse & audio tick
    if (this.blinker !== 'off') {
      this.blinkerTimer += dt;
      if (this.blinkerTimer >= 0.42) {
        this.blinkerTimer = 0;
        this.blinkerPulse = !this.blinkerPulse;
        if (this.isPlaying) this.audio.playBlinkerTick(this.blinkerPulse);
      }
    } else {
      this.blinkerPulse = false;
      this.blinkerTimer = 0;
    }

    let targetPitch = 0;
    let targetRoll = 0;

    if (!this.isPlaying) {
      // Scenic live title screen: gently glide around Bundaran HI fountain ring!
      const ringR = 36.5;
      this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 10.5, 1.5, dt);
      this.showcaseAngle -= (this.busSpeedMs / ringR) * dt; // clockwise smooth showcase
      this.busX = Math.cos(this.showcaseAngle) * ringR;
      this.busZ = Math.sin(this.showcaseAngle) * ringR;
      const tx = Math.sin(this.showcaseAngle);
      const tz = -Math.cos(this.showcaseAngle);
      this.busHeading = Math.atan2(-tx, -tz);
      this.steerAngle = -0.18;
      this.world.setActiveMarker(0, 0, '#f59e0b', false);
    } else if (this.isCrashed || this.timeExpired) {
      this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 0, 5.0, dt);
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, 0, 4.0, dt);
    } else {
      // 360° Ackermann Bicycle-Model Driving Physics
      const surf = queryRoadSurface(this.busX, this.busZ);
      const prevDistrict = this.currentDistrict;
      this.currentDistrict = surf.district;
      this.currentStreet = surf.segmentName;
      if (this.currentDistrict !== prevDistrict && this.comboTimer <= 0.2) {
        this.comboToast = `Memasuki ${this.currentDistrict}`;
        this.comboTimer = 2.4;
      }

      const offRoad = !surf.onRoad;
      const maxSpeedMs = offRoad ? 16.5 : 32.5; // ~117 km/h city express top speed
      const accelForce = offRoad ? 4.8 : 7.8;
      const brakeForce = 19.5;
      const drag = offRoad ? 1.55 : 0.24;

      if (throttle && !handbrake) {
        this.busSpeedMs += accelForce * (1 - this.busSpeedMs / (maxSpeedMs * 1.15)) * dt;
        targetPitch = 0.015;
      }
      if (brake) {
        if (this.busSpeedMs > 0.25) {
          this.busSpeedMs -= brakeForce * dt;
          targetPitch = -0.022;
        } else {
          this.busSpeedMs -= 5.8 * dt; // reverse gear
        }
      }
      if (handbrake) {
        this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 0, 5.2, dt);
        targetPitch = this.busSpeedMs > 2 ? -0.026 : 0;
      }
      if (!throttle && !brake && !handbrake) {
        const sign = Math.sign(this.busSpeedMs);
        this.busSpeedMs -= sign * (drag + Math.abs(this.busSpeedMs) * 0.036) * dt;
        if (Math.abs(this.busSpeedMs) < 0.09) this.busSpeedMs = 0;
      }
      this.busSpeedMs = THREE.MathUtils.clamp(this.busSpeedMs, -8.5, maxSpeedMs);

      // Steer input (+1 left, -1 right)
      const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput, 6.2, dt);

      // Bicycle model yaw rate (wheelbase = 6.2m, max steer = 0.56 rad ~ 32°)
      // High-speed steering softens slightly so highway cruising stays planted
      const speedAbs = Math.abs(this.busSpeedMs);
      const speedAtten = THREE.MathUtils.lerp(1.0, 0.52, THREE.MathUtils.clamp(speedAbs / 30, 0, 1));
      const maxSteerRad = 0.58 * speedAtten;
      const wheelSteerRad = this.steerAngle * maxSteerRad;
      const wheelbase = 6.2;
      const yawRate = (this.busSpeedMs / wheelbase) * Math.tan(wheelSteerRad);
      this.busHeading += yawRate * dt;

      // Move along bus forward direction (-sin(heading), -cos(heading))
      const fwdX = -Math.sin(this.busHeading);
      const fwdZ = -Math.cos(this.busHeading);
      const distStep = this.busSpeedMs * dt;
      this.busX += fwdX * distStep;
      this.busZ += fwdZ * distStep;

      // Body roll in corners
      const rollFactor = THREE.MathUtils.clamp(speedAbs / 12, 0, 1);
      targetRoll = -this.steerAngle * 0.032 * rollFactor * Math.sign(this.busSpeedMs || 1);

      if (offRoad && speedAbs > 5) {
        this.shakeAmp = Math.max(this.shakeAmp, 0.028);
      }

      if (distStep > 0) {
        const kmInc = distStep / 1000;
        this.distanceKm += kmInc;
        this.progress.totalKm += kmInc;
        if (this.distanceKm > this.progress.bestRunKm) {
          this.progress.bestRunKm = this.distanceKm;
        }
      }

      // Soft world boundary & coastline seawall clamp (allow crossing Jembatan PIK 2 onto island!)
      const onPik2Corridor = this.busX >= -642 && this.busX <= -365 && this.busZ <= -460;
      const northLimit = onPik2Corridor ? -658 : SEA_COAST_Z + 12;
      if (this.busZ < northLimit) {
        this.busZ = northLimit;
        this.busSpeedMs *= 0.6;
      }
      this.busX = THREE.MathUtils.clamp(this.busX, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      this.busZ = Math.min(WORLD_HALF_SIZE, this.busZ);

      // Solid circular landmark obstacle collisions (Bundaran HI fountain & Monas base)
      const busR = 3.2;
      for (const obs of SOLID_OBSTACLES) {
        const dx = this.busX - obs.x;
        const dz = this.busZ - obs.z;
        const dist = Math.hypot(dx, dz);
        const minR = obs.radius + busR;
        if (dist < minR && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          this.busX = obs.x + nx * minR;
          this.busZ = obs.z + nz * minR;
          if (speedAbs > 3.5 && this.collisionCooldown <= 0) {
            this.collisionCooldown = 0.8;
            this.audio.playCollisionThud();
            this.shakeAmp = 0.16;
            this.busSpeedMs *= 0.35;
          }
        }
      }

      // AI Traffic collision & clean overtake check
      const busHitR = 2.6;
      for (const tv of this.world.traffic) {
        if (!tv.group.visible) continue;
        const dx = this.busX - tv.x;
        const dz = this.busZ - tv.z;
        const d = Math.hypot(dx, dz);
        if (d < busHitR + tv.halfWidth * 1.15 && this.collisionCooldown <= 0) {
          this.collisionCooldown = 1.05;
          this.audio.playCollisionThud();
          this.shakeAmp = 0.24;
          this.integrity = Math.max(0, this.integrity - 12);
          // Push softly away
          const nx = d > 0.01 ? dx / d : 1;
          const nz = d > 0.01 ? dz / d : 0;
          this.busX += nx * 1.8;
          this.busZ += nz * 1.8;
          this.busSpeedMs *= 0.42;
          this.comboToast = 'Hati-hati! Jaga jarak aman';
          this.comboTimer = 2.0;
          if (this.integrity <= 0) {
            this.isCrashed = true;
            this.saveProgressNow();
          }
        }
      }

      // Mission & Waypoint Logic
      this.stepMissions(dt);
    }

    // Spring-damp suspension & shake
    this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 6.5, dt);
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 6.5, dt);
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 8.0, dt);

    const roadY = getRoadHeightAt(this.busX, this.busZ);
    this.bus.root.position.set(this.busX, roadY, this.busZ);
    this.bus.root.rotation.y = this.busHeading;
    this.bus.updateVisuals({
      dt,
      time: this.elapsedTime,
      speedMs: this.busSpeedMs,
      steerAngle: this.steerAngle,
      pitch: this.pitch,
      roll: this.roll,
      lightsOn: this.lightsOn,
      highBeam: this.highBeam,
      braking: brake || handbrake,
      wipersOn: this.wipersOn,
      blinker: this.blinker,
      blinkerPulse: this.blinkerPulse,
      isDark: this.weather !== 'morning',
      teloletActive: this.teloletActive,
    });

    // Shadow frustum tracks the bus across the entire city
    this.sunLight.position.set(
      this.busX + wCfg.sunPos[0] * 0.45,
      wCfg.sunPos[1] * 0.72,
      this.busZ + wCfg.sunPos[2] * 0.45,
    );
    this.sunLight.target.position.set(this.busX, 0, this.busZ);
    this.sunLight.target.updateMatrixWorld();

    // Update world traffic, traffic lights, water, rain & ALL Jakarta trains (plus player train in train mode)
    const trainActive = this.vehicleMode === 'train' && this.isPlaying;
    this.lastTrainState = this.world.railSystem.update(
      dt,
      this.elapsedTime,
      wCfg,
      trainActive
        ? { throttle, brake: brake || handbrake }
        : undefined,
    );
    const focusX = this.vehicleMode === 'train' ? this.lastTrainState.x : this.busX;
    const focusZ = this.vehicleMode === 'train' ? this.lastTrainState.z : this.busZ;
    this.world.update(focusX, focusZ, this.busSpeedMs, dt, this.elapsedTime, wCfg);

    // Refresh GPS polyline smoothly
    this.routeRefreshTimer += dt;
    if (this.routeRefreshTimer >= 0.45 && this.isPlaying) {
      this.routeRefreshTimer = 0;
      this.refreshActiveRoute();
    }

    // Audio engine update
    const { rpmRatio } = this.computeGearAndRpm();
    this.audio.update(
      Math.abs(this.busSpeedMs) * 3.6,
      rpmRatio,
      throttle,
      brake || handbrake,
      wCfg.hasRain,
      this.isPlaying && !this.isCrashed && !this.timeExpired,
    );

    // Autosave
    this.saveTimer += dt;
    if (this.saveTimer >= 5.0) {
      this.saveTimer = 0;
      this.saveProgressNow();
    }
  }

  private stepMissions(dt: number): void {
    const target = this.getTargetLandmark();
    if (!target) {
      this.boardingProgress = 0;
      return;
    }

    const dist = Math.hypot(this.busX - target.stopX, this.busZ - target.stopZ);

    if (this.missionMode === 'free') {
      if (dist < 22) {
        this.comboToast = `Tiba di ${target.name}`;
        this.comboTimer = 2.6;
        this.audio.playCashChime();
        this.waypointLandmarkId = null;
        this.refreshActiveRoute();
      }
      return;
    }

    if (this.missionMode === 'passenger') {
      const speedKmh = Math.abs(this.busSpeedMs) * 3.6;
      if (dist < 22 && speedKmh < 14) {
        this.boardingProgress = Math.min(1, this.boardingProgress + dt * 0.65);
        if (this.boardingProgress >= 1) {
          this.boardingProgress = 0;
          this.stopsCompleted += 1;
          const pax = 8 + Math.floor(Math.random() * 14);
          this.passengersCarried += pax;
          const reward = 45000 + pax * 2500;
          this.fareRp += reward;
          this.progress.totalFareRp += reward;
          this.audio.playCashChime();
          this.comboToast = `+${pax} Penumpang · +Rp ${reward.toLocaleString('id-ID')}`;
          this.comboTimer = 2.8;
          this.missionOrderIdx = (this.missionOrderIdx + 1) % PASSENGER_ORDER.length;
          this.waypointLandmarkId = PASSENGER_ORDER[this.missionOrderIdx];
          this.refreshActiveRoute();
        }
      } else {
        this.boardingProgress = Math.max(0, this.boardingProgress - dt * 0.5);
      }
      return;
    }

    if (this.missionMode === 'time_attack') {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      if (this.timeRemainingSec <= 0) {
        this.timeExpired = true;
        this.comboToast = 'Waktu Habis!';
        this.comboTimer = 3.0;
        this.saveProgressNow();
        return;
      }
      if (dist < 24) {
        this.stopsCompleted += 1;
        this.timeRemainingSec = Math.min(180, this.timeRemainingSec + 38);
        const reward = 60000;
        this.fareRp += reward;
        this.progress.totalFareRp += reward;
        if (this.stopsCompleted > this.progress.bestTimeStops) {
          this.progress.bestTimeStops = this.stopsCompleted;
        }
        this.audio.playCashChime();
        this.comboToast = `Checkpoint Tercapai! +38 dtk · +Rp 60.000`;
        this.comboTimer = 2.8;
        this.missionOrderIdx = (this.missionOrderIdx + 1) % PASSENGER_ORDER.length;
        this.waypointLandmarkId = PASSENGER_ORDER[this.missionOrderIdx];
        this.refreshActiveRoute();
      }
    }
  }

  private updateCamera(dt: number): void {
    const speedKmh = Math.abs(this.busSpeedMs) * 3.6;
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 64 + Math.min(8, speedKmh * 0.05)
        : this.cameraMode === 'cinematic'
        ? 46
        : 55 + Math.min(11, speedKmh * 0.07);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
    this.camera.updateProjectionMatrix();

    // Heading-aligned basis vectors
    const fwdX = -Math.sin(this.busHeading);
    const fwdZ = -Math.cos(this.busHeading);
    const rightX = Math.cos(this.busHeading);
    const rightZ = -Math.sin(this.busHeading);

    if (this.vehicleMode === 'train' && this.isPlaying) {
      this.world.railSystem.getPlayerCameraAnchor(
        this.cameraMode,
        _camTargetPos,
        _camLookTarget,
        this.elapsedTime,
      );
    } else if (this.cameraMode === 'chase') {
      const distBack = 14.2 + Math.min(2.8, speedKmh * 0.02);
      _camTargetPos.set(
        this.busX - fwdX * distBack + rightX * (-this.steerAngle * 1.1),
        4.6,
        this.busZ - fwdZ * distBack + rightZ * (-this.steerAngle * 1.1),
      );
      _camLookTarget.set(
        this.busX + fwdX * 14,
        2.1,
        this.busZ + fwdZ * 14,
      );
    } else if (this.cameraMode === 'cockpit') {
      // Right-hand-drive SHD driver eye position
      _camTargetPos.set(
        this.busX + fwdX * 4.78 + rightX * 0.62,
        2.66,
        this.busZ + fwdZ * 4.78 + rightZ * 0.62,
      );
      _camLookTarget.set(
        this.busX + fwdX * 45 + rightX * (0.4 - this.steerAngle * 3.5),
        2.2,
        this.busZ + fwdZ * 45 + rightZ * (0.4 - this.steerAngle * 3.5),
      );
    } else if (this.cameraMode === 'cinematic') {
      // Dramatic orbit framing Bundaran HI fountain, skyscrapers & SHD bus
      const orbitA = this.busHeading + Math.PI * 0.72 + Math.sin(this.elapsedTime * 0.22) * 0.45;
      const dist = this.isPlaying ? 15.5 : 14.8;
      _camTargetPos.set(
        this.busX + Math.sin(orbitA) * dist,
        this.isPlaying ? 3.2 : 3.6 + Math.sin(this.elapsedTime * 0.3) * 0.4,
        this.busZ + Math.cos(orbitA) * dist,
      );
      _camLookTarget.set(this.busX + fwdX * 2, 2.0, this.busZ + fwdZ * 2);
    } else {
      // High aerial drone view showing surrounding Jakarta streets
      _camTargetPos.set(
        this.busX - fwdX * 20,
        28,
        this.busZ - fwdZ * 20,
      );
      _camLookTarget.set(this.busX + fwdX * 10, 0.5, this.busZ + fwdZ * 10);
    }

    const dampLambda = this.cameraMode === 'cockpit' ? 20 : 6.0;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, dampLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, dampLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, dampLambda, dt);

    if (this.shakeAmp > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.6;
    }

    _curLookAt.x = THREE.MathUtils.damp(_curLookAt.x, _camLookTarget.x, dampLambda * 1.15, dt);
    _curLookAt.y = THREE.MathUtils.damp(_curLookAt.y, _camLookTarget.y, dampLambda * 1.15, dt);
    _curLookAt.z = THREE.MathUtils.damp(_curLookAt.z, _camLookTarget.z, dampLambda * 1.15, dt);
    this.camera.lookAt(_curLookAt);
  }

  private computeGearAndRpm(): { gear: string; rpmRatio: number } {
    const kmh = this.busSpeedMs * 3.6;
    if (kmh < -0.5) return { gear: 'R', rpmRatio: Math.min(1, Math.abs(kmh) / 28) };
    if (kmh < 1.2) return { gear: 'N', rpmRatio: 0.14 };
    const thresholds = [20, 38, 56, 74, 94, 130];
    let g = 1;
    let prev = 0;
    for (let i = 0; i < thresholds.length; i++) {
      if (kmh < thresholds[i]) {
        g = i + 1;
        break;
      }
      prev = thresholds[i];
      g = i + 1;
    }
    const maxG = thresholds[g - 1];
    const ratio = THREE.MathUtils.clamp(0.28 + ((kmh - prev) / (maxG - prev)) * 0.68, 0.2, 0.98);
    return { gear: `D${g}`, rpmRatio: ratio };
  }

  private emitHud(): void {
    const { gear, rpmRatio } = this.computeGearAndRpm();
    const target = this.getTargetLandmark();
    const nearest = getNearestLandmark(this.busX, this.busZ);
    const targetDistM = target
      ? Math.round(Math.hypot(this.busX - target.stopX, this.busZ - target.stopZ))
      : nearest.distM;

    this.onHudUpdate({
      speedKmh: Math.round(Math.abs(this.busSpeedMs) * 3.6),
      rpmRatio,
      gear,
      distanceKm: this.distanceKm,
      totalKm: this.progress.totalKm,
      fareRp: this.fareRp,
      bestRunKm: this.progress.bestRunKm,
      overtakeCount: this.overtakeCount,
      comboToast: this.comboToast,
      integrity: this.integrity,
      lightsOn: this.lightsOn,
      highBeam: this.highBeam,
      wipersOn: this.wipersOn,
      blinker: this.blinker,
      teloletActive: this.teloletActive,
      camera: this.cameraMode,
      weather: this.weather,
      livery: this.livery,
      quality: this.quality,
      muted: this.muted,
      isPlaying: this.isPlaying,
      isCrashed: this.isCrashed,
      isSoftwareGl: this.isSoftwareGl,
      fps: this.fps,
      busX: this.vehicleMode === 'train' ? this.lastTrainState.x : this.busX,
      busZ: this.vehicleMode === 'train' ? this.lastTrainState.z : this.busZ,
      busHeading: this.vehicleMode === 'train' ? this.lastTrainState.heading : this.busHeading,
      currentDistrict: this.currentDistrict,
      currentStreet:
        this.vehicleMode === 'train'
          ? this.lastTrainState.lineName
          : this.currentStreet,
      waypointLandmarkId: this.waypointLandmarkId,
      nextLandmark:
        this.vehicleMode === 'train'
          ? this.lastTrainState.nextStationName
          : target
          ? target.shortName
          : nearest.landmark.shortName,
      nextLandmarkDistM:
        this.vehicleMode === 'train' ? this.lastTrainState.nextStationDistM : targetDistM,
      steerAngle: this.steerAngle,
      isMapOpen: this.isMapOpen,
      vehicleMode: this.vehicleMode,
      customBusGlbName: this.customBusGlbName,
      customTrainGlbName: this.customTrainGlbName,
      train: {
        lineId: this.lastTrainState.lineId,
        lineName: this.lastTrainState.lineName,
        speedKmh: this.lastTrainState.speedKmh,
        nextStationName: this.lastTrainState.nextStationName,
        nextStationDistM: this.lastTrainState.nextStationDistM,
        atStation: this.lastTrainState.atStation,
        doorsOpen: this.lastTrainState.doorsOpen,
        stopsServed: this.lastTrainState.stopsServed,
        passengers: this.lastTrainState.passengers,
      },
      mission: {
        mode: this.missionMode,
        activeLabel:
          this.missionMode === 'free'
            ? 'Mode Bebas'
            : this.missionMode === 'passenger'
            ? 'Rute Penumpang'
            : 'Kejar Waktu',
        targetLandmarkId: target ? target.id : null,
        targetLandmarkName: target ? target.shortName : nearest.landmark.shortName,
        targetDistrict: target ? target.district : nearest.landmark.district,
        targetDistM,
        stopsCompleted: this.stopsCompleted,
        passengersCarried: this.passengersCarried,
        boardingProgress: this.boardingProgress,
        timeRemainingSec: this.timeRemainingSec,
        timeExpired: this.timeExpired,
        routePoints: this.routePoints,
      },
    });
  }

  private saveProgressNow(): void {
    this.progress.livery = this.livery;
    this.progress.weather = this.weather;
    this.progress.missionMode = this.missionMode;
    this.progress.quality = this.quality;
    this.progress.muted = this.muted;
    saveProgress(this.progress);
  }

  // Public Controls called from UI
  public startGame(overrideMission?: MissionMode): void {
    this.audio.unlock();
    if (overrideMission) this.missionMode = overrideMission;
    this.isPlaying = true;
    this.isCrashed = false;
    this.isMapOpen = false;
    this.timeExpired = false;
    this.integrity = 100;
    this.distanceKm = 0;
    this.fareRp = 25000;
    this.overtakeCount = 0;
    this.stopsCompleted = 0;
    this.passengersCarried = 0;
    this.boardingProgress = 0;
    this.timeRemainingSec = 80;
    this.missionOrderIdx = 0;

    // Spawn cleanly facing North on Jl. MH Thamrin just south of Monas / Bundaran HI
    this.busX = -6.2;
    this.busZ = 82;
    this.busHeading = 0; // facing North straight into Bundaran HI!
    this.busSpeedMs = 0;
    this.steerAngle = 0;
    this.cameraMode = this.vehicleMode === 'train' ? 'chase' : 'chase';
    this.world.railSystem.setPlayerEnabled(this.vehicleMode === 'train');
    this.waypointLandmarkId =
      this.missionMode === 'free' ? null : PASSENGER_ORDER[0];
    this.world.resetTraffic();
    this.refreshActiveRoute();

    this.comboToast =
      this.vehicleMode === 'train'
        ? `Mode Kereta Api — ${this.lastTrainState.lineName}`
        : this.missionMode === 'passenger'
        ? 'Berhenti di halte tujuan (Monas) untuk naikkan penumpang'
        : this.missionMode === 'time_attack'
        ? 'Capai checkpoint Monas sebelum waktu habis!'
        : 'Jelajahi DKI Jakarta bebas! Tekan P untuk Peta';
    this.comboTimer = 3.5;
    this.saveProgressNow();
    this.emitHud();
  }

  public restartRun(): void {
    this.startGame(this.missionMode);
  }

  public returnToShowcase(): void {
    this.isPlaying = false;
    this.isCrashed = false;
    this.isMapOpen = false;
    this.timeExpired = false;
    this.world.railSystem.setPlayerEnabled(false);
    this.cameraMode = 'cinematic';
    this.showcaseAngle = Math.atan2(this.busZ, this.busX);
    this.world.setActiveMarker(0, 0, '#f59e0b', false);
    this.emitHud();
  }

  public setVehicleMode(mode: VehicleMode): void {
    this.vehicleMode = mode;
    this.world.railSystem.setPlayerEnabled(mode === 'train' && this.isPlaying);
    this.emitHud();
  }

  public setTrainLine(lineId: RailLineId): void {
    this.world.railSystem.setPlayerLine(lineId);
    this.world.railSystem.setPlayerEnabled(this.vehicleMode === 'train' && this.isPlaying);
    this.emitHud();
  }

  public async loadCustomVehicleGlb(target: VehicleMode, file: File): Promise<void> {
    const opts =
      target === 'bus'
        ? { length: 12.0, maxWidth: 2.65 }
        : { length: 15.2, maxWidth: 3.1 };
    const loaded = await loadBlenderGlbFromFile(file, opts);
    if (this.disposed) {
      disposeObject3D(loaded);
      return;
    }
    if (target === 'bus') {
      if (this.customBusTemplate) disposeObject3D(this.customBusTemplate);
      this.customBusTemplate = loaded;
      this.customBusGlbName = file.name;
      this.bus.setCustomGlb(loaded.clone());
      this.comboToast = `Model Bus GLB dimuat: ${file.name}`;
    } else {
      if (this.customTrainTemplate) disposeObject3D(this.customTrainTemplate);
      this.customTrainTemplate = loaded;
      this.customTrainGlbName = file.name;
      this.world.railSystem.setCustomTrainGlb(loaded.clone());
      this.comboToast = `Model Kereta GLB dimuat: ${file.name}`;
    }
    this.comboTimer = 3.2;
    this.emitHud();
  }

  public resetCustomVehicleGlb(target: VehicleMode): void {
    if (target === 'bus') {
      this.bus.setCustomGlb(null);
      if (this.customBusTemplate) {
        disposeObject3D(this.customBusTemplate);
        this.customBusTemplate = null;
      }
      this.customBusGlbName = null;
      this.comboToast = 'Model Bus kembali ke default SHD';
    } else {
      this.world.railSystem.setCustomTrainGlb(null);
      if (this.customTrainTemplate) {
        disposeObject3D(this.customTrainTemplate);
        this.customTrainTemplate = null;
      }
      this.customTrainGlbName = null;
      this.comboToast = 'Model Kereta kembali ke default';
    }
    this.comboTimer = 2.6;
    this.emitHud();
  }

  public toggleTrainDoors(): void {
    this.world.railSystem.toggleDoors();
    this.emitHud();
  }

  public setMissionMode(mode: MissionMode): void {
    this.missionMode = mode;
    this.saveProgressNow();
    this.emitHud();
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    this.quality = q;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, q === 'ultra' ? 2 : 1.5),
    );
    if (!this.isSoftwareGl) {
      const sRes = q === 'ultra' ? 2048 : 1024;
      this.sunLight.shadow.mapSize.set(sRes, sRes);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
      if (this.bloomPass) {
        this.bloomPass.strength = q === 'ultra' ? 0.42 : 0.26;
      }
    }
    this.world.applyQuality(q);
    this.saveProgressNow();
    this.emitHud();
  }

  public setMapOpen(open: boolean): void {
    this.isMapOpen = open;
    this.emitHud();
  }

  public setWaypoint(landmarkId: string | null): void {
    this.waypointLandmarkId = landmarkId;
    this.refreshActiveRoute();
    if (landmarkId) {
      const lm = JAKARTA_LANDMARKS.find((l) => l.id === landmarkId);
      if (lm) {
        this.comboToast = `Rute GPS menuju ${lm.shortName}`;
        this.comboTimer = 2.4;
      }
    }
    this.emitHud();
  }

  public teleportToLandmark(landmarkId: string): void {
    const lm = JAKARTA_LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return;
    this.busX = lm.stopX;
    this.busZ = lm.stopZ;
    this.busHeading = lm.stopHeading;
    this.busSpeedMs = 0;
    this.steerAngle = 0;
    this.isMapOpen = false;
    this.currentDistrict = lm.district;
    this.comboToast = `Pindah ke ${lm.name}`;
    this.comboTimer = 2.4;
    this.refreshActiveRoute();
    this.emitHud();
  }

  public setWeather(mode: WeatherMode): void {
    this.audio.unlock();
    this.weather = mode;
    const cfg = WEATHER_PRESETS[mode];
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    this.scene.background = new THREE.Color(cfg.fogColor);

    const rawEnv = createEquirectEnvTexture(
      cfg.skyTop,
      cfg.skyMid,
      cfg.skyHorizon,
      cfg.sunGlowColor,
      cfg.id === 'night_rain',
    );
    const nextEnv = this.pmremGenerator.fromEquirectangular(rawEnv).texture;
    rawEnv.dispose();
    this.pmremEnvTex.dispose();
    this.pmremEnvTex = nextEnv;
    this.scene.environment = nextEnv;
    this.scene.environmentIntensity = cfg.envIntensity;

    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.rimColor);
    this.rimLight.intensity = cfg.rimIntensity;
    this.renderer.toneMappingExposure = cfg.exposure;
    this.lightsOn = cfg.defaultLightsOn;
    this.wipersOn = cfg.hasRain;
    this.world.applyWeather(cfg);
    this.saveProgressNow();
    this.emitHud();
  }

  public setLivery(id: LiveryId): void {
    this.livery = id;
    this.bus.applyLivery(id);
    this.saveProgressNow();
    this.emitHud();
  }

  public setCamera(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHud();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'cockpit', 'cinematic', 'overhead'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.emitHud();
  }

  public toggleLights(): void {
    if (!this.lightsOn) {
      this.lightsOn = true;
      this.highBeam = false;
    } else if (!this.highBeam) {
      this.highBeam = true;
    } else {
      this.lightsOn = false;
      this.highBeam = false;
    }
    this.emitHud();
  }

  public toggleWipers(): void {
    this.wipersOn = !this.wipersOn;
    this.emitHud();
  }

  public toggleBlinker(mode: 'left' | 'right' | 'hazard'): void {
    this.blinker = this.blinker === mode ? 'off' : mode;
    this.emitHud();
  }

  public triggerTelolet(): void {
    const started = this.audio.playTelolet(() => {
      this.teloletActive = false;
      this.emitHud();
    });
    if (started) {
      this.teloletActive = true;
      if (this.isPlaying) {
        this.fareRp += 5000;
        this.progress.totalFareRp += 5000;
        this.comboToast = 'Om Telolet Om! · +Rp 5.000';
        this.comboTimer = 2.4;
      }
      this.emitHud();
    }
  }

  public hornStart(): void {
    this.audio.playHornStart();
  }

  public hornStop(): void {
    this.audio.playHornStop();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.saveProgressNow();
    this.emitHud();
  }

  public setTouchInput(field: keyof InputState, pressed: boolean): void {
    if (pressed) this.audio.unlock();
    this.input[field] = pressed;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.saveProgressNow();
    this.audio.dispose();
    if (this.customBusTemplate) {
      disposeObject3D(this.customBusTemplate);
      this.customBusTemplate = null;
    }
    if (this.customTrainTemplate) {
      disposeObject3D(this.customTrainTemplate);
      this.customTrainTemplate = null;
    }
    this.bus.dispose();
    this.world.dispose();
    this.pmremEnvTex.dispose();
    this.pmremGenerator.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { BUNDARAN_HI };
