export type AreaId = 'wwt' | 'utl';

export interface PumpInfo {
  key: string;
  shortName: string;
  longName: string;
  area: AreaId;
  demoState: 'run' | 'stop' | 'trip';
}

export const PUMPS: PumpInfo[] = [
  { key: 'INF1', shortName: 'Pompa INF1', longName: 'Pompa Influent 1', area: 'wwt', demoState: 'run' },
  { key: 'INF2', shortName: 'Pompa INF2', longName: 'Pompa Influent 2', area: 'wwt', demoState: 'stop' },
  { key: 'PIT1', shortName: 'Pompa PIT 1', longName: 'Pompa Pump Pit 1', area: 'wwt', demoState: 'run' },
  { key: 'PIT2', shortName: 'Pompa PIT 2', longName: 'Pompa Pump Pit 2', area: 'wwt', demoState: 'stop' },
  { key: 'SEC1', shortName: 'Pompa SEC1', longName: 'Pompa Secondary 1 (RAS)', area: 'wwt', demoState: 'run' },
  { key: 'SEC2', shortName: 'Pompa SEC2', longName: 'Pompa Secondary 2 (RAS)', area: 'wwt', demoState: 'stop' },
  { key: 'SUM1', shortName: 'Sumur 1', longName: 'Pompa Sumur 1', area: 'utl', demoState: 'run' },
  { key: 'SUM2', shortName: 'Sumur 2', longName: 'Pompa Sumur 2', area: 'utl', demoState: 'run' },
  { key: 'SUM3', shortName: 'Sumur 3', longName: 'Pompa Sumur 3', area: 'utl', demoState: 'stop' },
  { key: 'SUM4', shortName: 'Sumur 4', longName: 'Pompa Sumur 4', area: 'utl', demoState: 'trip' },
  { key: 'DIS1', shortName: 'Pompa A Distribusi', longName: 'Pompa A Distribusi', area: 'utl', demoState: 'run' },
  { key: 'DIS2', shortName: 'Pompa B Distribusi', longName: 'Pompa B Distribusi', area: 'utl', demoState: 'stop' },
  { key: 'UV1', shortName: 'Pompa WTP UV 1', longName: 'Pompa WTP UV 1', area: 'utl', demoState: 'run' },
  { key: 'UV2', shortName: 'Pompa WTP UV 2', longName: 'Pompa WTP UV 2', area: 'utl', demoState: 'stop' },
];

export type ShiftCode = 'P' | 'S' | 'M' | 'L';

const SH_BASE = Date.UTC(2026, 11, 13) / 864e5;
const SH_PAT: ShiftCode[] = ['P', 'P', 'S', 'S', 'M', 'M', 'L', 'L'];

export const SH_LABEL: Record<ShiftCode, string> = {
  P: 'Pagi',
  S: 'Siang',
  M: 'Malam',
  L: 'Libur',
};

export const SH_HOURS: Record<ShiftCode, string> = {
  P: '07:00–14:30',
  S: '14:30–22:00',
  M: '22:00–07:00',
  L: 'Libur',
};

export const SH_COLOR: Record<ShiftCode, string> = {
  P: '#e8a317',
  S: '#2f86ee',
  M: '#6a5be2',
  L: '#8a94a3',
};

export const CREW: Record<AreaId, Array<[string, number]>> = {
  utl: [
    ['Sandra', 0],
    ['Wahid', 2],
    ['Totok', 4],
    ['Amir', 6],
  ],
  wwt: [
    ['Ferry', 1],
    ['Riyan', 3],
    ['Teddy', 5],
    ['Ari', 7],
  ],
};

export function dayNumber(d: Date): number {
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 - SH_BASE);
}

export function shiftOf(offset: number, dn: number): ShiftCode {
  return SH_PAT[(((offset + dn) % 8) + 8) % 8];
}

export function currentDuty(area: AreaId, now: Date): { name: string; code: ShiftCode } {
  const m = now.getHours() * 60 + now.getMinutes();
  const dn = dayNumber(now);
  const code: ShiftCode = m >= 420 && m < 870 ? 'P' : m >= 870 && m < 1320 ? 'S' : 'M';
  const shiftDn = code === 'M' && m < 420 ? dn - 1 : dn;
  const found = CREW[area].find(([, off]) => shiftOf(off, shiftDn) === code);
  return { name: found ? found[0] : '-', code };
}
