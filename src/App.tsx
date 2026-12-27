import React, { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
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
  muted: false,
  isPlaying: false,
  isCrashed: false,
  isSoftwareGl: false,
  fps: 60,
  nextLandmark: 'Jak-Tim · Terminal Kp. Rambutan',
  nextLandmarkDistM: 450,
  steerAngle: 0,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BusGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);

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
        <h1 className="font-display text-2xl font-bold text-white">Nusantara Express</h1>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Gagal memuat renderer 3D WebGL ({webglError}). Coba aktifkan akselerasi hardware atau buka di browser modern.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080c12]">
      {/* Isolated WebGL canvas mount container (never torn down by React HUD updates) */}
      <div ref={mountRef} className="h-full w-full" />

      <GameHud
        hud={hud}
        onStart={() => engineRef.current?.startGame()}
        onRestart={() => engineRef.current?.restartRun()}
        onBackToMenu={() => engineRef.current?.returnToShowcase()}
        onSetWeather={(w) => engineRef.current?.setWeather(w)}
        onSetLivery={(id) => engineRef.current?.setLivery(id)}
        onSetCamera={(c) => engineRef.current?.setCamera(c)}
        onCycleCamera={() => engineRef.current?.cycleCamera()}
        onToggleLights={() => engineRef.current?.toggleLights()}
        onToggleWipers={() => engineRef.current?.toggleWipers()}
        onToggleBlinker={(m) => engineRef.current?.toggleBlinker(m)}
        onTelolet={() => engineRef.current?.triggerTelolet()}
        onHornStart={() => engineRef.current?.hornStart()}
        onHornStop={() => engineRef.current?.hornStop()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onTouchInput={(field, pressed) => engineRef.current?.setTouchInput(field, pressed)}
      />
    </div>
  );
}

export default App;
