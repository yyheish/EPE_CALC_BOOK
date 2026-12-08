import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppState } from '../state/AppState';
import {
  CheckField, FormulaBlock, NumberField, Panel, ResultRow, SectionHeader, SelectField, TextField, WarnBadge,
} from '../components/eng';
import {
  BRANDS, curvesForBrand, defaultProtection, fuseRuleFor, FUSE_IDS,
  RELAY_MODELS, SIBA_RATINGS, TPC_CURVES, VENDOR_EXAMPLE, actualSetting, calcRelay, calcTransformer,
  type CurvePoint, type ProtectionState, type RelayInput, type TransformerInput,
} from '../calc/protection';
import { buildTccSeries, drawTccChart } from '../calc/protectionChart';

const tabs = [
  ['chart', '協調曲線圖'], ['relay', '九組電驛 CO／LCO'], ['tr', '九組變壓器'], ['utility', '台電電驛／熔絲'], ['aux', 'SIBA／自訂曲線'],
] as const;
type Tab = (typeof tabs)[number][0];
const f = (v: number, d = 2) => Number.isFinite(v) ? v.toLocaleString('zh-TW', { maximumFractionDigits: d }) : '—';
function DeviceTabs({ value, onChange, items }: { value: number; onChange: (n: number) => void; items: Array<{ enabled: boolean; name: string }> }) {
  return <div className="grid grid-cols-3 sm:grid-cols-9 border border-neutral-300 mb-4">{items.map((x, i) => <button type="button" key={i} onClick={() => onChange(i)} className={`min-h-[44px] px-1 border-r border-b border-neutral-200 text-[12px] font-semibold ${value === i ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-100'}`}><span className="block font-mono text-[10px] opacity-60">{String(i + 1).padStart(2, '0')}</span><span className="truncate block">{x.name || `未命名`}{x.enabled ? '' : '（停）'}</span></button>)}</div>;
}
function CheckpointTable({ title, rows, iit, t2, iit2, t3 }: { title: string; rows: ReturnType<typeof calcRelay>['coCheckpoints']; iit: number; t2: number; iit2?: number; t3?: number }) {
  return <div className="overflow-x-auto"><h4 className="text-[12px] font-bold mb-2">{title}</h4><table className="w-full min-w-[600px] border-collapse text-[12px] font-mono tabular-nums"><thead><tr className="bg-neutral-100 text-left">{['倍數 I/Is', '基準側電流 A', '換算側電流 A', '動作時間 s'].map((x) => <th key={x} className="border border-neutral-300 px-2 py-2">{x}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.multiple}><td className="border border-neutral-200 px-2 py-1.5">{r.multiple}</td><td className="border border-neutral-200 px-2 py-1.5">{r.baseA === null ? '—' : f(r.baseA)}</td><td className="border border-neutral-200 px-2 py-1.5">{r.convertedA === null ? '—' : f(r.convertedA)}</td><td className="border border-neutral-200 px-2 py-1.5">{r.timeS === null ? '—' : r.timeS.toFixed(6)}</td></tr>)}{iit > 0 && <tr className="bg-neutral-50"><td className="border border-neutral-200 px-2 py-1.5">IIT</td><td className="border border-neutral-200 px-2 py-1.5">{f(iit)}</td><td className="border border-neutral-200 px-2 py-1.5">—</td><td className="border border-neutral-200 px-2 py-1.5">{(t2 + 0.0000001).toFixed(7)}</td></tr>}{(iit2 ?? 0) > 0 && <tr className="bg-neutral-50"><td className="border border-neutral-200 px-2 py-1.5">IIT2</td><td className="border border-neutral-200 px-2 py-1.5">{f(iit2 ?? 0)}</td><td className="border border-neutral-200 px-2 py-1.5">—</td><td className="border border-neutral-200 px-2 py-1.5">{((t3 ?? 0) + 0.0000001).toFixed(7)}</td></tr>}</tbody></table></div>;
}

export default function ProtectionSection() {
  const { state, setState } = useAppState();
  const p = state.protection;
  const [tab, setTab] = useState<Tab>('chart');
  const [relayIndex, setRelayIndex] = useState(0);
  const [trIndex, setTrIndex] = useState(0);
  const [auxIndex, setAuxIndex] = useState(0);
  const chartRef = useRef<HTMLCanvasElement>(null);
  const series = useMemo(() => buildTccSeries(p), [p]);
  const relay = p.relays[relayIndex], rr = calcRelay(relay);
  const tr = p.transformers[trIndex], trr = calcTransformer(tr);
  const setP = (patch: Partial<ProtectionState>) => setState((s) => ({ ...s, protection: { ...s.protection, ...patch } }));
  const updateRelay = (patch: Partial<RelayInput>) => setState((s) => ({ ...s, protection: { ...s.protection, relays: s.protection.relays.map((r, i) => i === relayIndex ? { ...r, ...patch } : r) } }));
  const updateTr = (patch: Partial<TransformerInput>) => setState((s) => ({ ...s, protection: { ...s.protection, transformers: s.protection.transformers.map((r, i) => i === trIndex ? { ...r, ...patch } : r) } }));
  useEffect(() => { if (tab === 'chart' && chartRef.current) drawTccChart(chartRef.current, series, state.project.name); }, [tab, series, state.project.name]);
  const modelOptions = RELAY_MODELS.filter((m) => m.brand === relay.brand).map((m) => ({ value: m.id, label: m.label }));
  const curveOptions = curvesForBrand(relay.brand).map((c) => ({ value: c.curve, label: c.curve }));
  const downloadChart = () => {
    const canvas = chartRef.current; if (!canvas) return;
    const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = `${state.project.name || '工程'}_保護協調曲線.png`; a.click();
  };
  return <div>
    <SectionHeader no="06" title="保護協調" standard="CO · LCO · TR · SIBA" desc="依廠商活頁簿移植九組電驛、九組變壓器、台電側保護、熔絲與自訂曲線。數值、型號設定範圍及原廠手冊仍須由設計技師覆核。" />
    <div className="flex flex-wrap gap-2 mb-4">
      <button type="button" onClick={() => { if (confirm('帶入廠商範例會覆蓋目前保護協調資料，確定嗎？')) setP({ ...VENDOR_EXAMPLE }); }} className="min-h-[44px] px-4 border border-neutral-900 text-[13px] font-bold hover:bg-neutral-900 hover:text-white">帶入原廠數值範例</button>
      <button type="button" onClick={() => { if (confirm('確定清空保護協調資料？')) setP({ ...defaultProtection }); }} className="min-h-[44px] px-4 border border-neutral-300 text-[13px] font-semibold text-neutral-600 hover:border-neutral-900">清空本模組</button>
      <CheckField label="納入 Word 計算書與台電熔絲曲線" checked={p.enabled} onChange={(v) => setP({ enabled: v })} />
    </div>
    <div className="flex overflow-x-auto border-b border-neutral-900 mb-5">{tabs.map(([id, label]) => <button type="button" key={id} onClick={() => setTab(id)} className={`min-h-[44px] whitespace-nowrap px-4 text-[13px] font-bold border-b-4 ${tab === id ? 'border-amber-400 text-neutral-900 bg-neutral-200' : 'border-transparent text-neutral-500'}`}>{label}</button>)}</div>

    {tab === 'chart' && <Panel title="對數－對數保護協調曲線（1～100kA／0.01～10000s）">
      <div className="flex justify-between items-center gap-3 mb-3"><p className="text-[12px] text-neutral-500">顯示換算側電流；CO、LCO、變壓器破壞曲線與激磁點依各裝置啟用狀態自動更新。</p><button type="button" onClick={downloadChart} className="min-h-[44px] shrink-0 px-4 bg-neutral-900 text-white text-[12px] font-bold">下載 PNG</button></div>
      {series.length ? <canvas ref={chartRef} className="w-full h-auto border border-neutral-300 bg-white" aria-label="保護協調曲線圖" /> : <div className="py-20 text-center border border-dashed border-neutral-300 text-neutral-500">尚未啟用任何曲線。可先帶入原廠數值範例，或至各分頁建立裝置。</div>}
      <div className="mt-3 text-[11px] text-neutral-500">瞬跳段依原表保留 +0.0000001 秒的繪圖偏移；曲線外插與動作值不作合格背書。</div>
    </Panel>}

    {tab === 'relay' && <>
      <DeviceTabs value={relayIndex} onChange={setRelayIndex} items={p.relays} />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title={`電驛 ${relayIndex + 1}－共通資料`}>
          <CheckField label="啟用此電驛 CO 曲線" checked={relay.enabled} onChange={(v) => updateRelay({ enabled: v })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <SelectField label="廠牌" value={relay.brand} onChange={(v) => { const brand = v as RelayInput['brand']; const model = RELAY_MODELS.find((m) => m.brand === brand)!; const curve = curvesForBrand(brand)[0].curve; updateRelay({ brand, model: model.id, coCurve: curve, lcoCurve: curve }); }} options={BRANDS.map((b) => ({ value: b.id, label: b.label }))} />
            <SelectField label="型號" value={relay.model} onChange={(v) => updateRelay({ model: v })} options={modelOptions} />
            <TextField label="曲線名稱／斷路器編號" value={relay.name} onChange={(v) => updateRelay({ name: v })} placeholder="例：2MVCB" />
            <NumberField label="預定負載 Load" unit="kVA" value={relay.loadKVA} min={0} onChange={(v) => updateRelay({ loadKVA: v })} />
            <NumberField label="Vb（基準側）" unit="kV" value={relay.vbKV} min={0} onChange={(v) => updateRelay({ vbKV: v })} />
            <NumberField label="Vt（換算側）" unit="kV" value={relay.vtKV} min={0} onChange={(v) => updateRelay({ vtKV: v })} />
            <NumberField label="負載百分比 L%" unit="%" value={relay.loadPct} min={0} onChange={(v) => updateRelay({ loadPct: v })} />
            <div className="grid grid-cols-2 gap-2"><NumberField label="CT 一次側" unit="A" value={relay.ctPrimary} min={0} onChange={(v) => updateRelay({ ctPrimary: v })} /><NumberField label="CT 二次側" unit="A" value={relay.ctSecondary} min={0} onChange={(v) => updateRelay({ ctSecondary: v })} /></div>
          </div>
          <div className="mt-4"><ResultRow label="CT 比值" value={f(rr.ctRatio)} /><ResultRow label="Tc（計算分接頭）" value={`${f(rr.tc)} A`} strong /></div>
          <FormulaBlock>{`CT比值 = CT一次側 / CT二次側\nTc = Load × (L%/100) / (√3 × Vt × CT比值)\n基準側電流 = 換算側電流 × Vt / Vb`}</FormulaBlock>
        </Panel>
        <Panel title="CO 相過電流設定">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField label="CO 曲線選擇" value={relay.coCurve} onChange={(v) => updateRelay({ coCurve: v })} options={curveOptions} />
            <NumberField label="t>（Lever／TMS）" value={relay.coLever} min={0} step={0.01} onChange={(v) => updateRelay({ coLever: v })} hint={rr.settings.co.lever} />
            <NumberField label="I>（選用分接頭）" unit="A（共通輸入）" value={relay.coPickup} min={0} step={0.01} onChange={(v) => updateRelay({ coPickup: v })} hint={rr.settings.co.pickup} />
            <NumberField label="I>>" unit="A（共通輸入）" value={relay.coI2} min={0} step={0.01} onChange={(v) => updateRelay({ coI2: v })} hint={`${rr.settings.co.i2}；0＝未設定`} />
            <NumberField label="t>>" unit="s" value={relay.coT2} min={0} step={0.01} onChange={(v) => updateRelay({ coT2: v })} hint={rr.settings.co.t2} />
            {rr.settings.ranges.i3[1] > 0 && <><NumberField label="I>>>" unit="A（共通輸入）" value={relay.coI3} min={0} step={0.01} onChange={(v) => updateRelay({ coI3: v })} hint={`${rr.settings.co.i3}；0＝未設定`} /><NumberField label="t>>>" unit="s" value={relay.coT3} min={0} step={0.01} onChange={(v) => updateRelay({ coT3: v })} hint={rr.settings.co.t3} /></>}
          </div>
          <div className="mt-4"><ResultRow label="Is（一次側設定電流）" value={`${f(rr.isA)} A`} strong /><ResultRow label="IIT（一次側瞬跳電流）" value={rr.iitA ? `${f(rr.iitA)} A` : '未設定'} /><ResultRow label="IIT2（一次側第二瞬跳）" value={rr.iit2A ? `${f(rr.iit2A)} A` : '未設定'} />{relay.brand === 'Schneider_S' && <ResultRow label="最小動作電流（1.2 × Is）" value={`${f(1.2 * rr.isA)} A`} />}</div>
        </Panel>
        <Panel title="LCO 接地／低電流過電保護">
          <CheckField label="是，LCO 繪圖" checked={relay.lcoEnabled} onChange={(v) => updateRelay({ lcoEnabled: v })} hint="關閉時保留設定但不繪圖、不輸出動作表。" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <div className="grid grid-cols-2 gap-2"><NumberField label="CT0 一次側" unit="A" value={relay.ct0Primary} min={0} onChange={(v) => updateRelay({ ct0Primary: v })} /><NumberField label="CT0 二次側" unit="A" value={relay.ct0Secondary} min={0} onChange={(v) => updateRelay({ ct0Secondary: v })} /></div>
            <button type="button" onClick={() => updateRelay({ ct0Primary: relay.ctPrimary, ct0Secondary: relay.ctSecondary })} className="min-h-[44px] self-end border border-neutral-300 text-[12px] font-semibold hover:border-neutral-900">CT0 同 CO 之 CT</button>
            <SelectField label="LCO 曲線選擇" value={relay.lcoCurve} onChange={(v) => updateRelay({ lcoCurve: v })} options={curveOptions} />
            <NumberField label="t0>（Lever／TMS）" value={relay.lcoLever} min={0} step={0.01} onChange={(v) => updateRelay({ lcoLever: v })} hint={rr.settings.lco.lever} />
            <NumberField label="I0>" unit="A（共通輸入）" value={relay.lcoPickup} min={0} step={0.01} onChange={(v) => updateRelay({ lcoPickup: v })} hint={rr.settings.lco.pickup} />
            <NumberField label="I0>>" unit="A（共通輸入）" value={relay.lcoI2} min={0} step={0.01} onChange={(v) => updateRelay({ lcoI2: v })} hint={`${rr.settings.lco.i2}；0＝未設定`} />
            <NumberField label="t0>>" unit="s" value={relay.lcoT2} min={0} step={0.01} onChange={(v) => updateRelay({ lcoT2: v })} hint={rr.settings.lco.t2} />
          </div>
          <div className="mt-4"><ResultRow label="CT0 比值" value={f(rr.ct0Ratio)} /><ResultRow label="Is0（一次側設定電流）" value={`${f(rr.is0A)} A`} strong /><ResultRow label="IIT0（一次側瞬跳電流）" value={rr.iit0A ? `${f(rr.iit0A)} A` : '未設定'} />{relay.brand === 'Schneider_S' && <ResultRow label="最小動作電流（1.2 × Is0）" value={`${f(1.2 * rr.is0A)} A`} />}</div>
        </Panel>
        <Panel title={`${rr.model.label} 實際設定值與範圍`}>
          <div className="space-y-2 text-[12px]">
            {[
              [rr.settings.ctLabel, `${relay.ctPrimary} (/ ${relay.ctSecondary}A)`, '依所選型號'],
              [rr.settings.pickupLabel, `${f(actualSetting(relay.coPickup, relay.brand, relay.ctSecondary).value)}${actualSetting(relay.coPickup, relay.brand, relay.ctSecondary).unit}`, rr.settings.co.pickup],
              [rr.settings.leverLabel, String(relay.coLever), rr.settings.co.lever],
              [rr.settings.i2Label, relay.coI2 ? `${f(actualSetting(relay.coI2, relay.brand, relay.ctSecondary).value)}${actualSetting(relay.coI2, relay.brand, relay.ctSecondary).unit}` : '未設定', rr.settings.co.i2],
              ['t>>', `${f(relay.coT2, 7)}s`, rr.settings.co.t2],
              ['CURVE', relay.coCurve, rr.settings.co.curves],
            ].map(([a,b,c]) => <div key={a} className="grid grid-cols-[1.3fr_0.8fr_1.4fr] gap-2 border-b border-neutral-200 pb-2"><span>{a}</span><strong className="font-mono">{b}</strong><span className="text-neutral-500">{c}</span></div>)}
          </div>
          {rr.warnings.length > 0 && <div className="flex flex-wrap gap-2 mt-4">{rr.warnings.map((w) => <WarnBadge key={w} text={w} />)}</div>}
          <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">原表共通輸入會依品牌換算：TOYO、VAMP／P3 採 CT 比；SEPAM、MiCOM、ABB 採 CT 一次側。此處同時列出實際裝置設定單位，避免將 A、In、Ien、pu 混用。</p>
        </Panel>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4"><Panel><CheckpointTable title="CO 動作電流／時間表" rows={rr.coCheckpoints} iit={rr.iitA} t2={relay.coT2} iit2={rr.iit2A} t3={relay.coT3} /></Panel><Panel>{relay.lcoEnabled ? <CheckpointTable title="LCO 動作電流／時間表" rows={rr.lcoCheckpoints} iit={rr.iit0A} t2={relay.lcoT2} /> : <p className="text-neutral-500 text-[13px]">LCO 未啟用。</p>}</Panel></div>
    </>}

    {tab === 'tr' && <>
      <DeviceTabs value={trIndex} onChange={setTrIndex} items={p.transformers} />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title={`變壓器 ${trIndex + 1}－輸入資料`}>
          <CheckField label="啟用此變壓器 ANSI／Inrush／破壞曲線" checked={tr.enabled} onChange={(v) => updateTr({ enabled: v })} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <TextField label="變壓器編號" value={tr.name} onChange={(v) => updateTr({ name: v })} placeholder="例：2TR1" />
            <NumberField label="額定容量" unit="kVA" value={tr.kva} min={0} onChange={(v) => updateTr({ kva: v })} />
            <NumberField label="Vb（基準側）" unit="kV" value={tr.vbKV} min={0} onChange={(v) => updateTr({ vbKV: v })} />
            <NumberField label="Vt（換算側）" unit="kV" value={tr.vtKV} min={0} onChange={(v) => updateTr({ vtKV: v })} />
            <SelectField label="變壓器接法" value={tr.connection} onChange={(v) => updateTr({ connection: v as TransformerInput['connection'] })} options={[{ value: '0.58', label: 'Δ-Y中性點接地（×0.58）' }, { value: '0.87', label: 'Δ-Y非接地（×0.87）' }, { value: '1', label: 'Δ-Δ或Y-Y（×1.0）' }]} />
            <NumberField label="衝擊點倍數" unit="倍" value={tr.inrushMultiple} min={0} onChange={(v) => updateTr({ inrushMultiple: v })} />
          </div>
          <FormulaBlock>{`Ib = ROUND(kVA / (√3 × kV), 2)\nANSI Point = 16.6 × Ib；接法調整值 = ANSI × ${tr.connection}\nInrush Point = ${tr.inrushMultiple} × Ib（0.1 秒）\n破壞曲線 = 5s/14.3、4s/16.6、3s/20、2s/25 × Ib × 接法係數`}</FormulaBlock>
        </Panel>
        <Panel title="ANSI Point．Inrush Point 計算數據">
          <ResultRow label="一次額定電流 Ib（基準側）" value={`${f(trr.ratedBaseA)} A`} strong />
          <ResultRow label="一次額定電流 Ib（換算側）" value={`${f(trr.ratedConvertedA)} A`} />
          <ResultRow label="ANSI Point（基準／換算）" value={`${f(trr.ansiBaseA)} / ${f(trr.ansiConvertedA)} A`} />
          <ResultRow label="接法調整 ANSI（基準／換算）" value={`${f(trr.adjustedBaseA)} / ${f(trr.adjustedConvertedA)} A`} />
          <ResultRow label="Inrush Point（0.1 秒）" value={`${f(trr.inrushBaseA)} / ${f(trr.inrushConvertedA)} A`} strong />
        </Panel>
      </div>
      <Panel title="變壓器破壞曲線數據表" className="mt-4"><div className="overflow-x-auto"><table className="w-full min-w-[600px] border-collapse text-[13px] font-mono"><thead><tr className="bg-neutral-100">{['時間（秒）','倍數','基準側電流（A）','換算側電流（A）'].map((h) => <th key={h} className="border border-neutral-300 px-3 py-2 text-left">{h}</th>)}</tr></thead><tbody>{trr.damageBase.map((x, i) => <tr key={x.t}><td className="border border-neutral-200 px-3 py-2">{x.t}</td><td className="border border-neutral-200 px-3 py-2">{[14.3,16.6,20,25][i]}</td><td className="border border-neutral-200 px-3 py-2">{f(x.i)}</td><td className="border border-neutral-200 px-3 py-2">{f(trr.damageConverted[i].i)}</td></tr>)}</tbody></table></div></Panel>
    </>}

    {tab === 'utility' && <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <Panel title="台電熔絲鏈／契約容量選擇">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <NumberField label="契約容量" unit="kW" value={p.contractKW} min={0} onChange={(v) => setP({ contractKW: v })} />
          <SelectField label="配電方式" value={p.supplyMethod} onChange={(v) => { const method = v as ProtectionState['supplyMethod']; setP({ supplyMethod: method, supplyVoltage: method === 'overhead' ? 11.4 : p.supplyVoltage }); }} options={[{ value: 'overhead', label: '架空線路（11.4kV）' }, { value: 'underground', label: '地下配線電路' }]} />
          <SelectField label="地下供電電壓" value={String(p.supplyVoltage)} onChange={(v) => setP({ supplyVoltage: Number(v) as 11.4 | 22.8 })} options={[{ value: '11.4', label: '11.4 kV' }, { value: '22.8', label: '22.8 kV' }]} />
          <SelectField label="台電熔絲鏈" value={p.fuse} onChange={(v) => setP({ fuse: v as ProtectionState['fuse'] })} options={FUSE_IDS.map((x) => ({ value: x, label: x === 'NX200A' ? 'NX200A（12kV用）' : x }))} />
        </div>
        <button type="button" className="mt-4 min-h-[44px] w-full border border-neutral-900 text-[13px] font-bold hover:bg-neutral-900 hover:text-white" onClick={() => { const rule = fuseRuleFor(p.contractKW, p.supplyMethod, p.supplyVoltage); if (rule) setP({ fuse: rule.fuse }); else alert('契約容量須為 100kW 以上，且須符合原表級距。'); }}>依契約容量套用原表建議</button>
        <div className="mt-4 text-[12px] leading-relaxed text-neutral-600"><p>架空：100–150kW／15T；151–250kW／25T；251–600kW／40T；601–1000kW／65T；1001kW 以上／DS。</p><p className="mt-2">地下 11.4kV：100–600／NX40A；601–1000／PF65E；1001–2000／PF125E；2001kW 以上／LBS600A。22.8kV 級距為 1200、2000、4000kW。</p></div>
      </Panel>
      <Panel title="台電電驛保護曲線">
        <CheckField label="啟用台電電驛曲線" checked={p.tpcRelay.enabled} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, enabled: v } })} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
          <TextField label="曲線名稱" value={p.tpcRelay.name} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, name: v } })} />
          <SelectField label="CO 曲線選擇" value={p.tpcRelay.curve} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, curve: v } })} options={TPC_CURVES.map((c) => ({ value: c.name, label: c.name }))} />
          <NumberField label="Vb（基準側）" unit="kV" value={p.tpcRelay.vbKV} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, vbKV: v } })} />
          <NumberField label="Vt（換算側）" unit="kV" value={p.tpcRelay.vtKV} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, vtKV: v } })} />
          <NumberField label="CT 一次側（In）" unit="A" value={p.tpcRelay.ctPrimary} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, ctPrimary: v } })} />
          <NumberField label="CT 二次側" unit="A" value={p.tpcRelay.ctSecondary} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, ctSecondary: v } })} />
          <NumberField label="t>（Lever／TDS）" value={p.tpcRelay.lever} min={0} step={0.01} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, lever: v } })} />
          <NumberField label="I>（選用分接頭）" unit="A" value={p.tpcRelay.pickup} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, pickup: v } })} hint="0＝未設定，不產生曲線" />
          <NumberField label="I>>" unit="A" value={p.tpcRelay.i2} min={0} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, i2: v } })} />
          <NumberField label="t>>" unit="s" value={p.tpcRelay.t2} min={0} step={0.01} onChange={(v) => setP({ tpcRelay: { ...p.tpcRelay, t2: v } })} />
        </div>
        <FormulaBlock>{`台電電驛：t = TDS × [B + A / ((I/Is)^p − 1)]\nIs = I> × CT比；IIT = I>> × CT比`}</FormulaBlock>
      </Panel>
    </div>}

    {tab === 'aux' && <>
      <Panel title="六組 SIBA 保護熔絲（原表額定 1～15）">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{p.siba.map((s, i) => <div key={i} className="border border-neutral-200 p-3"><div className="grid grid-cols-2 gap-2"><SelectField label={`熔絲 ${String(i + 1).padStart(2, '0')}`} value={String(s.rating)} onChange={(v) => setP({ siba: p.siba.map((x, k) => k === i ? { ...x, rating: Number(v) } : x) })} options={[{ value: '0', label: '不繪圖' }, ...SIBA_RATINGS.map((r, k) => ({ value: String(r), label: `${k + 1}－${r} A` }))]} /><TextField label="LBS 盤代號／名稱" value={s.name} onChange={(v) => setP({ siba: p.siba.map((x, k) => k === i ? { ...x, name: v } : x) })} /></div></div>)}</div>
        <p className="mt-3 text-[11px] text-neutral-500">每一額定包含 100、10、1、0.1、0.05、0.01 秒六個原表電流點。</p>
      </Panel>
      <Panel title="六組自訂輔助曲線" className="mt-4">
        <DeviceTabs value={auxIndex} onChange={setAuxIndex} items={p.manualCurves.map((c) => ({ enabled: c.enabled, name: c.name })).slice(0, 6).concat(Array.from({ length: 3 }, () => ({ enabled: false, name: '—' })))} />
        {auxIndex < 6 ? (() => { const c = p.manualCurves[auxIndex]; const update = (patch: Partial<typeof c>) => setP({ manualCurves: p.manualCurves.map((x, i) => i === auxIndex ? { ...x, ...patch } : x) }); const point = (k: number, key: keyof CurvePoint, value: number) => update({ points: c.points.map((x, i) => i === k ? { ...x, [key]: value } : x) }); return <>
          <CheckField label="啟用此自訂曲線" checked={c.enabled} onChange={(v) => update({ enabled: v })} />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">{([['name','曲線名稱'],['load','負載'],['ratedCurrent','In'],['pickup','I>'],['i2','I>>'],['ct','CT'],['lever','t>']] as const).map(([key,label]) => <TextField key={key} label={label} value={c[key]} onChange={(v) => update({ [key]: v })} />)}</div>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[420px] border-collapse"><thead><tr><th className="border border-neutral-300 px-2 py-2 text-left">點位</th><th className="border border-neutral-300 px-2 py-2 text-left">電流（A）</th><th className="border border-neutral-300 px-2 py-2 text-left">時間（秒）</th></tr></thead><tbody>{c.points.map((pt, k) => <tr key={k}><td className="border border-neutral-200 px-3 py-2 font-mono">{k + 1}</td><td className="border border-neutral-200 p-2"><input aria-label={`自訂曲線${auxIndex + 1}點${k + 1}電流`} type="number" className="w-full h-10 px-2 border border-neutral-300 font-mono" value={pt.i} min={0} onChange={(e) => point(k, 'i', Number(e.target.value))} /></td><td className="border border-neutral-200 p-2"><input aria-label={`自訂曲線${auxIndex + 1}點${k + 1}時間`} type="number" className="w-full h-10 px-2 border border-neutral-300 font-mono" value={pt.t} min={0} onChange={(e) => point(k, 't', Number(e.target.value))} /></td></tr>)}</tbody></table></div>
        </>; })() : <p className="text-[13px] text-neutral-500">原表僅提供六組自訂曲線，請選擇 01～06。</p>}
      </Panel>
    </>}
  </div>;
}
