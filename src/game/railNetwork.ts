import type { JakartaDistrict } from './types';

export type RailLineId =
  | 'krl_bogor'
  | 'krl_cikarang'
  | 'krl_rangkas'
  | 'krl_tangerang'
  | 'krl_priok'
  | 'mrt_ns';

export type TrainVariant = 'krl' | 'kai' | 'mrt';

export interface RailStation {
  id: string;
  name: string;
  x: number;
  z: number;
  lines: RailLineId[];
  district: JakartaDistrict;
  elevated?: boolean;
  isMajor?: boolean; // renders full detailed 3D station hall & canopy
  isKai?: boolean; // Gambir / Pasar Senen / Jatinegara / Jakarta Kota intercity hub
}

export interface RailLineDef {
  id: RailLineId;
  name: string;
  shortName: string;
  color: string;
  variant: TrainVariant;
  elevatedDefault?: boolean;
  stationIds: string[];
  closedLoop?: boolean;
  trainCount: number;
  speedMs: number;
}

/**
 * Authentic Jakarta & Jabodetabek Rail Stations matching real compass geography:
 *   -Z = Utara (Ancol, Priok, Jakarta Kota, Kp. Bandan)
 *   +Z = Selatan (Manggarai, Tebet, Cawang, Pasar Minggu, Blok M, Lebak Bulus, Depok border)
 *   -X = Barat (Duri, Grogol, Rawa Buaya, Kalideres, Palmerah, Kebayoran)
 *   +X = Timur (Pasar Senen, Jatinegara, Klender, Buaran, Cakung, Bekasi border)
 */
export const RAIL_STATIONS: RailStation[] = [
  // Lin Bogor / Central Line (North -> South, cleanly parallel beside boulevards!)
  { id: 'st_jakk', name: 'Jakarta Kota', x: -198, z: -472, lines: ['krl_bogor', 'krl_priok'], district: 'Jakarta Barat', isMajor: true, isKai: true },
  { id: 'st_mangarai_gb', name: 'Mangga Besar', x: -134, z: -396, lines: ['krl_bogor'], district: 'Jakarta Barat', elevated: true },
  { id: 'st_sawah_besar', name: 'Sawah Besar', x: -102, z: -358, lines: ['krl_bogor'], district: 'Jakarta Pusat', elevated: true },
  { id: 'st_juanda', name: 'Juanda', x: -72, z: -368, lines: ['krl_bogor'], district: 'Jakarta Pusat', elevated: true, isMajor: true },
  { id: 'st_gambir', name: 'Gambir', x: 96, z: -245, lines: ['krl_bogor'], district: 'Jakarta Pusat', elevated: true, isMajor: true, isKai: true },
  { id: 'st_gondangdia', name: 'Gondangdia', x: 98, z: -120, lines: ['krl_bogor'], district: 'Jakarta Pusat', elevated: true, isMajor: true },
  { id: 'st_cikini', name: 'Cikini', x: 112, z: -25, lines: ['krl_bogor'], district: 'Jakarta Pusat', elevated: true },
  { id: 'st_manggarai', name: 'Manggarai', x: 145, z: 95, lines: ['krl_bogor', 'krl_cikarang'], district: 'Jakarta Selatan', elevated: true, isMajor: true },
  { id: 'st_tebet', name: 'Tebet', x: 175, z: 185, lines: ['krl_bogor'], district: 'Jakarta Selatan', isMajor: true },
  { id: 'st_cawang_st', name: 'Cawang', x: 215, z: 265, lines: ['krl_bogor'], district: 'Jakarta Timur', isMajor: true },
  { id: 'st_duren_kalibata', name: 'Duren Kalibata', x: 165, z: 365, lines: ['krl_bogor'], district: 'Jakarta Selatan' },
  { id: 'st_pasar_minggu', name: 'Pasar Minggu', x: 126, z: 522, lines: ['krl_bogor'], district: 'Jakarta Selatan', isMajor: true },
  { id: 'st_tanjung_barat', name: 'Tanjung Barat', x: 112, z: 620, lines: ['krl_bogor'], district: 'Jakarta Selatan' },
  { id: 'st_lenteng_agung', name: 'Lenteng Agung', x: 95, z: 735, lines: ['krl_bogor'], district: 'Jakarta Selatan' },
  { id: 'st_ui_depok', name: 'Univ. Pancasila', x: 82, z: 830, lines: ['krl_bogor'], district: 'Jakarta Selatan' },

  // Lin Tanjung Priok (Pink Line)
  { id: 'st_kpb', name: 'Kampung Bandan', x: -141, z: -498, lines: ['krl_priok', 'krl_cikarang'], district: 'Jakarta Utara', isMajor: true },
  { id: 'st_ancol_st', name: 'Ancol', x: -52, z: -474, lines: ['krl_priok'], district: 'Jakarta Utara', isMajor: true },
  { id: 'st_priok_st', name: 'Tanjung Priok', x: 365, z: -552, lines: ['krl_priok'], district: 'Jakarta Utara', isMajor: true, isKai: true },

  // Lin Cikarang / Lingkar (Blue Line — West Loop + East to Cakung/Bekasi)
  { id: 'st_angke', name: 'Angke', x: -245, z: -405, lines: ['krl_cikarang'], district: 'Jakarta Barat' },
  { id: 'st_duri', name: 'Duri', x: -305, z: -295, lines: ['krl_cikarang', 'krl_tangerang'], district: 'Jakarta Barat', isMajor: true },
  { id: 'st_tanah_abang', name: 'Tanah Abang', x: -185, z: -38, lines: ['krl_cikarang', 'krl_rangkas'], district: 'Jakarta Pusat', isMajor: true },
  { id: 'st_karet', name: 'Karet', x: -102, z: 68, lines: ['krl_cikarang'], district: 'Jakarta Pusat' },
  { id: 'st_sudirman_st', name: 'Sudirman / BNI City', x: -46, z: 76, lines: ['krl_cikarang'], district: 'Jakarta Pusat', isMajor: true },
  { id: 'st_rajawali', name: 'Rajawali', x: 45, z: -405, lines: ['krl_cikarang'], district: 'Jakarta Pusat' },
  { id: 'st_kemayoran_st', name: 'Kemayoran', x: 145, z: -345, lines: ['krl_cikarang'], district: 'Jakarta Pusat' },
  { id: 'st_pasar_senen', name: 'Pasar Senen', x: 195, z: -245, lines: ['krl_cikarang'], district: 'Jakarta Pusat', isMajor: true, isKai: true },
  { id: 'st_gang_sentiong', name: 'Gang Sentiong', x: 242, z: -163, lines: ['krl_cikarang'], district: 'Jakarta Pusat' },
  { id: 'st_kramat', name: 'Kramat', x: 265, z: -115, lines: ['krl_cikarang'], district: 'Jakarta Pusat' },
  { id: 'st_pondok_jati', name: 'Pondok Jati', x: 329, z: -60, lines: ['krl_cikarang'], district: 'Jakarta Timur' },
  { id: 'st_jatinegara', name: 'Jatinegara', x: 416, z: -8, lines: ['krl_cikarang'], district: 'Jakarta Timur', isMajor: true, isKai: true },
  { id: 'st_klender', name: 'Klender', x: 485, z: -26, lines: ['krl_cikarang'], district: 'Jakarta Timur' },
  { id: 'st_buaran', name: 'Buaran', x: 612, z: -61, lines: ['krl_cikarang'], district: 'Jakarta Timur' },
  { id: 'st_klender_baru', name: 'Klender Baru', x: 694, z: -124, lines: ['krl_cikarang'], district: 'Jakarta Timur' },
  { id: 'st_cakung', name: 'Cakung', x: 816, z: -114, lines: ['krl_cikarang'], district: 'Jakarta Timur', isMajor: true },

  // Lin Rangkasbitung (Green Line — SW)
  { id: 'st_palmerah', name: 'Palmerah', x: -301, z: 103, lines: ['krl_rangkas'], district: 'Jakarta Pusat', isMajor: true },
  { id: 'st_kebayoran', name: 'Kebayoran', x: -455, z: 325, lines: ['krl_rangkas'], district: 'Jakarta Selatan', isMajor: true },
  { id: 'st_pondok_ranji', name: 'Pondok Ranji', x: -645, z: 465, lines: ['krl_rangkas'], district: 'Jakarta Selatan' },

  // Lin Tangerang (Brown Line — West, clean parallel north of Daan Mogot!)
  { id: 'st_grogol_st', name: 'Grogol', x: -447, z: -259, lines: ['krl_tangerang'], district: 'Jakarta Barat', isMajor: true },
  { id: 'st_pesing', name: 'Pesing', x: -541, z: -229, lines: ['krl_tangerang'], district: 'Jakarta Barat' },
  { id: 'st_taman_kota', name: 'Taman Kota', x: -621, z: -203, lines: ['krl_tangerang'], district: 'Jakarta Barat' },
  { id: 'st_bojong_indah', name: 'Bojong Indah', x: -701, z: -177, lines: ['krl_tangerang'], district: 'Jakarta Barat' },
  { id: 'st_rawa_buaya', name: 'Rawa Buaya', x: -765, z: -157, lines: ['krl_tangerang'], district: 'Jakarta Barat' },
  { id: 'st_kalideres', name: 'Kalideres', x: -845, z: -125, lines: ['krl_tangerang'], district: 'Jakarta Barat', isMajor: true },

  // MRT Jakarta Utara–Selatan (Elevated South of ASEAN -> Lebak Bulus)
  { id: 'mrt_hi', name: 'MRT Bundaran HI', x: -24, z: -25, lines: ['mrt_ns'], district: 'Jakarta Pusat' },
  { id: 'mrt_dukuh', name: 'MRT Dukuh Atas', x: -54, z: 92, lines: ['mrt_ns'], district: 'Jakarta Pusat' },
  { id: 'mrt_istora', name: 'MRT Istora Mandiri', x: -131, z: 215, lines: ['mrt_ns'], district: 'Jakarta Selatan' },
  { id: 'mrt_senayan', name: 'MRT Senayan', x: -222, z: 248, lines: ['mrt_ns'], district: 'Jakarta Selatan' },
  { id: 'mrt_blokm', name: 'MRT Blok M BCA', x: -261, z: 348, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true, isMajor: true },
  { id: 'mrt_bloka', name: 'MRT Blok A', x: -265, z: 440, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true },
  { id: 'mrt_haji_nawi', name: 'MRT Haji Nawi', x: -314, z: 532, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true },
  { id: 'mrt_cipete', name: 'MRT Cipete Raya', x: -328, z: 575, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true },
  { id: 'mrt_fatmawati', name: 'MRT Fatmawati', x: -342, z: 655, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true, isMajor: true },
  { id: 'mrt_lebak', name: 'MRT Lebak Bulus', x: -375, z: 735, lines: ['mrt_ns'], district: 'Jakarta Selatan', elevated: true, isMajor: true },
];

export const STATION_MAP: Record<string, RailStation> = Object.fromEntries(
  RAIL_STATIONS.map((s) => [s.id, s]),
);

export const RAIL_LINES: RailLineDef[] = [
  {
    id: 'krl_bogor',
    name: 'KRL Lin Bogor / KAI Gambir',
    shortName: 'Lin Bogor',
    color: '#dc2626',
    variant: 'krl',
    stationIds: [
      'st_jakk',
      'st_mangarai_gb',
      'st_sawah_besar',
      'st_juanda',
      'st_gambir',
      'st_gondangdia',
      'st_cikini',
      'st_manggarai',
      'st_tebet',
      'st_cawang_st',
      'st_duren_kalibata',
      'st_pasar_minggu',
      'st_tanjung_barat',
      'st_lenteng_agung',
      'st_ui_depok',
    ],
    trainCount: 3,
    speedMs: 26,
  },
  {
    id: 'krl_cikarang',
    name: 'KRL Lin Cikarang / Lingkar',
    shortName: 'Lin Cikarang',
    color: '#2563eb',
    variant: 'krl',
    stationIds: [
      'st_cakung',
      'st_klender_baru',
      'st_buaran',
      'st_klender',
      'st_jatinegara',
      'st_pondok_jati',
      'st_kramat',
      'st_gang_sentiong',
      'st_pasar_senen',
      'st_kemayoran_st',
      'st_rajawali',
      'st_kpb',
      'st_angke',
      'st_duri',
      'st_tanah_abang',
      'st_karet',
      'st_sudirman_st',
      'st_manggarai',
      'st_jatinegara',
    ],
    trainCount: 3,
    speedMs: 24,
  },
  {
    id: 'krl_rangkas',
    name: 'KRL Lin Rangkasbitung',
    shortName: 'Lin Rangkas',
    color: '#16a34a',
    variant: 'krl',
    stationIds: ['st_tanah_abang', 'st_palmerah', 'st_kebayoran', 'st_pondok_ranji'],
    trainCount: 1,
    speedMs: 25,
  },
  {
    id: 'krl_tangerang',
    name: 'KRL Lin Tangerang',
    shortName: 'Lin Tangerang',
    color: '#b45309',
    variant: 'krl',
    stationIds: [
      'st_duri',
      'st_grogol_st',
      'st_pesing',
      'st_taman_kota',
      'st_bojong_indah',
      'st_rawa_buaya',
      'st_kalideres',
    ],
    trainCount: 1,
    speedMs: 24,
  },
  {
    id: 'krl_priok',
    name: 'KRL Lin Tanjung Priok',
    shortName: 'Lin Tj. Priok',
    color: '#ec4899',
    variant: 'kai',
    stationIds: ['st_jakk', 'st_kpb', 'st_ancol_st', 'st_priok_st'],
    trainCount: 1,
    speedMs: 22,
  },
  {
    id: 'mrt_ns',
    name: 'MRT Jakarta (Ratangga)',
    shortName: 'MRT Jakarta',
    color: '#0284c7',
    variant: 'mrt',
    elevatedDefault: true,
    stationIds: [
      'mrt_blokm',
      'mrt_bloka',
      'mrt_haji_nawi',
      'mrt_cipete',
      'mrt_fatmawati',
      'mrt_lebak',
    ],
    trainCount: 1,
    speedMs: 27,
  },
];

// Full polyline for map overlay (including underground central MRT segment for authentic map reference)
export const MRT_FULL_MAP_STATIONS = [
  'mrt_hi',
  'mrt_dukuh',
  'mrt_istora',
  'mrt_senayan',
  'mrt_blokm',
  'mrt_bloka',
  'mrt_haji_nawi',
  'mrt_cipete',
  'mrt_fatmawati',
  'mrt_lebak',
];
