// 送審資料產生器：直接填原檔模板，不重畫任何表格
import type { AppState } from '../state/AppState';

const enc = new TextEncoder();
const dec = new TextDecoder();

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Entry { name: string; data: Uint8Array }

async function unzip(buf: ArrayBuffer): Promise<Entry[]> {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ZIP 格式錯誤');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const out: Entry[] = [];
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(off, true) !== 0x02014b50) throw new Error('ZIP 目錄錯誤');
    const method = dv.getUint16(off + 10, true);
    const csize = dv.getUint32(off + 20, true);
    const nlen = dv.getUint16(off + 28, true);
    const elen = dv.getUint16(off + 30, true);
    const clen = dv.getUint16(off + 32, true);
    const lho = dv.getUint32(off + 42, true);
    const name = dec.decode(u8.subarray(off + 46, off + 46 + nlen));
    const lnlen = dv.getUint16(lho + 26, true);
    const lelen = dv.getUint16(lho + 28, true);
    const start = lho + 30 + lnlen + lelen;
    const raw = u8.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw;
    else if (method === 8) {
      const ds = new DecompressionStream('deflate-raw');
      const stream = new Blob([raw]).stream().pipeThrough(ds);
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error('不支援的壓縮方式 ' + method);
    out.push({ name, data });
    off += 46 + nlen + elen + clen;
  }
  return out;
}

function zip(entries: Entry[]): Blob {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const crc = crc32(e.data);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, e.data.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    locals.push(lh, e.data);

    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, e.data.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    centrals.push(ch);
    offset += lh.length + e.data.length;
  }
  const csize = centrals.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, csize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, eocd] as unknown as BlobPart[], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function fill(template: string, tokens: Record<string, string>): Promise<Blob> {
  const res = await fetch(template);
  if (!res.ok) throw new Error('找不到模板 ' + template);
  const entries = await unzip(await res.arrayBuffer());
  const doc = entries.find((e) => e.name === 'word/document.xml');
  if (!doc) throw new Error('模板缺少 document.xml');
  let xml = dec.decode(doc.data);
  for (const [k, v] of Object.entries(tokens)) xml = xml.split(k).join(esc(v));
  doc.data = enc.encode(xml);
  return zip(entries);
}

export interface SubmissionFile { name: string; blob: Blob }

export async function buildSubmissionFiles(state: AppState): Promise<SubmissionFile[]> {
  const p = state.project;
  const s = state.submission;
  const hv = s.voltageLevel === 'HV';
  const base: Record<string, string> = {
    '{{PROJECT}}': p.name || '',
    '{{LOCATION}}': p.location || '',
    '{{OWNER}}': p.owner || '',
    '{{ENGINEER}}': p.engineer || '',
    '{{LICENSE}}': p.licenseNo || '',
    '{{DATE}}': p.date || '',
    '{{PERMIT}}': s.buildingPermit || '',
    '{{FIRM}}': s.firm || '',
    '{{ADDR}}': s.firmAddress || '',
    '{{TEL}}': s.phone || '',
    '{{FAX}}': s.fax || '',
    '{{CONTACT}}': s.contact || '',
    '{{AREA}}': s.floorArea || '',
    '{{HV}}': hv ? '☑' : '☐',
    '{{LV}}': hv ? '☐' : '☑',
  };
  const b = state.project.name || '電機工程';
  return [
    { name: `${b}_送審圖說.docx`, blob: await fill('templates/01_送審圖說.docx', base) },
    { name: `${b}_自主檢查表.docx`, blob: await fill('templates/02_自主檢查表.docx', base) },
    { name: `${b}_認定表.docx`, blob: await fill('templates/03_認定表.docx', base) },
    { name: `${b}_審驗紀錄單.docx`, blob: await fill('templates/04_審驗紀錄單.docx', base) },
  ];
}
