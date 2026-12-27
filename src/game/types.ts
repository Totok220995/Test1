export type WeatherMode = 'sunset' | 'night_rain' | 'morning';

export type CameraMode = 'chase' | 'cockpit' | 'cinematic' | 'overhead';

export type LiveryId = 'nusantara' | 'garuda' | 'bara';

export type BlinkerMode = 'off' | 'left' | 'right' | 'hazard';

export type MissionMode = 'free' | 'passenger' | 'time_attack';

export type GraphicsQuality = 'high' | 'ultra';

export type VehicleMode = 'bus' | 'train';

export type JakartaDistrict =
  | 'Jakarta Pusat'
  | 'Jakarta Selatan'
  | 'Jakarta Barat'
  | 'Jakarta Utara'
  | 'Jakarta Timur';

export interface LiveryConfig {
  id: LiveryId;
  name: string;
  route: string;
  destination: string;
  plate: string;
  primary: string;
  secondary: string;
  accent: string;
  stripe: string;
  textDark: boolean;
  swatchHex: string;
}

export const LIVERIES: Record<LiveryId, LiveryConfig> = {
  nusantara: {
    id: 'nusantara',
    name: 'Sinar Nusantara',
    route: 'Kp. Rambutan – Tj. Priok',
    destination: 'BUNDARAN HI  •  MONAS',
    plate: 'B 7890 NST',
    primary: '#f4f6fa',
    secondary: '#0d3b66',
    accent: '#f59e0b',
    stripe: '#1e6091',
    textDark: true,
    swatchHex: '#1e6091',
  },
  garuda: {
    id: 'garuda',
    name: 'Garuda Rimba',
    route: 'Blok M – Kota Tua',
    destination: 'SUDIRMAN  •  KOTA TUA',
    plate: 'B 7712 GRD',
    primary: '#0f2f24',
    secondary: '#176b4d',
    accent: '#fbbf24',
    stripe: '#34d399',
    textDark: false,
    swatchHex: '#176b4d',
  },
  bara: {
    id: 'bara',
    name: 'Bara Express',
    route: 'Blok M – Halim / Cawang',
    destination: 'SEMANGGI  •  CAWANG',
    plate: 'B 7204 BRX',
    primary: '#1a1d24',
    secondary: '#a4161a',
    accent: '#f97316',
    stripe: '#ef4444',
    textDark: false,
    swatchHex: '#b91c1c',
  },
};

export interface MissionConfig {
  id: MissionMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const MISSION_MODES: Record<MissionMode, MissionConfig> = {
  free: {
    id: 'free',
    label: 'Mode Bebas',
    shortLabel: 'Bebas',
    description: 'Jelajahi seluruh DKI Jakarta tanpa batas waktu',
  },
  passenger: {
    id: 'passenger',
    label: 'Rute Penumpang',
    shortLabel: 'Penumpang',
    description: 'Berhenti di halte tujuan untuk menaikkan penumpang',
  },
  time_attack: {
    id: 'time_attack',
    label: 'Kejar Waktu',
    shortLabel: 'Waktu',
    description: 'Capai pos checkpoint lintas wilayah sebelum waktu habis',
  },
};

export interface WeatherConfig {
  id: WeatherMode;
  label: string;
  shortLabel: string;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  exposure: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunGlowColor: string;
  roadRoughness: number;
  roadWetness: number;
  hasRain: boolean;
  defaultLightsOn: boolean;
  envIntensity: number;
}

export const WEATHER_PRESETS: Record<WeatherMode, WeatherConfig> = {
  sunset: {
    id: 'sunset',
    label: 'Sore Emas',
    shortLabel: 'Sore',
    fogColor: 0xd98a64,
    fogDensity: 0.00072,
    sunColor: 0xffb36b,
    sunIntensity: 3.1,
    sunPos: [-120, 48, -180],
    hemiSky: 0x6c8ec9,
    hemiGround: 0x5c3c28,
    hemiIntensity: 1.05,
    rimColor: 0xffe2be,
    rimIntensity: 1.05,
    exposure: 1.06,
    skyTop: '#1c2b4a',
    skyMid: '#7d4f6a',
    skyHorizon: '#f29f61',
    sunGlowColor: '#ffe0a3',
    roadRoughness: 0.58,
    roadWetness: 0.28,
    hasRain: false,
    defaultLightsOn: true,
    envIntensity: 0.88,
  },
  night_rain: {
    id: 'night_rain',
    label: 'Malam Hujan',
    shortLabel: 'Hujan',
    fogColor: 0x0b1220,
    fogDensity: 0.00125,
    sunColor: 0x8fb4f5,
    sunIntensity: 0.72,
    sunPos: [60, 82, -110],
    hemiSky: 0x1d2d4a,
    hemiGround: 0x101319,
    hemiIntensity: 0.82,
    rimColor: 0x688ed4,
    rimIntensity: 0.65,
    exposure: 1.08,
    skyTop: '#04070e',
    skyMid: '#0b1426',
    skyHorizon: '#1a2740',
    sunGlowColor: '#3a5485',
    roadRoughness: 0.16,
    roadWetness: 0.92,
    hasRain: true,
    defaultLightsOn: true,
    envIntensity: 0.6,
  },
  morning: {
    id: 'morning',
    label: 'Pagi Cerah',
    shortLabel: 'Pagi',
    fogColor: 0xbcd8ee,
    fogDensity: 0.00055,
    sunColor: 0xfff3d8,
    sunIntensity: 3.05,
    sunPos: [95, 115, -100],
    hemiSky: 0x8cc9f5,
    hemiGround: 0x4f6343,
    hemiIntensity: 1.25,
    rimColor: 0xdff0ff,
    rimIntensity: 0.8,
    exposure: 1.0,
    skyTop: '#2463a8',
    skyMid: '#68a6db',
    skyHorizon: '#d9ecfa',
    sunGlowColor: '#fff9e6',
    roadRoughness: 0.78,
    roadWetness: 0.05,
    hasRain: false,
    defaultLightsOn: false,
    envIntensity: 0.96,
  },
};

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export interface MissionSnapshot {
  mode: MissionMode;
  activeLabel: string;
  targetLandmarkId: string | null;
  targetLandmarkName: string;
  targetDistrict: JakartaDistrict | null;
  targetDistM: number;
  stopsCompleted: number;
  passengersCarried: number;
  boardingProgress: number; // 0..1 while stopped at halte
  timeRemainingSec: number; // for time_attack
  timeExpired: boolean;
  routePoints: Array<{ x: number; z: number }>; // GPS polyline in world coords
}

export interface HudSnapshot {
  speedKmh: number;
  rpmRatio: number; // 0..1
  gear: string; // 'R', 'N', 'D1'..'D6'
  distanceKm: number;
  totalKm: number;
  fareRp: number;
  bestRunKm: number;
  overtakeCount: number;
  comboToast: string | null;
  integrity: number; // 0..100
  lightsOn: boolean;
  highBeam: boolean;
  wipersOn: boolean;
  blinker: BlinkerMode;
  teloletActive: boolean;
  camera: CameraMode;
  weather: WeatherMode;
  livery: LiveryId;
  quality: GraphicsQuality;
  muted: boolean;
  isPlaying: boolean;
  isCrashed: boolean;
  isSoftwareGl: boolean;
  fps: number;
  // Open-world DKI Jakarta positional & navigation telemetry
  busX: number;
  busZ: number;
  busHeading: number; // radians, 0 = North (-Z)
  currentDistrict: JakartaDistrict;
  currentStreet: string;
  waypointLandmarkId: string | null;
  nextLandmark: string;
  nextLandmarkDistM: number;
  steerAngle: number; // -1..1
  mission: MissionSnapshot;
  isMapOpen: boolean;
  vehicleMode: VehicleMode;
  customBusGlbName: string | null;
  customTrainGlbName: string | null;
  train: {
    lineId: string;
    lineName: string;
    speedKmh: number;
    nextStationName: string;
    nextStationDistM: number;
    atStation: boolean;
    doorsOpen: boolean;
    stopsServed: number;
    passengers: number;
  };
}

export interface PersistedProgress {
  totalKm: number;
  totalFareRp: number;
  bestRunKm: number;
  bestTimeStops: number;
  livery: LiveryId;
  weather: WeatherMode;
  missionMode: MissionMode;
  quality: GraphicsQuality;
  muted: boolean;
}

const STORAGE_KEY = 'nusantara_express_progress_v1';

export function loadProgress(): PersistedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
      return {
        totalKm: typeof parsed.totalKm === 'number' ? parsed.totalKm : 0,
        totalFareRp: typeof parsed.totalFareRp === 'number' ? parsed.totalFareRp : 0,
        bestRunKm: typeof parsed.bestRunKm === 'number' ? parsed.bestRunKm : 0,
        bestTimeStops: typeof parsed.bestTimeStops === 'number' ? parsed.bestTimeStops : 0,
        livery:
          parsed.livery && parsed.livery in LIVERIES ? parsed.livery : 'nusantara',
        weather:
          parsed.weather && parsed.weather in WEATHER_PRESETS
            ? parsed.weather
            : 'sunset',
        missionMode:
          parsed.missionMode && parsed.missionMode in MISSION_MODES
            ? parsed.missionMode
            : 'free',
        quality:
          parsed.quality === 'ultra' || parsed.quality === 'high'
            ? parsed.quality
            : 'ultra',
        muted: Boolean(parsed.muted),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    totalKm: 0,
    totalFareRp: 0,
    bestRunKm: 0,
    bestTimeStops: 0,
    livery: 'nusantara',
    weather: 'sunset',
    missionMode: 'free',
    quality: 'ultra',
    muted: false,
  };
}

export function saveProgress(p: PersistedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

export function formatTimeSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
