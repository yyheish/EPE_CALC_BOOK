// ============================================================
// 三相短路電流計算（IEC 60909-0，全標么制）
//
// 架構：樹狀逐盤檢討。節點（盤體）名稱手動輸入，以名稱比對上下游，
//       下游盤體名稱可被其他段引用為上游（繼承），支援分叉。
// 標么：S_base 預設 1 MVA；各段基準電壓依所在電壓等級。
//   電網   Z_Q(pu) = S_base / S″kQ（X/R 分解，預設 6）
//   變壓器 Z_T(pu) = %Z/100 × S_base/S_rT（K_T 可勾選，IEC 60909）
//   線路   Z(pu)   = Z(Ω) × S_base / V_base²
//          導線電阻採最高容許溫度（台灣慣例：PVC 70°C、XLPE/FRCV 90°C）
// 故障點  I″k = c·I_base / Z_total(pu)，I_base = S_base/(√3·V_fault)
//   峰值  ip = κ·√2·I″k，κ = 1.02 + 0.98·e^(−3R/X)
// 馬達群（全系統一筆，掛第一個低壓盤，最保守：下游各盤沿用原值不衰減）
//   Z_M = 1/(I_LR/I_rM) × S_base/S_M；I″k_M = c·I_base(LV)/Z_M
//   ip_M 以馬達自身 X/R 求 κ_M 後與電網側相加
// ============================================================

import { conductorById, conductorOhmPerM, MAX_TEMP_C, BUSWAY_MAX_TEMP_C } from '../data/electricalData';

export const SC_ROOT = '台電責任分界點';

/** 台電審查短路容量（固定） */
export const TAIPOWER_SC_MVA: Record<string, number> = {
  '22.8': 500,
  '11.4': 250,
};

/** 台電低壓供電方案（責任分界點位於台電配電變壓器二次側；Z_Q 依配電網電壓與短路容量計算，Z_T 內建疊加，使用者自責分點填起） */
export type LVSchemeId = '1ph167' | '3ph334' | '3ph500';
export interface LVScheme {
  label: string;
  trPhase: '1ph' | '3ph';
  trKVA: number;
  trZPct: number;
  trXR: number;
  secondaryV: number;
  singlePhase: boolean; // 單相方案：責分點與下游節點 I_base = S/V
}
export const LV_SCHEMES: Record<LVSchemeId, LVScheme> = {
  '1ph167': { label: '單相三線 167 kVA（220/110 V）', trPhase: '1ph', trKVA: 167, trZPct: 4, trXR: 6, secondaryV: 220, singlePhase: true },
  '3ph334': { label: '三相三線 334 kVA（220 V）', trPhase: '3ph', trKVA: 334, trZPct: 5, trXR: 6, secondaryV: 220, singlePhase: false },
  '3ph500': { label: '三相四線 500 kVA（380/220 V）', trPhase: '3ph', trKVA: 500, trZPct: 6, trXR: 6, secondaryV: 380, singlePhase: false },
};

export interface SCSettings {
  sysKV: '22.8' | '11.4';
  sBaseMVA: number;
  gridXR: number;            // 電網 X/R，預設 6
  cMaxHV: number;            // 1.1
  cMinHV: number;            // 1.0
  cMaxLV: number;            // 1.1
  cMinLV: number;            // 0.95
  applyKT: boolean;
}

export interface MotorGroup {
  enabled: boolean;
  totalKVA: number;          // 馬達群合計 kVA
  lrRatio: number;           // I_LR/I_rM，預設 6.7
  xrRatio: number;           // 馬達 X/R，預設 6
  atNode: string;            // 掛載盤體（預設第一個低壓盤）
  // 高壓側簡化等效：馬達群經變壓器回灌，串聯最大變壓器之 %Z
  // （低壓側計算時保持 null，不串聯）
  seriesTrKVA: number | null;   // 串聯用最大變壓器容量 kVA
  seriesTrZPct: number | null;  // 串聯用最大變壓器阻抗 %
}

export type SCSegmentKind = 'line' | 'transformer';

export interface SCSegment {
  id: string;
  fromNode: string;
  toNode: string;
  kind: SCSegmentKind;
  // 線路段
  conductorId: string;
  insulation?: 'PVC' | 'XLPE' | 'FRCV'; // 線種標註（決定短路計算溫度：PVC 70°C、XLPE/FRCV 90°C）
  customROhmPerM: number;
  customXOhmPerM: number;
  parallelRuns: number;
  lengthM: number;
  voltageV: number;          // 該段基準電壓（線電壓）
  // 變壓器段
  trPhase: '1ph' | '3ph';
  trKVA: number;
  trZPct: number;
  trXR: number;
  trPrimaryV: number;        // 一次側電壓
  trSecondaryV: number;      // 二次側電壓（下游基準電壓）
}

export interface SCNodeInfo {
  name: string;
  voltageV: number;          // 節點電壓等級
  breakerKA: number;         // 啟斷容量（校核用）
}

interface PuZ { r: number; x: number }

export interface SCNodeResult {
  name: string;
  voltageV: number;
  isLV: boolean;
  zGrid: PuZ & { z: number };        // 電網側路徑累計 pu 阻抗
  ikMaxKA: number;
  ikMinKA: number;
  kappa: number;
  ipKA: number;
  ikMotorKA: number;                  // 馬達貢獻（不衰減沿用）
  ipMotorKA: number;
  ikMaxTotalKA: number;               // 含馬達
  ipTotalKA: number;
  breakerKA: number;
  pass: boolean | null;               // null = 未填啟斷容量
  motorNegligible: boolean;           // 馬達群 ≤ 1% 門檻
  isEquip: boolean;                   // 設備節點（線路段下游或責分點），僅這些列啟斷容量與結果卡
  singlePhase: boolean;               // 單相供電節點（上游經單相變壓器），I_base = S/V 不經 √3
}

export interface SCSegResult {
  seg: SCSegment;
  zOhm: { r: number; x: number; z: number } | null;  // 線路段 Ω
  zPu: PuZ & { z: number };
  desc: string;
  unresolved: boolean;
}

export interface SCResult {
  scMVA: number;
  zGridPu: PuZ & { z: number };      // 電網 pu
  segments: SCSegResult[];
  nodes: SCNodeResult[];             // 依解析順序（上游在前）
  motorZMpu: number | null;
  unresolvedCount: number;
  startNode: string;         // 本組起始節點
  startIsUpstream: boolean;  // 起始節點為引用他組
  startZPu: PuZ & { z: number };
  zTrPu: PuZ & { z: number } | null; // 台電配電變壓器阻抗（低壓供電組，已含 K_T）；null = 非低壓組
  startV: number;            // 責任分界點電壓
}

function decompose(zMag: number, xr: number): PuZ {
  const d = Math.sqrt(1 + xr * xr);
  return { r: zMag / d, x: (zMag * xr) / d };
}

/** 電網 pu 阻抗 */
export function gridPu(s: SCSettings): PuZ & { z: number } {
  const scMVA = TAIPOWER_SC_MVA[s.sysKV];
  const zMag = s.sBaseMVA / scMVA;
  const { r, x } = decompose(zMag, s.gridXR);
  return { r, x, z: zMag };
}

export function kappaOf(r: number, x: number): number {
  return x <= 0 ? 1 : 1.02 + 0.98 * Math.exp((-3 * r) / x);
}

function lineOhm(seg: SCSegment): { r: number; x: number } {
  let r = 0, x = 0;
  if (seg.conductorId === 'custom') {
    r = seg.customROhmPerM; x = seg.customXOhmPerM;
  } else {
    const c = conductorById(seg.conductorId);
    if (c) {
      // 台灣慣例：短路電流採最高容許溫度
      // 電纜依絕緣耐溫；匯流排固定 Class B 130°C
      const tempC = c.kind === 'cable' ? MAX_TEMP_C[seg.insulation ?? 'XLPE'] : BUSWAY_MAX_TEMP_C;
      const o = conductorOhmPerM(c, tempC);
      r = o.r; x = o.x;
    }
  }
  const runs = Math.max(1, seg.parallelRuns);
  return { r: (r / runs) * seg.lengthM, x: (x / runs) * seg.lengthM };
}

/**
 * 主計算。
 * 節點電壓推導：ROOT = 系統電壓；線路段下游 = 段電壓；變壓器段下游 = 二次側電壓。
 */
export interface UpstreamRef {
  node: string;            // 他組節點名稱（如高壓組 MVCB）
  voltageV: number;        // 該節點電壓
  r: number;               // 該節點電網側累計 pu（含 Z_Q）
  x: number;
}

export function calcShortCircuit(
  settings: SCSettings,
  segments: SCSegment[],
  nodes: SCNodeInfo[],
  motor: MotorGroup,
  upstream: UpstreamRef | null = null,
  lvScheme: LVSchemeId | null = null
): SCResult {
  const scMVA = TAIPOWER_SC_MVA[settings.sysKV];
  const zGrid = gridPu(settings);
  const S = settings.sBaseMVA * 1e6;
  // 起始節點：預設台電責任分界點（Z_Q）；若引用他組節點（如高壓組 MVCB）則以該節點累計 pu 起算
  const startNode = upstream ? upstream.node : SC_ROOT;
  // 低壓供電組：責分點位於台電配電變壓器二次側（220/380V），起始阻抗 = Z_Q + Z_T（台電變壓器，pu 相加）
  const lv = !upstream && lvScheme ? LV_SCHEMES[lvScheme] : null;
  let zTrPu: PuZ = { r: 0, x: 0 };
  if (lv) {
    const zMag = (lv.trZPct / 100) * ((settings.sBaseMVA * 1000) / lv.trKVA);
    zTrPu = decompose(zMag, lv.trXR);
    if (settings.applyKT) {
      const xSelf = (lv.trZPct / 100) * (lv.trXR / Math.sqrt(1 + lv.trXR * lv.trXR));
      const kT = (0.95 * settings.cMaxLV) / (1 + 0.6 * xSelf);
      zTrPu = { r: zTrPu.r * kT, x: zTrPu.x * kT };
    }
  }
  const startV = upstream ? upstream.voltageV : lv ? lv.secondaryV : Number(settings.sysKV) * 1000;
  const startZ = upstream
    ? { r: upstream.r, x: upstream.x }
    : { r: zGrid.r + zTrPu.r, x: zGrid.x + zTrPu.x };

  // ---- 節點電壓推導（BFS）；相別連帶推導：低壓單相方案之責分點與下游、或經單相變壓器之下游皆為單相 ----
  const voltage = new Map<string, number>();
  const phase1 = new Map<string, boolean>();
  voltage.set(startNode, startV);
  phase1.set(startNode, lv ? lv.singlePhase : false);
  for (let pass = 0; pass < segments.length + 1; pass++) {
    let progressed = false;
    for (const seg of segments) {
      const from = seg.fromNode.trim();
      const to = seg.toNode.trim();
      if (!from || !to || voltage.has(to)) continue;
      const vFrom = voltage.get(from);
      if (vFrom === undefined) continue;
      const from1ph = phase1.get(from) ?? false;
      const vTo = seg.kind === 'transformer' ? seg.trSecondaryV : seg.voltageV;
      voltage.set(to, vTo);
      phase1.set(to, seg.kind === 'transformer' ? seg.trPhase === '1ph' : from1ph);
      progressed = true;
    }
    if (!progressed) break;
  }

  // ---- 各段 pu 阻抗 ----
  const segResults: SCSegResult[] = segments.map((seg) => {
    const vBase = voltage.get(seg.fromNode.trim());
    let zOhm: SCSegResult['zOhm'] = null;
    let zPu: PuZ = { r: 0, x: 0 };
    let desc = '';
    if (seg.kind === 'line') {
      const o = lineOhm(seg);
      zOhm = { ...o, z: Math.hypot(o.r, o.x) };
      if (vBase) {
        const vb2 = seg.voltageV * seg.voltageV;
        zPu = { r: (o.r * S) / vb2, x: (o.x * S) / vb2 };
      }
      desc = seg.conductorId === 'custom' ? '自訂阻抗' : `${conductorById(seg.conductorId)?.label ?? seg.conductorId}${conductorById(seg.conductorId)?.kind === 'cable' ? ` ${seg.insulation ?? 'XLPE'}` : ''}`;
    } else {
      // 變壓器：Z_T(pu 自身基準) = %Z/100；換算至 S_base；IEC 60909 K_T 修正
      const zMag = (seg.trZPct / 100) * ((settings.sBaseMVA * 1000) / seg.trKVA);
      let { r, x } = decompose(zMag, seg.trXR);
      if (settings.applyKT) {
        // x_T（變壓器自身基準 pu）≈ %Z/100 × sin(acos(R/X))
        const xSelf = (seg.trZPct / 100) * (seg.trXR / Math.sqrt(1 + seg.trXR * seg.trXR));
        const kT = (0.95 * settings.cMaxLV) / (1 + 0.6 * xSelf);
        r *= kT; x *= kT;
        desc = `TR ${seg.trPhase === '1ph' ? '1φ' : '3φ'} ${seg.trKVA} kVA, ${seg.trZPct}%, K_T=${kT.toFixed(3)}`;
      } else {
        desc = `TR ${seg.trPhase === '1ph' ? '1φ' : '3φ'} ${seg.trKVA} kVA, ${seg.trZPct}%`;
      }
      zPu = { r, x };
    }
    return {
      seg, zOhm,
      zPu: { ...zPu, z: Math.hypot(zPu.r, zPu.x) },
      desc,
      unresolved: vBase === undefined,
    };
  });

  // ---- 各節點電網側累計 pu（樹狀遞迴）----
  const cumPu = new Map<string, PuZ>();
  cumPu.set(startNode, { r: startZ.r, x: startZ.x });
  const nodeOrder: string[] = [];
  for (let pass = 0; pass < segments.length + 1; pass++) {
    let progressed = false;
    for (const sr of segResults) {
      const from = sr.seg.fromNode.trim();
      const to = sr.seg.toNode.trim();
      if (cumPu.has(to) || !to) continue;
      const up = cumPu.get(from);
      if (!up) continue;
      cumPu.set(to, { r: up.r + sr.zPu.r, x: up.x + sr.zPu.x });
      nodeOrder.push(to);
      progressed = true;
    }
    if (!progressed) break;
  }

  // ---- 馬達群（全系統一筆，掛載點與其下游沿用不衰減——保守） ----
  let motorZMpu: number | null = null;
  const motorNode = motor.atNode.trim();
  const motorV = motor.enabled && motor.totalKVA > 0 ? voltage.get(motorNode) ?? null : null;
  if (motor.enabled && motor.totalKVA > 0) {
    motorZMpu = (1 / Math.max(1, motor.lrRatio)) * ((settings.sBaseMVA * 1000) / motor.totalKVA);
    // 高壓側簡化等效：串聯最大變壓器阻抗 Z_T = %Z/100 × S_base/S_tr
    if (motor.seriesTrKVA && motor.seriesTrKVA > 0 && motor.seriesTrZPct && motor.seriesTrZPct > 0) {
      motorZMpu += (motor.seriesTrZPct / 100) * ((settings.sBaseMVA * 1000) / motor.seriesTrKVA);
    }
  }

  // 以 BFS 找出馬達掛載點的所有下游節點（故障時上游節點不受該馬達群貢獻）
  const motorScope = new Set<string>();
  if (motorZMpu !== null && motorV !== null) {
    const children = new Map<string, string[]>();
    for (const s of segments) {
      const f = s.fromNode.trim();
      const t = s.toNode.trim();
      if (!children.has(f)) children.set(f, []);
      children.get(f)!.push(t);
    }
    const queue = [motorNode];
    motorScope.add(motorNode);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const c of children.get(cur) ?? []) {
        if (!motorScope.has(c)) {
          motorScope.add(c);
          queue.push(c);
        }
      }
    }
  }

  // ---- 設備節點：ROOT ＋線路段下游（變壓器段下游僅為阻抗元件，不列啟斷容量/結果卡） ----
  const equipSet = new Set<string>(upstream ? [] : [SC_ROOT]);
  for (const sr of segResults) {
    if (sr.seg.kind === 'line') {
      const t = sr.seg.toNode.trim();
      if (t) equipSet.add(t);
    }
  }

  // ---- 各節點結果 ----
  const nodeResults: SCNodeResult[] = [];
  const allNodeNames = [startNode, ...nodeOrder];
  for (const name of allNodeNames) {
    const v = voltage.get(name);
    const cum = cumPu.get(name);
    if (v === undefined || !cum) continue;
    const z = Math.hypot(cum.r, cum.x);
    const isLV = v < 1000;
    const is1ph = phase1.get(name) ?? false;
    const cMax = isLV ? settings.cMaxLV : settings.cMaxHV;
    const cMin = isLV ? settings.cMinLV : settings.cMinHV;
    // 單相系統：I_base = S/V（不經 √3）
    const iBase = is1ph ? S / v : S / (Math.sqrt(3) * v);
    const ikMax = (cMax * iBase) / z / 1000; // kA
    const ikMin = (cMin * iBase) / z / 1000;
    const kappa = kappaOf(cum.r, cum.x);
    const ip = kappa * Math.sqrt(2) * ikMax;

    // 馬達：掛載點原值，下游節點沿用不衰減（保守）；上游節點不計入
    let ikM = 0, ipM = 0, negligible = false;
    if (motorZMpu !== null && motorV !== null && motorScope.has(name)) {
      const iBaseM = is1ph ? S / v : S / (Math.sqrt(3) * v);
      ikM = (cMax * iBaseM) / motorZMpu / 1000;
      const kM = kappaOf(motorZMpu / Math.sqrt(1 + motor.xrRatio ** 2), (motorZMpu * motor.xrRatio) / Math.sqrt(1 + motor.xrRatio ** 2));
      ipM = kM * Math.sqrt(2) * ikM;
      negligible = ikM <= 0.01 * ikMax;
    }

    const nodeInfo = nodes.find((n) => n.name.trim() === name);
    const breaker = nodeInfo?.breakerKA ?? 0;
    const ikTotal = ikMax + ikM;
    nodeResults.push({
      name,
      voltageV: v,
      isLV,
      zGrid: { ...cum, z },
      ikMaxKA: ikMax,
      ikMinKA: ikMin,
      kappa,
      ipKA: ip,
      ikMotorKA: ikM,
      ipMotorKA: ipM,
      ikMaxTotalKA: ikTotal,
      ipTotalKA: ip + ipM,
      breakerKA: breaker,
      pass: breaker > 0 ? ikTotal <= breaker : null,
      motorNegligible: negligible,
      isEquip: equipSet.has(name),
      singlePhase: is1ph,
    });
  }

  return {
    scMVA,
    zGridPu: zGrid,
    segments: segResults,
    nodes: nodeResults,
    motorZMpu,
    unresolvedCount: segResults.filter((s) => s.unresolved).length,
    startNode,
    startIsUpstream: upstream !== null,
    startZPu: { ...startZ, z: Math.hypot(startZ.r, startZ.x) },
    zTrPu: lv ? { ...zTrPu, z: Math.hypot(zTrPu.r, zTrPu.x) } : null,
    startV,
  };
}

/** 節點下拉選項（供段的上游選擇與馬達掛點） */
export function scNodes(segments: SCSegment[], extra: string[] = []): string[] {
  const names = [SC_ROOT, ...extra.map((e) => e.trim()).filter((e) => e && e !== SC_ROOT)];
  for (const s of segments) {
    const to = s.toNode.trim();
    if (to && !names.includes(to)) names.push(to);
  }
  return names;
}

export function newSCSegment(id: string, fromNode: string, kind: SCSegmentKind, voltageV: number): SCSegment {
  return {
    id,
    fromNode,
    toNode: '',
    kind,
    conductorId: voltageV > 1000 ? 'hv-100' : 'cable-100',
    insulation: 'XLPE',
    customROhmPerM: 0.0005,
    customXOhmPerM: 0.0001,
    parallelRuns: 1,
    lengthM: 20,
    voltageV,
    trPhase: '3ph',
    trKVA: 500,
    trZPct: 6,
    trXR: 6,
    trPrimaryV: 22800,
    trSecondaryV: voltageV,
  };
}
