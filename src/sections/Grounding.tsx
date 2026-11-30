import { useMemo } from 'react';
import { useAppState, uid } from '../state/AppState';
import {
  calcGroundNet, newGroundNet, FT_TO_M, IN_TO_MM,
  type GroundNet,
} from '../calc/grounding';
import {
  NumberField, SelectField, Panel, ResultRow, StatusBadge,
  SectionHeader, FormulaBlock, AddButton, DangerButton, num,
} from '../components/eng';

const txtCls =
  'w-full h-11 px-3 bg-white border border-neutral-300 text-[14px] focus:outline-none focus:border-neutral-900 min-w-0';

export default function GroundingSection() {
  const { state, setState } = useAppState();
  const nets = state.grNets;

  const setNet = (id: string, patch: Partial<GroundNet>) =>
    setState((s) => ({ ...s, grNets: s.grNets.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));

  const results = useMemo(() => nets.map(calcGroundNet), [nets]);

  return (
    <div>
      <SectionHeader
        no="04"
        title="接地電阻計算"
        standard="IEEE Std 80 · IEEE Std 142 · Sunde 互阻矩陣法"
        desc="單支接地棒採 Dwight 公式 R₁ = ρ/2πL·[ln(8L/d)−1]；多支並聯採 Sunde 互阻矩陣法（逐對計算互阻，矩陣求逆得等效電阻，非經驗查表），接地棒均布方形周邊；接地網採 Sverak 公式。接地棒長度／直徑可選英制或公制輸入，一律換算公制後計算。目標接地電阻由使用者自填，填 0 不判定。"
      />

      <div className="space-y-6">
        {results.map((r, i) => {
          const g = r.net;
          return (
            <div key={g.id} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5">
              <div className="space-y-5 min-w-0">
                <Panel title={`接地網 ${i + 1} — ${g.name || '未命名'}`}>
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <input
                        className={txtCls + ' font-bold max-w-xs'}
                        value={g.name}
                        placeholder="接地網名稱（如：本館接地網）"
                        onChange={(e) => setNet(g.id, { name: e.target.value })}
                      />
                      <DangerButton
                        text="刪除"
                        onClick={() => setState((s) => ({ ...s, grNets: s.grNets.filter((x) => x.id !== g.id) }))}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['rod', '單支接地棒'],
                          ['rods', '多支接地棒並聯'],
                          ['grid', '接地網'],
                        ] as const
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setNet(g.id, { method: m })}
                          className={
                            'min-h-[44px] px-2 text-[13px] font-semibold border transition-colors ' +
                            (g.method === m ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-600 hover:border-neutral-500')
                          }
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </Panel>

                <Panel title="土壤與接地極參數">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <NumberField label="土壤電阻率 ρ" unit="Ω·m" value={g.rho} onChange={(v) => setNet(g.id, { rho: v })} hint="黏土約 20～100，砂質約 100～1000" />
                    {g.method !== 'grid' && (
                      <>
                        <div>
                          <span className="block text-[13px] font-semibold text-neutral-700 mb-1.5">接地棒輸入單位</span>
                          <div className="grid grid-cols-2 gap-2">
                            {(
                              [
                                ['imperial', '英制（ft / in）'],
                                ['metric', '公制（m / mm）'],
                              ] as const
                            ).map(([u, label]) => (
                              <button
                                key={u}
                                type="button"
                                onClick={() =>
                                  setNet(g.id, u === 'imperial'
                                    ? { unit: u, rodLenFt: g.rodLenMIn / FT_TO_M, rodDiaIn: g.rodDiaMMIn / IN_TO_MM }
                                    : { unit: u, rodLenMIn: g.rodLenFt * FT_TO_M, rodDiaMMIn: g.rodDiaIn * IN_TO_MM })
                                }
                                className={
                                  'min-h-[44px] px-2 text-[13px] font-semibold border transition-colors ' +
                                  (g.unit === u ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-600 hover:border-neutral-500')
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                          <p className="mt-1.5 text-[11px] text-neutral-400">切換時自動帶入換算值，計算一律以公制代入公式</p>
                        </div>
                        {g.unit === 'imperial' ? (
                          <>
                            <NumberField
                              label="接地棒長度（銅包鋼棒）"
                              unit="ft"
                              value={g.rodLenFt}
                              step={0.5}
                              onChange={(v) => setNet(g.id, { rodLenFt: v, rodLenMIn: v * FT_TO_M })}
                              hint={`= ${num(g.rodLenFt * FT_TO_M, 3)} m（1 ft = 0.3048 m）`}
                            />
                            <NumberField
                              label="接地棒直徑"
                              unit="in"
                              value={g.rodDiaIn}
                              step={0.125}
                              onChange={(v) => setNet(g.id, { rodDiaIn: v, rodDiaMMIn: v * IN_TO_MM })}
                              hint={`= ${num(g.rodDiaIn * IN_TO_MM, 2)} mm（1 in = 25.4 mm）`}
                            />
                          </>
                        ) : (
                          <>
                            <NumberField
                              label="接地棒長度（銅包鋼棒）"
                              unit="m"
                              value={g.rodLenMIn}
                              step={0.1}
                              onChange={(v) => setNet(g.id, { rodLenMIn: v, rodLenFt: v / FT_TO_M })}
                              hint={`= ${num(g.rodLenMIn / FT_TO_M, 2)} ft`}
                            />
                            <NumberField
                              label="接地棒直徑"
                              unit="mm"
                              value={g.rodDiaMMIn}
                              step={1}
                              onChange={(v) => setNet(g.id, { rodDiaMMIn: v, rodDiaIn: v / IN_TO_MM })}
                              hint={`= ${num(g.rodDiaMMIn / IN_TO_MM, 3)} in`}
                            />
                          </>
                        )}
                      </>
                    )}
                    {g.method === 'rods' && (
                      <>
                        <NumberField label="接地棒數量 n" value={g.rodCount} min={2} step={1} onChange={(v) => setNet(g.id, { rodCount: Math.max(2, Math.round(v)) })} />
                        <NumberField
                          label="棒間距 s"
                          unit="m"
                          value={g.spacingM}
                          step={0.5}
                          onChange={(v) => setNet(g.id, { spacingM: v })}
                          hint={`s/L = ${num(g.spacingM / r.rodLenM, 2)}，建議 ≥ 1（≥ 2 可降低屏蔽效應）`}
                        />
                        <SelectField
                          label="排列方式"
                          value={g.rodLayout}
                          onChange={(v) => setNet(g.id, { rodLayout: v as GroundNet['rodLayout'] })}
                          options={[
                            { value: 'auto', label: '自動矩形網格（接近正方形）' },
                            { value: 'grid', label: '自訂行列（矩形網格）' },
                            { value: 'line', label: '一字排列' },
                          ]}
                        />
                        {g.rodLayout === 'grid' && (
                          <>
                            <NumberField label="行數（縱向）" value={g.gridRows} min={1} step={1} onChange={(v) => setNet(g.id, { gridRows: Math.max(1, Math.round(v)) })} />
                            <NumberField label="列數（橫向）" value={g.gridCols} min={1} step={1} onChange={(v) => setNet(g.id, { gridCols: Math.max(1, Math.round(v)) })} />
                          </>
                        )}
                      </>
                    )}
                    {g.method === 'grid' && (
                      <>
                        <NumberField label="接地網面積 A" unit="m²" value={g.gridAreaM2} onChange={(v) => setNet(g.id, { gridAreaM2: v })} />
                        <NumberField label="導體總長 Lt（含棒）" unit="m" value={g.gridTotalConductorM} onChange={(v) => setNet(g.id, { gridTotalConductorM: v })} />
                        <NumberField label="埋設深度 h" unit="m" value={g.gridDepthM} step={0.1} onChange={(v) => setNet(g.id, { gridDepthM: v })} />
                      </>
                    )}
                  </div>
                </Panel>

                <Panel title="目標接地電阻">
                  <div className="max-w-xs">
                    <NumberField
                      label="目標接地電阻"
                      unit="Ω"
                      value={g.targetOhm}
                      onChange={(v) => setNet(g.id, { targetOhm: v })}
                      hint="由使用者依規範／業主要求自填；填 0 表示不判定"
                    />
                  </div>
                </Panel>
              </div>

              <div className="space-y-5 min-w-0">
                <Panel title="計算結果">
                  {g.method !== 'grid' ? (
                    <FormulaBlock>
{`單位換算：
${g.unit === 'imperial'
  ? `L = ${g.rodLenFt} ft × 0.3048 = ${num(r.rodLenM, 3)} m\nd = ${g.rodDiaIn} in × 25.4 = ${num(r.rodDiaMM, 2)} mm`
  : `L = ${g.rodLenMIn} m（公制輸入）\nd = ${g.rodDiaMMIn} mm（公制輸入）`}

單支接地棒（Dwight）：
R₁ = ρ/(2πL)·[ln(8L/d)−1]
   = ${num(r.rSingle ?? 0)} Ω
${g.method === 'rods' ? `
多支並聯（Sunde 互阻矩陣法）：
建立 ${g.rodCount}×${g.rodCount} 互阻矩陣求逆
R_eq = 1/ΣΣ(R⁻¹) = ${num(r.rEq)} Ω` : ''}`}
                    </FormulaBlock>
                  ) : (
                    <FormulaBlock>
{`接地網（Sverak，IEEE Std 80）：
Rg = ρ·[1/Lt + 1/√(20A)·(1 + 1/(1+h·√(20/A)))]`}
                    </FormulaBlock>
                  )}
                  <div className="mt-3">
                    {r.rSingle !== null && <ResultRow label="單支接地棒電阻 R₁" value={`${num(r.rSingle)} Ω`} />}
                    {r.parallelX !== null && (
                      <>
                        <ResultRow label="理想並聯值 R₁/n" value={`${num(r.rIdeal ?? 0)} Ω`} />
                        <ResultRow label="並聯係數 X（Sunde 矩陣法）" value={num(r.parallelX, 3)} />
                        <ResultRow label="每棒利用率 1/X" value={`${num((r.utilization ?? 0) * 100, 1)} %`} />
                        {r.ieee142X !== null && (
                          <ResultRow label="IEEE 142 經驗值對照 X" value={`${r.ieee142X}`} />
                        )}
                      </>
                    )}
                    <ResultRow label="等效接地電阻 R" value={`${num(r.rEq)} Ω`} strong />
                    <ResultRow label="本案目標值" value={r.pass === null ? '未設定' : `≤ ${r.targetOhm} Ω`} />
                  </div>
                  {r.pass !== null && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <StatusBadge pass={r.pass} />
                    </div>
                  )}
                  {r.suggestedRodCount && (
                    <p className="mt-3 text-[12px] text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 leading-relaxed">
                      目前配置未達目標；同間距條件下接地棒增加至 <strong className="font-mono">{r.suggestedRodCount}</strong> 支以上可達標，或改用接地網／降阻劑。
                    </p>
                  )}
                </Panel>
              </div>
            </div>
          );
        })}

        <AddButton
          text="新增接地網"
          onClick={() =>
            setState((s) => ({
              ...s,
              grNets: [...s.grNets, newGroundNet(uid(), '')],
            }))
          }
        />
      </div>
    </div>
  );
}
