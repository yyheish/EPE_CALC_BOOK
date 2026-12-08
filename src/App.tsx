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
import ProtectionSection from './sections/Protection';
import SubmissionSection from './sections/Submission';

type ModuleId = 'project' | 'sc' | 'vd' | 'pf' | 'gr' | 'il' | 'protection' | 'sub';

const MODULES: Array<{ id: ModuleId; no: string; label: string; sub: string }> = [
  { id: 'project', no: '00', label: '工程基本資料', sub: '封面資訊' },
  { id: 'sc', no: '01', label: '短路電流', sub: 'IEC 60909' },
  { id: 'vd', no: '02', label: '電壓降', sub: 'IEEE 141' },
  { id: 'pf', no: '03', label: '功因改善', sub: 'IEEE 141' },
  { id: 'gr', no: '04', label: '接地電阻', sub: 'IEEE 80 / 142' },
  { id: 'il', no: '05', label: '空間照度', sub: 'CNS 12112' },
  { id: 'protection', no: '06', label: '保護協調', sub: 'CO / LCO / TCC' },
  { id: 'sub', no: '07', label: '送審資料', sub: '台電／公會' },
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
    <div className="min-h-screen bg-[#f2f2f2] text-neutral-900">
      {/* ===== Header ===== */}
      <header className="sticky top-0 z-30 border-b border-neutral-900 bg-[#f2f2f2]/95 backdrop-blur">
        <div className="flex items-center justify-between gap-3 h-14 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-[10px] font-bold tracking-[0.22em] uppercase border border-neutral-900 px-1.5 py-0.5 select-none">
              EE·CALC
            </span>
            <h1 className="truncate text-[15px] sm:text-[17px] font-bold tracking-tight">
              電機技師計算書系統
            </h1>
            <span className="hidden md:inline font-mono text-[11px] text-neutral-400 truncate">
              / {state.project.name}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline font-mono text-[11px] text-neutral-500 whitespace-nowrap mr-2">
              {current.no} — {current.label}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={onLoadFile}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[44px] px-3 sm:px-4 border border-neutral-900 text-[13px] font-bold tracking-[0.08em] hover:bg-neutral-900 hover:text-white transition-colors"
            >
              載入
            </button>
            <button
              type="button"
              onClick={onSave}
              className="min-h-[44px] px-3 sm:px-4 border border-neutral-900 text-[13px] font-bold tracking-[0.08em] hover:bg-neutral-900 hover:text-white transition-colors"
            >
              存檔
            </button>
            <button
              type="button"
              onClick={onExport}
              disabled={exporting}
              className="min-h-[44px] px-4 sm:px-6 bg-neutral-900 text-white text-[13px] font-bold tracking-[0.08em] hover:bg-neutral-700 disabled:opacity-50 transition-colors"
            >
              {exporting ? '產生中…' : '匯出 Word 計算書'}
            </button>
          </div>
        </div>
        {/* 手機版模組導覽（橫向捲動） */}
        <nav className="lg:hidden border-t border-neutral-300 overflow-x-auto">
          <div className="flex min-w-max">
            {MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMod(m.id)}
                className={
                  'min-h-[48px] px-4 text-[13px] font-semibold whitespace-nowrap border-b-2 transition-colors ' +
                  (mod === m.id ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-400')
                }
              >
                <span className="font-mono text-[10px] mr-1.5 text-neutral-400">{m.no}</span>
                {m.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      {/* ===== Body：深色側欄 + 主內容 ===== */}
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* 桌機版深色側欄（全高固定） */}
        <aside className="hidden lg:block">
          <nav className="sticky top-14 h-[calc(100vh-3.5rem)] flex flex-col bg-neutral-900 text-neutral-400 overflow-y-auto">
            <p className="px-4 pt-4 pb-2 font-mono text-[10px] tracking-[0.22em] uppercase text-neutral-500">
              計算模組
            </p>
            {MODULES.map((m) => {
              const on = mod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMod(m.id)}
                  className={
                    'w-full text-left px-4 py-3 border-l-2 transition-colors ' +
                    (on
                      ? 'border-amber-400 bg-neutral-800 text-white'
                      : 'border-transparent hover:bg-neutral-800/60 hover:text-neutral-200')
                  }
                >
                  <span className={'block font-mono text-[10px] tracking-[0.18em] ' + (on ? 'text-amber-400' : 'text-neutral-500')}>
                    {m.no} — {m.sub}
                  </span>
                  <span className="block text-[15px] font-bold mt-0.5">{m.label}</span>
                </button>
              );
            })}
            <div className="mt-auto px-4 py-3 border-t border-neutral-800">
              <p className="text-[10px] leading-relaxed text-neutral-500">
                資料僅暫存於此瀏覽器，
                <br />
                清除瀏覽資料將一併移除。
              </p>
            </div>
          </nav>
        </aside>

        {/* 主內容 */}
        <main className="min-w-0 px-4 sm:px-6 py-6 sm:py-8 max-w-[1200px]">
          {mod === 'project' && <ProjectInfoSection />}
          {mod === 'sc' && <ShortCircuitSection />}
          {mod === 'vd' && <VoltageDropSection />}
          {mod === 'pf' && <PowerFactorSection />}
          {mod === 'gr' && <GroundingSection />}
          {mod === 'il' && <IlluminanceSection />}
          {mod === 'protection' && <ProtectionSection />}
          {mod === 'sub' && <SubmissionSection />}

          <footer className="mt-10 pt-5 border-t border-neutral-300 pb-10">
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              本程式由謝曜宇電機技師設計。
              計算依據：IEC 60909-0、IEEE Std 141、IEEE Std 80、IEEE Std 142、CNS 12112、屋內線路裝置規則。
              內建阻抗與照度資料為典型值，送審前請依實際設備銘牌與廠商資料核對。
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  );
}
