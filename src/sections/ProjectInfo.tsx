import { useAppState } from '../state/AppState';
import { TextField, DateField, Panel, SectionHeader } from '../components/eng';

export default function ProjectInfoSection() {
  const { state, setState, resetAll } = useAppState();
  const p = state.project;
  const setP = (patch: Partial<typeof p>) => setState((s) => ({ ...s, project: { ...s.project, ...patch } }));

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
    </div>
  );
}
