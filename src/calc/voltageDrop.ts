// ============================================================
// 電壓降計算（IEC 60364-5-52 / 屋內線路裝置規則）
//
// 導線電阻：台灣慣例採 50°C（R50 = R20 × 1.118）
//
// 依配線方式決定係數 k 與基準電壓：
//   3φ3W：ΔV = √3·I·(R·cosθ+X·sinθ)·L ，基準＝線電壓
//   3φ4W：ΔV = I·(R·cosθ+X·sinθ)·L   ，基準＝相電壓
//   1φ3W：ΔV = 2·I·(R·cosθ+X·sinθ)·L ，基準＝外線間電壓（平衡時兩外線各掉 IZ，線間掉 2IZ）
//   1φ2W：ΔV = 2·I·(R·cosθ+X·sinθ)·L ，基準＝迴路電壓（火線去線＋中性線回流，兩段皆計）
//
// 判定：幹線各盤體累計 ≤ 3%；支線（末端迴路）≤ 3%；總壓降 ≤ 5%（用戶用電設備裝置規則 第 7 條）
// ============================================================

import { conductorById, conductorOhmPerM, VD_TEMP_C } from '../data/electricalData';

export type CircuitType = '3ph3w' | '3ph4w' | '1ph3w' | '1ph2w';

export const CIRCUIT_INFO: Record<CircuitType, { label: string; k: number; formula: string; voltageHint: string }> = {
  '3ph3w': {
    label: '三相三線 3φ3W',
    k: Math.sqrt(3),
    formula: 'ΔV = √3·I·(R·cosθ+X·sinθ)·L',
    voltageHint: '線電壓，如 380 V',
  },
  '3ph4w': {
    label: '三相四線 3φ4W',
    k: 1,
    formula: 'ΔV = I·(R·cosθ+X·sinθ)·L',
    voltageHint: '相電壓，如 220 V（380/220 系統）',
  },
  '1ph3w': {
    label: '單相三線 1φ3W',
    // 平衡 110V 負載：兩條外線各載 I、各掉 I·Z·L，線間電壓掉 2·I·Z·L
    // 220V 線間負載：去線＋回線亦為 2·I·Z·L
    // 故以外線間電壓（220V）為基準時 k = 2
    k: 2,
    formula: 'ΔV = 2·I·(R·cosθ+X·sinθ)·L',
    voltageHint: '外線間電壓，如 220 V（110/220 系統）',
  },
  '1ph2w': {
    label: '單相二線 1φ2W',
    k: 2,
    formula: 'ΔV = 2·I·(R·cosθ+X·sinθ)·L',
    voltageHint: '迴路電壓，如 110 V（火線＋中性線，去回皆計）',
  },
};

/** 負載功率因數（固定，不再由使用者輸入） */
export const VD_PF = 0.9;

/** 幹線起點節點名稱（累計壓降基準 0%） */
export const FEEDER_ROOT = '變壓器二次側';
/** 低壓受電案件：責任分界點即受電箱，台電變壓器之前不計壓降 */
export const FEEDER_ROOT_LV = '受電箱';

interface CommonFields {
  id: string;
  circuit: CircuitType;
  conductorId: string;      // 資料庫導體 id（'custom' 表示自訂）
  insulation?: 'PVC' | 'XLPE' | 'FRCV'; // 線種標註（壓降固定採 50°C，不因線種改變）
  customROhmPerM: number;   // 自訂 R（Ω/m，單條導線）
  customXOhmPerM: number;
  parallelRuns: number;     // 並聯迴數
  lengthM: number;
  currentA: number;
  voltageV: number;         // 基準電壓（依配線方式，V）
}

export interface FeederSegment extends CommonFields {
  fromPanel: string;        // 上游盤體名稱（手動輸入，對應單線圖）
  toPanel: string;          // 下游盤體名稱（手動輸入）
}

export interface BranchCircuit extends CommonFields {
  name: string;             // 末端迴路名稱
  fromPanel: string;        // 接自盤體（須為幹線上的節點）
}

/** 一組獨立的壓降計算（一條幹線系統＋其支線群） */
export interface VDGroup {
  id: string;
  name: string;             // 計算名稱，如「一樓動力盤幹線」
  feeder: FeederSegment[];
  branches: BranchCircuit[];
}

interface LineResult {
  k: number;
  rTotal: number;
  xTotal: number;
  deltaV: number;
  deltaVPct: number;
}

export interface FeederSegResult extends LineResult {
  seg: FeederSegment;
  cumPct: number | null;    // 自變壓器二次側至下游盤體之累計 ΔV%
  pass: boolean;            // 累計 ≤ 3%
  unresolved: boolean;      // 上游盤體名稱在幹線中找不到
}

export interface BranchResult extends LineResult {
  seg: BranchCircuit;
  branchPass: boolean;        // 支線 ≤ 3%
  cumAtPanel: number | null;  // 接自盤體之幹線累計 ΔV%
  totalPct: number | null;    // 幹線累計 + 支線
  totalPass: boolean;         // 總計 ≤ 5%
}

export interface VDResult {
  feeder: FeederSegResult[];
  branches: BranchResult[];
  maxFeederCumPct: number;
  maxBranchPct: number;
  maxTotalPct: number;
  allPass: boolean;
}

export const FEEDER_LIMIT = 3; // 幹線累計上限 %
export const BRANCH_LIMIT = 3; // 支線上限 %
export const TOTAL_LIMIT = 5;  // 總壓降上限 %

export function impedancePerM(seg: CommonFields): { r: number; x: number } {
  if (seg.conductorId === 'custom') return { r: seg.customROhmPerM, x: seg.customXOhmPerM };
  const c = conductorById(seg.conductorId);
  if (!c) return { r: 0, x: 0 };
  return conductorOhmPerM(c, VD_TEMP_C);
}

function calcLine(seg: CommonFields): LineResult {
  const { r, x } = impedancePerM(seg);
  const runs = Math.max(1, seg.parallelRuns);
  const rEff = (r / runs) * seg.lengthM;
  const xEff = (x / runs) * seg.lengthM;
  const cos = VD_PF;
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  const k = CIRCUIT_INFO[seg.circuit].k;
  const deltaV = k * seg.currentA * (rEff * cos + xEff * sin);
  return { k, rTotal: rEff, xTotal: xEff, deltaV, deltaVPct: seg.voltageV > 0 ? (deltaV / seg.voltageV) * 100 : 0 };
}

/** 計算一組（幹線樹＋支線群） */
export function calcVoltageDrop(feeder: FeederSegment[], branches: BranchCircuit[], root: string = FEEDER_ROOT): VDResult {
  const lines = feeder.map((seg) => ({ seg, ...calcLine(seg) }));

  // 依上游盤體名稱遞迴解析各節點累計 ΔV%（支援分叉樹狀結構）
  const cumMap = new Map<string, number>();
  // 新舊起點名稱都視為 0%，讓既有資料在切換高／低壓後仍可解析
  cumMap.set(root, 0);
  cumMap.set(FEEDER_ROOT, 0);
  cumMap.set(FEEDER_ROOT_LV, 0);
  const segCum = new Map<string, number>();
  for (let pass = 0; pass < feeder.length + 1; pass++) {
    let progressed = false;
    for (const l of lines) {
      const from = l.seg.fromPanel.trim();
      const to = l.seg.toPanel.trim();
      if (segCum.has(l.seg.id)) continue;
      const cumFrom = cumMap.get(from);
      if (cumFrom !== undefined && to) {
        const cumTo = cumFrom + l.deltaVPct;
        segCum.set(l.seg.id, cumTo);
        cumMap.set(to, cumTo);
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  const feederResults: FeederSegResult[] = lines.map((l) => {
    const cum = segCum.get(l.seg.id) ?? null;
    return { ...l, cumPct: cum, pass: cum !== null && cum <= FEEDER_LIMIT, unresolved: cum === null };
  });

  const branchResults: BranchResult[] = branches.map((seg) => {
    const line = calcLine(seg);
    const cumAt = cumMap.get(seg.fromPanel.trim()) ?? null;
    const total = cumAt !== null ? cumAt + line.deltaVPct : null;
    return {
      seg,
      ...line,
      branchPass: line.deltaVPct <= BRANCH_LIMIT,
      cumAtPanel: cumAt,
      totalPct: total,
      totalPass: total !== null && total <= TOTAL_LIMIT,
    };
  });

  const maxFeederCum = feederResults.reduce((m, r) => Math.max(m, r.cumPct ?? 0), 0);
  const maxBranch = branchResults.reduce((m, r) => Math.max(m, r.deltaVPct), 0);
  const maxTotal = branchResults.reduce((m, r) => Math.max(m, r.totalPct ?? 0), maxFeederCum);
  const allPass = feederResults.every((r) => r.pass) && branchResults.every((r) => r.branchPass && r.totalPass);

  return {
    feeder: feederResults,
    branches: branchResults,
    maxFeederCumPct: maxFeederCum,
    maxBranchPct: maxBranch,
    maxTotalPct: maxTotal,
    allPass,
  };
}

/** 幹線上所有節點名稱（供支線「接自盤體」下拉選單使用） */
export function feederNodes(feeder: FeederSegment[], root: string = FEEDER_ROOT): string[] {
  const names = [root];
  for (const s of feeder) {
    const from = s.fromPanel.trim();
    if (from && !names.includes(from)) names.push(from);
    const to = s.toPanel.trim();
    if (to && !names.includes(to)) names.push(to);
  }
  return names;
}

/** 新線段預設值 */
export function newFeederSegment(id: string, fromPanel: string): FeederSegment {
  return {
    id,
    fromPanel,
    toPanel: '',
    circuit: '3ph3w',
    conductorId: 'cable-100',
    insulation: 'XLPE',
    customROhmPerM: 0.0005,
    customXOhmPerM: 0.0001,
    parallelRuns: 1,
    lengthM: 20,
    currentA: 100,
    voltageV: 380,
  };
}

export function newBranchCircuit(id: string, fromPanel: string): BranchCircuit {
  return {
    id,
    name: '',
    fromPanel,
    circuit: '1ph2w',
    conductorId: 'cable-5.5',
    insulation: 'XLPE',
    customROhmPerM: 0.00333,
    customXOhmPerM: 0.000094,
    parallelRuns: 1,
    lengthM: 20,
    currentA: 15,
    voltageV: 110,
  };
}
