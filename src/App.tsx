import { useState } from 'react';
import { AppStateProvider, useAppState } from './state/AppState';
import { buildDocx, downloadBlob } from './report/buildDocx';
import { downloadSave } from './report/saveFile';
import ProjectInfoSection from './sections/ProjectInfo';
import ShortCircuitSection from './sections/ShortCircuit';
import VoltageDropSection from './sections/VoltageDrop';
import PowerFactorSection from './sections/PowerFactor';
import GroundingSection from './sections/Grounding';
import IlluminanceSection from './sections/Illuminance';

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
  const { state } = useAppState();
  const [mod, setMod] = useState<ModuleId>('project');
  const [exporting, setExporting] = useState(false);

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

  return (
    <div className="min-h-screen bg-[#f2f2f2] text-neutral-900">
      {/* ===== Header ===== */}
      <header className="sticky top-0 z-30 border-b border-neutral-900 bg-[#f2f2f2]/95 backdrop-blur">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 h-14 sm:h-16">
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
              <span className="hidden lg:inline text-[11px] text-neutral-400 whitespace-nowrap">
                ｜本程式由謝曜宇電機技師設計
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onSave}
                className="min-h-[44px] px-4 border border-neutral-900 text-[13px] font-bold tracking-[0.08em] hover:bg-neutral-900 hover:text-white transition-colors"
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

      {/* ===== Body ===== */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 sm:py-8 lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8">
        {/* 桌機版側欄 */}
        <aside className="hidden lg:block">
          <nav className="sticky top-24 border border-neutral-300 bg-white">
            {MODULES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMod(m.id)}
                className={
                  'w-full text-left px-4 py-3.5 border-b border-neutral-200 last:border-b-0 transition-colors group ' +
                  (mod === m.id ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-50')
                }
              >
                <span className={'block font-mono text-[10px] tracking-[0.2em] ' + (mod === m.id ? 'text-neutral-400' : 'text-neutral-400')}>
                  {m.no} — {m.sub}
                </span>
                <span className="block text-[15px] font-bold mt-0.5">{m.label}</span>
              </button>
            ))}
            <div className="px-4 py-3 bg-neutral-50 border-t border-neutral-200">
              <p className="text-[10px] leading-relaxed text-neutral-400">
                資料僅暫存於此瀏覽器，
                <br />
                清除瀏覽資料將一併移除。
              </p>
            </div>
          </nav>
        </aside>

        {/* 主內容 */}
        <main className="min-w-0">
          {mod === 'project' && <ProjectInfoSection />}
          {mod === 'sc' && <ShortCircuitSection />}
          {mod === 'vd' && <VoltageDropSection />}
          {mod === 'pf' && <PowerFactorSection />}
          {mod === 'gr' && <GroundingSection />}
          {mod === 'il' && <IlluminanceSection />}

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
