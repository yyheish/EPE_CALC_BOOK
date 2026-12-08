import { useState } from 'react';
import { useAppState } from '../state/AppState';
import { TextField, DateField, Panel, SectionHeader } from '../components/eng';
import { buildOverviewDocx, downloadBlob } from '../report/buildDocx';
import { overviewParagraphs } from '../report/overview';

function OverviewArea({ label, value, onChange, rows = 3 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return <div><label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 mb-1">{label}</label><textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-3 py-2 bg-white border border-neutral-300 text-[14px] leading-relaxed rounded-none focus:outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900" /></div>;
}

export default function ProjectInfoSection() {
  const { state, setState, resetAll } = useAppState();
  const p = state.project;
  const [exporting, setExporting] = useState(false);
  const setP = (patch: Partial<typeof p>) => setState((s) => ({ ...s, project: { ...s.project, ...patch } }));
  const o = state.overview;
  const setO = (patch: Partial<typeof o>) => setState((s) => ({ ...s, overview: { ...s.overview, ...patch } }));
  const exportOverview = async () => {
    setExporting(true);
    try { downloadBlob(await buildOverviewDocx(state), `${p.name || '工程'}_工程概要及說明.docx`); }
    catch (e) { console.error(e); alert('工程概要匯出失敗。'); }
    finally { setExporting(false); }
  };

  return (
    <div>
      <SectionHeader
        no="00"
        title="工程基本資料"
        standard="計算書封面"
        desc="以下資料將用於計算書封面與頁首。所有輸入僅暫存於您的瀏覽器，不會上傳。"
      />
      <Panel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
          <TextField label="工程名稱" value={p.name} onChange={(v) => setP({ name: v })} />
          <TextField label="業主／起造人" value={p.owner} onChange={(v) => setP({ owner: v })} />
          <TextField label="工程地點" value={p.location} onChange={(v) => setP({ location: v })} />
          <TextField label="電機技師" value={p.engineer} onChange={(v) => setP({ engineer: v })} />
          <TextField label="技師執照字號" value={p.licenseNo} onChange={(v) => setP({ licenseNo: v })} />
          <DateField label="計算日期" value={p.date} onChange={(v) => setP({ date: v })} />
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 mb-1">
              供電別（送審用）
            </label>
            <div className="flex gap-2">
              {(['HV', 'LV'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() =>
                    setState((st) => ({
                      ...st,
                      submission: { ...st.submission, voltageLevel: v },
                      vd: {
                        groups: st.vd.groups.map((g) => ({
                          ...g,
                          feeder: g.feeder.map((f) => ({
                            ...f,
                            fromPanel:
                              v === 'LV' && f.fromPanel.trim() === '變壓器二次側'
                                ? '受電箱'
                                : v === 'HV' && f.fromPanel.trim() === '受電箱'
                                  ? '變壓器二次側'
                                  : f.fromPanel,
                          })),
                        })),
                      },
                    }))
                  }
                  className={
                    'min-h-[44px] px-4 text-[13px] font-bold border transition-colors ' +
                    (state.submission.voltageLevel === v
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-neutral-300 bg-white text-neutral-600 hover:border-neutral-900')
                  }
                >
                  {v === 'HV' ? '高壓' : '低壓'}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-neutral-400 leading-snug">
              低壓時，自主檢查表的高壓設備自動勾「無此設備」。
            </p>
          </div>
        </div>
        <div className="mt-6 pt-4 border-t border-neutral-200">
          <button
            type="button"
            onClick={() => {
              if (window.confirm('確定要清除所有輸入並回復預設值？')) resetAll();
            }}
            className="min-h-[44px] px-4 text-[13px] font-semibold text-red-600 border border-red-200 hover:border-red-500 hover:bg-red-50 transition-colors"
          >
            清除全部資料（回復預設）
          </button>
        </div>
      </Panel>
      <Panel title="工程概要及說明" className="mt-5">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <button type="button" onClick={() => setO({ mode: 'auto' })} className={`min-h-[44px] px-4 border text-[13px] font-bold ${o.mode === 'auto' ? 'bg-neutral-900 text-white border-neutral-900' : 'border-neutral-300'}`}>依欄位自動撰寫</button>
          <button type="button" onClick={() => setO({ mode: 'custom', customText: o.customText || overviewParagraphs({ ...state, overview: { ...o, mode: 'auto' } }).join('\n') })} className={`min-h-[44px] px-4 border text-[13px] font-bold ${o.mode === 'custom' ? 'bg-neutral-900 text-white border-neutral-900' : 'border-neutral-300'}`}>整篇自訂</button>
          <button type="button" disabled={exporting} onClick={exportOverview} className="min-h-[44px] px-4 bg-neutral-900 text-white text-[13px] font-bold disabled:opacity-50">{exporting ? '產生中…' : '單獨匯出工程概要 Word'}</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4"><TextField label="建築用途" value={o.buildingUse} onChange={(v) => setO({ buildingUse: v })} placeholder="例：醫療及長照設施" /><TextField label="樓層配置" value={o.floors} onChange={(v) => setO({ floors: v })} placeholder="例：地下2層、地上10層" /><TextField label="總樓地板面積" value={o.totalArea} onChange={(v) => setO({ totalArea: v })} placeholder="例：25,000 m²" /></div>
        {o.mode === 'custom' ? <OverviewArea label="整篇工程概要（空白行分段）" rows={16} value={o.customText} onChange={(v) => setO({ customText: v })} /> : <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <OverviewArea label="設計範圍" value={o.designScope} onChange={(v) => setO({ designScope: v })} />
          <OverviewArea label="電源及供電方式（空白則自動）" value={o.powerSupply} onChange={(v) => setO({ powerSupply: v })} />
          <OverviewArea label="變電及配電系統（空白則自動）" value={o.distribution} onChange={(v) => setO({ distribution: v })} />
          <OverviewArea label="保護協調（空白則自動）" value={o.protection} onChange={(v) => setO({ protection: v })} />
          <OverviewArea label="接地系統（空白則自動）" value={o.grounding} onChange={(v) => setO({ grounding: v })} />
          <OverviewArea label="照明系統（空白則自動）" value={o.lighting} onChange={(v) => setO({ lighting: v })} />
          <OverviewArea label="緊急電源及消防相關" value={o.emergency} onChange={(v) => setO({ emergency: v })} />
          <OverviewArea label="其他說明" value={o.other} onChange={(v) => setO({ other: v })} />
        </div>}
        <div className="mt-5 border border-neutral-200 bg-neutral-50 p-4"><h4 className="text-[11px] font-bold tracking-[0.16em] text-neutral-500 mb-3">輸出預覽</h4>{overviewParagraphs(state).map((line, i) => <p key={i} className="text-[14px] leading-7 text-neutral-800 mb-2">{line}</p>)}</div>
      </Panel>
    </div>
  );
}
