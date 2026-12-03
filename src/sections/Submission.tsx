import { useState } from 'react';
import { useAppState } from '../state/AppState';
import { Panel, SectionHeader, TextField, NumberField, Label, CheckField, SelectField } from '../components/eng';
import { buildSubmissionFiles } from '../submission/buildSubmission';
import { downloadBlob } from '../report/buildDocx';

export default function SubmissionSection() {
  const { state, setState } = useAppState();
  const s = state.submission;
  const [busy, setBusy] = useState(false);

  const setS = (patch: Partial<typeof s>) => setState((st) => ({ ...st, submission: { ...st.submission, ...patch } }));
  const setCopies = (patch: Partial<typeof s.copies>) =>
    setState((st) => ({ ...st, submission: { ...st.submission, copies: { ...st.submission.copies, ...patch } } }));

  const onExport = async () => {
    setBusy(true);
    try {
      const files = await buildSubmissionFiles(state);
      for (const f of files) {
        downloadBlob(f.blob, f.name);
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch (e) {
      console.error(e);
      alert('產出失敗，請查看主控台錯誤訊息。');
    } finally {
      setBusy(false);
    }
  };

  const seg = (v: 'HV' | 'LV', text: string) => (
    <button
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
        (s.voltageLevel === v
          ? 'border-neutral-900 bg-neutral-900 text-white'
          : 'border-neutral-300 bg-white text-neutral-600 hover:border-neutral-900')
      }
    >
      {text}
    </button>
  );

  return (
    <div>
      <SectionHeader
        no="06"
        title="送審資料"
        standard="台電／電機技師公會"
        desc="四份表分開產出，檔名取工程名稱。低壓時高壓設備自動勾「無此設備」，自備變電室以下留空。"
      />

      <div className="space-y-5">
        <Panel title="一、供電別">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-5">
            <div>
              <Label>供電別</Label>
              <div className="flex gap-2">
                {seg('HV', '高壓')}
                {seg('LV', '低壓')}
              </div>
              <p className="mt-2 text-[11px] text-neutral-400 leading-snug">
                {s.voltageLevel === 'LV'
                  ? '低壓：高壓設備勾「無此設備」；自備變電室以下免填；認定表 1.2 為否。'
                  : '高壓：高壓設備依實際情形勾「是」。'}
              </p>
            </div>
            <div>
              <SelectField
                label="台電供電電壓（高壓）"
                value={s.hvVoltage}
                onChange={(v) => setS({ hvVoltage: v as '11.4' | '22.8' })}
                options={[
                  { value: '11.4', label: '11.4 kV' },
                  { value: '22.8', label: '22.8 kV' },
                ]}
              />
              <p className="mt-2 text-[11px] text-neutral-400 leading-snug">
                低壓時，若台電高壓為 22.8 kV，認定表 1.3 自動勾「是」。
              </p>
            </div>
          </div>
        </Panel>

        <Panel title="二、表單勾選">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <CheckField
              label="檢附用電計畫核供函"
              checked={s.supplyLetter}
              onChange={(v) => setS({ supplyLetter: v })}
              hint="自主檢查表 1-6"
            />
            <CheckField
              label="公共場所／特殊用戶"
              checked={s.publicBuilding}
              onChange={(v) => setS({ publicBuilding: v })}
              hint="認定表 1.6"
            />
            <CheckField
              label="六層以上建築物"
              checked={s.sixFloors}
              onChange={(v) => setS({ sixFloors: v })}
              hint="認定表第 2 項"
            />
          </div>
        </Panel>

        <Panel title="三、類別與封面">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="送審圖說類別"
              value={s.coverCategory}
              onChange={(v) => setS({ coverCategory: v as typeof s.coverCategory })}
              options={['新建', '建築物', '工廠', '變更設計', '其他'].map((v) => ({ value: v, label: v }))}
            />
            <SelectField
              label="審驗紀錄單類別"
              value={s.buildingType}
              onChange={(v) => setS({ buildingType: v })}
              options={['新建', '增建', '改建', '變更設計', '變更用途', '其它'].map((v) => ({ value: v, label: v }))}
            />
            <TextField label="建造執照字號" value={s.buildingPermit} onChange={(v) => setS({ buildingPermit: v })} />
            <TextField label="執業機構名稱" value={s.firm} onChange={(v) => setS({ firm: v })} />
            <TextField label="執業機構地址" value={s.firmAddress} onChange={(v) => setS({ firmAddress: v })} />
            <TextField label="聯絡電話" value={s.phone} onChange={(v) => setS({ phone: v })} />
            <TextField label="傳真" value={s.fax} onChange={(v) => setS({ fax: v })} />
            <TextField label="聯絡人" value={s.contact} onChange={(v) => setS({ contact: v })} />
            <TextField label="總樓地板面積" value={s.floorArea} onChange={(v) => setS({ floorArea: v })} />
          </div>
        </Panel>

        <Panel title="四、份數（後續再定）">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <NumberField label="自主檢查表" unit="份" value={s.copies.checklist} onChange={(v) => setCopies({ checklist: v })} min={1} />
            <NumberField label="認定表" unit="份" value={s.copies.recognition} onChange={(v) => setCopies({ recognition: v })} min={1} />
            <NumberField label="送審封面" unit="份" value={s.copies.cover} onChange={(v) => setCopies({ cover: v })} min={1} />
            <NumberField label="審驗紀錄單" unit="份" value={s.copies.audit} onChange={(v) => setCopies({ audit: v })} min={1} />
          </div>
        </Panel>

        <Panel title="五、產出">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onExport}
              disabled={busy}
              className="min-h-[48px] px-6 border-2 border-neutral-900 text-[14px] font-bold hover:bg-neutral-900 hover:text-white transition-colors disabled:opacity-40"
            >
              {busy ? '產生中…' : '產出四份送審資料'}
            </button>
            <span className="text-[12px] text-neutral-500">
              會依序下載四個檔案，瀏覽器若詢問「允許多次下載」請選允許。
            </span>
          </div>
          <ul className="mt-4 text-[12px] text-neutral-500 leading-relaxed space-y-1">
            <li>{state.project.name || '電機工程'}_送審圖說.docx（3 頁，第 1～3 冊，共 ___ 冊）</li>
            <li>{state.project.name || '電機工程'}_自主檢查表.docx</li>
            <li>{state.project.name || '電機工程'}_認定表.docx</li>
            <li>{state.project.name || '電機工程'}_審驗紀錄單.docx</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
