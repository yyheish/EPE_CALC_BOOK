import { useMemo } from 'react';
import { useAppState, uid } from '../state/AppState';
import {
  calcPFPanel, calcPFHV, newPFHV,
  PF_BEFORE, PF_LIGHT, PF_AFTER, type PFPanel, type PFHVTransformer,
} from '../calc/powerFactor';
import {
  NumberField, SelectField, Panel, ResultRow, StatusBadge,
  SectionHeader, FormulaBlock, AddButton, DangerButton, num,
} from '../components/eng';

const txtCls =
  'w-full h-11 px-3 bg-white border border-neutral-300 text-[14px] focus:outline-none focus:border-neutral-900 min-w-0';

const dfOptions = [
  { value: '1', label: '100 %' },
  { value: '0.8', label: '80 %' },
  { value: '0.7', label: '70 %' },
];

export default function PowerFactorSection() {
  const { state, setState } = useAppState();
  const panels = state.pf;

  const setPanel = (id: string, patch: Partial<PFPanel>) =>
    setState((s) => ({ ...s, pf: s.pf.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  const results = useMemo(() => panels.map(calcPFPanel), [panels]);
  const totalQc = results.reduce((s, r) => s + r.qcKVAR, 0);
  const totalCapRated = results.reduce((s, r) => s + r.capRatedKVAR, 0);

  // 高壓側集中補償（全案僅一組）
  const hv = state.pfHV;
  const hvResult = useMemo(() => (hv ? calcPFHV(hv) : null), [hv]);
  const setHV = (patch: Partial<NonNullable<typeof hv>>) =>
    setState((s) => ({ ...s, pfHV: s.pfHV ? { ...s.pfHV, ...patch } : s.pfHV }));
  const setHVTr = (id: string, patch: Partial<PFHVTransformer>) =>
    setState((s) => ({
      ...s,
      pfHV: s.pfHV
        ? { ...s.pfHV, transformers: s.pfHV.transformers.map((t) => (t.id === id ? { ...t, ...patch } : t)) }
        : s.pfHV,
    }));

  return (
    <div>
      <SectionHeader
        no="03"
        title="功因改善計算"
        standard="IEEE Std 1036 · 電容器容量選定"
        desc={`燈負載改善前功因 ${PF_LIGHT}、力負載 ${PF_BEFORE}，分段計算後改善至 ${PF_AFTER}（固定）；熱負載功因視為 1，不參與改善但計入總實功。所需容量 Qc = P燈×DF×(tanθ_燈−tanθ₂) + P力×DF×(tanθ_力−tanθ₂)；需量因數（100/80/70%）避免 overdesign。電容器標稱電壓高於系統電壓時，實效容量按 (V系統/V額定)² 折減，表中已反推應選額定容量。`}
      />

      <div className="space-y-6">
        {/* 高壓側集中補償（全案僅一組，最上方按鈕） */}
        {!hv && (
          <AddButton
            text="加入高壓側集中補償（全場統一於自設變電站一次側補償，全案僅一組）"
            onClick={() => setState((s) => ({ ...s, pfHV: newPFHV('pfhv-1') }))}
          />
        )}
        {hv && hvResult && (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5">
            <Panel title="高壓側集中補償（含變壓器漏抗虛功）">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[12px] text-neutral-500">
                    獨立填寫全場負載，不引用下方低壓各卡；適用於全場不設低壓電容器、統一高壓側補償之案件。
                  </p>
                  <DangerButton text="移除高壓補償" onClick={() => setState((s) => ({ ...s, pfHV: null }))} />
                </div>
                {panels.length > 0 && (
                  <div className="text-[12px] border border-amber-300 bg-amber-50 text-amber-800 px-3 py-2">
                    注意：本案已存在低壓側補償盤體。高壓集中補償與低壓分散補償原則上互斥，請確認不會雙重補償。
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <NumberField label="全場燈負載" unit="kW" value={hv.lightKW} onChange={(v) => setHV({ lightKW: v })} hint={`PF ${PF_LIGHT}`} />
                  <NumberField label="全場力負載" unit="kW" value={hv.powerKW} onChange={(v) => setHV({ powerKW: v })} hint={`PF ${PF_BEFORE}`} />
                  <NumberField label="全場熱負載" unit="kW" value={hv.heatKW} onChange={(v) => setHV({ heatKW: v })} hint="PF=1" />
                  <SelectField label="需量因數 DF" value={String(hv.df)} onChange={(v) => setHV({ df: Number(v) as PFPanel['df'] })} options={dfOptions} />
                  <NumberField label="目標功因" value={hv.targetPF} onChange={(v) => setHV({ targetPF: v })} hint="台電要求 ≥ 0.8，一般取 0.95" />
                  <NumberField label="系統標稱電壓" unit="V" value={hv.sysVoltageV} onChange={(v) => setHV({ sysVoltageV: v })} />
                  <NumberField label="電容器標稱電壓" unit="V" value={hv.capRatedV} onChange={(v) => setHV({ capRatedV: v })} hint="22.8kV 系統常配 24kV 電容器" />
                  <NumberField
                    label="選定容量（選填）"
                    unit="kVAR"
                    value={hv.selectedKVAR ?? 0}
                    min={0}
                    onChange={(v) => setHV({ selectedKVAR: v > 0 ? v : null })}
                    hint="填 0 表示尚未選定，不判定"
                  />
                </div>
                <div className="space-y-2">
                  <p className="text-[13px] font-bold">變壓器漏抗虛功（Q_T = 負載率² × %Z × 容量）</p>
                  {hv.transformers.map((tr) => (
                    <div key={tr.id} className="grid grid-cols-2 sm:grid-cols-[1fr_repeat(3,110px)_auto] gap-3 items-end">
                      <div>
                        <label className="block text-[12px] text-neutral-500 mb-1">變壓器名稱</label>
                        <input className={txtCls} value={tr.name} onChange={(e) => setHVTr(tr.id, { name: e.target.value })} />
                      </div>
                      <NumberField label="容量" unit="kVA" value={tr.kva} onChange={(v) => setHVTr(tr.id, { kva: v })} />
                      <NumberField label="阻抗 %Z" unit="%" value={tr.zPct} onChange={(v) => setHVTr(tr.id, { zPct: v })} />
                      <NumberField label="負載率" unit="%" value={tr.loadPct} onChange={(v) => setHVTr(tr.id, { loadPct: v })} />
                      <DangerButton
                        text="刪除"
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            pfHV: s.pfHV ? { ...s.pfHV, transformers: s.pfHV.transformers.filter((t) => t.id !== tr.id) } : s.pfHV,
                          }))
                        }
                      />
                    </div>
                  ))}
                  <AddButton
                    text="新增變壓器"
                    onClick={() =>
                      setState((s) => ({
                        ...s,
                        pfHV: s.pfHV
                          ? {
                              ...s.pfHV,
                              transformers: [
                                ...s.pfHV.transformers,
                                { id: uid(), name: `TR-${s.pfHV.transformers.length + 1}`, kva: 500, zPct: 6, loadPct: 80 },
                              ],
                            }
                          : s.pfHV,
                      }))
                    }
                  />
                </div>
              </div>
            </Panel>

            <Panel title="計算結果">
              <FormulaBlock>
{`燈虛功 = P燈×DF×tan(acos ${PF_LIGHT}) = ${num(hvResult.cfg.lightKW * hvResult.cfg.df, 1)}×${num(Math.tan(Math.acos(PF_LIGHT)), 4)}
力虛功 = P力×DF×tan(acos ${PF_BEFORE}) = ${num(hvResult.cfg.powerKW * hvResult.cfg.df, 1)}×${num(Math.tan(Math.acos(PF_BEFORE)), 4)}
負載虛功合計 = ${num(hvResult.qLoadKVAR, 1)} kVAR
變壓器漏抗 Q_T 合計 = ${num(hvResult.qTKVAR, 1)} kVAR
Qc = Q_前 − P_總×tan(acos ${hv.targetPF})
   = ${num(hvResult.qBeforeKVAR, 1)} − ${num(hvResult.pTotalKW, 1)}×${num(Math.tan(Math.acos(Math.min(0.999, Math.max(0.5, hv.targetPF)))), 4)}
   = ${num(hvResult.qcKVAR, 1)} kVAR`}
              </FormulaBlock>
              <div className="mt-3">
                <ResultRow label="全場實功（燈力熱×DF）" value={`${num(hvResult.pTotalKW, 1)} kW`} />
                <ResultRow label="改善前功因（含 Q_T）" value={num(hvResult.pfBefore, 3)} />
                <ResultRow label="需補償容量 Qc" value={`${num(hvResult.qcKVAR, 1)} kVAR`} strong />
                <ResultRow label={`應選額定容量（${hv.capRatedV}V 基準）`} value={`${num(hvResult.capRatedKVAR, 1)} kVAR`} />
                {hvResult.selectedEffKVAR !== null && (
                  <>
                    <ResultRow label={`選定 ${hv.selectedKVAR} kVAR 之實效容量`} value={`${num(hvResult.selectedEffKVAR, 1)} kVAR`} strong />
                    <ResultRow label="補償後功因" value={num(hvResult.pfAfterSelected ?? 0, 3)} strong />
                  </>
                )}
              </div>
              {hvResult.selectedPass !== null && (
                <div className="mt-4">
                  <StatusBadge
                    pass={hvResult.selectedPass}
                    passText={`補償後功因達目標 ${hv.targetPF}`}
                    failText={`補償後功因未達目標 ${hv.targetPF}`}
                  />
                </div>
              )}
            </Panel>
          </div>
        )}

        {hv && panels.length === 0 && (
          <p className="text-[12px] text-neutral-400">已採高壓集中補償，低壓側無需另設電容器。</p>
        )}

        {results.map((r, i) => {
          const p = r.panel;
          return (
            <div key={p.id} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5">
              <Panel title={`盤體 ${i + 1} — ${p.name || '未命名'}`}>
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <input
                      className={txtCls + ' font-bold max-w-xs'}
                      value={p.name}
                      placeholder="盤體名稱（對應單線圖）"
                      onChange={(e) => setPanel(p.id, { name: e.target.value })}
                    />
                    <DangerButton text="刪除" onClick={() => setState((s) => ({ ...s, pf: s.pf.filter((x) => x.id !== p.id) }))} />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <NumberField label="燈負載" unit="kW" value={p.lightKW} onChange={(v) => setPanel(p.id, { lightKW: v })} hint={`PF ${PF_LIGHT}→${PF_AFTER}`} />
                    <NumberField label="力負載" unit="kW" value={p.powerKW} onChange={(v) => setPanel(p.id, { powerKW: v })} hint={`PF ${PF_BEFORE}→${PF_AFTER}`} />
                    <NumberField label="熱負載" unit="kW" value={p.heatKW} onChange={(v) => setPanel(p.id, { heatKW: v })} hint="PF=1，不參與改善" />
                    <SelectField label="需量因數 DF" value={String(p.df)} onChange={(v) => setPanel(p.id, { df: Number(v) as PFPanel['df'] })} options={dfOptions} />
                    <NumberField label="系統標稱電壓" unit="V" value={p.sysVoltageV} onChange={(v) => setPanel(p.id, { sysVoltageV: v })} />
                    <NumberField label="電容器標稱電壓" unit="V" value={p.capRatedV} onChange={(v) => setPanel(p.id, { capRatedV: v })} hint="380V 系統常配 440V 電容器" />
                    <NumberField
                      label="選定容量（選填）"
                      unit="kVAR"
                      value={p.selectedKVAR ?? 0}
                      min={0}
                      onChange={(v) => setPanel(p.id, { selectedKVAR: v > 0 ? v : null })}
                      hint="填 0 表示尚未選定，不判定"
                    />
                  </div>
                </div>
              </Panel>

              <Panel title="計算結果">
                <FormulaBlock>
{`Qc = P燈×DF×(tanθ_燈−tanθ₂) + P力×DF×(tanθ_力−tanθ₂)
   = ${p.lightKW}×${p.df}×${num(Math.tan(Math.acos(PF_LIGHT)) - Math.tan(Math.acos(PF_AFTER)), 4)}
     + ${p.powerKW}×${p.df}×${num(Math.tan(Math.acos(PF_BEFORE)) - Math.tan(Math.acos(PF_AFTER)), 4)}
   = ${num(r.qcKVAR, 1)} kVAR
電容器電壓換算：(V系統/V額定)²
   = (${p.sysVoltageV}/${p.capRatedV})² = ${num(r.voltageDerate, 3)}`}
                </FormulaBlock>
                <div className="mt-3">
                  <ResultRow label="所需補償容量 Qc" value={`${num(r.qcKVAR, 1)} kVAR`} strong />
                  <ResultRow label={`應選電容器額定容量（${p.capRatedV}V 基準）`} value={`${num(r.capRatedKVAR, 1)} kVAR`} />
                  {r.selectedEffKVAR !== null && (
                    <ResultRow
                      label={`選定 ${p.selectedKVAR} kVAR 之實效容量`}
                      value={`${num(r.selectedEffKVAR, 1)} kVAR`}
                      strong
                    />
                  )}
                </div>
                {r.selectedPass !== null && (
                  <div className="mt-4">
                    <StatusBadge
                      pass={r.selectedPass}
                      passText="選定容量合格"
                      failText="選定容量不足"
                    />
                  </div>
                )}
              </Panel>
            </div>
          );
        })}

        <AddButton
          text="新增需改善功因的盤體"
          onClick={() =>
            setState((s) => ({
              ...s,
              pf: [
                ...s.pf,
                { id: uid(), name: '', lightKW: 0, powerKW: 0, heatKW: 0, df: 0.8, sysVoltageV: 380, capRatedV: 440, selectedKVAR: null },
              ],
            }))
          }
        />

        {results.length > 1 && (
          <Panel title="全系統彙整">
            <ResultRow label="所需補償容量合計" value={`${num(totalQc, 1)} kVAR`} strong />
            <ResultRow label="應選額定容量合計" value={`${num(totalCapRated, 1)} kVAR`} strong />
          </Panel>
        )}
      </div>
    </div>
  );
}
