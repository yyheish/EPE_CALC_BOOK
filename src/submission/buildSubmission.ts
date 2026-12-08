// ============================================================
// 送審資料產生器（四份獨立檔案）
// 送審圖說封面 / 自主檢查表 / 認定表 / 審驗紀錄單
// ============================================================

import {
  AlignmentType,
  BorderStyle,
  Document,
  PageBreak,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TableLayoutType,
  TextRun,
  WidthType,
} from 'docx';
import type { AppState, SubmissionInfo } from '../state/AppState';

const FONT = '標楷體';
const SIZE = 20;

type Lv = 'HV' | 'LV';
type Ans = 'yes' | 'no' | 'none' | 'notneeded' | 'have' | 'skip';

const box = (on: boolean) => (on ? '☑' : '☐');

function ansText(a: Ans, kind: 'yn' | 'have' = 'yn'): string {
  if (a === 'none') return '☑無此設備（下列免填）';
  if (a === 'notneeded') return '☑不需要';
  if (a === 'skip') return '';
  if (kind === 'have') return `${box(a === 'have')}有　${box(a === 'no')}否　☐不需要`;
  return `${box(a === 'yes')}是　${box(a === 'no')}否`;
}

function P(text: string, opt: { bold?: boolean; size?: number; align?: any; spacing?: number } = {}) {
  return new Paragraph({
    alignment: opt.align,
    spacing: { after: opt.spacing ?? 50 },
    children: [new TextRun({ text, font: FONT, bold: opt.bold, size: opt.size ?? SIZE })],
  });
}

function cell(text: string, opt: { bold?: boolean; width?: number; span?: number; align?: any } = {}) {
  return new TableCell({
    width: opt.width ? { size: opt.width, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: opt.span,
    margins: { top: 40, bottom: 40, left: 60, right: 60 },
    children: [
      new Paragraph({
        alignment: opt.align,
        children: [new TextRun({ text, font: FONT, bold: opt.bold, size: SIZE })],
      }),
    ],
  });
}

function multiCell(lines: string[], opt: { width?: number; bold?: boolean } = {}) {
  return new TableCell({
    width: opt.width ? { size: opt.width, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 40, bottom: 40, left: 60, right: 60 },
    children: lines.length
      ? lines.map((t) => new Paragraph({ spacing: { after: 10 }, children: [new TextRun({ text: t, font: FONT, bold: opt.bold, size: SIZE })] }))
      : [new Paragraph({ children: [new TextRun({ text: '', font: FONT, size: SIZE })] })],
  });
}

const BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
};

function doc(children: Array<Paragraph | Table>) {
  return new Document({
    sections: [
      {
        properties: { page: { margin: { top: 600, bottom: 600, left: 600, right: 600 } } },
        children,
      },
    ],
  });
}

// ---------------- 自主檢查表 ----------------

interface Line {
  t: string;
  ans?: Ans; // 未指定時依規則
  hv?: boolean; // 高壓專屬
  check?: boolean; // 重點審查 ✓
  blankBelow?: boolean; // 低壓時以下留空
}

interface Block {
  no: string;
  group: string;
  kind?: 'have';
  hv?: boolean;
  lines: Line[];
}

function blocks(lv: Lv, s: SubmissionInfo): Block[] {
  const arr: Block[] = [
    {
      no: '1', group: '文件資料', kind: 'have',
      lines: [
        { t: '● 檢附業主委託書（含設計及監造）', check: true },
        { t: '● 檢附建造執照影本', check: true },
        { t: '● 檢附有效期限內電機技師執業執照影本', check: true },
        { t: '● 檢附電機技師公會會員證明', check: true },
        { t: '● 檢附電機技師公會審驗紀錄單', check: true },
        { t: '● 檢附用電計畫核供函', ans: s.supplyLetter ? 'have' : 'notneeded', check: true },
        { t: '● 設計資料由電機技師簽名並蓋執業圖記', check: true },
        { t: '● 政府機關或公營事業用戶，由該政府機關或公營事業機構內電機技師設計及監造', ans: 'no', check: true },
        { t: '　　■ 檢附電機技師證書', ans: 'no' },
        { t: '　　■ 檢附機關證明文件', ans: 'no' },
        { t: '● 檢附有效期限內電器承裝業登記執照', ans: 'notneeded', check: true },
        { t: '● 檢附台灣區電氣工程工業同業公會會員證明單印鑑卡、越區印鑑卡及會員證書', ans: 'notneeded', check: true },
      ],
    },
    {
      no: '2', group: '目錄',
      lines: [
        { t: '● 檢附計算資料目錄' },
        { t: '● 檢附設計圖目錄' },
      ],
    },
    {
      no: '3', group: '電源線引接',
      lines: [
        { t: '● 檢附用電場所位置圖' },
        { t: '● 自備變電室配置圖', hv: true, check: true },
        { t: '● 標示比例或詳細尺寸', hv: true, blankBelow: true },
        { t: '● 檢附平面及斷面配置圖', hv: true, blankBelow: true },
      ],
    },
    {
      no: '4', group: '單線系統圖',
      lines: [
        { t: '● 檢附圖例說明' },
        { t: '● 註明受電電壓及供電方式', check: true },
        { t: '● 高壓變壓器標示', hv: true, check: true },
        { t: '　　■ 額定容量', hv: true },
        { t: '　　■ 變壓比', hv: true },
        { t: '　　■ 百分阻抗', hv: true },
        { t: '● 併聯發電機有下列標示：', hv: true, check: true },
        { t: '　　■ 額定容量', hv: true },
        { t: '　　■ 額定電壓', hv: true },
        { t: '　　■ 功率因數', hv: true },
        { t: '● 高壓電動機標示', hv: true },
        { t: '　　■ 額定容量', hv: true },
        { t: '　　■ 額定電壓', hv: true },
        { t: '● 各迴路導線安培容量足夠' },
        { t: '● 高壓斷路器標示', hv: true },
        { t: '　　■ 額定電壓', hv: true },
        { t: '　　■ 額定電流', hv: true },
        { t: '　　■ 啟斷電流或啟斷容量值', hv: true },
        { t: '● 高壓各斷路器檢討：', hv: true, check: true },
        { t: '　　■ 額定電壓、額定電流值與線路配合', hv: true },
        { t: '　　■ 啟斷電流或啟斷容量值符合故障電流計算檢討結果', hv: true },
        { t: '● 保護電驛用 CT 標示', hv: true, check: true },
        { t: '　　■ 準確等級', hv: true },
        { t: '　　■ 額定負擔', hv: true },
        { t: '　　■ 可選用匝比', hv: true },
        { t: '● 保護電驛標示', hv: true, check: true },
        { t: '　　■ 代號、跳脫之斷路器編號', hv: true },
        { t: '　　■ 裝置與電驛標置計算書及標置一覽表相符', hv: true },
        { t: '● 迴路標示' },
        { t: '　　■ 註明負載名稱' },
        { t: '　　■ 容量' },
        { t: '　　■ 相別及導線之種類' },
        { t: '　　■ 線徑' },
        { t: '　　■ 長度' },
        { t: '　　■ 配管種類及管徑' },
        { t: '● 詳細標示既設及增設或變更之設備' },
        { t: '● 註明電子式或數位式電驛之工作電源供應方式', check: true },
        { t: '● 屬預留未來回路加註非本次審查範圍' },
      ],
    },
    {
      no: '5', group: '既設高壓用電設備查對', hv: true,
      lines: [
        { t: '● 既設設備之規格與區營業處留存本公司檢驗登錄在案之用電設備相符', check: true },
        { t: '● 圖面上之既設設備標示清楚' },
        { t: '　　■ 既設高壓設備更換後須重新檢討保護協調', check: true },
      ],
    },
    {
      no: '6', group: '保護電驛與標置', hv: true,
      lines: [
        { t: '● 檢附保護協調曲線圖', check: true },
        { t: '● 檢附保護協調曲線圖標示', check: true },
        { t: '　　■ 變壓器激磁突入電流值', check: true },
        { t: '　　■ 破壞曲線', check: true },
        { t: '● 檢附保護電驛說明書', check: true },
        { t: '　　■ 檢附保護電驛完整說明書', check: true },
        { t: '　　■ 說明書含特性曲線', check: true },
        { t: '● 高壓主保護設備與本公司責任分界點保護設備動作時間之間隔是否符合「高壓用戶責任分界點保護協調設定原則」', check: true },
        { t: '● 最大故障電流超過 CT 二次側額定電流 20 倍', check: true },
        { t: '　　■ 依實際負擔值檢討準確度在規格範圍（±10%）內', check: true },
        { t: '● 保護電驛用之 CT，採用多匝比 CT', check: true },
        { t: '　　■ 二次側採用 5A 額定', check: true },
        { t: '　　■ 二次側採用 1A 額定並註明', check: true },
        { t: '● 保護電驛用之 PT 接自匯流排', check: true },
        { t: '● 電子式或數位式電驛之工作電源以直流電源供應並註明於單線圖上', check: true },
      ],
    },
    { no: '7', group: '昇位圖', lines: [{ t: '● 檢附高樓幹線昇位圖' }, { t: '　　□免附（5 層樓以下）' }] },
    {
      no: '8', group: '變電室裝置及高壓設備', hv: true,
      lines: [
        { t: '● 檢附自備變電室之平面配置圖及側視圖' },
        { t: '● 檢附責任分界點至低壓主開關箱之變、配電設備配置圖' },
        { t: '● 標示比例或詳細尺寸' },
        { t: '● 自備變電室設備前之工作空間符合「用戶用電設備裝置規則」規定' },
        { t: '● 工作空間上方未加掩護之帶電部份距地面高度符合「用戶用電設備裝置規則」規定' },
        { t: '● 裸導體間及裸導體與鄰近大地間之間隔符合「用戶用電設備裝置規則」規定' },
        { t: '● 為新設用戶' },
        { t: '● 為既設用戶汰換、增設主幹線之斷路器、變壓器等設備' },
      ],
    },
    { no: '9', group: '自備緊急電源', lines: [{ t: '● 裝置自備緊急電源者，依「用戶用電設備裝置規則」規定裝設雙投兩路用之開關設備或採用開關間有電氣的與機械上的互鎖裝置，使該戶於使用自備電源時能同時啟斷原由電業供應之電源', check: true }], },
    {
      no: '10', group: '故障電流計算',
      lines: [
        { t: '● 短路容量 11.4kV 以 250MVA、22.8kV 以 500MVA 基準計算各盤之故障電流值：' },
        { t: '● 高壓斷路器，X/R 超過 17 時，考慮直流成分效應，以對稱短路電流乘上乘數因數，以核對斷路器之額定對稱啟斷電流', hv: true },
        { t: '● 低壓斷路器，X/R 超過 6.6 時，考慮直流成分效應，以對稱短路電流乘上乘數因數，以核對斷路器之額定對稱啟斷電流' },
        { t: '● 單線系統圖之斷路器額定啟斷電流與故障電流計算結果相符' },
      ],
    },
    {
      no: '11', group: '電壓變動計算及檢討改善', hv: true,
      lines: [
        { t: '● 單具高壓電動機容量' },
        { t: '　　以 3kV 供電、超過 200 馬力' },
        { t: '　　以 11kV 供電、超過 400 馬力' },
        { t: '　　以 22kV 供電、超過 600 馬力' },
        { t: '● 高壓電動機之起動電流符合「用戶用電設備裝置規則」第 430 條規定' },
      ],
    },
    {
      no: '12', group: '計量電表裝置',
      lines: [
        { t: '● 為使用中央空調節系統之能源用戶，屬非生產性質且冷凍主機容量超過 100 馬力者', ans: 'no' },
        { t: '　　■ 依「中央空調節系統電表及線路裝置規則」規定裝置空調電表', ans: 'no' },
        { t: '● 繪製電表裝置位置', ans: 'no' },
        { t: '● 電表裝置符合「台電公司電表裝置位置原則」', ans: 'no' },
      ],
    },
    {
      no: '13', group: '接地系統設計',
      lines: [
        { t: '● 檢附接地系統平面配置圖' },
        { t: '● 檢附接地系統計算資料' },
        { t: '● 單線系統圖包括接地方式、接地導線、接地電阻等及接地設備應有之規格' },
        { t: '　　■ 依「用戶用電設備裝置規則」第一章第八節設計標準辦理', check: true },
      ],
    },
    {
      no: '14', group: '避雷器', hv: true,
      lines: [
        { t: '● 11.4kV 用戶責任分界點避雷器採用額定電壓 9kV' },
        { t: '● 22.8kV 用戶責任分界點避雷器採用額定電壓 18kV' },
      ],
    },
    {
      no: '15', group: '電壓降計算',
      lines: [
        { t: '● 低壓分路之電壓降均不超過標稱電壓百分之三' },
        { t: '● 幹線之電壓降均不超過標稱電壓百分之三' },
        { t: '　　■ 幹線及分路兩者合計不超過百分之五' },
      ],
    },
  ];

  return arr.map((b) => {
    const blk = b;
    blk.lines = blk.lines.map((ln) => {
      if (ln.ans) return ln;
      if (ln.blankBelow && lv === 'LV') return { ...ln, ans: 'skip' };
      if ((blk.hv || ln.hv) && lv === 'LV') return { ...ln, ans: 'none' };
      return { ...ln, ans: 'yes' as Ans };
    });
    return blk;
  });
}

function checklistTable(lv: Lv, s: SubmissionInfo): Table {
  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        cell('項次', { bold: true, width: 6, align: AlignmentType.CENTER }),
        cell('項目', { bold: true, width: 10, align: AlignmentType.CENTER }),
        cell('檢查項目細項', { bold: true, width: 56, align: AlignmentType.CENTER }),
        cell('自主檢查情形', { bold: true, width: 20, align: AlignmentType.CENTER }),
        cell('重點審查項目「註」', { bold: true, width: 8, align: AlignmentType.CENTER }),
      ],
    }),
  ];

  for (const b of blocks(lv, s)) {
    rows.push(
      new TableRow({
        children: [
          cell(b.no, { width: 6, align: AlignmentType.CENTER }),
          cell(b.group, { width: 10 }),
          multiCell(b.lines.map((l) => l.t), { width: 56 }),
          multiCell(b.lines.map((l) => ansText(l.ans ?? 'yes', b.kind)), { width: 20 }),
          multiCell(b.lines.map((l) => (l.check ? '✓' : '')), { width: 8 }),
        ],
      })
    );
  }

  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: BORDER, layout: TableLayoutType.FIXED, rows });
}

// ---------------- 認定表 ----------------

function recognitionTable(lv: Lv, s: SubmissionInfo, trKVA: number): Table {
  const yes = (v: boolean) => `${box(v)}是　${box(!v)}否`;
  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        cell('勾選', { bold: true, width: 8, align: AlignmentType.CENTER }),
        cell('編號', { bold: true, width: 7, align: AlignmentType.CENTER }),
        cell('認定項目', { bold: true, width: 65 }),
        cell('是／否', { bold: true, width: 20, align: AlignmentType.CENTER }),
      ],
    }),
  ];

  const add = (no: string, text: string, checked: boolean, tick: boolean) =>
    rows.push(
      new TableRow({
        children: [
          cell(tick ? '☑' : '', { width: 8, align: AlignmentType.CENTER }),
          cell(no, { width: 7, align: AlignmentType.CENTER }),
          multiCell([text], { width: 65 }),
          cell(yes(checked), { width: 20, align: AlignmentType.CENTER }),
        ],
      })
    );

  add('1', '依〝認定標準〞第五條第一款：契約容量在一百瓩以上。', lv === 'HV', true);
  add('1.1', '(一) 二萬二千伏特以上電壓之電力設備。', false, false);
  add('1.2', '(二) 變壓器容量合計超過五百千伏安。', lv === 'HV' && trKVA > 500, false);
  add('1.3', '(三) 二萬二千伏特電壓供電地區，供電電壓為二百二十／三百八十伏特。', lv === 'LV' && s.hvVoltage === '22.8', false);
  add('1.4', '(四) 電力設備或連接負載有影響電業供電品質之虞，包括電氣爐（電弧爐、電阻爐、感應爐或其他電氣爐）、電焊機或軋鋼馬達設備。', false, false);
  add('1.5', '(五) 用電場所屬用戶用電設備裝置規則規定存在爆炸性氣體、可燃性粉塵及可燃性纖維或飛絮之危險場所或製造儲存危險物料處所。', false, false);
  add('1.6', '(六) 公共場所或其他因用電性質特殊用戶，如發生停電將導致嚴重損害或引起危險，包括旅運航空站、旅運海港、車站、自來水廠、交通號誌、旅館、餐館、百貨公司、醫院、學校、機關、劇院或其他娛樂場所。', s.publicBuilding, false);
  add('2', '依〝認定標準〞第五條第二款：六層以上之建築物用電設備。', s.sixFloors, false);
  add('3', '依〝認定標準〞第六條：其他法令另定有電業設備工程及用戶用電設備工程之電機技師或相關專業技師設計監造之範圍者，並應依其規定辦理：', false, false);

  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: BORDER, layout: TableLayoutType.FIXED, rows });
}

function trTotal(state: AppState): number {
  let sum = 0;
  for (const g of state.scGroups) for (const seg of g.segments) if (seg.kind === 'transformer') sum += Number(seg.trKVA) || 0;
  return sum;
}

// ---------------- 各文件 ----------------

export async function buildCoverDocx(state: AppState): Promise<Blob> {
  const s = state.submission;
  const p = state.project;
  const children: Array<Paragraph | Table> = [];

  for (let vol = 1; vol <= 3; vol++) {
    if (vol > 1) children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(P('電力設備工程送審圖說', { bold: true, size: 36, align: AlignmentType.CENTER, spacing: 200 }));
    children.push(P('', { spacing: 160 }));

    const rows: TableRow[] = [
      new TableRow({ children: [cell('類別', { bold: true, width: 22 }), cell(`${box(s.coverCategory === '新建')}新建　${box(s.coverCategory === '建築物')}建築物　${box(s.coverCategory === '工廠')}工廠　${box(s.coverCategory === '變更設計')}變更設計　${box(s.coverCategory === '其他')}其他`, { width: 78 })] }),
      new TableRow({ children: [cell('工程名稱', { bold: true, width: 22 }), cell(p.name || '', { width: 78 })] }),
      new TableRow({ children: [cell('建造執照字號', { bold: true, width: 22 }), cell(s.buildingPermit || '', { width: 78 })] }),
      new TableRow({ children: [cell('事業機關受理編號', { bold: true, width: 22 }), cell('', { width: 78 })] }),
      new TableRow({ children: [cell('執業機構名稱', { bold: true, width: 22 }), cell(s.firm || '', { width: 78 })] }),
      new TableRow({ children: [cell('執業電機技師', { bold: true, width: 22 }), cell(p.engineer || '', { width: 78 })] }),
      new TableRow({ children: [cell('執業機構地址', { bold: true, width: 22 }), cell(s.firmAddress || '', { width: 78 })] }),
      new TableRow({ children: [cell('聯絡電話', { bold: true, width: 22 }), cell(s.phone || '', { width: 78 })] }),
      new TableRow({ children: [cell('傳真', { bold: true, width: 22 }), cell(s.fax || '', { width: 78 })] }),
      new TableRow({ children: [cell('聯絡人', { bold: true, width: 22 }), cell(s.contact || '', { width: 78 })] }),
    ];
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: BORDER, layout: TableLayoutType.FIXED, rows }));
    children.push(P('', { spacing: 240 }));
    children.push(P(`圖說編號：第 ${vol} 冊　共 ______ 冊`, { size: 24 }));
    children.push(P('', { spacing: 160 }));
    children.push(P('中華民國電機技師公會', { align: AlignmentType.CENTER, size: 26 }));
    children.push(P(p.date || '', { align: AlignmentType.CENTER, size: 24 }));
  }

  return Packer.toBlob(doc(children));
}

export async function buildChecklistDocx(state: AppState): Promise<Blob> {
  const s = state.submission;
  const p = state.project;
  const children: Array<Paragraph | Table> = [
    P('附表3', { size: 20, align: AlignmentType.RIGHT }),
    P('送審設計資料自主檢查表', { bold: true, size: 32, align: AlignmentType.CENTER, spacing: 160 }),
    P(`設計技師（或電器承裝業）：${p.engineer || ''}（簽名、蓋章）`, { size: 22, spacing: 160 }),
    checklistTable(s.voltageLevel, s),
    P('', { spacing: 100 }),
    P('註：重點審查項目係依能源局頒布之「用戶用電設備檢驗辦法」規定之項目。', { size: 16 }),
  ];
  return Packer.toBlob(doc(children));
}

export async function buildRecognitionDocx(state: AppState): Promise<Blob> {
  const s = state.submission;
  const p = state.project;
  const children: Array<Paragraph | Table> = [
    P('附件4', { size: 20, align: AlignmentType.RIGHT }),
    P('用戶用電設備設計及監造範圍認定表', { bold: true, size: 30, align: AlignmentType.CENTER, spacing: 160 }),
    P(`工程名稱：${p.name || ''}`, { size: 22 }),
    P('本用戶用電設備設計及監造範圍認定表係依據經濟部能源局中華民國 108 年 4 月 15 日經能字第 10804601640 號令公佈「電業設備用戶用電設備工程設計及監造範圍認定標準」劃定。', { size: 16, spacing: 100 }),
    recognitionTable(s.voltageLevel, s, trTotal(state)),
    P('', { spacing: 160 }),
    P(`技師簽名並加蓋執業圖記：${p.engineer || ''}`, { size: 22 }),
    P(`填表日期：${p.date || ''}`, { size: 22 }),
  ];
  return Packer.toBlob(doc(children));
}

export async function buildAuditDocx(state: AppState): Promise<Blob> {
  const s = state.submission;
  const p = state.project;
  const supply =
    s.voltageLevel === 'HV'
      ? `高壓供電（${s.hvVoltage === '22.8' ? '22.8kV' : '11.4kV'}）`
      : '低壓供電（1 相 3 線 110/220V、3 相 4 線 220/380V）';

  const children: Array<Paragraph | Table> = [
    P('中華民國電機技師公會', { size: 20, align: AlignmentType.CENTER }),
    P('電力工程設計審驗紀錄單', { bold: true, size: 30, align: AlignmentType.CENTER, spacing: 100 }),
    P('（簽證部份影印無效）', { size: 16, align: AlignmentType.CENTER, spacing: 160 }),
  ];

  const rows: TableRow[] = [
    new TableRow({ children: [cell('工程名稱', { bold: true, width: 20 }), cell(p.name || '', { width: 80 })] }),
    new TableRow({ children: [cell('委託人', { bold: true, width: 20 }), cell(p.owner || '', { width: 80 })] }),
    new TableRow({ children: [cell('工程地點', { bold: true, width: 20 }), cell(p.location || '', { width: 80 })] }),
    new TableRow({ children: [cell('受託人', { bold: true, width: 20 }), cell(`${p.engineer || ''} 電機技師`, { width: 80 })] }),
    new TableRow({ children: [cell('建照號碼', { bold: true, width: 20 }), cell(s.buildingPermit || '', { width: 80 })] }),
    new TableRow({ children: [cell('執業機構名稱', { bold: true, width: 20 }), cell(s.firm || '', { width: 80 })] }),
    new TableRow({ children: [cell('總樓地板面積', { bold: true, width: 20 }), cell(s.floorArea || '', { width: 80 })] }),
    new TableRow({ children: [cell('聯絡電話', { bold: true, width: 20 }), cell(s.phone || '', { width: 80 })] }),
  ];
  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: BORDER, layout: TableLayoutType.FIXED, rows }));
  children.push(P('', { spacing: 100 }));
  children.push(P('本案電力工程設計資料，由本電機技師依法簽證負責。', { size: 22 }));
  children.push(P(`${box(true)}本電力工程圖說同意由電機技師公會審驗　　${box(false)}本電力工程圖說逕送電業審驗`, { size: 20 }));
  children.push(P('', { spacing: 100 }));
  children.push(P('技師填寫資料', { bold: true, size: 22 }));
  children.push(P(`類別：${box(s.buildingType === '新建')}新建　${box(s.buildingType === '增建')}增建　${box(s.buildingType === '改建')}改建　${box(s.buildingType === '變更設計')}變更設計　${box(s.buildingType === '變更用途')}變更用途　${box(s.buildingType === '其它')}其它`, { size: 18 }));
  children.push(P(`供電方式：${supply}`, { size: 20 }));
  children.push(P('', { spacing: 100 }));
  children.push(P('變壓器容量（kVA）', { bold: true, size: 20 }));
  const trRows: TableRow[] = [
    new TableRow({ children: ['', '既設', '拆（廢）除', '增（新）設', '總計'].map((t, i) => cell(t, { bold: true, width: i === 0 ? 20 : 20, align: AlignmentType.CENTER })) }),
    new TableRow({ children: ['普高變壓器容量', '', '', '', ''].map((t, i) => cell(t, { width: 20, align: i === 0 ? undefined : AlignmentType.CENTER })) }),
    new TableRow({ children: ['特高變壓器容量', '', '', '', ''].map((t, i) => cell(t, { width: 20, align: i === 0 ? undefined : AlignmentType.CENTER })) }),
  ];
  children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: BORDER, layout: TableLayoutType.FIXED, rows: trRows }));
  children.push(P('', { spacing: 100 }));
  children.push(P('審查項目（由公會填寫）', { bold: true, size: 20 }));
  const items = [
    '附有當年度會員證。',
    '附有委託（契約）書。',
    '附有建造執照影本。',
    '圖說技師事務所抬頭及技師簽名蓋章與會員證一致。',
    '送審資料是否齊全。',
    '故障電流檢討。',
    '電壓降檢討。',
    '功率因數檢討。',
    '照度檢討。',
    '接地檢討。',
    '保護協調檢討（責任分界點後之用戶側）。',
    '用電保護（保護開關、IC 等）是否符合規定。',
    '電壓閃爍檢討（有遽變負載者）。',
    '諧波電流檢討（有諧波源者）。',
    '自備緊急電源。',
    '太陽光電發電系統（含變流器）。',
    '太陽光電發電系統（含微變流器）。',
    '其他。',
  ];
  for (const t of items) children.push(P(`☐ ${t}`, { size: 18 }));
  children.push(P('附註：☐ 表示該項目不需要；（表示符合規定；（表示不符合規定或資料不齊全。', { size: 16 }));
  children.push(P('', { spacing: 160 }));
  children.push(P(`電機技師：${p.engineer || ''}　　　日期：${p.date || ''}`, { size: 22 }));
  children.push(P('電機技師簽名並加蓋執業圖記及修正／騎縫章', { size: 16 }));

  return Packer.toBlob(doc(children));
}

export interface SubmissionFile {
  name: string;
  blob: Blob;
}

export async function buildSubmissionFiles(state: AppState): Promise<SubmissionFile[]> {
  const base = state.project.name || '電機工程';
  return [
    { name: `${base}_送審圖說.docx`, blob: await buildCoverDocx(state) },
    { name: `${base}_自主檢查表.docx`, blob: await buildChecklistDocx(state) },
    { name: `${base}_認定表.docx`, blob: await buildRecognitionDocx(state) },
    { name: `${base}_審驗紀錄單.docx`, blob: await buildAuditDocx(state) },
  ];
}
