import { defaultState, type AppState } from '../state/AppState';
import { downloadBlob } from './buildDocx';
import { normalizeProtection } from '../calc/protection';

/** 存檔格式識別與版本，供日後載入時判斷相容性 */
export const SAVE_FORMAT = 'ee-calc-book';
export const SAVE_VERSION = 1;

/** 移除 Windows 檔名不允許的字元，並限制長度 */
export function sanitizeFileName(input: string): string {
  const cleaned = (input || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  return cleaned.slice(0, 80) || '未命名工程';
}

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** 檔名：<案件名稱>_存檔_YYYYMMDD-HHmm.json */
export function saveFileName(projectName: string, date = new Date()): string {
  return `${sanitizeFileName(projectName)}_存檔_${stamp(date)}.json`;
}

export interface SaveFile {
  format: string;
  version: number;
  savedAt: string;
  projectName: string;
  state: AppState;
}

export function buildSaveFile(state: AppState, date = new Date()): SaveFile {
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: date.toISOString(),
    projectName: state.project?.name ?? '',
    state,
  };
}

/** 觸發瀏覽器下載存檔，回傳實際檔名 */
export function downloadSave(state: AppState): string {
  const file = buildSaveFile(state);
  const name = saveFileName(file.projectName);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  downloadBlob(blob, name);
  return name;
}

/** 解析存檔文字，驗證後回傳可用的 AppState（缺少的欄位以預設值補齊） */
export function parseSaveFile(text: string): AppState {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('檔案不是有效的 JSON。');
  }
  if (!raw || typeof raw !== 'object') throw new Error('存檔內容格式不正確。');

  const obj = raw as Partial<SaveFile> & Record<string, unknown>;
  if (obj.format !== SAVE_FORMAT) throw new Error('這不是本程式的存檔檔。');
  if (typeof obj.version !== 'number') throw new Error('存檔缺少版本資訊。');
  if (obj.version > SAVE_VERSION) {
    throw new Error(`存檔版本 ${obj.version} 高於本程式支援的 ${SAVE_VERSION}，請更新程式。`);
  }

  const s = obj.state as Partial<AppState> | undefined;
  if (!s || typeof s !== 'object') throw new Error('存檔內容缺少 state。');
  if (!s.project || typeof s.project !== 'object') throw new Error('存檔缺少工程基本資料。');

  return {
    ...defaultState,
    ...s,
    project: { ...defaultState.project, ...s.project },
    submission: { ...defaultState.submission, ...(s.submission ?? {}) },
    scGroups: Array.isArray(s.scGroups) ? s.scGroups : defaultState.scGroups,
    vd: s.vd && Array.isArray(s.vd.groups) ? s.vd : defaultState.vd,
    pf: Array.isArray(s.pf) ? s.pf : defaultState.pf,
    pfHV: s.pfHV ?? null,
    grNets: Array.isArray(s.grNets) ? s.grNets : defaultState.grNets,
    rooms: Array.isArray(s.rooms) ? s.rooms : defaultState.rooms,
    overview: { ...defaultState.overview, ...(s.overview ?? {}) },
    protection: normalizeProtection(s.protection),
  };
}
