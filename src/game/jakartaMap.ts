import type { JakartaDistrict } from './types';

/**
 * Authentic Geographic DKI Jakarta Road Graph & Administrative Layout (~1,600m x 1,600m)
 * Compass convention:
 *   -Z = Utara (Teluk Jakarta, Muara Angke, Ancol, Tanjung Priok)
 *   +Z = Selatan (Semanggi, Blok M, TB Simatupang, Kp. Rambutan)
 *   -X = Barat (Cengkareng, Grogol, Kota Tua, Slipi, Kebon Jeruk)
 *   +X = Timur (Kelapa Gading, Cawang, Halim, Pulogadung, Kp. Rambutan)
 */

export const WORLD_HALF_SIZE = 960;
export const SEA_COAST_Z = -585;

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  hasTrafficLight?: boolean;
  label?: string;
}

export interface RoadSegment {
  id: string;
  from: string;
  to: string;
  width: number;
  name: string;
  district: JakartaDistrict;
  isBoulevard?: boolean;
  hasDivider?: boolean;
  isCoastal?: boolean;
  isToll?: boolean;
}

export interface RoundaboutDef {
  id: string;
  x: number;
  z: number;
  innerR: number;
  outerR: number;
  name: string;
  district: JakartaDistrict;
}

export interface JakartaLandmark {
  id: string;
  name: string;
  shortName: string;
  district: JakartaDistrict;
  x: number;
  z: number;
  stopX: number;
  stopZ: number;
  stopHeading: number;
  nodeId: string;
  color: string;
  isHalte: boolean;
  kind:
    | 'roundabout'
    | 'monument'
    | 'flyover'
    | 'heritage'
    | 'beach'
    | 'port'
    | 'terminal'
    | 'hub';
  description: string;
}

export interface SolidObstacle {
  x: number;
  z: number;
  radius: number;
  label: string;
}

// Expanded authentic DKI Jakarta land border silhouette polygon (world X, Z)
export const JAKARTA_BORDER_POLY: Array<[number, number]> = [
  [-690, -500], // Kamal Muara (NW coast)
  [-360, -545], // Pluit / Sunda Kelapa
  [-180, -575], // Ancol Barat
  [60, -595],   // Ancol Timur
  [275, -620],  // Pelabuhan Tanjung Priok
  [485, -585],  // Koja / Cilincing
  [790, -495],  // Marunda (NE coast)
  [855, -280],  // Cakung Utara
  [845, -40],   // Cakung / Bekasi border
  [745, 195],   // Duren Sawit / Kalimalang
  [650, 445],   // Halim / TMII
  [540, 725],   // Cipayung / Cibubur border (SE)
  [290, 845],   // Ciracas / Kalisari
  [65, 865],    // Jagakarsa / Depok border
  [-195, 825],  // Ragunan / Cilandak Selatan
  [-445, 765],  // Lebak Bulus / Cinere border
  [-695, 595],  // Bintaro / Pesanggrahan (SW)
  [-775, 315],  // Kebayoran Lama / Joglo
  [-815, 65],   // Kembangan / Puri Indah
  [-885, -145], // Kalideres / Daan Mogot
  [-865, -365], // Cengkareng / Bandara Soetta border (W)
];

// Authentic northern bay shoreline (Teluk Jakarta) for sea polygon fill
export const JAKARTA_COAST_LINE: Array<[number, number]> = [
  [-960, -485],
  [-690, -500],
  [-360, -545],
  [-180, -575],
  [60, -595],
  [275, -620],
  [485, -585],
  [790, -495],
  [960, -475],
];

// Reclaimed PIK 2 (Pantai Indah Kapuk 2 / Golf Island) northwest coastal island polygon
export const PIK2_ISLAND_POLY: Array<[number, number]> = [
  [-632, -595],
  [-615, -650],
  [-545, -672],
  [-455, -666],
  [-398, -628],
  [-412, -578],
  [-492, -572],
  [-578, -570],
];

// Stylized Kali Ciliwung & Banjir Kanal Barat river paths for unmistakable Jakarta geography
export const JAKARTA_RIVER_PATHS: Array<Array<[number, number]>> = [
  // Kali Ciliwung winding South (Depok/Condet) -> Manggarai -> Monas/Istiqlal -> Kota Tua/Sunda Kelapa
  [
    [130, 595],
    [105, 420],
    [135, 270],
    [95, 110],
    [60, -55],
    [45, -210],
    [-25, -345],
    [-160, -425],
    [-230, -560],
  ],
  // Kanal Banjir Barat curving west of Bundaran HI toward Pluit
  [
    [-110, 20],
    [-195, -15],
    [-250, -140],
    [-290, -320],
    [-355, -545],
  ],
];

// Approximate administrative district polygons for crisp atlas shading on maps
export const DISTRICT_POLYGONS: Array<{
  name: JakartaDistrict;
  color: string;
  labelPos: [number, number];
  poly: Array<[number, number]>;
}> = [
  {
    name: 'Jakarta Utara',
    color: 'rgba(14, 116, 144, 0.22)',
    labelPos: [95, -495],
    poly: [
      [-690, -500],
      [-360, -545],
      [-180, -575],
      [60, -595],
      [275, -620],
      [485, -585],
      [790, -495],
      [780, -345],
      [185, -380],
      [-160, -395],
      [-430, -385],
    ],
  },
  {
    name: 'Jakarta Barat',
    color: 'rgba(194, 65, 12, 0.16)',
    labelPos: [-565, -165],
    poly: [
      [-865, -365],
      [-690, -500],
      [-430, -385],
      [-160, -395],
      [-180, -210],
      [-180, 35],
      [-355, 125],
      [-815, 65],
      [-885, -145],
    ],
  },
  {
    name: 'Jakarta Pusat',
    color: 'rgba(217, 119, 6, 0.18)',
    labelPos: [-25, -140],
    poly: [
      [-160, -395],
      [185, -380],
      [175, -155],
      [120, 65],
      [-45, 85],
      [-180, 35],
      [-180, -210],
    ],
  },
  {
    name: 'Jakarta Timur',
    color: 'rgba(5, 150, 105, 0.17)',
    labelPos: [515, 185],
    poly: [
      [185, -380],
      [780, -345],
      [855, -280],
      [845, -40],
      [745, 195],
      [650, 445],
      [540, 725],
      [290, 845],
      [125, 445],
      [100, 215],
      [120, 65],
      [175, -155],
    ],
  },
  {
    name: 'Jakarta Selatan',
    color: 'rgba(126, 34, 206, 0.16)',
    labelPos: [-235, 515],
    poly: [
      [-815, 65],
      [-355, 125],
      [-180, 35],
      [-45, 85],
      [120, 65],
      [100, 215],
      [125, 445],
      [290, 845],
      [65, 865],
      [-195, 825],
      [-445, 765],
      [-695, 595],
      [-775, 315],
    ],
  },
];

// Bundaran HI right at the center of Jakarta's Thamrin–Sudirman spine
export const BUNDARAN_HI: RoundaboutDef = {
  id: 'bundaran_hi',
  x: 0,
  z: 0,
  innerR: 26,
  outerR: 54,
  name: 'Bundaran HI',
  district: 'Jakarta Pusat',
};

export const MONAS_PLAZA = {
  x: -38,
  z: -245,
  halfW: 72,
  halfD: 50,
};

export const SEMANGGI_CENTER = {
  x: -60,
  z: 190,
  loopRadius: 56,
  deckHeight: 7.4,
};

export const ROAD_NODES: RoadNode[] = [
  // Bundaran HI cardinal ring junctions (radius 54 around 0,0)
  { id: 'hi_n', x: 0, z: -54, label: 'Bundaran HI Utara' },
  { id: 'hi_s', x: 0, z: 54, label: 'Bundaran HI Selatan' },
  { id: 'hi_w', x: -54, z: 0, label: 'Bundaran HI Barat' },
  { id: 'hi_e', x: 54, z: 0, label: 'Bundaran HI Timur' },

  // Jakarta Pusat — Medan Merdeka / Monas Loop (slightly NNW of HI like real map!)
  { id: 'monas_sw', x: -135, z: -165, hasTrafficLight: true },
  { id: 'monas_s', x: -38, z: -165, hasTrafficLight: true },
  { id: 'monas_se', x: 65, z: -165, hasTrafficLight: true },
  { id: 'monas_nw', x: -135, z: -325, hasTrafficLight: true },
  { id: 'monas_n', x: -38, z: -325, hasTrafficLight: true },
  { id: 'monas_ne', x: 65, z: -325, hasTrafficLight: true },

  // Jakarta Barat — Gajah Mada, Kota Tua, Pluit, Grogol, Slipi
  { id: 'kota_tua', x: -195, z: -435, hasTrafficLight: true, label: 'Kota Tua' },
  { id: 'pluit', x: -385, z: -465, hasTrafficLight: true, label: 'Pluit / Muara Angke' },
  { id: 'grogol', x: -415, z: -235, hasTrafficLight: true, label: 'Grogol / Tomang' },
  { id: 'slipi', x: -305, z: -20, hasTrafficLight: true, label: 'Slipi' },
  { id: 'kebon_jeruk', x: -485, z: 55, hasTrafficLight: true },

  // Jakarta Utara — Ancol, Kemayoran, Sunter, Pelabuhan Tanjung Priok & PIK 2 (Reclaimed Island)
  { id: 'ancol', x: 15, z: -535, hasTrafficLight: true, label: 'Pantai Ancol' },
  { id: 'kemayoran', x: 165, z: -415, hasTrafficLight: true },
  { id: 'priok', x: 345, z: -520, hasTrafficLight: true, label: 'Tanjung Priok' },
  { id: 'pik2', x: -505, z: -612, hasTrafficLight: true, label: 'PIK 2 / Aloha Pasir Putih' },
  { id: 'pik2_west', x: -592, z: -618, hasTrafficLight: false, label: 'PIK 2 Greenbelt' },

  // Jakarta Timur — Yos Sudarso, Kelapa Gading, Rawamangun, Cawang/Halim, Kp. Rambutan
  { id: 'yos_mid', x: 295, z: -235, hasTrafficLight: true, label: 'Yos Sudarso' },
  { id: 'cempaka', x: 170, z: -155, hasTrafficLight: true },
  { id: 'pulogadung', x: 430, z: -115, hasTrafficLight: true },
  { id: 'rawamangun', x: 295, z: 20, hasTrafficLight: true },
  { id: 'cawang', x: 280, z: 225, hasTrafficLight: true, label: 'Cawang / Halim' },
  { id: 'rambutan', x: 285, z: 485, hasTrafficLight: true, label: 'Terminal Kp. Rambutan' },

  // Jakarta Selatan — Semanggi, Senayan, Blok M, Pancoran, TB Simatupang
  { id: 'senayan', x: -245, z: 165, hasTrafficLight: true, label: 'Senayan / GBK' },
  { id: 'semanggi', x: -60, z: 190, hasTrafficLight: true, label: 'Simpang Semanggi' },
  { id: 'pancoran', x: 115, z: 215, hasTrafficLight: true, label: 'Pancoran' },
  { id: 'blok_m', x: -225, z: 360, hasTrafficLight: true, label: 'Blok M' },
  { id: 'lebak_bulus', x: -345, z: 470, hasTrafficLight: true, label: 'Lebak Bulus' },
  { id: 'cilandak', x: -45, z: 495, hasTrafficLight: true, label: 'TB Simatupang' },

  // Expanded Outer Jabodetabek Ring Corridors (making Jakarta truly vast!)
  { id: 'cengkareng', x: -795, z: -325, hasTrafficLight: true, label: 'Cengkareng / Soetta' },
  { id: 'kalideres_rd', x: -820, z: -105, hasTrafficLight: true, label: 'Kalideres' },
  { id: 'kembangan', x: -745, z: 85, hasTrafficLight: true, label: 'Puri Indah / Kembangan' },
  { id: 'pesanggrahan', x: -645, z: 435, hasTrafficLight: true, label: 'Pesanggrahan / Bintaro' },
  { id: 'ragunan', x: 55, z: 765, hasTrafficLight: true, label: 'Ragunan / Jagakarsa' },
  { id: 'cibubur', x: 435, z: 755, hasTrafficLight: true, label: 'Cibubur / Cijantung' },
  { id: 'jatinegara_rd', x: 355, z: 45, hasTrafficLight: true, label: 'Jatinegara' },
  { id: 'cakung_rd', x: 785, z: -75, hasTrafficLight: true, label: 'Cakung / Bekasi' },
  { id: 'kelapa_gading', x: 485, z: -325, hasTrafficLight: true, label: 'Kelapa Gading' },
  { id: 'marunda', x: 725, z: -465, hasTrafficLight: true, label: 'Marunda' },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Flagship Spine: Jl. MH Thamrin & Jl. Jend. Sudirman (angled realistically!)
  { id: 'thamrin', from: 'hi_n', to: 'monas_s', width: 24, name: 'Jl. MH Thamrin', district: 'Jakarta Pusat', isBoulevard: true, hasDivider: true },
  { id: 'sudirman_n', from: 'hi_s', to: 'semanggi', width: 24, name: 'Jl. Jend. Sudirman', district: 'Jakarta Selatan', isBoulevard: true, hasDivider: true },
  { id: 'sudirman_s', from: 'semanggi', to: 'blok_m', width: 22, name: 'Jl. Jend. Sudirman – Senayan', district: 'Jakarta Selatan', isBoulevard: true, hasDivider: true },

  // Medan Merdeka Loop around Monas
  { id: 'merdeka_sw_s', from: 'monas_sw', to: 'monas_s', width: 18, name: 'Jl. Medan Merdeka Selatan', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'merdeka_s_se', from: 'monas_s', to: 'monas_se', width: 18, name: 'Jl. Medan Merdeka Selatan', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'merdeka_nw_n', from: 'monas_nw', to: 'monas_n', width: 18, name: 'Jl. Medan Merdeka Utara', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'merdeka_n_ne', from: 'monas_n', to: 'monas_ne', width: 18, name: 'Jl. Medan Merdeka Utara', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'merdeka_w', from: 'monas_sw', to: 'monas_nw', width: 18, name: 'Jl. Medan Merdeka Barat', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'merdeka_e', from: 'monas_se', to: 'monas_ne', width: 18, name: 'Jl. Medan Merdeka Timur', district: 'Jakarta Pusat', isBoulevard: true },

  // North Corridor: Pluit -> Kota Tua -> Ancol -> Tanjung Priok (following curved Jakarta Bay!)
  { id: 'coast_pluit_kt', from: 'pluit', to: 'kota_tua', width: 20, name: 'Tol Dalam Kota – Pluit', district: 'Jakarta Utara', isCoastal: true, isToll: true },
  { id: 'coast_kt_ancol', from: 'kota_tua', to: 'ancol', width: 22, name: 'Jl. Lodan – Ancol Barat', district: 'Jakarta Utara', isCoastal: true, isBoulevard: true },
  { id: 'coast_ancol_priok', from: 'ancol', to: 'priok', width: 22, name: 'Jl. RE Martadinata – Priok', district: 'Jakarta Utara', isCoastal: true, isToll: true },
  { id: 'bridge_pluit_pik2', from: 'pluit', to: 'pik2', width: 20, name: 'Jembatan PIK 2 (Golf Island)', district: 'Jakarta Utara', isCoastal: true, isBoulevard: true, hasDivider: true },
  { id: 'pik2_blvd', from: 'pik2', to: 'pik2_west', width: 20, name: 'Jl. Pantai Pasir Putih PIK 2', district: 'Jakarta Utara', isCoastal: true, isBoulevard: true },

  // Gajah Mada / Hayam Wuruk / Gunung Sahari (Monas to North Coast)
  { id: 'gajah_mada', from: 'monas_nw', to: 'kota_tua', width: 20, name: 'Jl. Gajah Mada – Hayam Wuruk', district: 'Jakarta Barat', isBoulevard: true },
  { id: 'gunung_sahari', from: 'monas_n', to: 'ancol', width: 19, name: 'Jl. Gunung Sahari', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'kemayoran_ne', from: 'monas_ne', to: 'kemayoran', width: 18, name: 'Jl. Benyamin Sueb – Kemayoran', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'kemayoran_ancol', from: 'kemayoran', to: 'ancol', width: 18, name: 'Jl. Kemayoran – Ancol', district: 'Jakarta Utara' },
  { id: 'kemayoran_priok', from: 'kemayoran', to: 'priok', width: 20, name: 'Tol Pelabuhan – Sunter', district: 'Jakarta Utara', isToll: true },

  // West Jakarta (Tol Dalam Kota Curve: Pluit -> Grogol -> Slipi -> Senayan)
  { id: 'tol_pluit_grogol', from: 'pluit', to: 'grogol', width: 22, name: 'Tol Prof. Sedyatmo – Grogol', district: 'Jakarta Barat', isToll: true, hasDivider: true },
  { id: 'grogol_monas', from: 'grogol', to: 'monas_sw', width: 19, name: 'Jl. Kyai Tapa – Hasyim Ashari', district: 'Jakarta Barat' },
  { id: 'tol_grogol_slipi', from: 'grogol', to: 'slipi', width: 22, name: 'Jl. Letjen S. Parman (Tol)', district: 'Jakarta Barat', isToll: true, hasDivider: true, isBoulevard: true },
  { id: 'slipi_hi', from: 'slipi', to: 'hi_w', width: 20, name: 'Jl. KH Mas Mansyur – Tanah Abang', district: 'Jakarta Pusat', isBoulevard: true },
  { id: 'slipi_kbj', from: 'slipi', to: 'kebon_jeruk', width: 18, name: 'Tol Jakarta–Tangerang', district: 'Jakarta Barat', isToll: true },
  { id: 'tol_slipi_senayan', from: 'slipi', to: 'senayan', width: 22, name: 'Jl. Gatot Subroto – Slipi', district: 'Jakarta Selatan', isToll: true, hasDivider: true },
  { id: 'kbj_senayan', from: 'kebon_jeruk', to: 'senayan', width: 18, name: 'Jl. Arteri Permata Hijau', district: 'Jakarta Selatan' },
  { id: 'kbj_lb', from: 'kebon_jeruk', to: 'lebak_bulus', width: 19, name: 'Jl. Sultan Iskandar Muda (Pondok Indah)', district: 'Jakarta Selatan' },

  // East Jakarta Bypass (Tol Ir. Wiyoto Wiyono: Priok -> Yos Sudarso -> Rawamangun -> Cawang -> Kp. Rambutan)
  { id: 'yos_n', from: 'priok', to: 'yos_mid', width: 22, name: 'Jl. Yos Sudarso (Bypass)', district: 'Jakarta Utara', isToll: true, hasDivider: true, isBoulevard: true },
  { id: 'cempaka_hi', from: 'monas_se', to: 'cempaka', width: 19, name: 'Jl. Letjen Suprapto', district: 'Jakarta Pusat' },
  { id: 'cempaka_yos', from: 'cempaka', to: 'yos_mid', width: 20, name: 'Jl. Perintis Kemerdekaan', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'yos_pulogadung', from: 'yos_mid', to: 'pulogadung', width: 18, name: 'Jl. Bekasi Raya – Pulogadung', district: 'Jakarta Timur' },
  { id: 'yos_rawa', from: 'yos_mid', to: 'rawamangun', width: 22, name: 'Jl. Ahmad Yani (Bypass)', district: 'Jakarta Timur', isToll: true, hasDivider: true, isBoulevard: true },
  { id: 'hi_east', from: 'hi_e', to: 'rawamangun', width: 20, name: 'Jl. Pramuka – Menteng', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'pulogadung_rawa', from: 'pulogadung', to: 'rawamangun', width: 18, name: 'Jl. Pemuda – Rawamangun', district: 'Jakarta Timur' },
  { id: 'pulogadung_cawang', from: 'pulogadung', to: 'cawang', width: 19, name: 'Jl. Kalimalang – Halim', district: 'Jakarta Timur' },
  { id: 'rawa_cawang', from: 'rawamangun', to: 'cawang', width: 22, name: 'Jl. DI Panjaitan (Bypass)', district: 'Jakarta Timur', isToll: true, hasDivider: true, isBoulevard: true },
  { id: 'cawang_rambutan', from: 'cawang', to: 'rambutan', width: 22, name: 'Tol Jagorawi – Kp. Rambutan', district: 'Jakarta Timur', isToll: true, hasDivider: true, isBoulevard: true },

  // South East-West: Gatot Subroto / MT Haryono + TB Simatupang (curved JORR Selatan!)
  { id: 'gatsu_w', from: 'senayan', to: 'semanggi', width: 22, name: 'Jl. Gatot Subroto Barat', district: 'Jakarta Selatan', isBoulevard: true, hasDivider: true, isToll: true },
  { id: 'gatsu_pancoran', from: 'semanggi', to: 'pancoran', width: 22, name: 'Jl. Gatot Subroto Timur', district: 'Jakarta Selatan', isBoulevard: true, hasDivider: true, isToll: true },
  { id: 'mth_cawang', from: 'pancoran', to: 'cawang', width: 22, name: 'Jl. MT Haryono – Cawang', district: 'Jakarta Timur', isBoulevard: true, hasDivider: true, isToll: true },
  { id: 'senayan_blokm', from: 'senayan', to: 'blok_m', width: 20, name: 'Jl. Asia Afrika – Sisingamangaraja', district: 'Jakarta Selatan', isBoulevard: true },
  { id: 'blokm_lb', from: 'blok_m', to: 'lebak_bulus', width: 20, name: 'Jl. Panglima Polim – Fatmawati', district: 'Jakarta Selatan', isBoulevard: true },
  { id: 'blokm_cilandak', from: 'blok_m', to: 'cilandak', width: 19, name: 'Jl. Pangeran Antasari', district: 'Jakarta Selatan' },
  { id: 'pancoran_cilandak', from: 'pancoran', to: 'cilandak', width: 19, name: 'Jl. Pasar Minggu – Ragunan', district: 'Jakarta Selatan' },
  { id: 'jorr_w', from: 'lebak_bulus', to: 'cilandak', width: 21, name: 'Tol JORR TB Simatupang Barat', district: 'Jakarta Selatan', isToll: true, hasDivider: true },
  { id: 'jorr_e', from: 'cilandak', to: 'rambutan', width: 21, name: 'Tol JORR TB Simatupang Timur', district: 'Jakarta Timur', isToll: true, hasDivider: true },

  // Outer Jakarta Ring Expansion (JORR W2 / Tol JORR E / Kalimalang / Daan Mogot / Marunda)
  { id: 'daan_mogot_w', from: 'grogol', to: 'kalideres_rd', width: 20, name: 'Jl. Daan Mogot – Kalideres', district: 'Jakarta Barat', isBoulevard: true, hasDivider: true },
  { id: 'tol_soetta', from: 'pluit', to: 'cengkareng', width: 22, name: 'Tol Bandara Soekarno-Hatta', district: 'Jakarta Barat', isToll: true, hasDivider: true },
  { id: 'cengkareng_kalideres', from: 'cengkareng', to: 'kalideres_rd', width: 20, name: 'Jl. Outer Ring Rd Barat', district: 'Jakarta Barat', isToll: true },
  { id: 'kalideres_kbj', from: 'kalideres_rd', to: 'kembangan', width: 20, name: 'Tol JORR W2 – Puri Indah', district: 'Jakarta Barat', isToll: true, hasDivider: true },
  { id: 'kembangan_kbj', from: 'kembangan', to: 'kebon_jeruk', width: 20, name: 'Tol Jakarta–Tangerang Barat', district: 'Jakarta Barat', isToll: true },
  { id: 'kembangan_pesang', from: 'kembangan', to: 'pesanggrahan', width: 20, name: 'Tol JORR W2 Selatan', district: 'Jakarta Selatan', isToll: true, hasDivider: true },
  { id: 'pesang_lb', from: 'pesanggrahan', to: 'lebak_bulus', width: 20, name: 'Tol JORR Pondok Pinang', district: 'Jakarta Selatan', isToll: true },
  { id: 'ragunan_n', from: 'cilandak', to: 'ragunan', width: 20, name: 'Jl. RM Harsono – Ragunan', district: 'Jakarta Selatan', isBoulevard: true },
  { id: 'ragunan_lb', from: 'lebak_bulus', to: 'ragunan', width: 19, name: 'Jl. TB Simatupang – Cilandak', district: 'Jakarta Selatan' },
  { id: 'ragunan_cibubur', from: 'ragunan', to: 'cibubur', width: 20, name: 'Jl. Raya Bogor – Depok', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'rambutan_cibubur', from: 'rambutan', to: 'cibubur', width: 22, name: 'Tol Jagorawi – Cibubur', district: 'Jakarta Timur', isToll: true, hasDivider: true },
  { id: 'rawa_jtn', from: 'rawamangun', to: 'jatinegara_rd', width: 20, name: 'Jl. Matraman – Jatinegara', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'jtn_cakung', from: 'jatinegara_rd', to: 'cakung_rd', width: 22, name: 'Jl. Bekasi Timur – Cakung', district: 'Jakarta Timur', isBoulevard: true, hasDivider: true },
  { id: 'pulogadung_cakung', from: 'pulogadung', to: 'cakung_rd', width: 21, name: 'Jl. Raya Bekasi – Pulogadung', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'cakung_cawang', from: 'cakung_rd', to: 'cawang', width: 22, name: 'Tol Jakarta–Cikampek (Halim)', district: 'Jakarta Timur', isToll: true, hasDivider: true },
  { id: 'priok_kg', from: 'priok', to: 'kelapa_gading', width: 21, name: 'Jl. Yos Sudarso – Kelapa Gading', district: 'Jakarta Utara', isBoulevard: true },
  { id: 'kg_pulogadung', from: 'kelapa_gading', to: 'pulogadung', width: 20, name: 'Jl. Perintis – Kelapa Gading', district: 'Jakarta Timur', isBoulevard: true },
  { id: 'kg_marunda', from: 'kelapa_gading', to: 'marunda', width: 20, name: 'Jl. Cilincing – Marunda', district: 'Jakarta Utara', isCoastal: true },
  { id: 'priok_marunda', from: 'priok', to: 'marunda', width: 21, name: 'Tol Akses Tj. Priok – Marunda', district: 'Jakarta Utara', isCoastal: true, isToll: true },
  { id: 'marunda_cakung', from: 'marunda', to: 'cakung_rd', width: 21, name: 'Tol JORR E1 Cakung–Cilincing', district: 'Jakarta Timur', isToll: true, hasDivider: true },
];

export const JAKARTA_LANDMARKS: JakartaLandmark[] = [
  {
    id: 'bundaran_hi',
    name: 'Bundaran HI',
    shortName: 'Bundaran HI',
    district: 'Jakarta Pusat',
    x: 0,
    z: 0,
    stopX: -6.2,
    stopZ: 68,
    stopHeading: 0,
    nodeId: 'hi_s',
    color: '#f59e0b',
    isHalte: true,
    kind: 'roundabout',
    description: 'Ikon air mancur, Patung Selamat Datang & menara Sudirman–Thamrin',
  },
  {
    id: 'monas',
    name: 'Monumen Nasional (Monas)',
    shortName: 'Monas',
    district: 'Jakarta Pusat',
    x: -38,
    z: -245,
    stopX: -38,
    stopZ: -165,
    stopHeading: Math.PI / 2,
    nodeId: 'monas_s',
    color: '#fbbf24',
    isHalte: true,
    kind: 'monument',
    description: 'Tugu emas Medan Merdeka & taman pusat kota Jakarta',
  },
  {
    id: 'semanggi',
    name: 'Simpang Susun Semanggi',
    shortName: 'Semanggi',
    district: 'Jakarta Selatan',
    x: -60,
    z: 190,
    stopX: -60,
    stopZ: 120,
    stopHeading: Math.PI,
    nodeId: 'semanggi',
    color: '#38bdf8',
    isHalte: true,
    kind: 'flyover',
    description: 'Jembatan layang lengkung ikonik pertemuan Sudirman & Gatot Subroto',
  },
  {
    id: 'blok_m',
    name: 'Terminal Blok M',
    shortName: 'Blok M',
    district: 'Jakarta Selatan',
    x: -225,
    z: 360,
    stopX: -225,
    stopZ: 326,
    stopHeading: Math.PI,
    nodeId: 'blok_m',
    color: '#a855f7',
    isHalte: true,
    kind: 'terminal',
    description: 'Pusat hub bus & kawasan niaga Jakarta Selatan',
  },
  {
    id: 'kota_tua',
    name: 'Kota Tua Fatahillah',
    shortName: 'Kota Tua',
    district: 'Jakarta Barat',
    x: -195,
    z: -435,
    stopX: -160,
    stopZ: -435,
    stopHeading: Math.PI / 2,
    nodeId: 'kota_tua',
    color: '#fb923c',
    isHalte: true,
    kind: 'heritage',
    description: 'Kawasan bangunan kolonial bersejarah & Alun-Alun Fatahillah',
  },
  {
    id: 'ancol',
    name: 'Pantai Ancol',
    shortName: 'Ancol',
    district: 'Jakarta Utara',
    x: 15,
    z: -535,
    stopX: 15,
    stopZ: -535,
    stopHeading: -Math.PI / 2,
    nodeId: 'ancol',
    color: '#06b6d4',
    isHalte: true,
    kind: 'beach',
    description: 'Pesisir Laut Jawa, Dufan, Sea World, Marina Yacht & Pantai Ancol',
  },
  {
    id: 'pik2',
    name: 'PIK 2 (Aloha & Golf Island)',
    shortName: 'PIK 2',
    district: 'Jakarta Utara',
    x: -505,
    z: -612,
    stopX: -492,
    stopZ: -612,
    stopHeading: Math.PI / 2,
    nodeId: 'pik2',
    color: '#14b8a6',
    isHalte: true,
    kind: 'beach',
    description: 'Pulau reklamasi Pantai Pasir Putih Aloha, Jembatan Kabel & menara waterfront',
  },
  {
    id: 'tanjung_priok',
    name: 'Pelabuhan Tanjung Priok',
    shortName: 'Tj. Priok',
    district: 'Jakarta Utara',
    x: 345,
    z: -520,
    stopX: 345,
    stopZ: -485,
    stopHeading: 0,
    nodeId: 'priok',
    color: '#0ea5e9',
    isHalte: true,
    kind: 'port',
    description: 'Dermaga peti kemas, derek gantry raksasa & terminal laut utara',
  },
  {
    id: 'cawang',
    name: 'Simpang Cawang / Halim',
    shortName: 'Cawang',
    district: 'Jakarta Timur',
    x: 280,
    z: 225,
    stopX: 280,
    stopZ: 185,
    stopHeading: Math.PI,
    nodeId: 'cawang',
    color: '#10b981',
    isHalte: true,
    kind: 'hub',
    description: 'Simpul tol timur Jakarta menuju Halim & Tol Jagorawi',
  },
  {
    id: 'kp_rambutan',
    name: 'Terminal Kp. Rambutan',
    shortName: 'Kp. Rambutan',
    district: 'Jakarta Timur',
    x: 285,
    z: 485,
    stopX: 285,
    stopZ: 448,
    stopHeading: Math.PI,
    nodeId: 'rambutan',
    color: '#22c55e',
    isHalte: true,
    kind: 'terminal',
    description: 'Terminal induk antar-kota Jakarta Timur',
  },
  {
    id: 'gambir',
    name: 'Stasiun Gambir & Istiqlal',
    shortName: 'St. Gambir',
    district: 'Jakarta Pusat',
    x: 52,
    z: -245,
    stopX: 65,
    stopZ: -245,
    stopHeading: 0,
    nodeId: 'monas_se',
    color: '#ef4444',
    isHalte: true,
    kind: 'hub',
    description: 'Stasiun kereta api antar-kota utama di sisi timur Monas',
  },
  {
    id: 'kelapa_gading',
    name: 'Kelapa Gading & Sunter',
    shortName: 'Klp. Gading',
    district: 'Jakarta Utara',
    x: 485,
    z: -325,
    stopX: 485,
    stopZ: -325,
    stopHeading: Math.PI / 2,
    nodeId: 'kelapa_gading',
    color: '#06b6d4',
    isHalte: true,
    kind: 'hub',
    description: 'Kawasan boulevard modern & mal besar Jakarta Utara timur',
  },
  {
    id: 'cakung',
    name: 'Cakung / Perbatasan Bekasi',
    shortName: 'Cakung',
    district: 'Jakarta Timur',
    x: 785,
    z: -75,
    stopX: 785,
    stopZ: -75,
    stopHeading: -Math.PI / 2,
    nodeId: 'cakung_rd',
    color: '#10b981',
    isHalte: true,
    kind: 'terminal',
    description: 'Gerbang timur Jakarta menuju Bekasi & Stasiun KRL Cakung',
  },
  {
    id: 'kalideres',
    name: 'Kalideres / Bandara Soetta',
    shortName: 'Kalideres',
    district: 'Jakarta Barat',
    x: -820,
    z: -105,
    stopX: -820,
    stopZ: -105,
    stopHeading: Math.PI / 2,
    nodeId: 'kalideres_rd',
    color: '#f97316',
    isHalte: true,
    kind: 'terminal',
    description: 'Gerbang barat Daan Mogot & jalur KRL Lin Tangerang',
  },
  {
    id: 'ragunan',
    name: 'Ragunan & Jagakarsa',
    shortName: 'Ragunan',
    district: 'Jakarta Selatan',
    x: 55,
    z: 765,
    stopX: 55,
    stopZ: 765,
    stopHeading: 0,
    nodeId: 'ragunan',
    color: '#22c55e',
    isHalte: true,
    kind: 'hub',
    description: 'Kawasan hijau selatan Jakarta menuju perbatasan Depok',
  },
];

export const SOLID_OBSTACLES: SolidObstacle[] = [
  { x: BUNDARAN_HI.x, z: BUNDARAN_HI.z, radius: BUNDARAN_HI.innerR - 0.8, label: 'Air Mancur Bundaran HI' },
  { x: MONAS_PLAZA.x, z: MONAS_PLAZA.z, radius: 22, label: 'Monumen Nasional' },
];

export const NODE_MAP: Record<string, RoadNode> = Object.fromEntries(
  ROAD_NODES.map((n) => [n.id, n]),
);

const ADJACENCY: Record<string, Array<{ to: string; dist: number; seg: RoadSegment }>> = {};
for (const n of ROAD_NODES) ADJACENCY[n.id] = [];
for (const seg of ROAD_SEGMENTS) {
  const a = NODE_MAP[seg.from];
  const b = NODE_MAP[seg.to];
  if (!a || !b) continue;
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  ADJACENCY[seg.from].push({ to: seg.to, dist, seg });
  ADJACENCY[seg.to].push({ to: seg.from, dist, seg });
}

const HI_RING_PAIRS: Array<[string, string]> = [
  ['hi_n', 'hi_e'],
  ['hi_e', 'hi_s'],
  ['hi_s', 'hi_w'],
  ['hi_w', 'hi_n'],
];
const HI_ARC_DIST = (Math.PI / 2) * 40;
for (const [a, b] of HI_RING_PAIRS) {
  const dummySeg: RoadSegment = {
    id: `ring_${a}_${b}`,
    from: a,
    to: b,
    width: 22,
    name: 'Bundaran HI',
    district: 'Jakarta Pusat',
  };
  ADJACENCY[a].push({ to: b, dist: HI_ARC_DIST, seg: dummySeg });
  ADJACENCY[b].push({ to: a, dist: HI_ARC_DIST, seg: dummySeg });
}

export function getAdjacency() {
  return ADJACENCY;
}

export function queryRoadSurface(x: number, z: number): {
  onRoad: boolean;
  distFromEdge: number;
  segmentName: string;
  district: JakartaDistrict;
} {
  const dHi = Math.hypot(x - BUNDARAN_HI.x, z - BUNDARAN_HI.z);
  if (dHi >= BUNDARAN_HI.innerR - 1 && dHi <= BUNDARAN_HI.outerR + 2) {
    return {
      onRoad: true,
      distFromEdge: 0,
      segmentName: 'Bundaran HI',
      district: 'Jakarta Pusat',
    };
  }

  let bestDist = Infinity;
  let bestEdge = Infinity;
  let bestSeg: RoadSegment | null = null;

  for (const seg of ROAD_SEGMENTS) {
    const a = NODE_MAP[seg.from];
    const b = NODE_MAP[seg.to];
    if (!a || !b) continue;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    const px = a.x + t * vx;
    const pz = a.z + t * vz;
    const d = Math.hypot(x - px, z - pz);
    const halfW = seg.width * 0.5 + 1.5;
    if (d < bestDist) {
      bestDist = d;
      bestSeg = seg;
      bestEdge = d - halfW;
    }
  }

  return {
    onRoad: bestEdge <= 0,
    distFromEdge: Math.max(0, bestEdge),
    segmentName: bestSeg ? bestSeg.name : 'Kawasan Jakarta',
    district: inferDistrict(x, z, bestSeg?.district),
  };
}

export function inferDistrict(x: number, z: number, fallback?: JakartaDistrict): JakartaDistrict {
  if (z < -385) return 'Jakarta Utara';
  if (z > 105 && x < 140) return 'Jakarta Selatan';
  if (x > 165 && z >= -385) return 'Jakarta Timur';
  if (x < -190 && z <= 105) return 'Jakarta Barat';
  if (fallback) return fallback;
  return 'Jakarta Pusat';
}

export function findNearestNode(x: number, z: number): RoadNode {
  let best = ROAD_NODES[0];
  let bestD = Infinity;
  for (const n of ROAD_NODES) {
    const d = Math.hypot(x - n.x, z - n.z);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

export function computeRoutePoints(
  fromX: number,
  fromZ: number,
  targetLandmarkId: string,
): Array<{ x: number; z: number }> {
  const lm = JAKARTA_LANDMARKS.find((l) => l.id === targetLandmarkId);
  if (!lm) return [];

  const startNode = findNearestNode(fromX, fromZ);
  const goalId = lm.nodeId;

  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  const unvisited = new Set<string>();
  for (const n of ROAD_NODES) {
    dist[n.id] = Infinity;
    prev[n.id] = null;
    unvisited.add(n.id);
  }
  dist[startNode.id] = 0;

  while (unvisited.size > 0) {
    let u: string | null = null;
    let minD = Infinity;
    for (const id of unvisited) {
      if (dist[id] < minD) {
        minD = dist[id];
        u = id;
      }
    }
    if (!u || u === goalId || minD === Infinity) break;
    unvisited.delete(u);

    for (const edge of ADJACENCY[u] || []) {
      if (!unvisited.has(edge.to)) continue;
      const alt = minD + edge.dist;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  const nodePath: string[] = [];
  let cur: string | null = goalId;
  while (cur) {
    nodePath.unshift(cur);
    cur = prev[cur];
  }

  const pts: Array<{ x: number; z: number }> = [{ x: fromX, z: fromZ }];
  for (const id of nodePath) {
    const n = NODE_MAP[id];
    if (n) pts.push({ x: n.x, z: n.z });
  }
  pts.push({ x: lm.stopX, z: lm.stopZ });
  return pts;
}

export function getNearestLandmark(x: number, z: number): { landmark: JakartaLandmark; distM: number } {
  let best = JAKARTA_LANDMARKS[0];
  let bestD = Infinity;
  for (const lm of JAKARTA_LANDMARKS) {
    const d = Math.hypot(x - lm.x, z - lm.z);
    if (d < bestD) {
      bestD = d;
      best = lm;
    }
  }
  return { landmark: best, distM: Math.round(bestD) };
}

export const MAP_BOUNDS = {
  minX: -940,
  maxX: 900,
  minZ: -745,
  maxZ: 900,
};

export function getRoadHeightAt(_x: number, _z: number): number {
  return 0;
}

export function isPointNearAnyRoad(x: number, z: number, margin: number): boolean {
  const dHi = Math.hypot(x - BUNDARAN_HI.x, z - BUNDARAN_HI.z);
  if (dHi <= BUNDARAN_HI.outerR + margin) return true;

  if (
    Math.abs(x - MONAS_PLAZA.x) <= MONAS_PLAZA.halfW + margin &&
    Math.abs(z - MONAS_PLAZA.z) <= MONAS_PLAZA.halfD + margin
  ) {
    return true;
  }

  for (const seg of ROAD_SEGMENTS) {
    const a = NODE_MAP[seg.from];
    const b = NODE_MAP[seg.to];
    if (!a || !b) continue;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
    const px = a.x + t * vx;
    const pz = a.z + t * vz;
    const d = Math.hypot(x - px, z - pz);
    if (d <= seg.width * 0.5 + margin) return true;
  }
  return false;
}
