import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BusAudioEngine } from './audio';
import { createIndonesianBus, type BusRig } from './busModel';
import {
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  createIndonesianWorld,
  type WorldController,
} from './world';
import {
  WEATHER_PRESETS,
  loadProgress,
  saveProgress,
  type BlinkerMode,
  type CameraMode,
  type HudSnapshot,
  type InputState,
  type LiveryId,
  type PersistedProgress,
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
const _curLookAt = new THREE.Vector3(0, 2, -10);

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
  private pmremEnvTex: THREE.Texture;

  private rafId = 0;
  private lastTimestamp = 0;
  private disposed = false;
  private elapsedTime = 0;
  private hudEmitTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;

  // Game & Vehicle state
  private progress: PersistedProgress;
  private isPlaying = false;
  private isCrashed = false;
  private weather: WeatherMode;
  private livery: LiveryId;
  private cameraMode: CameraMode = 'cinematic';
  private lightsOn = true;
  private highBeam = false;
  private wipersOn = false;
  private blinker: BlinkerMode = 'off';
  private blinkerTimer = 0;
  private blinkerPulse = false;
  private teloletActive = false;
  private muted = false;

  // Physics
  private busX = -6.8;
  private busZ = 0;
  private busSpeedMs = 15.5; // cruise gently on title screen
  private steerAngle = 0;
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
    this.muted = this.progress.muted;
    this.isSoftwareGl = detectSoftwareWebGL();

    const wCfg = WEATHER_PRESETS[this.weather];
    this.lightsOn = wCfg.defaultLightsOn;
    this.wipersOn = wCfg.hasRain;

    // 1. Renderer setup with software-WebGL guard & ACES filmic tone mapping
    const renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = wCfg.exposure;
    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 2. Scene, Fog & Studio Environment Reflection (RoomEnvironment)
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(wCfg.fogColor, wCfg.fogDensity);
    scene.background = new THREE.Color(wCfg.fogColor);
    this.scene = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = wCfg.envIntensity;
    pmrem.dispose();
    this.pmremEnvTex = envTex;

    // 3. Camera
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(56, aspect, 0.2, 620);
    camera.position.set(this.busX - 6.8, 2.2, 11.5);
    this.camera = camera;

    // 4. Balanced 3-Point Outdoor Lighting Rig (Warm Sun Key + Cool Sky Hemi + Rim)
    const sunLight = new THREE.DirectionalLight(wCfg.sunColor, wCfg.sunIntensity);
    sunLight.position.set(...wCfg.sunPos);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.camera.left = -42;
    sunLight.shadow.camera.right = 42;
    sunLight.shadow.camera.top = 42;
    sunLight.shadow.camera.bottom = -42;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);
    scene.add(sunLight.target);
    this.sunLight = sunLight;

    const hemiLight = new THREE.HemisphereLight(wCfg.hemiSky, wCfg.hemiGround, wCfg.hemiIntensity);
    scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const rimLight = new THREE.DirectionalLight(wCfg.rimColor, wCfg.rimIntensity);
    rimLight.position.set(45, 28, 70);
    scene.add(rimLight);
    this.rimLight = rimLight;

    // 5. Build World & Hero SHD Bus
    this.world = createIndonesianWorld(scene, maxAniso, wCfg);
    this.bus = createIndonesianBus(maxAniso, this.livery);
    this.bus.root.position.set(this.busX, 0, this.busZ);
    scene.add(this.bus.root);

    // 6. Audio
    this.audio = new BusAudioEngine();
    this.audio.setMuted(this.muted);

    // 7. Cinematic Post-Processing (Bloom on LEDs, headlights, taillights) — GPU only
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(Math.floor(w * 0.5), Math.floor(h * 0.5)), 0.34, 0.55, 0.92);
      composer.addPass(bloom);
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

    // Emit initial snapshot & kick off loop
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.tick();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) {
      e.preventDefault();
    }
    this.audio.unlock();
    const isRepeat = this.keyState.has(k);
    this.keyState.add(k);

    if (isRepeat) return;
    if (k === 'KeyC') this.cycleCamera();
    if (k === 'KeyL') this.toggleLights();
    if (k === 'KeyH' && this.isPlaying) {
      // H sounds air horn in game
      this.hornStart();
    }
    if (k === 'KeyT') this.triggerTelolet();
    if (k === 'KeyW' && e.shiftKey) this.toggleWipers();
    if (k === 'KeyR') this.toggleWipers();
    if (k === 'KeyQ') this.toggleBlinker('left');
    if (k === 'KeyE') this.toggleBlinker('right');
    if (k === 'KeyX') this.toggleBlinker('hazard');
    if (k === 'KeyM') this.toggleMute();
    if (k === 'KeyB') this.hornStart();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const k = e.code;
    this.keyState.delete(k);
    if (k === 'KeyH' || k === 'KeyB') {
      this.hornStop();
    }
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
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

  private stepSimulation(dt: number): void {
    const wCfg = WEATHER_PRESETS[this.weather];

    const throttle = this.input.throttle || this.keyState.has('KeyW') || this.keyState.has('ArrowUp');
    const brake = this.input.brake || this.keyState.has('KeyS') || this.keyState.has('ArrowDown');
    const left = this.input.left || this.keyState.has('KeyA') || this.keyState.has('ArrowLeft');
    const right = this.input.right || this.keyState.has('KeyD') || this.keyState.has('ArrowRight');
    const handbrake = this.input.handbrake || this.keyState.has('Space');

    if (this.collisionCooldown > 0) this.collisionCooldown -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboToast = null;
    }

    // Blinker pulse & tick sound
    if (this.blinker !== 'off') {
      this.blinkerTimer += dt;
      if (this.blinkerTimer >= 0.42) {
        this.blinkerTimer = 0;
        this.blinkerPulse = !this.blinkerPulse;
        if (this.isPlaying) {
          this.audio.playBlinkerTick(this.blinkerPulse);
        }
      }
    } else {
      this.blinkerPulse = false;
      this.blinkerTimer = 0;
    }

    // Target physics update
    let targetPitch = 0;
    let targetRoll = 0;

    if (!this.isPlaying) {
      // Autopilot scenic cruise for live title screen showcase
      this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 16.5, 1.5, dt);
      this.busX = THREE.MathUtils.damp(this.busX, -6.5 + Math.sin(this.elapsedTime * 0.25) * 0.6, 1.5, dt);
      this.steerAngle = Math.sin(this.elapsedTime * 0.25) * 0.08;
      this.busZ -= this.busSpeedMs * dt;
    } else if (this.isCrashed) {
      this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 0, 5.0, dt);
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, 0, 4.0, dt);
    } else {
      const maxSpeedMs = 34.5; // ~124 km/h realistic Indonesian highway bus top speed
      const accelForce = 7.4;
      const brakeForce = 18.5;
      const drag = 0.22;

      if (throttle && !handbrake) {
        this.busSpeedMs += accelForce * (1 - this.busSpeedMs / (maxSpeedMs * 1.15)) * dt;
        targetPitch = 0.014; // slight rear squat on heavy acceleration
      }
      if (brake) {
        if (this.busSpeedMs > 0.2) {
          this.busSpeedMs -= brakeForce * dt;
          targetPitch = -0.022; // front dive under air brakes
        } else {
          this.busSpeedMs -= 5.2 * dt; // reverse
        }
      }
      if (handbrake) {
        this.busSpeedMs = THREE.MathUtils.damp(this.busSpeedMs, 0, 4.8, dt);
        targetPitch = this.busSpeedMs > 2 ? -0.026 : 0;
      }
      if (!throttle && !brake && !handbrake) {
        // Gentle rolling resistance
        const sign = Math.sign(this.busSpeedMs);
        this.busSpeedMs -= sign * (drag + Math.abs(this.busSpeedMs) * 0.032) * dt;
        if (Math.abs(this.busSpeedMs) < 0.08) this.busSpeedMs = 0;
      }
      this.busSpeedMs = THREE.MathUtils.clamp(this.busSpeedMs, -7.5, maxSpeedMs);

      // Steering response scaled by speed
      const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput, 7.5, dt);

      const speedFactor = THREE.MathUtils.clamp(Math.abs(this.busSpeedMs) / 7.5, 0, 1);
      const lateralSpeed = -this.steerAngle * (4.6 + Math.abs(this.busSpeedMs) * 0.095) * speedFactor;
      const dirSign = this.busSpeedMs >= -0.05 ? 1 : -1;
      this.busX += lateralSpeed * dirSign * dt;
      this.busX = THREE.MathUtils.clamp(this.busX, PLAYER_MIN_X, PLAYER_MAX_X);

      // Subtle heavy-coach suspension body roll in turns
      targetRoll = -this.steerAngle * 0.028 * speedFactor;

      // Guardrail gentle scrape feedback
      if (this.busX <= PLAYER_MIN_X + 0.05 || this.busX >= PLAYER_MAX_X - 0.05) {
        if (Math.abs(steerInput) > 0 && this.busSpeedMs > 6) {
          this.shakeAmp = Math.max(this.shakeAmp, 0.06);
        }
      }

      // Move bus forward along -Z
      const dz = this.busSpeedMs * dt;
      this.busZ -= dz;
      if (dz > 0) {
        const kmInc = dz / 1000;
        this.distanceKm += kmInc;
        this.progress.totalKm += kmInc;
        if (this.distanceKm > this.progress.bestRunKm) {
          this.progress.bestRunKm = this.distanceKm;
        }
      }

      // Check clean overtakes & collisions with AI traffic
      const busHalfW = 1.24;
      const busHalfL = 5.9;
      for (const tv of this.world.traffic) {
        if (tv.dir === 1) continue; // separated by center concrete barrier
        const dx = Math.abs(this.busX - tv.group.position.x);
        const relZ = tv.group.position.z - this.busZ; // positive if traffic is behind us

        // Clean overtake bonus!
        if (!tv.overtaken && relZ > 11 && this.busSpeedMs > 8) {
          tv.overtaken = true;
          this.overtakeCount += 1;
          const bonus = tv.kind === 'bus' ? 25000 : 12000;
          this.fareRp += bonus;
          this.progress.totalFareRp += bonus;
          this.comboToast = tv.kind === 'bus' ? `Salip Bus · +Rp 25.000` : `Salip Aman · +Rp 12.000`;
          this.comboTimer = 2.1;
          this.audio.playCashChime();
        }

        // Collision check
        if (dx < busHalfW + tv.halfWidth - 0.2 && Math.abs(relZ) < busHalfL + tv.halfLength - 0.45 && this.collisionCooldown <= 0) {
          this.collisionCooldown = 1.1;
          this.audio.playCollisionThud();
          this.shakeAmp = 0.28;
          this.integrity = Math.max(0, this.integrity - 20);
          // Soft bounce away so player doesn't get stuck inside vehicle
          this.busSpeedMs = Math.max(2, this.busSpeedMs * 0.45);
          const push = this.busX < tv.group.position.x ? -1.4 : 1.4;
          this.busX = THREE.MathUtils.clamp(this.busX + push, PLAYER_MIN_X, PLAYER_MAX_X);
          this.comboToast = 'Hati-hati! Jaga jarak aman';
          this.comboTimer = 2.2;
          if (this.integrity <= 0) {
            this.isCrashed = true;
            this.saveProgressNow();
          }
        }
      }
    }

    // Spring-damp suspension & shake
    this.pitch = THREE.MathUtils.damp(this.pitch, targetPitch, 6.5, dt);
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 6.5, dt);
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 8.0, dt);

    // Update bus transform & detailed animation
    this.bus.root.position.set(this.busX, 0, this.busZ);
    this.bus.root.rotation.y = this.steerAngle * 0.06 * THREE.MathUtils.clamp(this.busSpeedMs / 12, 0, 1);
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

    // Follow sun shadow frustum tightly around bus for crisp PS5-grade shadows
    this.sunLight.position.set(
      this.busX + wCfg.sunPos[0] * 0.55,
      wCfg.sunPos[1] * 0.55,
      this.busZ + wCfg.sunPos[2] * 0.55,
    );
    this.sunLight.target.position.set(this.busX, 0, this.busZ - 14);
    this.sunLight.target.updateMatrixWorld();

    // Update world chunks, AI traffic, rain streaks
    this.world.update(this.busZ, this.busX, this.busSpeedMs, dt, this.elapsedTime, wCfg);

    // Audio engine update
    const { rpmRatio } = this.computeGearAndRpm();
    this.audio.update(
      Math.abs(this.busSpeedMs) * 3.6,
      rpmRatio,
      throttle,
      brake || handbrake,
      wCfg.hasRain,
      this.isPlaying && !this.isCrashed,
    );

    // Periodic autosave
    this.saveTimer += dt;
    if (this.saveTimer >= 5.0) {
      this.saveTimer = 0;
      this.saveProgressNow();
    }
  }

  private updateCamera(dt: number): void {
    const speedKmh = Math.abs(this.busSpeedMs) * 3.6;
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 64 + Math.min(8, speedKmh * 0.06)
        : this.cameraMode === 'cinematic'
        ? 44
        : 54 + Math.min(12, speedKmh * 0.09);

    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.5, dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'chase') {
      _camTargetPos.set(
        this.busX + this.steerAngle * 0.7,
        4.15,
        this.busZ + 12.6 + Math.min(2.4, speedKmh * 0.018),
      );
      _camLookTarget.set(this.busX - this.steerAngle * 1.1, 2.0, this.busZ - 16);
    } else if (this.cameraMode === 'cockpit') {
      // Right-hand-drive Indonesian SHD driver eye position
      _camTargetPos.set(this.busX + 0.62, 2.66, this.busZ - 4.78);
      _camLookTarget.set(this.busX + 0.45 - this.steerAngle * 3.2, 2.24, this.busZ - 48);
    } else if (this.cameraMode === 'cinematic') {
      // Dramatic low-angle showcase orbiting front-three-quarter of the SHD coach
      const angle = this.isPlaying
        ? Math.sin(this.elapsedTime * 0.22) * 0.42 + 0.52
        : Math.sin(this.elapsedTime * 0.16) * 0.55 + 0.48;
      const dist = this.isPlaying ? 13.5 : 12.2;
      _camTargetPos.set(
        this.busX + Math.sin(angle) * dist * 0.72,
        1.85 + Math.sin(this.elapsedTime * 0.3) * 0.25,
        this.busZ - Math.cos(angle) * dist * 0.92,
      );
      _camLookTarget.set(this.busX, 1.9, this.busZ + 0.5);
    } else {
      // Overhead wide view
      _camTargetPos.set(this.busX + 0.8, 17.5, this.busZ + 15.5);
      _camLookTarget.set(this.busX, 1.0, this.busZ - 14);
    }

    const dampLambda = this.cameraMode === 'cockpit' ? 18 : 6.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, dampLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, dampLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, dampLambda, dt);

    // Subtle impact screen shake
    if (this.shakeAmp > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp * 0.6;
    }

    _curLookAt.x = THREE.MathUtils.damp(_curLookAt.x, _camLookTarget.x, dampLambda * 1.1, dt);
    _curLookAt.y = THREE.MathUtils.damp(_curLookAt.y, _camLookTarget.y, dampLambda * 1.1, dt);
    _curLookAt.z = THREE.MathUtils.damp(_curLookAt.z, _camLookTarget.z, dampLambda * 1.1, dt);
    this.camera.lookAt(_curLookAt);
  }

  private computeGearAndRpm(): { gear: string; rpmRatio: number } {
    const kmh = this.busSpeedMs * 3.6;
    if (kmh < -0.5) return { gear: 'R', rpmRatio: Math.min(1, Math.abs(kmh) / 28) };
    if (kmh < 1.2) return { gear: 'N', rpmRatio: 0.14 };
    const thresholds = [22, 42, 62, 82, 102, 140];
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
    const lm = this.world.getNextLandmark(this.busZ);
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
      muted: this.muted,
      isPlaying: this.isPlaying,
      isCrashed: this.isCrashed,
      isSoftwareGl: this.isSoftwareGl,
      fps: this.fps,
      nextLandmark: lm.name,
      nextLandmarkDistM: lm.distM,
      steerAngle: this.steerAngle,
    });
  }

  private saveProgressNow(): void {
    this.progress.livery = this.livery;
    this.progress.weather = this.weather;
    this.progress.muted = this.muted;
    saveProgress(this.progress);
  }

  // Public Controls called from UI
  public startGame(): void {
    this.audio.unlock();
    this.isPlaying = true;
    this.isCrashed = false;
    this.integrity = 100;
    this.distanceKm = 0;
    this.fareRp = 25000;
    this.overtakeCount = 0;
    this.busSpeedMs = 14;
    this.cameraMode = 'chase';
    this.world.resetTraffic(this.busZ);
    this.comboToast = 'Selamat jalan! Klakson Telolet tekan T';
    this.comboTimer = 3.0;
    this.emitHud();
  }

  public restartRun(): void {
    this.startGame();
  }

  public returnToShowcase(): void {
    this.isPlaying = false;
    this.isCrashed = false;
    this.cameraMode = 'cinematic';
    this.emitHud();
  }

  public setWeather(mode: WeatherMode): void {
    this.audio.unlock();
    this.weather = mode;
    const cfg = WEATHER_PRESETS[mode];
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    this.scene.background = new THREE.Color(cfg.fogColor);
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
    this.bus.dispose();
    this.world.dispose();
    this.pmremEnvTex.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
