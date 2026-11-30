// ============================================================
// 功因改善計算（逐盤體）
// 燈、力負載參與改善（PF 0.8 → 0.95，固定）；熱負載 PF=1 不參與。
// 需量因數 DF：100% / 80% / 70%（避免 overdesign）
// 電容器額定電壓 ≠ 系統電壓時之實效容量換算：
//   Qc_實效 = Qc_額定 × (V_系統 / V_電容器額定)²
// ============================================================

export type DemandFactor = 1.0 | 0.8 | 0.7;

export interface PFPanel {
  id: string;
  name: string;            // 盤體名稱
  lightKW: number;         // 燈負載 kW
  powerKW: number;         // 力負載 kW
  heatKW: number;          // 熱負載 kW（PF=1，不參與改善）
  df: DemandFactor;        // 需量因數
  sysVoltageV: number;     // 系統標稱電壓（線電壓）
  capRatedV: number;       // 電容器標稱電壓
  selectedKVAR: number | null; // 選定電容器額定容量（選填，kVAR）
}

export const PF_BEFORE = 0.8;   // 力負載改善前功因
export const PF_LIGHT = 0.9;    // 燈負載改善前功因（LED 燈具普遍 ≥0.9）
export const PF_AFTER = 0.95;

export interface PFPanelResult {
  panel: PFPanel;
  qcKVAR: number;            // 所需容量（系統電壓下，已乘需量因數）
  capRatedKVAR: number;      // 電容器應選額定容量（反推至額定電壓）
  kvaBefore: number;         // 補償前視在功率（含熱）
  kvaAfter: number;
  currentBeforeA: number;
  currentAfterA: number;
  voltageDerate: number;     // (V系統/V額定)²
  selectedEffKVAR: number | null; // 選定容量之實效容量（系統電壓下）
  selectedPass: boolean | null;   // 選定容量是否滿足所需 Qc（未填為 null）
}

// ============================================================
// 高壓側集中補償（全案僅一組，與低壓分散補償互斥之策略 B）
// 適用：全場不設低壓電容器，統一於自設變電站一次側補償。
// 因補償點在變壓器上游，變壓器漏抗虛功 Q_T 一併計入：
//   Q_T = 負載率² × (%Z/100) × S_rT
// 需補償容量：
//   Q_前 = (P燈+P力)×DF×tanθ₀ + ΣQ_T   （熱負載 PF=1 不貢獻虛功）
//   Q_後 = P_總 × tanθ_目標，P_總 = (P燈+P力+P熱)×DF
//   Qc  = Q_前 − Q_後
// 選定容量後驗算補償後功因：
//   PF_後 = P_總 / √(P_總² + (Q_前 − Qc_實效)²)
// ============================================================

export interface PFHVTransformer {
  id: string;
  name: string;
  kva: number;      // 額定容量 kVA
  zPct: number;     // 阻抗電壓 %
  loadPct: number;  // 負載率 %
}

export interface PFHVConfig {
  id: string;
  lightKW: number;
  powerKW: number;
  heatKW: number;
  df: DemandFactor;
  targetPF: number;          // 目標功因（預設 0.95）
  sysVoltageV: number;       // 高壓側系統標稱電壓（線電壓）
  capRatedV: number;         // 高壓電容器標稱電壓
  selectedKVAR: number | null;
  transformers: PFHVTransformer[];
}

export function newPFHV(id: string): PFHVConfig {
  return {
    id,
    lightKW: 0,
    powerKW: 0,
    heatKW: 0,
    df: 0.8,
    targetPF: 0.95,
    sysVoltageV: 22800,
    capRatedV: 24000,
    selectedKVAR: null,
    transformers: [{ id: 'tr-1', name: 'TR-1', kva: 500, zPct: 6, loadPct: 80 }],
  };
}

export interface PFHVResult {
  cfg: PFHVConfig;
  pLoadKW: number;       // 參與改善實功（燈+力）×DF
  pTotalKW: number;      // 總實功（燈+力+熱）×DF
  qLoadKVAR: number;     // 負載虛功（燈力 PF 0.8）
  qTKVAR: number;        // 變壓器漏抗虛功合計
  trQT: { tr: PFHVTransformer; qKVAR: number }[];
  qBeforeKVAR: number;   // 補償前總虛功
  qAfterKVAR: number;    // 目標功因下之虛功
  qcKVAR: number;        // 需補償容量（系統電壓下）
  pfBefore: number;
  voltageDerate: number;
  capRatedKVAR: number;
  selectedEffKVAR: number | null;
  pfAfterSelected: number | null; // 選定容量後之實際功因
  selectedPass: boolean | null;
}

export function trLeakageQ(tr: PFHVTransformer): number {
  const load = tr.loadPct / 100;
  return load * load * (tr.zPct / 100) * tr.kva;
}

export function calcPFHV(cfg: PFHVConfig): PFHVResult {
  const pLight = cfg.lightKW * cfg.df;   // 燈實功（PF 0.9）
  const pPower = cfg.powerKW * cfg.df;   // 力實功（PF 0.8）
  const pLoad = pLight + pPower;
  const pTotal = pLoad + cfg.heatKW * cfg.df;
  const qLoad =
    pLight * Math.tan(Math.acos(PF_LIGHT)) + pPower * Math.tan(Math.acos(PF_BEFORE));
  const trQT = cfg.transformers.map((tr) => ({ tr, qKVAR: trLeakageQ(tr) }));
  const qT = trQT.reduce((s, t) => s + t.qKVAR, 0);
  const qBefore = qLoad + qT;
  const target = Math.min(0.999, Math.max(0.5, cfg.targetPF));
  const qAfter = pTotal * Math.tan(Math.acos(target));
  const qc = Math.max(0, qBefore - qAfter);
  const derate = cfg.capRatedV > 0 ? (cfg.sysVoltageV / cfg.capRatedV) ** 2 : 1;
  const capRated = derate > 0 ? qc / derate : qc;
  const selectedEff =
    cfg.selectedKVAR !== null && cfg.selectedKVAR > 0 ? cfg.selectedKVAR * derate : null;
  const pfAfterSel =
    selectedEff === null
      ? null
      : pTotal / Math.hypot(pTotal, Math.max(0, qBefore - selectedEff));
  return {
    cfg,
    pLoadKW: pLoad,
    pTotalKW: pTotal,
    qLoadKVAR: qLoad,
    qTKVAR: qT,
    trQT,
    qBeforeKVAR: qBefore,
    qAfterKVAR: qAfter,
    qcKVAR: qc,
    pfBefore: pTotal > 0 ? pTotal / Math.hypot(pTotal, qBefore) : 1,
    voltageDerate: derate,
    capRatedKVAR: capRated,
    selectedEffKVAR: selectedEff,
    pfAfterSelected: pfAfterSel,
    selectedPass: pfAfterSel === null ? null : pfAfterSel >= target - 1e-9,
  };
}

export function calcPFPanel(p: PFPanel): PFPanelResult {
  const kwLight = p.lightKW * p.df;   // 燈實功（PF 0.9）
  const kwPower = p.powerKW * p.df;   // 力實功（PF 0.8）
  const heat = p.heatKW * p.df;

  // 補償前：燈 PF 0.9、力 PF 0.8、熱 PF 1（虛功加總）
  const qBefore = kwLight * Math.tan(Math.acos(PF_LIGHT)) + kwPower * Math.tan(Math.acos(PF_BEFORE));
  const pTotal = kwLight + kwPower + heat;
  const kvaBefore = Math.hypot(pTotal, qBefore);

  // 所需補償：以整體（含熱負載）補到目標功因，與高壓版 calcPFHV 一致
  const qAfter = pTotal * Math.tan(Math.acos(PF_AFTER));
  const qc = Math.max(0, qBefore - qAfter);
  const kvaAfter = Math.hypot(pTotal, qAfter);

  const derate = p.capRatedV > 0 ? (p.sysVoltageV / p.capRatedV) ** 2 : 1;
  const capRated = derate > 0 ? qc / derate : qc;      // 電容器額定電壓下應選容量
  const denom = Math.sqrt(3) * Math.max(1, p.sysVoltageV);
  const selectedEff =
    p.selectedKVAR !== null && p.selectedKVAR > 0 ? p.selectedKVAR * derate : null;
  return {
    panel: p,
    qcKVAR: qc,
    capRatedKVAR: capRated,
    kvaBefore,
    kvaAfter,
    currentBeforeA: (kvaBefore * 1000) / denom,
    currentAfterA: (kvaAfter * 1000) / denom,
    voltageDerate: derate,
    selectedEffKVAR: selectedEff,
    selectedPass: selectedEff === null ? null : selectedEff >= qc,
  };
}
