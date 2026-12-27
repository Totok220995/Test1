import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudRain,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Lightbulb,
  Map as MapIcon,
  Menu,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Timer,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  BUNDARAN_HI,
  DISTRICT_POLYGONS,
  JAKARTA_BORDER_POLY,
  JAKARTA_COAST_LINE,
  JAKARTA_LANDMARKS,
  JAKARTA_RIVER_PATHS,
  MAP_BOUNDS,
  NODE_MAP,
  PIK2_ISLAND_POLY,
  ROAD_SEGMENTS,
  SEMANGGI_CENTER,
} from '../game/jakartaMap';
import {
  LIVERIES,
  MISSION_MODES,
  WEATHER_PRESETS,
  formatRupiah,
  formatTimeSec,
  type CameraMode,
  type GraphicsQuality,
  type HudSnapshot,
  type InputState,
  type LiveryId,
  type MissionMode,
  type WeatherMode,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onStart: () => void;
  onRestart: () => void;
  onBackToMenu: () => void;
  onSetWeather: (w: WeatherMode) => void;
  onSetLivery: (id: LiveryId) => void;
  onSetMissionMode: (m: MissionMode) => void;
  onSetQuality: (q: GraphicsQuality) => void;
  onSetCamera: (c: CameraMode) => void;
  onCycleCamera: () => void;
  onToggleMap: () => void;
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

const WORLD_W = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
const WORLD_H = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
const toMiniX = (wx: number) => ((wx - MAP_BOUNDS.minX) / WORLD_W) * 100;
const toMiniY = (wz: number) => ((wz - MAP_BOUNDS.minZ) / WORLD_H) * 100;
const miniPoly = (pts: Array<[number, number]>) =>
  pts.map(([x, z]) => `${toMiniX(x).toFixed(1)},${toMiniY(z).toFixed(1)}`).join(' ');
const MINI_SEA_POLY = `0,0 100,0 ${[...JAKARTA_COAST_LINE]
  .reverse()
  .map(([x, z]) => `${toMiniX(x).toFixed(1)},${toMiniY(z).toFixed(1)}`)
  .join(' ')}`;

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onStart,
  onRestart,
  onBackToMenu,
  onSetWeather,
  onSetLivery,
  onSetMissionMode,
  onSetQuality,
  onCycleCamera,
  onToggleMap,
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

  const busMiniX = toMiniX(hud.busX);
  const busMiniY = toMiniY(hud.busZ);
  const busDeg = (-hud.busHeading * 180) / Math.PI;
  const routePts = hud.mission.routePoints
    .map((p) => `${toMiniX(p.x).toFixed(1)},${toMiniY(p.z).toFixed(1)}`)
    .join(' ');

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

  // Live Title / Showcase Overlay (keeps Bundaran HI + SHD Coach fully visible!)
  if (!hud.isPlaying) {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-7">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4">
          <div className="pointer-events-auto">
            <h1
              className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.7)]"
              style={{ textWrap: 'balance' }}
            >
              Nusantara Express
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-200 drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)]">
              <span>Peta Open-World DKI Jakarta</span>
              <span aria-hidden="true">·</span>
              <span>Bundaran HI · Monas · Semanggi</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Rekor {hud.bestRunKm.toFixed(1)} km</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="pointer-events-auto btn-press flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/82 text-slate-100 hover:bg-[#131d2b]"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Compact Bottom Control Bar: Mission, Armada, Weather, Graphics Quality & Start */}
        <div className="pointer-events-auto flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3 rounded-xl border border-white/15 bg-[#0a1019]/86 p-3.5 sm:p-4">
            {/* Row 1: Mission Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">Pilih Mode Misi</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(Object.keys(MISSION_MODES) as MissionMode[]).map((mId) => {
                  const m = MISSION_MODES[mId];
                  const active = hud.mission.mode === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => onSetMissionMode(mId)}
                      className={`btn-press flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                        active
                          ? 'border-amber-400/85 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {mId === 'free' ? (
                        <Compass className="h-3.5 w-3.5 text-amber-400" />
                      ) : mId === 'passenger' ? (
                        <Users className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Timer className="h-3.5 w-3.5 text-sky-400" />
                      )}
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                {MISSION_MODES[hud.mission.mode].description}
              </p>
            </div>

            <div className="h-px w-full bg-white/10" />

            {/* Row 2: Livery, Weather & Quality */}
            <div className="flex flex-wrap items-end gap-4">
              {/* Livery */}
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
                        className={`btn-press flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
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

              {/* Weather */}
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

              {/* Graphics Quality */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">Grafis 3D</span>
                <div className="flex items-center gap-1.5">
                  {(['high', 'ultra'] as GraphicsQuality[]).map((q) => {
                    const active = hud.quality === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onSetQuality(q)}
                        className={`btn-press flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                          active
                            ? 'border-sky-400/80 bg-sky-500/20 text-sky-100'
                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {q === 'ultra' && <Sparkles className="h-3 w-3 text-sky-400" />}
                        <span>{q === 'ultra' ? 'Ultra' : 'Tinggi'}</span>
                      </button>
                    );
                  })}
                </div>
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
                  : 'border-white/15 bg-[#0a1019]/86 text-slate-100 hover:bg-[#131d2b]'
              }`}
            >
              Tes Telolet
            </button>
            <button
              type="button"
              onClick={onStart}
              className="btn-press font-display rounded-xl bg-amber-500 px-7 py-3.5 text-base font-bold tracking-wide text-slate-950 hover:bg-amber-400 whitespace-nowrap"
            >
              Mulai Misi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tripStopped = hud.isCrashed || hud.mission.timeExpired;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top HUD Strip */}
      <div className="flex items-start justify-between gap-2.5">
        {/* Left: Live Clickable DKI Jakarta Radar Minimap + Location */}
        <button
          type="button"
          onClick={onToggleMap}
          className="pointer-events-auto btn-press flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#0a1019]/86 p-2 text-left hover:border-amber-400/50"
          title="Buka Peta DKI Jakarta (P / Tab)"
        >
          <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 overflow-hidden rounded-lg border border-white/12 bg-[#121d2b]">
            <svg viewBox="0 0 100 100" className="h-full w-full" aria-label="Minimap DKI Jakarta">
              {/* Surrounding land */}
              <rect x="0" y="0" width="100" height="100" fill="#101822" />
              {/* Authentic curved Teluk Jakarta sea */}
              <polygon points={MINI_SEA_POLY} fill="#0c3b5c" />
              <polyline
                points={miniPoly(JAKARTA_COAST_LINE)}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeOpacity="0.6"
              />
              {/* Authentic DKI Jakarta border silhouette */}
              <polygon
                points={miniPoly(JAKARTA_BORDER_POLY)}
                fill="#192534"
                stroke="#94a3b8"
                strokeWidth="1.1"
                strokeOpacity="0.55"
              />
              {/* Reclaimed PIK 2 island */}
              <polygon
                points={miniPoly(PIK2_ISLAND_POLY)}
                fill="#1b3438"
                stroke="#2dd4bf"
                strokeWidth="1"
                strokeOpacity="0.75"
              />
              {/* 5 administrative district tint regions */}
              {DISTRICT_POLYGONS.map((d) => (
                <polygon key={d.name} points={miniPoly(d.poly)} fill={d.color} />
              ))}
              {/* Kali Ciliwung */}
              {JAKARTA_RIVER_PATHS.map((r, i) => (
                <polyline
                  key={i}
                  points={miniPoly(r)}
                  fill="none"
                  stroke="#0284c7"
                  strokeWidth="1.4"
                  opacity="0.55"
                />
              ))}
              {/* Road Network */}
              {ROAD_SEGMENTS.map((seg) => {
                const a = NODE_MAP[seg.from];
                const b = NODE_MAP[seg.to];
                if (!a || !b) return null;
                return (
                  <line
                    key={seg.id}
                    x1={toMiniX(a.x)}
                    y1={toMiniY(a.z)}
                    x2={toMiniX(b.x)}
                    y2={toMiniY(b.z)}
                    stroke={seg.isToll ? '#f59e0b' : '#64748b'}
                    strokeOpacity={seg.isToll ? 0.6 : 0.72}
                    strokeWidth={seg.isToll ? 2.1 : 1.4}
                    strokeLinecap="round"
                  />
                );
              })}
              {/* Bundaran HI Ring & Semanggi */}
              <circle
                cx={toMiniX(BUNDARAN_HI.x)}
                cy={toMiniY(BUNDARAN_HI.z)}
                r="3.4"
                fill="#0ea5e9"
                stroke="#64748b"
                strokeWidth="1.8"
              />
              <circle
                cx={toMiniX(SEMANGGI_CENTER.x)}
                cy={toMiniY(SEMANGGI_CENTER.z)}
                r="4.2"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.0"
                strokeOpacity="0.7"
              />
              {/* GPS Route Polyline */}
              {routePts && (
                <polyline
                  points={routePts}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {/* Landmark Dots */}
              {JAKARTA_LANDMARKS.map((lm) => (
                <circle
                  key={lm.id}
                  cx={toMiniX(lm.x)}
                  cy={toMiniY(lm.z)}
                  r={hud.waypointLandmarkId === lm.id ? 2.8 : 1.6}
                  fill={lm.color}
                />
              ))}
              {/* Player Bus Heading Arrow */}
              <g transform={`translate(${busMiniX}, ${busMiniY}) rotate(${busDeg})`}>
                <polygon
                  points="0,-5.2 3.6,3.8 0,1.8 -3.6,3.8"
                  fill="#fbbf24"
                  stroke="#0a1019"
                  strokeWidth="1"
                />
              </g>
            </svg>
            <span className="absolute bottom-0.5 right-0.5 rounded bg-[#0a1019]/85 px-1 text-[8px] font-semibold text-amber-300">
              PETA
            </span>
          </div>

          <div className="min-w-0 pr-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-400 truncate">
              {hud.currentDistrict}
            </div>
            <div className="text-xs font-semibold text-white truncate max-w-[140px] sm:max-w-[190px]">
              {hud.currentStreet}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono-num text-emerald-400">{formatRupiah(hud.fareRp)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Bodi {hud.integrity}%</span>
            </div>
          </div>
        </button>

        {/* Center Compact Mission Progress / Target Bar */}
        {(hud.mission.mode !== 'free' || hud.waypointLandmarkId) && !tripStopped && (
          <div className="hidden md:flex flex-col items-center rounded-xl border border-white/15 bg-[#0a1019]/84 px-4 py-2">
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <Flag className="h-3.5 w-3.5 text-amber-400" />
                {hud.mission.targetLandmarkName}
              </span>
              <span className="font-mono-num text-amber-400 font-semibold">
                {hud.mission.targetDistM} m
              </span>
              {hud.mission.mode === 'time_attack' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">|</span>
                  <span
                    className={`font-mono-num font-bold ${
                      hud.mission.timeRemainingSec < 15 ? 'text-red-400' : 'text-sky-300'
                    }`}
                  >
                    {formatTimeSec(hud.mission.timeRemainingSec)}
                  </span>
                </>
              )}
              {hud.mission.mode === 'passenger' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">|</span>
                  <span className="font-mono-num text-emerald-300">
                    {hud.mission.passengersCarried} pnp
                  </span>
                </>
              )}
            </div>
            {hud.mission.boardingProgress > 0.02 && (
              <div className="mt-1.5 h-1.5 w-44 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${Math.round(hud.mission.boardingProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Right: Quick Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMap}
            className="btn-press flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/35 bg-[#0a1019]/84 px-2.5 text-xs font-medium text-amber-200 hover:bg-[#131d2b] whitespace-nowrap"
            title="Peta DKI Jakarta (P)"
          >
            <MapIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Peta (P)</span>
          </button>
          <button
            type="button"
            onClick={onCycleCamera}
            className="btn-press flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-[#0a1019]/84 px-2.5 text-xs font-medium text-slate-100 hover:bg-[#131d2b] whitespace-nowrap"
            title="Ganti Kamera (C)"
          >
            <Camera className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.camera]}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#0a1019]/84 text-slate-100 hover:bg-[#131d2b]"
            title="Suara (M)"
            aria-label={hud.muted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 bg-[#0a1019]/84 text-slate-100 hover:bg-[#131d2b]"
            title="Menu Utama"
            aria-label="Menu Utama"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Transient Event Toast */}
      {hud.comboToast && !tripStopped && (
        <div className="pointer-events-none self-center rounded-lg border border-amber-400/35 bg-[#0a1019]/88 px-4 py-1.5 text-xs font-semibold text-amber-300">
          {hud.comboToast}
        </div>
      )}

      {/* Trip End / Crash / Time Up Modal */}
      {tripStopped && (
        <div className="pointer-events-auto self-center rounded-2xl border border-red-400/40 bg-[#0a1019]/94 p-6 text-center max-w-sm w-full">
          <h2 className="font-display text-2xl font-bold text-white">
            {hud.mission.timeExpired ? 'Waktu Habis' : 'Perjalanan Terhenti'}
          </h2>
          <p className="mt-1.5 text-xs text-slate-300">
            {hud.mission.timeExpired
              ? 'Batas waktu misi Kejar Waktu telah selesai.'
              : 'Kondisi bodi habis saat melintas DKI Jakarta.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-4 text-sm">
            <div>
              <div className="text-[11px] text-slate-400">Jarak</div>
              <div className="font-mono-num font-semibold text-white">
                {hud.distanceKm.toFixed(2)} km
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[11px] text-slate-400">Ongkos</div>
              <div className="font-mono-num font-semibold text-emerald-400">
                {formatRupiah(hud.fareRp)}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[11px] text-slate-400">Halte</div>
              <div className="font-mono-num font-semibold text-amber-400">
                {hud.mission.stopsCompleted}
              </div>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onBackToMenu}
              className="btn-press rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              Menu Misi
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
        <div className="flex w-full items-end justify-between gap-2">
          {/* Left: Steering buttons */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              {...touchBind('left')}
              aria-label="Belok kiri"
              className="btn-press flex h-13 w-13 sm:h-12 sm:w-12 items-center justify-center rounded-xl border border-white/15 bg-[#0a1019]/80 text-white active:bg-amber-500 active:text-slate-950"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <button
              type="button"
              {...touchBind('right')}
              aria-label="Belok kanan"
              className="btn-press flex h-13 w-13 sm:h-12 sm:w-12 items-center justify-center rounded-xl border border-white/15 bg-[#0a1019]/80 text-white active:bg-amber-500 active:text-slate-950"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto btn-press flex items-center gap-1 rounded-t-lg border border-b-0 border-white/12 bg-[#0a1019]/84 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            <span>{dockOpen ? 'Tutup Panel' : 'Panel Bus'}</span>
          </button>

          {/* Right: Brake & Gas pedals */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              {...touchBind('brake')}
              className="btn-press flex h-12 w-13 sm:h-12 sm:w-16 items-center justify-center rounded-xl border border-red-400/35 bg-[#2a0f14]/84 text-xs font-bold tracking-wide text-red-200 active:bg-red-500 active:text-white"
            >
              REM
            </button>
            <button
              type="button"
              {...touchBind('throttle')}
              className="btn-press flex h-12 w-15 sm:h-12 sm:w-20 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/88 text-xs font-bold tracking-wide text-slate-950 active:bg-amber-400"
            >
              GAS
            </button>
          </div>
        </div>

        {/* Unified Collapsible Bottom Dock */}
        <div
          className={`pointer-events-auto dock-panel w-full max-w-[960px] rounded-xl border border-white/12 bg-[#0a1019]/88 px-2.5 py-2 sm:px-3.5 sm:py-2.5 ${
            dockOpen
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-16 opacity-0 h-0 py-0 overflow-hidden border-0'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Speedometer & Gear Cluster */}
            <div className="flex items-center gap-2.5">
              <div className="flex items-baseline gap-1">
                <span className="font-display font-mono-num text-2xl sm:text-3xl font-bold leading-none text-white">
                  {String(hud.speedKmh).padStart(3, '0')}
                </span>
                <span className="text-[10px] font-semibold text-slate-400">KM/J</span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-display font-bold text-amber-400">{hud.gear}</span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono-num text-slate-300">
                    {hud.distanceKm.toFixed(1)} km
                  </span>
                </div>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.rpmRatio > 0.85
                        ? 'bg-red-500'
                        : hud.rpmRatio > 0.65
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
                    }`}
                    style={{ width: `${Math.round(hud.rpmRatio * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Bus Functions */}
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

            {/* Weather & Quality Quick Switch */}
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
              <button
                type="button"
                onClick={() => onSetQuality(hud.quality === 'ultra' ? 'high' : 'ultra')}
                className="btn-press ml-1 h-8 rounded-md border border-sky-400/35 bg-sky-500/15 px-2 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
                title="Ubah Kualitas Grafis"
              >
                {hud.quality === 'ultra' ? 'Ultra' : 'Tinggi'}
              </button>
            </div>
          </div>
          <div className="mt-1.5 hidden items-center justify-between text-[10px] text-slate-400 sm:flex">
            <span>WASD / Panah · Belok Bebas · P Peta Jakarta · C Kamera · T Telolet · Q/E Sein</span>
            <span>{currentLivery.name} · {currentLivery.plate}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
