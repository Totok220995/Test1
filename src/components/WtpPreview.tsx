import { useMemo, useState } from 'react';
import {
  CREW,
  PUMPS,
  SH_COLOR,
  SH_HOURS,
  SH_LABEL,
  currentDuty,
  dayNumber,
  shiftOf,
  type AreaId,
} from '../data/wtpDemo';

export function WtpPreview() {
  const [area, setArea] = useState<AreaId>('wwt');
  const [selected, setSelected] = useState<string | null>(null);
  const [pumpOverrides, setPumpOverrides] = useState<Record<string, 'run' | 'stop' | 'trip'>>({});

  const getState = (key: string): 'run' | 'stop' | 'trip' => {
    if (pumpOverrides[key]) return pumpOverrides[key];
    return PUMPS.find((p) => p.key === key)?.demoState ?? 'stop';
  };

  const toggleDemoState = (key: string) => {
    const order: Array<'stop' | 'run' | 'trip'> = ['stop', 'run', 'trip'];
    const cur = getState(key);
    const next = order[(order.indexOf(cur) + 1) % order.length];
    setPumpOverrides((prev) => ({ ...prev, [key]: next }));
    setSelected(key);
  };

  const areaPumps = useMemo(() => PUMPS.filter((p) => p.area === area), [area]);
  const counts = useMemo(() => {
    let run = 0;
    let trip = 0;
    let stop = 0;
    areaPumps.forEach((p) => {
      const s = getState(p.key);
      if (s === 'run') run += 1;
      else if (s === 'trip') trip += 1;
      else stop += 1;
    });
    return { run, trip, stop };
  }, [areaPumps, pumpOverrides]);

  const now = new Date();
  const dn = dayNumber(now);
  const duty = currentDuty(area, now);

  const isOn = (key: string) => getState(key) === 'run';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setArea('wwt');
              setSelected(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              area === 'wwt' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Area WWT
          </button>
          <button
            type="button"
            onClick={() => {
              setArea('utl');
              setSelected(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              area === 'utl' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Area Utility
          </button>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Klik chip pompa untuk mencoba status STOP / RUN / TRIP
        </div>
      </div>

      {/* Interactive 2D Flow Preview */}
      <div className="border border-slate-200 bg-white rounded-xl overflow-x-auto p-4">
        {area === 'wwt' ? (
          <svg viewBox="0 0 1180 280" className="w-full min-w-[780px] h-auto block">
            <rect x="8" y="8" width="1164" height="264" rx="16" fill="#fbfdff" stroke="#dbe4f0" strokeWidth="1.5" />
            <text x="28" y="34" fill="#1d63d6" fontWeight="700" fontSize="14">
              Alur WWT (Influent → Ekualisasi → Aerasi → Secondary → Effluent)
            </text>

            {/* Pipes */}
            <FlowPipe d="M40 135 L110 135" on={isOn('INF1') || isOn('INF2')} />
            <FlowPipe d="M180 95 L220 95" on={isOn('INF1')} />
            <FlowPipe d="M180 175 L220 175" on={isOn('INF2')} />
            <FlowPipe d="M350 95 L385 95 L385 135 L430 135" on={isOn('INF1')} />
            <FlowPipe d="M350 175 L385 175 L385 135" on={isOn('INF2')} />
            <FlowPipe d="M510 135 L580 135" on={isOn('INF1') || isOn('INF2')} />
            <FlowPipe d="M670 135 L720 135" on={isOn('INF1') || isOn('INF2')} />
            <FlowPipe d="M780 95 L810 95" on={isOn('PIT1')} />
            <FlowPipe d="M780 175 L810 175" on={isOn('PIT2')} />
            <FlowPipe d="M940 95 L980 95 L980 135 L1030 135" on={isOn('PIT1')} />
            <FlowPipe d="M940 175 L980 175 L980 135" on={isOn('PIT2')} />
            <FlowPipe d="M1085 180 L1085 245 L580 245 L580 218" on={isOn('SEC1') || isOn('SEC2')} />

            {/* Tanks & Basins */}
            <rect x="110" y="75" width="70" height="120" rx="8" fill="#c5ccd8" />
            <rect x="118" y="83" width="54" height="104" rx="4" fill="#9ec3f0" />
            <text x="145" y="65" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">INFLUENT</text>

            <rect x="430" y="114" width="80" height="42" rx="21" fill="#d7dde8" stroke="#b9c3d2" strokeWidth="1.5" />
            <text x="470" y="102" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">ROTARY</text>

            <circle cx="625" cy="135" r="46" fill="#dbe2ec" stroke="#c3cdda" strokeWidth="1.5" />
            <circle cx="625" cy="135" r="35" fill="#9ec3f0" />
            <text x="625" y="139" textAnchor="middle" fill="#0f2a4d" fontSize="10.5" fontWeight="700">PRIMARY</text>

            <rect x="720" y="75" width="60" height="120" rx="8" fill="#c5ccd8" />
            <rect x="728" y="83" width="44" height="104" rx="4" fill="#9ec3f0" />
            <text x="750" y="65" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">PUMP PIT</text>

            <rect x="1030" y="90" width="110" height="90" rx="8" fill="#c5ccd8" />
            <rect x="1038" y="98" width="94" height="74" rx="4" fill="#9ec3f0" />
            <text x="1085" y="80" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">EKUALISASI</text>

            <text x="800" y="238" textAnchor="middle" fill="#5d7090" fontSize="11" fontWeight="600">
              RAS Recycle (SEC1 / SEC2)
            </text>

            <PumpChip x={220} y={70} code="INF1" state={getState('INF1')} selected={selected === 'INF1'} onClick={toggleDemoState} />
            <PumpChip x={220} y={150} code="INF2" state={getState('INF2')} selected={selected === 'INF2'} onClick={toggleDemoState} />
            <PumpChip x={810} y={70} code="PIT1" state={getState('PIT1')} selected={selected === 'PIT1'} onClick={toggleDemoState} />
            <PumpChip x={810} y={150} code="PIT2" state={getState('PIT2')} selected={selected === 'PIT2'} onClick={toggleDemoState} />
            <PumpChip x={515} y={196} code="SEC1" state={getState('SEC1')} selected={selected === 'SEC1'} onClick={toggleDemoState} />
            <PumpChip x={665} y={196} code="SEC2" state={getState('SEC2')} selected={selected === 'SEC2'} onClick={toggleDemoState} />
          </svg>
        ) : (
          <svg viewBox="0 0 1180 280" className="w-full min-w-[780px] h-auto block">
            <rect x="8" y="8" width="1164" height="264" rx="16" fill="#fbfdff" stroke="#dbe4f0" strokeWidth="1.5" />
            <text x="28" y="34" fill="#1d63d6" fontWeight="700" fontSize="14">
              Alur Utility (Sumur 1–4 → Tanki Distribusi → WTP UV)
            </text>

            <FlowPipe d="M90 120 L90 155 L520 155 L520 105" on={isOn('SUM1') || isOn('SUM2') || isOn('SUM3') || isOn('SUM4')} />
            <FlowPipe d="M230 120 L230 155" on={isOn('SUM2')} />
            <FlowPipe d="M370 120 L370 155" on={isOn('SUM3')} />
            <FlowPipe d="M510 120 L510 155" on={isOn('SUM4')} />
            <FlowPipe d="M565 105 L660 105" on={isOn('DIS1') || isOn('DIS2')} />
            <FlowPipe d="M790 80 L880 80" on={isOn('DIS1')} />
            <FlowPipe d="M790 135 L880 135" on={isOn('DIS2')} />
            <FlowPipe d="M230 155 L230 220 L660 220" on={isOn('SUM2')} />
            <FlowPipe d="M790 220 L960 220" on={isOn('UV1') || isOn('UV2')} />

            <circle cx="520" cy="105" r="44" fill="#dbe2ec" stroke="#c3cdda" strokeWidth="1.5" />
            <circle cx="520" cy="105" r="33" fill="#9ec3f0" />
            <text x="520" y="109" textAnchor="middle" fill="#0f2a4d" fontSize="10" fontWeight="700">DISTRIBUSI</text>

            <rect x="880" y="64" width="108" height="32" rx="8" fill="#ffffff" stroke="#dbe4f0" strokeWidth="1.5" />
            <text x="934" y="84" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">OFFICE / PROD</text>

            <rect x="880" y="119" width="108" height="32" rx="8" fill="#ffffff" stroke="#dbe4f0" strokeWidth="1.5" />
            <text x="934" y="139" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">WWT</text>

            <rect x="960" y="202" width="130" height="36" rx="8" fill="#e3eefc" stroke="#dbe4f0" strokeWidth="1.5" />
            <text x="1025" y="224" textAnchor="middle" fill="#0f2a4d" fontSize="11" fontWeight="600">FILTER UV</text>

            <PumpChip x={25} y={70} code="SUM1" state={getState('SUM1')} selected={selected === 'SUM1'} onClick={toggleDemoState} />
            <PumpChip x={165} y={70} code="SUM2" state={getState('SUM2')} selected={selected === 'SUM2'} onClick={toggleDemoState} />
            <PumpChip x={305} y={70} code="SUM3" state={getState('SUM3')} selected={selected === 'SUM3'} onClick={toggleDemoState} />
            <PumpChip x={445} y={70} code="SUM4" state={getState('SUM4')} selected={selected === 'SUM4'} onClick={toggleDemoState} />
            <PumpChip x={660} y={55} code="DIS1" state={getState('DIS1')} selected={selected === 'DIS1'} onClick={toggleDemoState} />
            <PumpChip x={660} y={115} code="DIS2" state={getState('DIS2')} selected={selected === 'DIS2'} onClick={toggleDemoState} />
            <PumpChip x={660} y={195} code="UV1" state={getState('UV1')} selected={selected === 'UV1'} onClick={toggleDemoState} />
            <PumpChip x={810} y={195} code="UV2" state={getState('UV2')} selected={selected === 'UV2'} onClick={toggleDemoState} />
          </svg>
        )}
      </div>

      {/* Counts & Roster */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-slate-200 bg-white rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              Status pompa · {area === 'wwt' ? 'Area WWT' : 'Area Utility'}
            </h3>
            <div className="text-xs font-medium text-slate-600 tabular-nums space-x-3">
              <span className="text-emerald-700">{counts.run} RUN</span>
              <span className="text-red-700">{counts.trip} TRIP</span>
              <span className="text-slate-500">{counts.stop} STOP</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2.5 px-5 font-medium">Pompa</th>
                  <th className="py-2.5 px-4 font-medium">Kode</th>
                  <th className="py-2.5 px-4 font-medium">Operasi</th>
                  <th className="py-2.5 px-5 font-medium text-right">Sistem</th>
                </tr>
              </thead>
              <tbody>
                {areaPumps.map((p) => {
                  const st = getState(p.key);
                  return (
                    <tr
                      key={p.key}
                      onClick={() => toggleDemoState(p.key)}
                      className={`border-b border-slate-100 last:border-b-0 cursor-pointer transition-colors ${
                        selected === p.key ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-5 font-medium text-slate-900">{p.longName}</td>
                      <td className="py-2.5 px-4 font-mono-code text-slate-500">{p.key}</td>
                      <td className={`py-2.5 px-4 font-semibold ${st === 'run' ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {st === 'run' ? 'RUN' : 'STOP'}
                      </td>
                      <td className={`py-2.5 px-5 font-semibold text-right ${st === 'trip' ? 'text-red-600' : 'text-emerald-700'}`}>
                        {st === 'trip' ? 'TRIP' : 'AMAN'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-slate-200 bg-white rounded-xl p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">Jadwal shift</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {duty.name} · {SH_LABEL[duty.code]}
            </span>
          </div>
          <div className="mt-3 space-y-2.5 flex-1">
            {CREW[area].map(([name, offset]) => {
              const today = shiftOf(offset, dn);
              const tomorrow = shiftOf(offset, dn + 1);
              return (
                <div
                  key={name}
                  className={`flex items-center justify-between text-xs py-1.5 px-2 rounded-lg ${
                    name === duty.name ? 'bg-emerald-50/80 font-semibold' : ''
                  }`}
                >
                  <span className="text-slate-900">{name}</span>
                  <div className="text-slate-500 tabular-nums space-x-2">
                    <span style={{ color: SH_COLOR[today] }} className="font-semibold">
                      {SH_LABEL[today]}
                    </span>
                    <span aria-hidden="true">/</span>
                    <span>{SH_LABEL[tomorrow]}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 mt-4 pt-3 border-t border-slate-100 tabular-nums">
            Pagi {SH_HOURS.P} · Siang {SH_HOURS.S} · Malam {SH_HOURS.M}
          </p>
        </div>
      </div>
    </div>
  );
}

function FlowPipe({ d, on }: { d: string; on: boolean }) {
  return (
    <g>
      <path d={d} fill="none" stroke={on ? '#2f86ee' : '#cdd6e3'} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
      {on && (
        <path
          d={d}
          fill="none"
          stroke="#ffffff"
          strokeWidth="2"
          strokeDasharray="6 14"
          className="pipe-flow"
        />
      )}
    </g>
  );
}

function PumpChip({
  x,
  y,
  code,
  state,
  selected,
  onClick,
}: {
  x: number;
  y: number;
  code: string;
  state: 'run' | 'stop' | 'trip';
  selected: boolean;
  onClick: (code: string) => void;
}) {
  const stroke = selected ? '#1d63d6' : state === 'trip' ? '#d62839' : '#dbe4f0';
  const fan = state === 'trip' ? '#d62839' : '#1d63d6';
  const textColor = state === 'trip' ? '#d62839' : state === 'run' ? '#12a150' : '#6b7a90';

  return (
    <g transform={`translate(${x},${y})`} className="cursor-pointer" onClick={() => onClick(code)}>
      <rect width="130" height="50" rx="11" fill="#ffffff" stroke={stroke} strokeWidth={selected || state === 'trip' ? 2.5 : 1.5} />
      <g transform="translate(27,25)">
        <circle r="15" fill={fan} />
        <path
          d="M-7 0H7M0 -7V7"
          stroke="#ffffff"
          strokeWidth="3.5"
          strokeLinecap="round"
          className={state === 'run' ? 'blade-spin' : ''}
        />
      </g>
      <text x="52" y="23" fill="#0f2a4d" fontSize="13" fontWeight="700">
        {code}
      </text>
      <text x="52" y="39" fill={textColor} fontSize="11" fontWeight="700">
        {state.toUpperCase()}
      </text>
    </g>
  );
}
