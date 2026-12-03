import { useRef, useState, type ChangeEvent } from 'react';
import { AppStateProvider, useAppState } from './state/AppState';
import { buildDocx, downloadBlob } from './report/buildDocx';
import { downloadSave, parseSaveFile } from './report/saveFile';
import ProjectInfoSection from './sections/ProjectInfo';
import ShortCircuitSection from './sections/ShortCircuit';
import VoltageDropSection from './sections/VoltageDrop';
import PowerFactorSection from './sections/PowerFactor';
import GroundingSection from './sections/Grounding';
import IlluminanceSection from './sections/Illuminance';
import './v5.css';

type ModuleId = 'project' | 'sc' | 'vd' | 'pf' | 'gr' | 'il';

const MODULES: Array<{ id: ModuleId; no: string; label: string; sub: string }> = [
  { id: 'project', no: '00', label: '工程基本資料', sub: '封面資訊' },
  { id: 'sc', no: '01', label: '短路電流', sub: 'IEC 60909' },
  { id: 'vd', no: '02', label: '電壓降', sub: 'IEEE 141' },
  { id: 'pf', no: '03', label: '功因改善', sub: 'IEEE 141' },
  { id: 'gr', no: '04', label: '接地電阻', sub: 'IEEE 80 / 142' },
  { id: 'il', no: '05', label: '空間照度', sub: 'CNS 12112' },
];

function Shell() {
  const { state, setState } = useAppState();
  const [mod, setMod] = useState<ModuleId>('project');
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onExport = async () => {
    setExporting(true);
    try {
      const blob = await buildDocx(state);
      downloadBlob(blob, `${state.project.name || '電機工程'}_電氣系統設計計算書.docx`);
    } catch (e) {
      console.error(e);
      alert('匯出失敗，請查看主控台錯誤訊息。');
    } finally {
      setExporting(false);
    }
  };

  const onSave = () => {
    try {
      downloadSave(state);
    } catch (e) {
      console.error(e);
      alert('存檔失敗，請查看主控台錯誤訊息。');
    }
  };

  const onLoadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const next = parseSaveFile(await file.text());
      if (!confirm(`載入「${next.project.name || '未命名工程'}」將覆蓋目前資料，確定嗎？`)) return;
      setState(next);
    } catch (err) {
      alert(err instanceof Error ? err.message : '載入失敗。');
    } finally {
      e.target.value = '';
    }
  };

  const current = MODULES.find((m) => m.id === mod)!;

  return (
    <div className="v6">
      <aside className="v6-side">
        <div className="v6-side-title">計算模組</div>
        {MODULES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={'v6-nav' + (mod === m.id ? ' on' : '')}
            onClick={() => setMod(m.id)}
          >
            <span className="v6-nav-no">{m.no} — {m.sub}</span>
            <span className="v6-nav-label">{m.label}</span>
          </button>
        ))}
        <div className="v6-side-note">
          資料僅暫存於此瀏覽器，
          <br />
          清除瀏覽資料將一併移除。
        </div>
      </aside>

      <div className="v6-shell">
        <header className="v6-top">
          <div className="v6-brand">
            <span className="v6-logo">EE·CALC</span>
            <span className="v6-name">電機技師計算書系統</span>
            <span className="v6-proj">/ {state.project.name || '未命名工程'}</span>
          </div>
          <div className="v6-actions">
            <span className="v6-crumb">
              {current.no} — {current.label}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={onLoadFile}
            />
            <button className="v6-btn" onClick={() => fileRef.current?.click()}>載入</button>
            <button className="v6-btn" onClick={onSave}>存檔</button>
            <button className="v6-btn v6-btn-primary" onClick={onExport} disabled={exporting}>
              {exporting ? '產生中…' : '匯出 Word 計算書'}
            </button>
          </div>
        </header>

        <main className="v6-main">
          {mod === 'project' && <ProjectInfoSection />}
          {mod === 'sc' && <ShortCircuitSection />}
          {mod === 'vd' && <VoltageDropSection />}
          {mod === 'pf' && <PowerFactorSection />}
          {mod === 'gr' && <GroundingSection />}
          {mod === 'il' && <IlluminanceSection />}

          <footer className="v6-foot">
            <p>
              本程式由謝曜宇電機技師設計。計算依據：IEC 60909-0、IEEE Std 141、IEEE Std 80、
              IEEE Std 142、CNS 12112、屋內線路裝置規則。內建阻抗與照度資料為典型值，
              送審前請依實際設備銘牌與廠商資料核對。
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default function AppV5() {
  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  );
}
