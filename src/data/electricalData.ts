// ============================================================
// 內建工程資料庫：CNS 常用線徑、CU/AL 匯流排、CNS 12112 照度標準
// 所有數值皆為典型值，使用者可於介面中修改
// ============================================================

export type InsulationType = 'PVC' | 'XLPE' | 'FRCV';
export const INSULATION_TYPES: InsulationType[] = ['PVC', 'XLPE', 'FRCV'];

/** 電纜／電線規格（R、X 單位：Ω/km） */
export interface CableSpec {
  id: string;
  label: string;       // 顯示名稱
  sizeMM2: number;     // 標稱截面積 mm²
  rOhmPerKm: number;   // 電阻 Ω/km（20°C 導體直流電阻，CNS 670 最大值）
  xOhmPerKm: number;   // 電抗 Ω/km
  kind: 'cable';
  voltageClass: 'LV' | 'HV'; // LV：600V 級；HV：25kV 級（22.8/11.4kV 系統）
}

/** 匯流排規格（R、X 單位：mΩ/m） */
export interface BuswaySpec {
  id: string;
  label: string;
  ratingA: number;     // 額定電流 A
  rMOhmPerM: number;   // mΩ/m
  xMOhmPerM: number;   // mΩ/m
  kind: 'cu-busway' | 'al-busway';
}

export type ConductorSpec = CableSpec | BuswaySpec;

// CNS 670（600V PVC 電線）/ CNS 1364（XLPE）常用標稱截面積
// 導體電阻為 20°C 最大值（Ω/km），電抗為低壓電纜典型值
const CABLE_TABLE: Array<[number, number, number]> = [
  // [mm², R Ω/km, X Ω/km]
  [2.0, 9.24, 0.100],
  [3.5, 5.20, 0.098],
  [5.5, 3.33, 0.094],
  [8, 2.31, 0.092],
  [14, 1.30, 0.089],
  [22, 0.824, 0.087],
  [30, 0.634, 0.086],
  [38, 0.497, 0.085],
  [50, 0.378, 0.084],
  [60, 0.300, 0.083],
  [80, 0.234, 0.082],
  [100, 0.180, 0.081],
  [125, 0.147, 0.080],
  [150, 0.122, 0.080],
  [200, 0.0918, 0.079],
  [250, 0.0730, 0.079],
  [325, 0.0568, 0.078],
  [400, 0.0469, 0.078],
  [500, 0.0366, 0.077],
];

export const CABLES: CableSpec[] = CABLE_TABLE.map(([mm2, r, x]) => ({
  id: `cable-${mm2}`,
  label: `${mm2} mm²`,
  sizeMM2: mm2,
  rOhmPerKm: r,
  xOhmPerKm: x,
  kind: 'cable' as const,
  voltageClass: 'LV' as const,
}));

// 高壓電纜（25kV 級，用於 22.8/11.4kV 系統）
// R 同截面積低壓線（導體直流電阻與絕緣無關）；X 因絕緣厚度與相間距離較大，取 0.12 Ω/km
const HV_SIZES = [38, 60, 100, 150, 200, 250, 325, 400, 500];
export const HV_CABLES: CableSpec[] = HV_SIZES.map((mm2) => {
  const lv = CABLE_TABLE.find(([s]) => s === mm2)!;
  return {
    id: `hv-${mm2}`,
    label: `${mm2} mm² 25kV`,
    sizeMM2: mm2,
    rOhmPerKm: lv[1],
    xOhmPerKm: 0.12,
    kind: 'cable' as const,
    voltageClass: 'HV' as const,
  };
});

// 銅匯流排（CU Busway）
// 取各額定下「阻抗最小」的公開型錄值（R20／X50），不指定廠牌。
// 來源：Schneider I-Line II、大同 TBE、台達 Delta BL（逐級比較 Z 後取最小）
// 原表單位 μΩ/m，換算為 mΩ/m（÷1000）
const CU_BUSWAY_TABLE: Array<[number, number, number]> = [
  [600, 0.1063, 0.1123],
  [800, 0.0600, 0.0330],
  [1000, 0.0560, 0.0310],
  [1250, 0.0380, 0.0270],
  [1600, 0.0280, 0.0150],
  [2000, 0.0230, 0.0160],
  [2500, 0.0160, 0.0120],
  [3200, 0.0130, 0.0080],
  [4000, 0.0090, 0.0070],
  [5000, 0.0080, 0.0060],
  [6400, 0.0061, 0.0063],
];

export const CU_BUSWAYS: BuswaySpec[] = CU_BUSWAY_TABLE.map(([a, r, x]) => ({
  id: `cu-${a}`,
  label: `CU Busway ${a} A`,
  ratingA: a,
  rMOhmPerM: r,
  xMOhmPerM: x,
  kind: 'cu-busway' as const,
}));

// 鋁匯流排（AL Busway）
// 取各額定下「阻抗最小」的公開型錄值（R20／X50），不指定廠牌。
// 來源：大同 TBE、台達 Delta BL、Siemens Sentron（逐級比較 Z 後取最小）
const AL_BUSWAY_TABLE: Array<[number, number, number]> = [
  [400, 0.1102, 0.1280],
  [600, 0.0848, 0.0765],
  [800, 0.0551, 0.0569],
  [1000, 0.0470, 0.0498],
  [1250, 0.0393, 0.0386],
  [1600, 0.0248, 0.0223],
  [2000, 0.0218, 0.0174],
  [2500, 0.0157, 0.0129],
  [3200, 0.0155, 0.0108],
  [4000, 0.0112, 0.0083],
  [5000, 0.0093, 0.0058],
];

export const AL_BUSWAYS: BuswaySpec[] = AL_BUSWAY_TABLE.map(([a, r, x]) => ({
  id: `al-${a}`,
  label: `AL Busway ${a} A`,
  ratingA: a,
  rMOhmPerM: r,
  xMOhmPerM: x,
  kind: 'al-busway' as const,
}));

export const ALL_CONDUCTORS: ConductorSpec[] = [...CABLES, ...HV_CABLES, ...CU_BUSWAYS, ...AL_BUSWAYS];

export function conductorById(id: string): ConductorSpec | undefined {
  return ALL_CONDUCTORS.find((c) => c.id === id);
}

// ============================================================
// 導體電阻溫度修正（台灣慣例）
//   電壓降：以 50°C 計算
//   短路電流：以最高容許溫度計算（PVC 70°C、XLPE/FRCV 90°C）
//   R_T = R_20 × [1 + α(T − 20)]，銅 α = 0.00393 /°C
// ============================================================

/** 銅導體電阻溫度係數（1/°C，20°C 基準） */
export const ALPHA_CU = 0.00393;

/** 電壓降計算用之導體溫度（台灣慣例） */
export const VD_TEMP_C = 50;

/** 短路計算用之最高容許溫度 */
export const MAX_TEMP_C = {
  PVC: 70,
  XLPE: 90,
  FRCV: 90,
} as const;

/** 相對 20°C 之電阻倍率 */
export function tempFactor(tempC: number, refC = 20): number {
  return 1 + ALPHA_CU * (tempC - refC);
}

/** 匯流排短路計算用之最高容許溫度（Class B 130°C） */
export const BUSWAY_MAX_TEMP_C = 130;

/**
 * 將導體阻抗統一換算為 Ω/m。
 * 電纜與匯流排皆依 tempC 做電阻溫度修正：
 *   壓降 50°C、短路最高容許溫度。
 */
export function conductorOhmPerM(c: ConductorSpec, tempC = 20): { r: number; x: number } {
  const f = tempFactor(tempC);
  if (c.kind === 'cable') {
    return { r: (c.rOhmPerKm / 1000) * f, x: c.xOhmPerKm / 1000 };
  }
  return { r: (c.rMOhmPerM / 1000) * f, x: c.xMOhmPerM / 1000 };
}

// ============================================================
// CNS 12112 照度標準（各場所基準照度，lux）
// ============================================================
export interface IlluminanceStandard {
  space: string;
  lux: number;
  /** 整戶平均模式：隔間未定型，以全戶總面積計；帶入建議 CU */
  wholeUnit?: { cu: number };
}

/** 整戶平均類別之場所名稱 */
export const WHOLE_UNIT_SPACE = '集合住宅—整戶（全戶平均）';

export const ILLUMINANCE_STANDARDS: IlluminanceStandard[] = [
  // 集合住宅
  { space: WHOLE_UNIT_SPACE, lux: 200, wholeUnit: { cu: 0.7 } },
  { space: '住宅—客廳', lux: 300 },
  { space: '住宅—臥室', lux: 200 },
  { space: '住宅—書房／閱讀', lux: 500 },
  { space: '住宅—餐廳', lux: 300 },
  { space: '住宅—廚房', lux: 300 },
  { space: '住宅—浴廁', lux: 150 },
  { space: '集合住宅—梯廳／電梯廳', lux: 150 },
  { space: '集合住宅—室內走道', lux: 100 },
  { space: '集合住宅—停車場', lux: 100 },
  { space: '集合住宅—門廳／管理室', lux: 300 },
  // 辦公與公共
  { space: '辦公室（一般）', lux: 500 },
  { space: '辦公室（精密作業）', lux: 750 },
  { space: '製圖室／設計室', lux: 750 },
  { space: '會議室／簡報室', lux: 500 },
  { space: '接待大廳／門廳', lux: 300 },
  { space: '教室／講堂', lux: 500 },
  { space: '圖書室（閱覽）', lux: 500 },
  { space: '圖書室（書架）', lux: 300 },
  { space: '餐廳／廚房', lux: 300 },
  { space: '病房（一般）', lux: 300 },
  { space: '護理站', lux: 500 },
  { space: '手術室', lux: 1000 },
  { space: '走廊／通道（室內）', lux: 100 },
  { space: '樓梯', lux: 150 },
  { space: '電梯廳', lux: 150 },
  { space: '配電室／機房', lux: 200 },
  { space: '發電機室／泵浦室', lux: 150 },
  { space: '廁所／盥洗室', lux: 150 },
  { space: '停車場（室內）', lux: 100 },
  { space: '倉庫（一般）', lux: 100 },
  { space: '工廠（粗作業）', lux: 200 },
  { space: '工廠（普通作業）', lux: 300 },
  { space: '工廠（精密作業）', lux: 750 },
  { space: '商店（一般賣場）', lux: 500 },
];

// ============================================================
// 照明率（利用係數 CU）表
// - 表格式依 JIS C 8030：2014 照明率表樣式（表8）：
//   室指數 K 採 11 檔（0.60～10.00），反射率以
//   天花板／壁／作業面（床面）百分率組合呈現
// - 數值為直照式 LED 燈具典型值；作業面（床面）反射率
//   固定 30%（其對照明率影響約 2~4%）
// - 計算之 K 值歸入最接近之一檔查表；可手動覆寫 CU
// - 送審前請以選用燈具型錄之照明率表覆核
// ============================================================

/** JIS C 8030 室指數 K 之 11 檔 */
export const JIS_K_LEVELS = [0.6, 0.8, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 10.0] as const;

export type CeilingReflectance = 80 | 70 | 50;
export type WallReflectance = 50 | 30 | 10;

/**
 * CU 表：[天花板反射率][壁反射率] → 11 檔 K 對應之照明率（×0.01 以小數記）
 * 作業面反射率固定 30%，直照式燈具典型值
 */
const CU_TABLE_JIS: Record<CeilingReflectance, Record<WallReflectance, number[]>> = {
  80: {
    50: [0.53, 0.60, 0.65, 0.70, 0.73, 0.78, 0.81, 0.84, 0.87, 0.89, 0.93],
    30: [0.47, 0.55, 0.60, 0.65, 0.69, 0.74, 0.78, 0.81, 0.85, 0.87, 0.92],
    10: [0.43, 0.51, 0.56, 0.61, 0.65, 0.71, 0.75, 0.79, 0.83, 0.86, 0.91],
  },
  70: {
    50: [0.50, 0.57, 0.62, 0.67, 0.71, 0.76, 0.79, 0.82, 0.85, 0.87, 0.92],
    30: [0.45, 0.52, 0.58, 0.63, 0.67, 0.73, 0.77, 0.80, 0.84, 0.86, 0.91],
    10: [0.42, 0.49, 0.55, 0.60, 0.64, 0.70, 0.74, 0.78, 0.82, 0.85, 0.90],
  },
  50: {
    50: [0.45, 0.51, 0.56, 0.61, 0.65, 0.71, 0.75, 0.78, 0.82, 0.84, 0.90],
    30: [0.41, 0.48, 0.53, 0.58, 0.62, 0.69, 0.73, 0.77, 0.81, 0.83, 0.89],
    10: [0.38, 0.45, 0.51, 0.56, 0.60, 0.67, 0.71, 0.75, 0.80, 0.82, 0.88],
  },
};

/** 將計算之室指數歸入最接近的 JIS 檔位 */
export function nearestKLevel(k: number): { level: number; index: number } {
  let best = 0;
  let bestDist = Infinity;
  JIS_K_LEVELS.forEach((lv, i) => {
    const d = Math.abs(Math.log(Math.max(0.01, k) / lv)); // 對數距離較符合 K 的尺度
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return { level: JIS_K_LEVELS[best], index: best };
}

/** 依 K 值（先歸檔）與反射率組合查照明率 */
export function cuFromRoomIndex(
  k: number,
  ceiling: CeilingReflectance = 70,
  wall: WallReflectance = 50
): { cu: number; kLevel: number; kCalc: number } {
  const { level, index } = nearestKLevel(k);
  const cu = CU_TABLE_JIS[ceiling]?.[wall]?.[index] ?? CU_TABLE_JIS[70][50][index];
  return { cu, kLevel: level, kCalc: k };
}

// ============================================================
// 接地種類（屋內線路裝置規則）
// ============================================================
export interface GroundingClass {
  id: string;
  label: string;
  maxOhm: number;
}

export const GROUNDING_CLASSES: GroundingClass[] = [
  { id: 'special', label: '特種接地（高壓/特高壓設備）', maxOhm: 10 },
  { id: 'first', label: '第一種接地（低壓 150V 以下電源接地）', maxOhm: 25 },
  { id: 'second', label: '第二種接地（低壓 150～300V 電源接地）', maxOhm: 50 },
  { id: 'third', label: '第三種接地（低壓用電設備外殼接地）', maxOhm: 100 },
];

// ============================================================
// 多支接地棒並聯利用係數 η（IEEE Std 142 典型值，棒成一直線排列）
// 依間距比 s/L（棒距／棒長）查表
// ============================================================
const ETA_TABLE: Array<[number, { 1: number; 2: number; 4: number }]> = [
  // [棒數 n, { s/L=1, s/L=2, s/L=4 }]
  [2, { 1: 0.87, 2: 0.92, 4: 0.96 }],
  [3, { 1: 0.80, 2: 0.88, 4: 0.94 }],
  [4, { 1: 0.74, 2: 0.85, 4: 0.92 }],
  [6, { 1: 0.66, 2: 0.80, 4: 0.89 }],
  [8, { 1: 0.60, 2: 0.76, 4: 0.86 }],
  [10, { 1: 0.56, 2: 0.73, 4: 0.84 }],
];

export function etaForRods(n: number, sOverL: 1 | 2 | 4): number {
  const ns = ETA_TABLE.map(([k]) => k);
  if (n <= ns[0]) return ETA_TABLE[0][1][sOverL];
  const maxN = ns[ns.length - 1];
  if (n >= maxN) return ETA_TABLE[ETA_TABLE.length - 1][1][sOverL];
  for (let i = 0; i < ns.length - 1; i++) {
    if (n >= ns[i] && n <= ns[i + 1]) {
      const e0 = ETA_TABLE[i][1][sOverL];
      const e1 = ETA_TABLE[i + 1][1][sOverL];
      return e0 + ((e1 - e0) * (n - ns[i])) / (ns[i + 1] - ns[i]);
    }
  }
  return ETA_TABLE[ETA_TABLE.length - 1][1][sOverL];
}

/** 台電常用系統電壓（kV） */
export const SYSTEM_VOLTAGES = [
  { kv: 22.8, label: '22.8 kV（特高壓）' },
  { kv: 11.4, label: '11.4 kV（高壓）' },
];

/** 低壓常用標稱電壓（V，線電壓） */
export const LV_VOLTAGES = [
  { v: 380, label: '3φ3W 380 V' },
  { v: 220, label: '3φ3W 220 V' },
  { v: 208, label: '3φ4W 208/120 V' },
  { v: 190, label: '3φ3W 190 V' },
];
