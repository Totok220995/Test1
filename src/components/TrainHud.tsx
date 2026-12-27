import React from 'react';
import {
  Camera,
  DoorClosed,
  DoorOpen,
  Home,
  Map as MapIcon,
  TrainFront,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RAIL_LINES, type RailLineId } from '../game/railNetwork';
import { WEATHER_PRESETS, type HudSnapshot, type WeatherMode } from '../game/types';

interface TrainHudProps {
  hud: HudSnapshot;
  onSelectLine: (id: RailLineId) => void;
  onToggleDoors: () => void;
  onCycleCamera: () => void;
  onToggleMap: () => void;
  onToggleMute: () => void;
  onSetWeather: (w: WeatherMode) => void;
  onBackToMenu: () => void;
  onTouchInput: (field: 'throttle' | 'brake', pressed: boolean) => void;
}

export const TrainHud: React.FC<TrainHudProps> = ({
  hud,
  onSelectLine,
  onToggleDoors,
  onCycleCamera,
  onToggleMap,
  onToggleMute,
  onSetWeather,
  onBackToMenu,
  onTouchInput,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Strip: Station Telemetry + Action Buttons */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-col gap-1 rounded-xl border border-sky-400/35 bg-[#0a1019]/88 px-3.5 py-2.5 shadow-lg max-w-[70%]">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-sky-400">
            <TrainFront className="h-3.5 w-3.5" />
            <span className="truncate">{hud.train.lineName}</span>
          </div>
          <div className="font-display text-sm font-bold text-white truncate">
            {hud.train.atStation
              ? `Di Stasiun ${hud.train.nextStationName}`
              : `Berikutnya: ${hud.train.nextStationName}`}
          </div>
          <div className="font-mono-num text-[11px] text-slate-300">
            {hud.train.nextStationDistM} m · {hud.train.passengers} penumpang · {hud.train.stopsServed} stasiun
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMap}
            aria-label="Buka Peta Jakarta"
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/88 text-amber-400"
          >
            <MapIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCycleCamera}
            aria-label="Ganti Kamera"
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/88 text-slate-100"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Suara"
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/88 text-slate-100"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            aria-label="Menu Utama"
            className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#0a1019]/88 text-slate-100"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Masinis Dashboard & Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex items-end justify-between gap-2">
          {/* Speedometer + Doors + Quick Line Switch */}
          <div className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-white/15 bg-[#0a1019]/88 p-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-3xl font-bold text-white leading-none">
                {String(hud.train.speedKmh).padStart(3, '0')}
              </span>
              <span className="text-[10px] font-semibold text-sky-400">KM/J</span>
              <button
                type="button"
                onClick={onToggleDoors}
                className={`btn-press ml-2 flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  hud.train.doorsOpen
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                    : hud.train.atStation
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-400'
                }`}
              >
                {hud.train.doorsOpen ? (
                  <DoorOpen className="h-3.5 w-3.5" />
                ) : (
                  <DoorClosed className="h-3.5 w-3.5" />
                )}
                <span>{hud.train.doorsOpen ? 'Tutup Pintu' : 'Buka Pintu'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1 max-w-[230px]">
              {RAIL_LINES.map((ln) => (
                <button
                  key={ln.id}
                  type="button"
                  onClick={() => onSelectLine(ln.id)}
                  className={`btn-press rounded px-1.5 py-0.5 text-[10px] font-semibold border ${
                    hud.train.lineId === ln.id
                      ? 'border-white/80 bg-white/15 text-white'
                      : 'border-white/10 bg-white/5 text-slate-400'
                  }`}
                >
                  {ln.shortName.replace('Lin ', '')}
                </button>
              ))}
            </div>
            <div className="flex gap-1">
              {(Object.keys(WEATHER_PRESETS) as WeatherMode[]).map((wId) => (
                <button
                  key={wId}
                  type="button"
                  onClick={() => onSetWeather(wId)}
                  className={`btn-press rounded px-2 py-0.5 text-[10px] font-semibold border ${
                    hud.weather === wId
                      ? 'border-amber-400/75 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-white/5 text-slate-400'
                  }`}
                >
                  {WEATHER_PRESETS[wId].shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Touch Throttle & Brake Levers */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => onTouchInput('brake', true)}
              onPointerUp={() => onTouchInput('brake', false)}
              onPointerLeave={() => onTouchInput('brake', false)}
              onPointerCancel={() => onTouchInput('brake', false)}
              className="btn-press flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-900/75 text-xs font-bold text-rose-100 shadow-lg select-none"
            >
              REM
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchInput('throttle', true)}
              onPointerUp={() => onTouchInput('throttle', false)}
              onPointerLeave={() => onTouchInput('throttle', false)}
              onPointerCancel={() => onTouchInput('throttle', false)}
              className="btn-press flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl border border-sky-300/70 bg-sky-500 text-xs font-bold text-slate-950 shadow-lg select-none"
            >
              TARIK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
