// ============================================================
// 接地電阻計算
// - 單支接地棒：Dwight 公式（IEEE Std 142）
//     R₁ = ρ/(2πL)·[ln(8L/d)−1]  （等同 ln(4L/a)，a 為半徑）
// - 多支並聯：Sunde 互阻矩陣法（IEEE Std 80 路線）
//     逐對計算互阻 Rm，組 n×n 矩陣求逆，R_eq = 1/ΣΣ(R⁻¹)
//     參考：E.D. Sunde, "Earth Conduction Effects in
//           Transmission Systems", 1968
// - 接地網：Sverak 公式（IEEE Std 80）
// ============================================================

export type GroundMethod = 'rod' | 'rods' | 'grid';
export type RodUnit = 'imperial' | 'metric';

export const FT_TO_M = 0.3048;
export const IN_TO_MM = 25.4;

export interface GroundNet {
  id: string;
  name: string;               // 接地網名稱（使用者命名）
  method: GroundMethod;
  rho: number;                // 土壤電阻率 Ω·m
  // 接地棒（英制或公制輸入，一律換算公制後計算）
  unit: RodUnit;              // 輸入單位制
  rodLenFt: number;           // 棒長（ft），預設 10
  rodDiaIn: number;           // 棒徑（in），預設 3/4
  rodLenMIn: number;          // 棒長（m，公制輸入），預設 3.048
  rodDiaMMIn: number;         // 棒徑（mm，公制輸入），預設 19.05
  rodCount: number;           // n
  spacingM: number;           // 棒間距 s（m）
  // 排列方式（多支並聯時）：auto=接近正方形矩形網格；grid=自訂行列；line=一字排列
  rodLayout: 'auto' | 'grid' | 'line';
  gridRows: number;           // grid 模式：行數（縱向）
  gridCols: number;           // grid 模式：列數（橫向）
  // 接地網
  gridAreaM2: number;
  gridTotalConductorM: number;
  gridDepthM: number;
  // 判定
  targetOhm: number;          // 目標接地電阻（使用者自填）
}

export interface GroundNetResult {
  net: GroundNet;
  rodLenM: number;            // 換算後棒長
  rodDiaMM: number;           // 換算後棒徑
  rSingle: number | null;     // 單支接地棒電阻
  rIdeal: number | null;      // 理想並聯 R₁/n
  rEq: number;                // 等效接地電阻
  parallelX: number | null;   // 並聯係數 X = R_eq·n/R₁
  utilization: number | null; // 利用率 1/X
  ieee142X: number | null;    // IEEE 142 經驗值對照（間距≈L）
  targetOhm: number;
  pass: boolean | null;       // null = 未設定目標值（填 0）
  suggestedRodCount: number | null;
}

/** 單支接地棒（Dwight）：R = ρ/(2πL)·[ln(8L/d) − 1] */
export function singleRodResistance(rho: number, lenM: number, diaM: number): number {
  return (rho / (2 * Math.PI * lenM)) * (Math.log((8 * lenM) / diaM) - 1);
}

/** 兩根平行垂直接地棒互阻（Sunde 公式），d 為棒間距離 */
export function mutualResistance(rho: number, L: number, d: number): number {
  if (d < 1e-6) return singleRodResistance(rho, L, 0.01905);
  const term1 = Math.log((2 * L + Math.sqrt(4 * L * L + d * d)) / d);
  const term2 = d / (2 * L);
  const term3 = Math.sqrt(1 + (d / (2 * L)) ** 2);
  return (rho / (4 * Math.PI * L)) * (term1 + term2 - term3);
}

/** Gauss-Jordan 求逆（n×n，接地棒數規模下效能無虞） */
function invertMatrix(m: number[][]): number[][] {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[piv][col])) piv = r;
    }
    [a[col], a[piv]] = [a[piv], a[col]];
    const d = a[col][col];
    for (let j = 0; j < 2 * n; j++) a[col][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = a[r][col];
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[col][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/** 各棒二維位置。棒數 n 不足填滿時，最後一排留空；grid 模式 n 超過行列容量時接續往後增列 */
function rodPositions(
  n: number,
  spacing: number,
  layout: 'auto' | 'grid' | 'line' = 'auto',
  gridRows = 0,
  gridCols = 0
): Array<[number, number]> {
  if (n === 1) return [[0, 0]];
  if (layout === 'line') {
    return Array.from({ length: n }, (_, i) => [i * spacing, 0]);
  }
  let cols: number;
  if (layout === 'grid' && gridCols > 0) {
    cols = Math.round(gridCols);
    // n 超過行列容量時自動擴列（接續排新列）
    const cap = Math.max(1, Math.round(gridRows)) * cols;
    if (n > cap) cols = Math.ceil(n / Math.max(1, Math.round(gridRows)));
  } else {
    cols = Math.ceil(Math.sqrt(n)); // auto：接近正方形
  }
  return Array.from({ length: n }, (_, i) => [
    (i % cols) * spacing,
    Math.floor(i / cols) * spacing,
  ]);
}

/** Sunde 互阻矩陣法求並聯等效電阻（矩形網格並聯，間距 spacing） */
export function parallelRodsResistance(
  rho: number, L: number, diaM: number, n: number, spacing: number,
  layout: 'auto' | 'grid' | 'line' = 'auto', gridRows = 0, gridCols = 0
): number {
  if (n <= 1) return singleRodResistance(rho, L, diaM);
  const pos = rodPositions(n, spacing, layout, gridRows, gridCols);
  const rSelf = singleRodResistance(rho, L, diaM);
  const matrix: number[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    for (let j = 0; j < n; j++) {
      if (i === j) {
        row.push(rSelf);
      } else {
        const dist = Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]);
        row.push(mutualResistance(rho, L, dist));
      }
    }
    matrix.push(row);
  }
  const inv = invertMatrix(matrix);
  let sum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sum += inv[i][j];
  return 1 / sum;
}

/** IEEE 142 並聯係數經驗值（間距≈棒長），供計算值對照 */
export const IEEE142_PARALLEL_X: Record<number, number> = {
  2: 1.16, 3: 1.29, 4: 1.36, 8: 1.68, 12: 1.8, 16: 1.92, 20: 2.0, 24: 2.16,
};

export function newGroundNet(id: string, name: string): GroundNet {
  return {
    id,
    name,
    method: 'rods',
    rho: 100,
    unit: 'imperial',
    rodLenFt: 10,
    rodDiaIn: 0.75,
    rodLenMIn: 10 * FT_TO_M,
    rodDiaMMIn: 0.75 * IN_TO_MM,
    rodCount: 4,
    spacingM: 6,
    rodLayout: 'auto',
    gridRows: 2,
    gridCols: 2,
    gridAreaM2: 400,
    gridTotalConductorM: 300,
    gridDepthM: 0.6,
    targetOhm: 10,
  };
}

export function calcGroundNet(net: GroundNet): GroundNetResult {
  const target = net.targetOhm;
  const hasTarget = target > 0;

  const rodLenM = net.unit === 'metric' ? net.rodLenMIn : net.rodLenFt * FT_TO_M;
  const rodDiaMM = net.unit === 'metric' ? net.rodDiaMMIn : net.rodDiaIn * IN_TO_MM;
  const rodDiaM = rodDiaMM / 1000;

  let rSingle: number | null = null;
  let rIdeal: number | null = null;
  let parallelX: number | null = null;
  let utilization: number | null = null;
  let ieee142X: number | null = null;
  let suggested: number | null = null;
  let rEq = 0;

  if (net.method === 'rod' || net.method === 'rods') {
    const n = net.method === 'rod' ? 1 : Math.max(1, Math.round(net.rodCount));
    rSingle = singleRodResistance(net.rho, rodLenM, rodDiaM);
    rEq = parallelRodsResistance(net.rho, rodLenM, rodDiaM, n, net.spacingM, net.rodLayout, net.gridRows, net.gridCols);
    if (net.method === 'rods' && n > 1) {
      rIdeal = rSingle / n;
      parallelX = (rEq * n) / rSingle;
      utilization = 1 / parallelX;
      ieee142X = IEEE142_PARALLEL_X[n] ?? null;
    }
    if (hasTarget && rEq > target && net.method === 'rods') {
      for (let nTry = n + 1; nTry <= 60; nTry++) {
        const r = parallelRodsResistance(net.rho, rodLenM, rodDiaM, nTry, net.spacingM, net.rodLayout, net.gridRows, net.gridCols);
        if (r <= target) {
          suggested = nTry;
          break;
        }
      }
    }
  } else {
    // 接地網：Sverak 公式（IEEE Std 80）
    const A = net.gridAreaM2;
    const Lt = net.gridTotalConductorM;
    const h = net.gridDepthM;
    rEq = net.rho * (1 / Lt + (1 / Math.sqrt(20 * A)) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
  }

  return {
    net,
    rodLenM,
    rodDiaMM,
    rSingle,
    rIdeal,
    rEq,
    parallelX,
    utilization,
    ieee142X,
    targetOhm: target,
    pass: hasTarget ? rEq <= target : null,
    suggestedRodCount: suggested,
  };
}
