// ============================================================
// 保護電驛曲線與台電熔絲資料
// 資料來源：東技通用保護協調(綜合版) - TR.xlsx
//   · 曲線常數      → 工作表「曲線參數」C3:F31
//   · 台電熔絲/契約 → 工作表「SIBA熔絲」B45:K50
//   · 熔絲 TCC      → 工作表「SIBA熔絲」B53:H90
// ============================================================

export type SupplyMethod = 'overhead' | 'underground';
export type TpcVoltage = 11.4 | 22.8;

export type FuseId =
  | '15T' | '25T' | '40T' | '65T' | 'DS'
  | 'NX40A' | 'PF65E' | 'PF125E' | 'LBS600A';

/** 台電通則：架空配電為 11.4 kV、地下配電為 22.8 kV */
export const VOLTAGE_FOR_METHOD: Record<SupplyMethod, TpcVoltage> = {
  overhead: 11.4,
  underground: 22.8,
};

export interface FuseRule {
  method: SupplyMethod;
  voltage: TpcVoltage;
  minKW: number;
  maxKW: number | null; // null = 無上限
  fuse: FuseId;
}

/**
 * 契約容量 → 台電熔絲。
 * 架空：11.4 kV 熔絲鏈；地下：11.4／22.8 kV 電力熔絲。
 */
export const FUSE_RULES: FuseRule[] = [
  // 架空線路（11.4 kV）
  { method: 'overhead', voltage: 11.4, minKW: 100, maxKW: 150, fuse: '15T' },
  { method: 'overhead', voltage: 11.4, minKW: 151, maxKW: 250, fuse: '25T' },
  { method: 'overhead', voltage: 11.4, minKW: 251, maxKW: 600, fuse: '40T' },
  { method: 'overhead', voltage: 11.4, minKW: 601, maxKW: 1000, fuse: '65T' },
  { method: 'overhead', voltage: 11.4, minKW: 1001, maxKW: null, fuse: 'DS' },

  // 地下配電（11.4 kV）
  { method: 'underground', voltage: 11.4, minKW: 100, maxKW: 600, fuse: 'NX40A' },
  { method: 'underground', voltage: 11.4, minKW: 601, maxKW: 1000, fuse: 'PF65E' },
  { method: 'underground', voltage: 11.4, minKW: 1001, maxKW: 2000, fuse: 'PF125E' },
  { method: 'underground', voltage: 11.4, minKW: 2001, maxKW: null, fuse: 'LBS600A' },

  // 地下配電（22.8 kV）
  { method: 'underground', voltage: 22.8, minKW: 100, maxKW: 1200, fuse: 'NX40A' },
  { method: 'underground', voltage: 22.8, minKW: 1201, maxKW: 2000, fuse: 'PF65E' },
  { method: 'underground', voltage: 22.8, minKW: 2001, maxKW: 4000, fuse: 'PF125E' },
  { method: 'underground', voltage: 22.8, minKW: 4001, maxKW: null, fuse: 'LBS600A' },
];

/** 契約容量 → 熔絲規則；低於 100 kW 或查無資料回傳 null */
export function fuseRuleFor(
  contractKW: number,
  method: SupplyMethod,
  voltage: TpcVoltage = VOLTAGE_FOR_METHOD[method]
): FuseRule | null {
  return (
    FUSE_RULES.find(
      (r) =>
        r.method === method &&
        r.voltage === voltage &&
        contractKW >= r.minKW &&
        (r.maxKW === null || contractKW <= r.maxKW)
    ) ?? null
  );
}

/** 反向查詢：該熔絲級距的最低契約容量 */
export function minContractForFuse(
  fuse: FuseId,
  method: SupplyMethod,
  voltage: TpcVoltage = VOLTAGE_FOR_METHOD[method]
): number | null {
  const r = FUSE_RULES.find((x) => x.method === method && x.voltage === voltage && x.fuse === fuse);
  return r ? r.minKW : null;
}

export interface CurvePoint {
  i: number; // 電流 A
  t: number; // 時間 s
}

/** 熔絲 TCC（電流 A, 時間 s） */
export const FUSE_CURVES: Record<FuseId, CurvePoint[]> = {
  '15T': [{ i: 40, t: 30 }, { i: 50, t: 10 }, { i: 200, t: 0.4 }, { i: 400, t: 0.1 }, { i: 1000, t: 0.01 }],
  '25T': [{ i: 60, t: 50 }, { i: 100, t: 5 }, { i: 200, t: 0.95 }, { i: 500, t: 0.15 }, { i: 1000, t: 0.04 }, { i: 2000, t: 0.01 }],
  '40T': [{ i: 100, t: 60 }, { i: 150, t: 8 }, { i: 500, t: 0.5 }, { i: 900, t: 0.15 }, { i: 1500, t: 0.05 }, { i: 2000, t: 0.03 }],
  '65T': [{ i: 150, t: 50 }, { i: 200, t: 10 }, { i: 500, t: 1 }, { i: 800, t: 0.4 }, { i: 2000, t: 0.07 }, { i: 4000, t: 0.02 }],
  'DS': [{ i: 700, t: 10 }, { i: 800, t: 7 }, { i: 1000, t: 3 }, { i: 1600, t: 1 }, { i: 3000, t: 0.35 }],
  'LBS600A': [{ i: 700, t: 10 }, { i: 800, t: 7 }, { i: 1000, t: 3 }, { i: 1600, t: 1 }, { i: 3000, t: 0.35 }],
  'NX40A': [{ i: 150, t: 60 }, { i: 250, t: 4 }, { i: 300, t: 1.5 }, { i: 450, t: 0.2 }, { i: 600, t: 0.06 }, { i: 1000, t: 0.01 }],
  'PF65E': [{ i: 150, t: 100 }, { i: 160, t: 10 }, { i: 330, t: 1 }, { i: 450, t: 0.5 }, { i: 1000, t: 0.1 }, { i: 2300, t: 0.02 }, { i: 3200, t: 0.01 }],
  'PF125E': [{ i: 280, t: 100 }, { i: 320, t: 10 }, { i: 650, t: 1 }, { i: 900, t: 0.5 }, { i: 2000, t: 0.1 }, { i: 4500, t: 0.02 }, { i: 6250, t: 0.01 }],
};

/** 熔絲動作時間（log-log 內插；超出範圍取端點） */
export function fuseTripTime(fuse: FuseId, currentA: number): number | null {
  if (!(currentA > 0)) return null;
  const pts = FUSE_CURVES[fuse];
  if (!pts || pts.length === 0) return null;
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (currentA <= first.i) return first.t;
  if (currentA >= last.i) return last.t;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (currentA >= a.i && currentA <= b.i) {
      const x = (Math.log(currentA) - Math.log(a.i)) / (Math.log(b.i) - Math.log(a.i));
      return Math.exp(Math.log(a.t) + x * (Math.log(b.t) - Math.log(a.t)));
    }
  }
  return null;
}

// ============================================================
// 保護電驛曲線
// t = ( k / ((I/Is)^α − ζ) ) × ( Lever / β )
//   ζ = 0（DT / Definite），否則 1
// ============================================================

export interface RelayCurve {
  brand: string;
  curve: string;
  k: number;
  alfa: number;
  beta: number;
}

export const RELAY_CURVES: RelayCurve[] = [
  // TOYO
  { brand: 'TOYO', curve: 'DT', k: 1, alfa: 0, beta: 1 },
  { brand: 'TOYO', curve: 'EI', k: 80, alfa: 2, beta: 10 },
  { brand: 'TOYO', curve: 'NI', k: 0.14, alfa: 0.02, beta: 10 },
  { brand: 'TOYO', curve: 'VI', k: 13.5, alfa: 1, beta: 10 },
  { brand: 'TOYO', curve: 'LI', k: 120, alfa: 1, beta: 10 },

  // Schneider SEPAM
  { brand: 'SEPAM', curve: 'Definite', k: 1, alfa: 0, beta: 1 },
  { brand: 'SEPAM', curve: 'EIT', k: 80, alfa: 2, beta: 0.808 },
  { brand: 'SEPAM', curve: 'LTI', k: 120, alfa: 1, beta: 13.33 },
  { brand: 'SEPAM', curve: 'SIT', k: 0.14, alfa: 0.02, beta: 2.97 },
  { brand: 'SEPAM', curve: 'UIT', k: 315.2, alfa: 2.5, beta: 1 },
  { brand: 'SEPAM', curve: 'VIT', k: 13.5, alfa: 1, beta: 1.5 },
  { brand: 'SEPAM', curve: 'IEC EIT /C', k: 80, alfa: 2, beta: 0.808 },
  { brand: 'SEPAM', curve: 'IEC LTI /B', k: 120, alfa: 1, beta: 13.33 },
  { brand: 'SEPAM', curve: 'IEC SIT /A', k: 0.14, alfa: 0.02, beta: 2.97 },
  { brand: 'SEPAM', curve: 'IEC VIT /B', k: 13.5, alfa: 1, beta: 1.5 },

  // MiCOM
  { brand: 'MiCOM', curve: 'DT', k: 1, alfa: 0, beta: 1 },
  { brand: 'MiCOM', curve: 'IEC SI', k: 0.14, alfa: 0.02, beta: 1 },
  { brand: 'MiCOM', curve: 'IEC VI', k: 13.5, alfa: 1, beta: 1 },
  { brand: 'MiCOM', curve: 'IEC EI', k: 80, alfa: 2, beta: 1 },
  { brand: 'MiCOM', curve: 'IEC LTI', k: 120, alfa: 1, beta: 1 },

  // VAMP
  { brand: 'VAMP', curve: 'DT', k: 1, alfa: 0, beta: 1 },
  { brand: 'VAMP', curve: 'EI', k: 80, alfa: 2, beta: 1 },
  { brand: 'VAMP', curve: 'NI', k: 0.14, alfa: 0.02, beta: 1 },
  { brand: 'VAMP', curve: 'VI', k: 13.5, alfa: 1, beta: 1 },
  { brand: 'VAMP', curve: 'LI', k: 120, alfa: 1, beta: 1 },

  // ABB
  { brand: 'ABB', curve: 'DT', k: 1, alfa: 0, beta: 1 },
  { brand: 'ABB', curve: 'EI', k: 80, alfa: 2, beta: 1 },
  { brand: 'ABB', curve: 'NI', k: 0.14, alfa: 0.02, beta: 1 },
  { brand: 'ABB', curve: 'VI', k: 13.5, alfa: 1, beta: 1 },
];

export function relayCurve(brand: string, curve: string): RelayCurve | undefined {
  return RELAY_CURVES.find((c) => c.brand === brand && c.curve === curve);
}

/** 電驛動作時間（秒）；I/Is ≤ 1 時回傳 Infinity */
export function relayTripTime(c: RelayCurve, multiple: number, lever: number): number {
  const zeta = /^(DT|Definite)$/i.test(c.curve) ? 0 : 1;
  if (multiple <= 0) return Infinity;
  if (zeta === 1 && multiple <= 1) return Infinity;
  const denom = Math.pow(multiple, c.alfa) - zeta;
  if (denom <= 0) return Infinity;
  return (c.k / denom) * (lever / c.beta);
}
