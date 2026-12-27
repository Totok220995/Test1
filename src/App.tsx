import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { JakartaMapOverlay } from './components/JakartaMapOverlay';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { TrainHud } from './components/TrainHud';
import { BusGameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0.14,
  gear: 'N',
  distanceKm: 0,
  totalKm: 0,
  fareRp: 25000,
  bestRunKm: 0,
  overtakeCount: 0,
  comboToast: null,
  integrity: 100,
  lightsOn: true,
  highBeam: false,
  wipersOn: false,
  blinker: 'off',
  teloletActive: false,
  camera: 'cinematic',
  weather: 'sunset',
  livery: 'nusantara',
  quality: 'ultra',
  muted: false,
  isPlaying: false,
  isCrashed: false,
  isSoftwareGl: false,
  fps: 60,
  busX: 40,
  busZ: 0,
  busHeading: 0,
  currentDistrict: 'Jakarta Pusat',
  currentStreet: 'Bundaran HI',
  waypointLandmarkId: 'monas',
  nextLandmark: 'Monas',
  nextLandmarkDistM: 320,
  steerAngle: 0,
  isMapOpen: false,
  vehicleMode: 'bus',
  customBusGlbName: null,
  customTrainGlbName: null,
  train: {
    lineId: 'krl_bogor',
    lineName: 'KRL Lin Bogor / KAI Gambir',
    speedKmh: 0,
    nextStationName: 'Gambir',
    nextStationDistM: 0,
    atStation: false,
    doorsOpen: false,
    stopsServed: 0,
    passengers: 42,
  },
  mission: {
    mode: 'free',
    activeLabel: 'Mode Bebas',
    targetLandmarkId: null,
    targetLandmarkName: 'Monas',
    targetDistrict: 'Jakarta Pusat',
    targetDistM: 320,
    stopsCompleted: 0,
    passengersCarried: 0,
    boardingProgress: 0,
    timeRemainingSec: 75,
    timeExpired: false,
    routePoints: [],
  },
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BusGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [loadingDone, setLoadingDone] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [glbBusy, setGlbBusy] = useState(false);
  const [glbError, setGlbError] = useState<string | null>(null);
  const handleLoadingFinished = useCallback(() => setLoadingDone(true), []);

  const handleUploadGlb = useCallback(async (target: 'bus' | 'train', file: File) => {
    const engine = engineRef.current;
    if (!engine) return;
    setGlbBusy(true);
    setGlbError(null);
    try {
      await engine.loadCustomVehicleGlb(target, file);
    } catch (err) {
      setGlbError(err instanceof Error ? err.message : 'Gagal memuat file GLB.');
    } finally {
      setGlbBusy(false);
    }
  }, []);

  const handleResetGlb = useCallback((target: 'bus' | 'train') => {
    setGlbError(null);
    engineRef.current?.resetCustomVehicleGlb(target);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    try {
      const engine = new BusGameEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'WebGL tidak tersedia pada perangkat ini.',
      );
    }
  }, []);

  if (webglError) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-[#080c12] p-6 text-center text-slate-200">
        <h1 className="font-display text-2xl font-bold text-white">
          Simulator kendaraan
        </h1>
        <p className="mt-1 text-xs font-semibold text-amber-400">by:totok susanto</p>
        <p className="mt-3 max-w-md text-sm text-slate-400">
          Gagal memuat renderer 3D WebGL ({webglError}). Coba aktifkan akselerasi hardware atau buka di browser modern.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080c12]">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* 1. Startup Loading Screen ("Simulator kendaraan by:totok susanto") */}
      {!loadingDone && <LoadingScreen onFinished={handleLoadingFinished} />}

      {/* 2. Post-Loading Main Menu Pilihan (1. Mode Kereta Api / 2. Mode Bus + Play) */}
      {loadingDone && !hud.isPlaying && !hud.isMapOpen && (
        <MainMenuOverlay
          hud={hud}
          glbBusy={glbBusy}
          glbError={glbError}
          onSelectVehicle={(mode) => engineRef.current?.setVehicleMode(mode)}
          onSelectTrainLine={(id) => engineRef.current?.setTrainLine(id)}
          onSelectLivery={(id) => engineRef.current?.setLivery(id)}
          onSelectMission={(m) => engineRef.current?.setMissionMode(m)}
          onSelectWeather={(w) => engineRef.current?.setWeather(w)}
          onUploadGlb={handleUploadGlb}
          onResetGlb={handleResetGlb}
          onOpenMap={() => engineRef.current?.setMapOpen(true)}
          onPlay={() => engineRef.current?.startGame()}
        />
      )}

      {/* 3. Active Gameplay HUD (Train Masinis HUD or Bus SHD HUD) */}
      {loadingDone && hud.isPlaying && hud.vehicleMode === 'train' && (
        <TrainHud
          hud={hud}
          onSelectLine={(id) => engineRef.current?.setTrainLine(id)}
          onToggleDoors={() => engineRef.current?.toggleTrainDoors()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleMap={() => engineRef.current?.setMapOpen(!hud.isMapOpen)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onSetWeather={(w) => engineRef.current?.setWeather(w)}
          onBackToMenu={() => engineRef.current?.returnToShowcase()}
          onTouchInput={(field, pressed) => engineRef.current?.setTouchInput(field, pressed)}
        />
      )}

      {loadingDone && hud.isPlaying && hud.vehicleMode === 'bus' && (
        <GameHud
          hud={hud}
          onStart={() => engineRef.current?.startGame()}
          onRestart={() => engineRef.current?.restartRun()}
          onBackToMenu={() => engineRef.current?.returnToShowcase()}
          onSetWeather={(w) => engineRef.current?.setWeather(w)}
          onSetLivery={(id) => engineRef.current?.setLivery(id)}
          onSetMissionMode={(m) => engineRef.current?.setMissionMode(m)}
          onSetQuality={(q) => engineRef.current?.setGraphicsQuality(q)}
          onSetCamera={(c) => engineRef.current?.setCamera(c)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleMap={() => engineRef.current?.setMapOpen(!hud.isMapOpen)}
          onToggleLights={() => engineRef.current?.toggleLights()}
          onToggleWipers={() => engineRef.current?.toggleWipers()}
          onToggleBlinker={(m) => engineRef.current?.toggleBlinker(m)}
          onTelolet={() => engineRef.current?.triggerTelolet()}
          onHornStart={() => engineRef.current?.hornStart()}
          onHornStop={() => engineRef.current?.hornStop()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTouchInput={(field, pressed) => engineRef.current?.setTouchInput(field, pressed)}
        />
      )}

      {hud.isMapOpen && (
        <JakartaMapOverlay
          hud={hud}
          onClose={() => engineRef.current?.setMapOpen(false)}
          onSetWaypoint={(id) => engineRef.current?.setWaypoint(id)}
          onTeleport={(id) => engineRef.current?.teleportToLandmark(id)}
        />
      )}
    </div>
  );
}

export default App;
