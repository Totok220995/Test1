import React, { useRef } from 'react';
import { Bus, FileBox, Map as MapIcon, Play, RotateCcw, TrainFront } from 'lucide-react';
import { RAIL_LINES, type RailLineId } from '../game/railNetwork';
import {
  LIVERIES,
  MISSION_MODES,
  WEATHER_PRESETS,
  type HudSnapshot,
  type LiveryId,
  type MissionMode,
  type VehicleMode,
  type WeatherMode,
} from '../game/types';

interface MainMenuOverlayProps {
  hud: HudSnapshot;
  glbBusy: boolean;
  glbError: string | null;
  onSelectVehicle: (mode: VehicleMode) => void;
  onSelectTrainLine: (lineId: RailLineId) => void;
  onSelectLivery: (id: LiveryId) => void;
  onSelectMission: (m: MissionMode) => void;
  onSelectWeather: (w: WeatherMode) => void;
  onUploadGlb: (target: VehicleMode, file: File) => void;
  onResetGlb: (target: VehicleMode) => void;
  onOpenMap: () => void;
  onPlay: () => void;
}

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  hud,
  glbBusy,
  glbError,
  onSelectVehicle,
  onSelectTrainLine,
  onSelectLivery,
  onSelectMission,
  onSelectWeather,
  onUploadGlb,
  onResetGlb,
  onOpenMap,
  onPlay,
}) => {
  const isTrain = hud.vehicleMode === 'train';
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const activeGlbName = isTrain ? hud.customTrainGlbName : hud.customBusGlbName;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Title Brand */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#0a1019]/88 px-4 py-3 shadow-xl">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight">
            Simulator kendaraan
          </h1>
          <p className="text-xs font-semibold tracking-wider text-amber-400">
            by:totok susanto
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenMap}
          className="pointer-events-auto btn-press flex items-center gap-2 rounded-xl border border-white/15 bg-[#0a1019]/88 px-3.5 py-2.5 text-xs font-semibold text-slate-100 hover:border-amber-400/60"
        >
          <MapIcon className="h-4 w-4 text-amber-400" />
          <span>Lihat Peta Jakarta</span>
        </button>
      </div>

      {/* Bottom Choice Dock: 1. Mode Kereta Api / 2. Mode Bus + Play */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-2xl border border-white/15 bg-[#0a1019]/90 p-4 shadow-2xl">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Pilih Mode Permainan
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* 1. Mode Kereta Api */}
          <button
            type="button"
            onClick={() => onSelectVehicle('train')}
            className={`btn-press flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${
              isTrain
                ? 'border-sky-400 bg-sky-500/20 text-white'
                : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                isTrain ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-sky-300'
              }`}
            >
              <TrainFront className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold leading-snug">
                1. Mode Kereta Api
              </div>
              <div className="text-[11px] text-slate-300/85 truncate">
                KRL Commuter, KAI & MRT Jakarta
              </div>
            </div>
          </button>

          {/* 2. Mode Bus */}
          <button
            type="button"
            onClick={() => onSelectVehicle('bus')}
            className={`btn-press flex items-center gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${
              !isTrain
                ? 'border-amber-400 bg-amber-500/20 text-white'
                : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                !isTrain ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-amber-300'
              }`}
            >
              <Bus className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold leading-snug">
                2. Mode Bus
              </div>
              <div className="text-[11px] text-slate-300/85 truncate">
                SHD Coach Jakarta, Ancol & PIK 2
              </div>
            </div>
          </button>
        </div>

        {/* Context Options for Selected Mode */}
        {isTrain ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Pilih Rute Kereta Api
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RAIL_LINES.map((ln) => {
                const active = hud.train.lineId === ln.id;
                return (
                  <button
                    key={ln.id}
                    type="button"
                    onClick={() => onSelectTrainLine(ln.id)}
                    className={`btn-press flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                      active
                        ? 'border-white/80 bg-white/15 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ln.color }}
                    />
                    <span>{ln.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(MISSION_MODES) as MissionMode[]).map((mId) => (
                <button
                  key={mId}
                  type="button"
                  onClick={() => onSelectMission(mId)}
                  className={`btn-press rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    hud.mission.mode === mId
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  {MISSION_MODES[mId].shortLabel}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {(Object.keys(LIVERIES) as LiveryId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectLivery(id)}
                  className={`btn-press flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] ${
                    hud.livery === id
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: LIVERIES[id].swatchHex }}
                  />
                  <span>{LIVERIES[id].name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Blender Custom .GLB Model Importer for active vehicle mode */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <input
            ref={glbInputRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadGlb(hud.vehicleMode, file);
              }
              e.target.value = '';
            }}
          />
          <div className="flex min-w-0 items-center gap-2">
            <FileBox className="h-4 w-4 shrink-0 text-amber-400" />
            <div className="min-w-0 text-[11px]">
              <span className="font-semibold text-slate-200">
                Model 3D Blender ({isTrain ? 'Kereta' : 'Bus'}):{' '}
              </span>
              <span className="truncate text-slate-400">
                {activeGlbName ?? 'Default Engine'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {activeGlbName && (
              <button
                type="button"
                onClick={() => onResetGlb(hud.vehicleMode)}
                className="btn-press flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-slate-200 hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              disabled={glbBusy}
              onClick={() => glbInputRef.current?.click()}
              className="btn-press rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
            >
              {glbBusy ? 'Memuat...' : 'Muat .GLB'}
            </button>
          </div>
          {glbError && (
            <div className="w-full text-[11px] text-rose-400">{glbError}</div>
          )}
        </div>

        {/* Bottom Weather Strip + PLAY Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            {(Object.keys(WEATHER_PRESETS) as WeatherMode[]).map((wId) => (
              <button
                key={wId}
                type="button"
                onClick={() => onSelectWeather(wId)}
                className={`btn-press rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                  hud.weather === wId
                    ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-300'
                }`}
              >
                {WEATHER_PRESETS[wId].shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onPlay}
            className="btn-press flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg hover:from-amber-400 hover:to-orange-400"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            <span>PLAY {isTrain ? 'KERETA API' : 'BUS'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
