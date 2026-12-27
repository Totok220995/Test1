import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  CornerUpLeft,
  CornerUpRight,
  Lightbulb,
  Menu,
  RotateCcw,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  LIVERIES,
  WEATHER_PRESETS,
  formatRupiah,
  type CameraMode,
  type HudSnapshot,
  type InputState,
  type LiveryId,
  type WeatherMode,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onStart: () => void;
  onRestart: () => void;
  onBackToMenu: () => void;
  onSetWeather: (w: WeatherMode) => void;
  onSetLivery: (id: LiveryId) => void;
  onSetCamera: (c: CameraMode) => void;
  onCycleCamera: () => void;
  onToggleLights: () => void;
  onToggleWipers: () => void;
  onToggleBlinker: (m: 'left' | 'right' | 'hazard') => void;
  onTelolet: () => void;
  onHornStart: () => void;
  onHornStop: () => void;
  onToggleMute: () => void;
  onTouchInput: (field: keyof InputState, pressed: boolean) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Kejar',
  cockpit: 'Kokpit',
  cinematic: 'Sinematik',
  overhead: 'Atas',
};

const DKI_STOPS: Array<{ label: string; x: number; y: number }> = [
  { label: 'Kp. Rambutan', x: 78, y: 80 },
  { label: 'TB Simatupang', x: 46, y: 78 },
  { label: 'Semanggi', x: 52, y: 55 },
  { label: 'Monas', x: 54, y: 36 },
  { label: 'Kota Tua', x: 38, y: 20 },
  { label: 'Tj. Priok', x: 76, y: 18 },
  { label: 'Cawang', x: 76, y: 56 },
];

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onStart,
  onRestart,
  onBackToMenu,
  onSetWeather,
  onSetLivery,
  onCycleCamera,
  onToggleLights,
  onToggleWipers,
  onToggleBlinker,
  onTelolet,
  onHornStart,
  onHornStop,
  onToggleMute,
  onTouchInput,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const currentLivery = LIVERIES[hud.livery];

  // Progress along DKI Jakarta loop (every 4.05 km completes one circuit)
  const loopProgress = (hud.distanceKm % 4.05) / 4.05;
  const segFloat = loopProgress * DKI_STOPS.length;
  const segIdx = Math.floor(segFloat) % DKI_STOPS.length;
  const nextIdx = (segIdx + 1) % DKI_STOPS.length;
  const segT = segFloat - Math.floor(segFloat);
  const busDotX = DKI_STOPS[segIdx].x + (DKI_STOPS[nextIdx].x - DKI_STOPS[segIdx].x) * segT;
  const busDotY = DKI_STOPS[segIdx].y + (DKI_STOPS[nextIdx].y - DKI_STOPS[segIdx].y) * segT;

  const touchBind = (field: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchInput(field, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchInput(field, false);
    },
    onPointerLeave: () => onTouchInput(field, false),
    onPointerCancel: () => onTouchInput(field, false),
  });

  // Live Title / Showcase Overlay (keeps >80% of 3D viewport completely open!)
  if (!hud.isPlaying) {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-8">
        {/* Top subtle bar */}
        <div className="flex items-start justify-between gap-4">
          <div className="pointer-events-auto">
            <h1
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.65)]"
              style={{ textWrap: 'balance' }}
            >
              Nusantara Express
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-200 drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]">
              <span>DKI Jakarta</span>
              <span aria-hidden="true">·</span>
              <span>{currentLivery.route}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Rekor {hud.bestRunKm.toFixed(1)} km</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="pointer-events-auto btn-press flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/80 text-slate-100 hover:bg-[#131d2b]"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Compact Bottom Control Bar for Showcase & Launch */}
        <div className="pointer-events-auto flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-3 rounded-xl border border-white/15 bg-[#0a1019]/84 p-4 sm:flex-row sm:items-center sm:gap-5">
            {/* Livery Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">Armada Bus</span>
              <div className="flex items-center gap-1.5">
                {(Object.keys(LIVERIES) as LiveryId[]).map((id) => {
                  const item = LIVERIES[id];
                  const active = hud.livery === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetLivery(id)}
                      className={`btn-press flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                        active
                          ? 'border-amber-400/80 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.swatchHex }}
                      />
                      <span>{item.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden h-9 w-px bg-white/10 sm:block" />

            {/* Weather Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">Suasana Jakarta</span>
              <div className="flex items-center gap-1.5">
                {(Object.keys(WEATHER_PRESETS) as WeatherMode[]).map((wId) => {
                  const w = WEATHER_PRESETS[wId];
                  const active = hud.weather === wId;
                  return (
                    <button
                      key={wId}
                      type="button"
                      onClick={() => onSetWeather(wId)}
                      className={`btn-press flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                        active
                          ? 'border-amber-400/80 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {wId === 'sunset' ? (
                        <Sun className="h-3.5 w-3.5" />
                      ) : wId === 'night_rain' ? (
                        <CloudRain className="h-3.5 w-3.5" />
                      ) : (
                        <Sunrise className="h-3.5 w-3.5" />
                      )}
                      <span>{w.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onTelolet}
              className={`btn-press rounded-xl border px-4 py-3.5 text-sm font-semibold whitespace-nowrap ${
                hud.teloletActive
                  ? 'border-sky-400 bg-sky-500/30 text-sky-100'
                  : 'border-white/15 bg-[#0a1019]/84 text-slate-100 hover:bg-[#131d2b]'
              }`}
            >
              Tes Telolet
            </button>
            <button
              type="button"
              onClick={onStart}
              className="btn-press font-display rounded-xl bg-amber-500 px-7 py-3.5 text-base font-bold tracking-wide text-slate-950 hover:bg-amber-400 whitespace-nowrap"
            >
              Mulai Mengemudi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top HUD Strip (Minimal, unobstructed center) */}
      <div className="flex items-start justify-between gap-3">
        {/* Left: Route Progress + Mini DKI Jakarta Map */}
        <div className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#0a1019]/82 px-3 py-2">
          {/* Stylized DKI Jakarta Corridor Minimap */}
          <svg
            viewBox="0 0 100 100"
            className="hidden h-12 w-12 shrink-0 sm:block"
            aria-label="Peta koridor DKI Jakarta"
          >
            {/* Approximate DKI Jakarta silhouette */}
            <path
              d="M22,22 L42,12 L68,14 L88,18 L86,44 L88,78 L72,92 L48,88 L30,78 L26,56 L18,42 Z"
              fill="rgba(30,41,59,0.7)"
              stroke="rgba(148,163,184,0.35)"
              strokeWidth="1.5"
            />
            {/* Inner ring road loop */}
            <polygon
              points={DKI_STOPS.map((s) => `${s.x},${s.y}`).join(' ')}
              fill="none"
              stroke="rgba(245,158,11,0.55)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {DKI_STOPS.map((s) => (
              <circle key={s.label} cx={s.x} cy={s.y} r="2.2" fill="#e2e8f0" />
            ))}
            {/* Active Bus position marker */}
            <circle cx={busDotX} cy={busDotY} r="4.6" fill="#f59e0b" stroke="#0a1019" strokeWidth="1.5" />
          </svg>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="truncate font-semibold text-white">{hud.nextLandmark}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num shrink-0 text-amber-400">{hud.nextLandmarkDistM} m</span>
            </div>
            <div className="mt-0.5 flex items-center gap-2.5 text-xs text-slate-400">
              <span className="font-mono-num text-slate-200">{hud.distanceKm.toFixed(2)} km</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-emerald-400">{formatRupiah(hud.fareRp)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Bodi {hud.integrity}%</span>
            </div>
          </div>
        </div>

        {/* Right: Quick Action Icons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onCycleCamera}
            className="btn-press flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-[#0a1019]/82 px-2.5 text-xs font-medium text-slate-100 hover:bg-[#131d2b] whitespace-nowrap"
            title="Ganti Kamera (C)"
          >
            <Camera className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.camera]}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#0a1019]/82 text-slate-100 hover:bg-[#131d2b]"
            title="Suara (M)"
            aria-label={hud.muted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#0a1019]/82 text-slate-100 hover:bg-[#131d2b]"
            title="Menu Utama"
            aria-label="Menu Utama"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Subtle Transient Event Toast */}
      {hud.comboToast && !hud.isCrashed && (
        <div className="pointer-events-none self-center rounded-lg border border-amber-400/35 bg-[#0a1019]/86 px-4 py-1.5 text-xs font-semibold text-amber-300">
          {hud.comboToast}
        </div>
      )}

      {/* Crash / Trip End Modal */}
      {hud.isCrashed && (
        <div className="pointer-events-auto self-center rounded-2xl border border-red-400/40 bg-[#0a1019]/92 p-6 text-center max-w-sm w-full">
          <h2 className="font-display text-2xl font-bold text-white">Perjalanan Terhenti</h2>
          <p className="mt-1.5 text-xs text-slate-300">
            Kondisi bodi habis saat melintas koridor DKI Jakarta.
          </p>
          <div className="mt-4 flex items-center justify-center gap-4 text-sm">
            <div>
              <div className="text-[11px] text-slate-400">Jarak</div>
              <div className="font-mono-num font-semibold text-white">{hud.distanceKm.toFixed(2)} km</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[11px] text-slate-400">Pendapatan</div>
              <div className="font-mono-num font-semibold text-emerald-400">{formatRupiah(hud.fareRp)}</div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[11px] text-slate-400">Salip</div>
              <div className="font-mono-num font-semibold text-amber-400">{hud.overtakeCount}×</div>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onBackToMenu}
              className="btn-press rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              Ganti Armada
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="btn-press flex items-center gap-1.5 rounded-lg bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Jalan Lagi</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Zone: Touch Pedals + Collapsible Control Dock */}
      <div className="flex flex-col items-center gap-2">
        {/* Android / Mouse Touch Controls Row */}
        <div className="flex w-full items-end justify-between gap-2">
          {/* Left: Steering buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              {...touchBind('left')}
              aria-label="Belok kiri"
              className="btn-press flex h-13 w-13 sm:h-12 sm:w-12 items-center justify-center rounded-xl border border-white/15 bg-[#0a1019]/78 text-white active:bg-amber-500 active:text-slate-950"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              {...touchBind('right')}
              aria-label="Belok kanan"
              className="btn-press flex h-13 w-13 sm:h-12 sm:w-12 items-center justify-center rounded-xl border border-white/15 bg-[#0a1019]/78 text-white active:bg-amber-500 active:text-slate-950"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          {/* Center: Collapse/Expand Dock Toggle */}
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto btn-press flex items-center gap-1 rounded-t-lg border border-b-0 border-white/12 bg-[#0a1019]/82 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{dockOpen ? 'Sembunyikan Panel' : 'Panel Bus'}</span>
          </button>

          {/* Right: Brake & Gas pedals */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              {...touchBind('brake')}
              className="btn-press flex h-13 w-14 sm:h-12 sm:w-16 items-center justify-center rounded-xl border border-red-400/35 bg-[#2a0f14]/82 text-xs font-bold tracking-wide text-red-200 active:bg-red-500 active:text-white"
            >
              REM
            </button>
            <button
              type="button"
              {...touchBind('throttle')}
              className="btn-press flex h-13 w-16 sm:h-12 sm:w-20 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/85 text-xs font-bold tracking-wide text-slate-950 active:bg-amber-400"
            >
              GAS
            </button>
          </div>
        </div>

        {/* Unified Collapsible Bottom Dock */}
        <div
          className={`pointer-events-auto dock-panel w-full max-w-[940px] rounded-xl border border-white/12 bg-[#0a1019]/86 px-3.5 py-2.5 ${
            dockOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-16 opacity-0 h-0 py-0 overflow-hidden border-0'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Speedometer & Gear Cluster */}
            <div className="flex items-center gap-3">
              <div className="flex items-baseline gap-1">
                <span className="font-display font-mono-num text-3xl font-bold leading-none text-white">
                  {String(hud.speedKmh).padStart(3, '0')}
                </span>
                <span className="text-[10px] font-semibold text-slate-400">KM/J</span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-display font-bold text-amber-400">{hud.gear}</span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-400">RPM</span>
                </div>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.rpmRatio > 0.85 ? 'bg-red-500' : hud.rpmRatio > 0.65 ? 'bg-amber-400' : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Bus Functions: Lights, Blinkers, Wipers, Horn, Telolet */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleBlinker('left')}
                className={`btn-press flex h-9 w-9 items-center justify-center rounded-lg border ${
                  hud.blinker === 'left' || hud.blinker === 'hazard'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Sein Kiri (Q)"
                aria-label="Sein Kiri"
              >
                <CornerUpLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggleBlinker('right')}
                className={`btn-press flex h-9 w-9 items-center justify-center rounded-lg border ${
                  hud.blinker === 'right' || hud.blinker === 'hazard'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Sein Kanan (E)"
                aria-label="Sein Kanan"
              >
                <CornerUpRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleLights}
                className={`btn-press flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                  hud.lightsOn
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Lampu (L)"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                <span>{hud.highBeam ? 'Jauh' : hud.lightsOn ? 'Lampu' : 'Mati'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleWipers}
                className={`btn-press flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap ${
                  hud.wipersOn
                    ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
                title="Wiper (R)"
              >
                <Wind className="h-3.5 w-3.5" />
                <span>Wiper</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHornStart();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  onHornStop();
                }}
                onPointerLeave={onHornStop}
                className="btn-press h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap"
                title="Klakson (B / H)"
              >
                Klakson
              </button>
              <button
                type="button"
                onClick={onTelolet}
                className={`btn-press h-9 rounded-lg border px-3 text-xs font-bold whitespace-nowrap ${
                  hud.teloletActive
                    ? 'border-sky-400 bg-sky-500/35 text-white'
                    : 'border-amber-400/60 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                }`}
                title="Klakson Telolet Basuri (T)"
              >
                Telolet (T)
              </button>
            </div>

            {/* Weather Quick Switch */}
            <div className="flex items-center gap-1">
              {(Object.keys(WEATHER_PRESETS) as WeatherMode[]).map((wId) => {
                const active = hud.weather === wId;
                return (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => onSetWeather(wId)}
                    className={`btn-press h-8 rounded-md px-2 text-[11px] font-medium whitespace-nowrap ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {WEATHER_PRESETS[wId].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-1.5 hidden items-center justify-between text-[10px] text-slate-400 sm:flex">
            <span>WASD / Panah · Mengemudi · Spasi Rem Tangan · C Kamera · T Telolet · Q/E Sein</span>
            <span>{currentLivery.name} · {currentLivery.plate}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
