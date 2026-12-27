import React, { useState } from 'react';
import { Compass, MapPin, Navigation, X, Zap } from 'lucide-react';
import {
  BUNDARAN_HI,
  DISTRICT_POLYGONS,
  JAKARTA_BORDER_POLY,
  JAKARTA_COAST_LINE,
  JAKARTA_LANDMARKS,
  JAKARTA_RIVER_PATHS,
  MAP_BOUNDS,
  MONAS_PLAZA,
  NODE_MAP,
  PIK2_ISLAND_POLY,
  ROAD_SEGMENTS,
  SEMANGGI_CENTER,
  type JakartaLandmark,
} from '../game/jakartaMap';
import {
  MRT_FULL_MAP_STATIONS,
  RAIL_LINES,
  RAIL_STATIONS,
  STATION_MAP,
} from '../game/railNetwork';
import type { HudSnapshot } from '../game/types';

interface JakartaMapOverlayProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSetWaypoint: (landmarkId: string) => void;
  onTeleport: (landmarkId: string) => void;
}

const WORLD_W = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
const WORLD_H = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
const toSvgX = (wx: number) => ((wx - MAP_BOUNDS.minX) / WORLD_W) * 1000;
const toSvgY = (wz: number) => ((wz - MAP_BOUNDS.minZ) / WORLD_H) * 1000;
const polyStr = (pts: Array<[number, number]>) =>
  pts.map(([x, z]) => `${toSvgX(x).toFixed(1)},${toSvgY(z).toFixed(1)}`).join(' ');

export const JakartaMapOverlay: React.FC<JakartaMapOverlayProps> = ({
  hud,
  onClose,
  onSetWaypoint,
  onTeleport,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    hud.waypointLandmarkId || 'bundaran_hi',
  );
  const [zoom, setZoom] = useState<number>(1);
  const [showRail, setShowRail] = useState<boolean>(true);

  const selected: JakartaLandmark | undefined = JAKARTA_LANDMARKS.find(
    (l) => l.id === selectedId,
  );

  const busSvgX = toSvgX(hud.busX);
  const busSvgY = toSvgY(hud.busZ);
  const busRotDeg = (-hud.busHeading * 180) / Math.PI;

  const routePolyline = hud.mission.routePoints
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.z).toFixed(1)}`)
    .join(' ');

  // Build closed sea polygon across top of map matching real Teluk Jakarta curve
  const seaPoly = `0,0 1000,0 ${[...JAKARTA_COAST_LINE]
    .reverse()
    .map(([x, z]) => `${toSvgX(x).toFixed(1)},${toSvgY(z).toFixed(1)}`)
    .join(' ')}`;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#04070c]/88 p-3 sm:p-6">
      <div className="flex h-full max-h-[720px] w-full max-w-[1100px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a1019] shadow-2xl">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3 min-w-0">
            <Compass className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-white truncate">
                Peta DKI Jakarta
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {hud.currentDistrict} · {hud.currentStreet}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRail((v) => !v)}
              className={`btn-press rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                showRail
                  ? 'border-red-400/60 bg-red-500/20 text-red-100'
                  : 'border-white/10 bg-white/5 text-slate-400'
              }`}
            >
              {showRail ? 'Rel & Stasiun: ON' : 'Rel & Stasiun: OFF'}
            </button>
            <div className="hidden sm:flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                className="btn-press px-2.5 py-1 text-slate-300 hover:text-white"
              >
                −
              </button>
              <span className="font-mono-num px-1.5 text-[11px] text-slate-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.35).toFixed(2))))}
                className="btn-press px-2.5 py-1 text-slate-300 hover:text-white"
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Peta"
              className="btn-press flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          <div className="relative flex-1 overflow-auto bg-[#0d151f]">
            <div
              className="flex min-h-full min-w-full items-center justify-center p-2"
              style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
            >
              <svg
                viewBox="0 0 1000 1000"
                className="h-full w-full max-h-[640px] max-w-[680px] select-none"
                role="img"
                aria-label="Peta geografis DKI Jakarta"
              >
                {/* Surrounding Jabodetabek Land Backdrop */}
                <rect x="0" y="0" width="1000" height="1000" fill="#101822" />

                {/* Curved Northern Teluk Jakarta Sea */}
                <polygon points={seaPoly} fill="#0c3b5c" />
                <polyline
                  points={polyStr(JAKARTA_COAST_LINE)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3"
                  strokeOpacity="0.65"
                />
                <text
                  x="485"
                  y="34"
                  textAnchor="middle"
                  fill="#7dd3fc"
                  fontSize="18"
                  fontWeight="700"
                  letterSpacing="3"
                  opacity="0.9"
                >
                  TELUK JAKARTA / LAUT JAWA
                </text>

                {/* Authentic DKI Jakarta Land Border Polygon */}
                <polygon
                  points={polyStr(JAKARTA_BORDER_POLY)}
                  fill="#192534"
                  stroke="#94a3b8"
                  strokeWidth="3"
                  strokeOpacity="0.55"
                />

                {/* Reclaimed PIK 2 Coastal Island in NW Teluk Jakarta */}
                <polygon
                  points={polyStr(PIK2_ISLAND_POLY)}
                  fill="#1b3438"
                  stroke="#2dd4bf"
                  strokeWidth="2.5"
                  strokeOpacity="0.72"
                />
                <text
                  x={toSvgX(-528)}
                  y={toSvgY(-650)}
                  textAnchor="middle"
                  fill="#5eead4"
                  fontSize="13"
                  fontWeight="700"
                  opacity="0.9"
                >
                  PIK 2
                </text>

                {/* 5 Administrative District Color Regions */}
                {DISTRICT_POLYGONS.map((d) => (
                  <g key={d.name}>
                    <polygon
                      points={polyStr(d.poly)}
                      fill={d.color}
                      stroke="rgba(226,232,240,0.16)"
                      strokeWidth="1.5"
                    />
                    <text
                      x={toSvgX(d.labelPos[0])}
                      y={toSvgY(d.labelPos[1])}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="16"
                      fontWeight="700"
                      opacity="0.42"
                    >
                      {d.name.replace('Jakarta ', 'JAK-').toUpperCase()}
                    </text>
                  </g>
                ))}

                {/* Kali Ciliwung & Banjir Kanal Barat rivers */}
                {JAKARTA_RIVER_PATHS.map((r, idx) => (
                  <polyline
                    key={idx}
                    points={polyStr(r)}
                    fill="none"
                    stroke="#0284c7"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.55"
                  />
                ))}

                {/* Monas Green Park Square */}
                <rect
                  x={toSvgX(MONAS_PLAZA.x - MONAS_PLAZA.halfW)}
                  y={toSvgY(MONAS_PLAZA.z - MONAS_PLAZA.halfD)}
                  width={(MONAS_PLAZA.halfW * 2 / WORLD_W) * 1000}
                  height={(MONAS_PLAZA.halfD * 2 / WORLD_H) * 1000}
                  rx="8"
                  fill="#1f5134"
                  stroke="#34d399"
                  strokeWidth="2"
                  strokeOpacity="0.55"
                />

                {/* Connected Road Network (Tol in amber-slate, arterials in cool slate) */}
                {ROAD_SEGMENTS.map((seg) => {
                  const a = NODE_MAP[seg.from];
                  const b = NODE_MAP[seg.to];
                  if (!a || !b) return null;
                  return (
                    <g key={seg.id}>
                      <line
                        x1={toSvgX(a.x)}
                        y1={toSvgY(a.z)}
                        x2={toSvgX(b.x)}
                        y2={toSvgY(b.z)}
                        stroke={seg.isToll ? '#4b5563' : '#334155'}
                        strokeWidth={seg.isToll ? 18 : seg.isBoulevard ? 15 : 11}
                        strokeLinecap="round"
                      />
                      <line
                        x1={toSvgX(a.x)}
                        y1={toSvgY(a.z)}
                        x2={toSvgX(b.x)}
                        y2={toSvgY(b.z)}
                        stroke={seg.isToll ? '#f59e0b' : '#94a3b8'}
                        strokeOpacity={seg.isToll ? 0.65 : 0.35}
                        strokeWidth={seg.isToll ? 2.6 : 1.3}
                        strokeDasharray={seg.isToll ? 'none' : '6 6'}
                      />
                    </g>
                  );
                })}

                {/* Bundaran HI circular ring road */}
                <circle
                  cx={toSvgX(BUNDARAN_HI.x)}
                  cy={toSvgY(BUNDARAN_HI.z)}
                  r={(40 / WORLD_W) * 1000}
                  fill="#0c3b5c"
                  stroke="#475569"
                  strokeWidth="20"
                />
                <circle
                  cx={toSvgX(BUNDARAN_HI.x)}
                  cy={toSvgY(BUNDARAN_HI.z)}
                  r={(24 / WORLD_W) * 1000}
                  fill="#0ea5e9"
                  fillOpacity="0.8"
                />

                {/* Simpang Susun Semanggi Ring */}
                <circle
                  cx={toSvgX(SEMANGGI_CENTER.x)}
                  cy={toSvgY(SEMANGGI_CENTER.z)}
                  r={(SEMANGGI_CENTER.loopRadius / WORLD_W) * 1000}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="4.5"
                  strokeOpacity="0.72"
                />

                {/* Active GPS Route Polyline */}
                {routePolyline && (
                  <polyline
                    points={routePolyline}
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="14 7"
                  />
                )}

                {/* ALL Jakarta Rail Lines (KRL Commuter Line, KAI & MRT Jakarta) + Stations */}
                {showRail && (
                  <g>
                    {RAIL_LINES.map((line) => {
                      const ids =
                        line.id === 'mrt_ns' ? MRT_FULL_MAP_STATIONS : line.stationIds;
                      const pts = ids
                        .map((id) => STATION_MAP[id])
                        .filter(Boolean)
                        .map((s) => `${toSvgX(s.x).toFixed(1)},${toSvgY(s.z).toFixed(1)}`)
                        .join(' ');
                      return (
                        <polyline
                          key={line.id}
                          points={pts}
                          fill="none"
                          stroke={line.color}
                          strokeWidth="4.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.92"
                        />
                      );
                    })}
                    {RAIL_STATIONS.map((st) => {
                      const sx = toSvgX(st.x);
                      const sy = toSvgY(st.z);
                      return (
                        <g key={st.id} transform={`translate(${sx}, ${sy})`}>
                          <circle
                            r={st.isMajor ? 5.6 : 3.2}
                            fill={st.isKai ? '#ffffff' : '#f8fafc'}
                            stroke={st.isKai ? '#dc2626' : '#0f172a'}
                            strokeWidth={st.isMajor ? 2.2 : 1.2}
                          />
                          {st.isMajor && (
                            <text
                              x="7"
                              y="3.5"
                              fill="#e2e8f0"
                              fontSize="9"
                              fontWeight="600"
                              stroke="#0a1019"
                              strokeWidth="2.5"
                              paintOrder="stroke"
                            >
                              {st.name}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Landmark Markers */}
                {JAKARTA_LANDMARKS.map((lm) => {
                  const lx = toSvgX(lm.x);
                  const ly = toSvgY(lm.z);
                  const isSel = selectedId === lm.id;
                  const isTarget = hud.waypointLandmarkId === lm.id;
                  return (
                    <g
                      key={lm.id}
                      transform={`translate(${lx}, ${ly})`}
                      onClick={() => setSelectedId(lm.id)}
                      className="cursor-pointer"
                    >
                      {(isSel || isTarget) && (
                        <circle
                          r="22"
                          fill={lm.color}
                          fillOpacity="0.22"
                          stroke={lm.color}
                          strokeWidth="2.5"
                        />
                      )}
                      <circle
                        r={isSel ? 12 : 9}
                        fill={lm.color}
                        stroke="#0a1019"
                        strokeWidth="2.5"
                      />
                      <rect
                        x="-54"
                        y="14"
                        width="108"
                        height="20"
                        rx="5"
                        fill="#0a1019"
                        fillOpacity="0.92"
                      />
                      <text
                        y="28"
                        textAnchor="middle"
                        fill="#f8fafc"
                        fontSize="12"
                        fontWeight="700"
                      >
                        {lm.shortName}
                      </text>
                    </g>
                  );
                })}

                {/* Compass North Indicator */}
                <g transform="translate(945, 90)">
                  <circle r="24" fill="#0a1019" fillOpacity="0.82" stroke="#64748b" strokeWidth="1.5" />
                  <polygon points="0,-16 6,2 -6,2" fill="#f59e0b" />
                  <text y="16" textAnchor="middle" fill="#cbd5e1" fontSize="11" fontWeight="700">U</text>
                </g>

                {/* Live Player Bus Arrow Marker */}
                <g transform={`translate(${busSvgX}, ${busSvgY}) rotate(${busRotDeg})`}>
                  <circle r="16" fill="#f59e0b" fillOpacity="0.25" />
                  <polygon
                    points="0,-15 10,11 0,5 -10,11"
                    fill="#fbbf24"
                    stroke="#0a1019"
                    strokeWidth="2.2"
                  />
                </g>
              </svg>
            </div>
          </div>

          {/* Right Landmark List */}
          <div className="flex w-full shrink-0 flex-col border-t border-white/10 bg-[#0b121d] md:w-72 md:border-l md:border-t-0">
            {selected && (
              <div className="border-b border-white/10 p-4">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: selected.color }}
                  />
                  <h3 className="font-display text-sm font-bold text-white truncate">
                    {selected.name}
                  </h3>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-amber-400">
                  {selected.district}
                </p>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {selected.description}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSetWaypoint(selected.id)}
                    className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    <span>Set GPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTeleport(selected.id)}
                    className="btn-press flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Pindah</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-2.5">
              <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Daftar Wilayah & Halte
              </div>
              <div className="flex flex-col gap-1">
                {JAKARTA_LANDMARKS.map((lm) => {
                  const active = lm.id === selectedId;
                  const dist = Math.round(
                    Math.hypot(hud.busX - lm.stopX, hud.busZ - lm.stopZ),
                  );
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => setSelectedId(lm.id)}
                      className={`btn-press flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs ${
                        active
                          ? 'border-amber-400/60 bg-amber-500/15 text-white'
                          : 'border-transparent bg-white/3 text-slate-300 hover:bg-white/8'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: lm.color }} />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{lm.shortName}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {lm.district}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 text-[11px] text-slate-400">
                        {dist}m
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="border-t border-white/10 px-3 py-2">
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Jalur Kereta Jakarta
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                {RAIL_LINES.map((ln) => (
                  <div key={ln.id} className="flex items-center gap-1.5 text-[10px] text-slate-300 truncate">
                    <span
                      className="h-2 w-3.5 rounded-sm shrink-0"
                      style={{ backgroundColor: ln.color }}
                    />
                    <span className="truncate">{ln.shortName}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
