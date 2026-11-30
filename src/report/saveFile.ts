import type { AppState } from '../state/AppState';
import { downloadBlob } from './buildDocx';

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
