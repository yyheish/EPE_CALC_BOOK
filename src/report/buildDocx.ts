// ============================================================
// Word 計算書產生器
// - 封面 + 自動目錄（TOC 欄位，含各章節頁碼，Word 開啟時自動更新）
// - 章節：一、短路電流（高壓/低壓自動分頁）二、電壓降（高壓/低壓自動分頁）
//         三、接地電阻 四、空間照度
// ============================================================

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  PageBreak,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { AppState } from '../state/AppState';
import { calcShortCircuit, TAIPOWER_SC_MVA, SC_ROOT, LV_SCHEMES, type UpstreamRef } from '../calc/shortCircuit';
import { calcVoltageDrop, CIRCUIT_INFO, FEEDER_ROOT, FEEDER_ROOT_LV } from '../calc/voltageDrop';
import { calcGroundNet } from '../calc/grounding';
import { calcPFPanel, calcPFHV, PF_BEFORE, PF_LIGHT, PF_AFTER } from '../calc/powerFactor';
import { calcRoom } from '../calc/illuminance';
import { conductorById, WHOLE_UNIT_SPACE } from '../data/electricalData';
import { actualSetting, calcRelay, calcTransformer, protectionHasContent, relayCurve, type CurvePoint } from '../calc/protection';
import { buildTccSeries, drawTccChart } from '../calc/protectionChart';
import { overviewParagraphs } from './overview';

const FONT_EA = '標楷體';
const FONT_LATIN = 'Times New Roman';
const FONT_MONO = 'Consolas';

const n2 = (v: number) => (isFinite(v) ? v.toFixed(2) : '—');
const n3 = (v: number) => (isFinite(v) ? v.toFixed(3) : '—');
const n4 = (v: number) => (isFinite(v) ? v.toFixed(4) : '—');
const nSetting = (v: number) => (isFinite(v) ? String(Number(v.toFixed(6))) : '—');

function p(text: string, opts: { bold?: boolean; size?: number; mono?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; spaceAfter?: number } = {}) {
  return new Paragraph({
    alignment: opts.align,
    spacing: { after: opts.spaceAfter ?? 120, line: 340 },
    children: [
      new TextRun({
        text,
        bold: opts.bold,
        size: opts.size ?? 24,
        font: opts.mono ? { ascii: FONT_MONO, hAnsi: FONT_MONO, eastAsia: FONT_EA } : { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA },
      }),
    ],
  });
}

function h1(text: string, pageBreak = false) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    pageBreakBefore: pageBreak,
    spacing: { before: 240, after: 200 },
    children: [new TextRun({ text, bold: true, size: 32, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } })],
  });
}

function h2(text: string, pageBreak = false) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    pageBreakBefore: pageBreak,
    spacing: { before: 200, after: 160 },
    children: [new TextRun({ text, bold: true, size: 28, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } })],
  });
}

function mono(lines: string[]) {
  return lines.map((l) => p(l, { mono: true, size: 20, spaceAfter: 40 }));
}

const cellBorder = { style: BorderStyle.SINGLE, size: 2, color: '666666' };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function cell(text: string, opts: { bold?: boolean; width?: number; header?: boolean } = {}) {
  return new TableCell({
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    borders,
    shading: opts.header ? { fill: 'EFEFEF' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold: opts.bold ?? opts.header,
            size: 20,
            font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA },
          }),
        ],
      }),
    ],
  });
}

function dataTable(header: string[], rows: string[][], widths?: number[]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ tableHeader: true, children: header.map((t, i) => cell(t, { header: true, width: widths?.[i] })) }),
      ...rows.map((r) => new TableRow({ children: r.map((t, i) => cell(t, { width: widths?.[i] })) })),
    ],
  });
}

function gap() {
  return new Paragraph({ spacing: { after: 120 }, children: [] });
}

function chartPng(state: AppState): { data: Uint8Array; width: number; height: number } | null {
  if (typeof document === 'undefined') return null;
  const series = buildTccSeries(state.protection);
  if (!series.length) return null;
  const canvas = document.createElement('canvas');
  drawTccChart(canvas, series, state.project.name);
  const binary = atob(canvas.toDataURL('image/png').split(',')[1]);
  return {
    data: Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    width: canvas.width,
    height: canvas.height,
  };
}
function pointRows(points: CurvePoint[]): string[][] {
  return points.map((p, i) => [String(i + 1), n2(p.i), String(p.t)]);
}

export async function buildDocx(state: AppState): Promise<Blob> {
  const { project, scGroups, vd, pf, pfHV, grNets, rooms } = state;

  // ---------- 計算 ----------
  const scResults = (() => {
    const out: Array<{ group: (typeof scGroups)[number]; result: ReturnType<typeof calcShortCircuit> }> = [];
    const knownNodes = new Map<string, UpstreamRef>();
    for (const g of scGroups) {
      const firstTr = g.segments.find((x) => x.kind === 'transformer');
      const upstream = firstTr ? knownNodes.get(firstTr.fromNode.trim()) ?? null : null;
      const result = calcShortCircuit(g.settings, g.segments, g.nodes, g.motor, upstream, upstream ? null : g.lvScheme ?? null);
      out.push({ group: g, result });
      for (const n of result.nodes) {
        if (n.name === SC_ROOT) continue; // 責分點為各組共用起點，不作跨組引用
        knownNodes.set(n.name, { node: n.name, voltageV: n.voltageV, r: n.zGrid.r, x: n.zGrid.x });
      }
    }
    return out;
  })();
  const grResults = grNets.map(calcGroundNet);
  const roomResults = rooms.map(calcRoom);

  const children: (Paragraph | Table | TableOfContents)[] = [];

  // ================= 封面 =================
  const coverParas = (breakAfter: boolean): Paragraph[] => [
    new Paragraph({ spacing: { before: 2400 }, children: [] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 480 },
      children: [new TextRun({ text: '電 氣 系 統 設 計 計 算 書', bold: true, size: 56, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 1600 },
      children: [],
    }),
    ...[
      ['工 程 名 稱', project.name],
      ['業　　　主', project.owner],
      ['工 程 地 點', project.location],
      ['電 機 技 師', project.engineer],
      ['執 照 字 號', project.licenseNo],
      ['計 算 日 期', project.date],
    ].map(
      ([k, v]) =>
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: [
            new TextRun({ text: `${k}：`, bold: true, size: 28, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } }),
            new TextRun({ text: v || '　', size: 28, underline: {}, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } }),
          ],
        })
    ),
    ...(breakAfter ? [new Paragraph({ children: [new PageBreak()] })] : []),
  ];

  children.push(...coverParas(true));

  // ================= 目錄 =================
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 320 },
      children: [new TextRun({ text: '目　　錄', bold: true, size: 40, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } })],
    }),
    new TableOfContents('Table of Contents', { hyperlink: true, headingStyleRange: '1-2' }),
    new Paragraph({ children: [new PageBreak()] })
  );

  // ================= 工程概要及說明 =================
  children.push(h1('一、工程概要及說明'));
  overviewParagraphs(state).forEach((line) => children.push(p(line, { size: 24, spaceAfter: 180 })));

  // ================= 一、短路電流 =================
  children.push(h1('二、短路電流計算', true));
  children.push(p('1. 計算依據：IEC 60909-0，全標么（per-unit）制計算。電網阻抗 Z_Q(pu) = S_base/S″kQ；線路 Z(pu) = Z(Ω)×S_base/V_base²；變壓器 Z_T(pu) = %Z/100×S_base/S_rT（K_T 修正可選）。', { size: 22 }));
  children.push(p('2. 計算方法：I″k = c·I_base/Z_total(pu)，三相系統 I_base = S_base/(√3·V_fault)，單相系統 I_base = S_base/V_fault。馬達群貢獻 I″k_M = c·I_base/Z_M，Z_M = 1/(I_LR/I_rM)×S_base/S_M，與電網側相加（保守，掛載點下游不衰減）。高壓側計及全場馬達時，Z_M 另串聯最大變壓器阻抗 Z_T = %Z/100×S_base/S_rT（簡化保守等效）。台電低壓供電案件，受電點前之台電配電變壓器阻抗依選定供電方案內建，自變壓器二次側起算。', { size: 22 }));
  children.push(p('3. 導體電阻溫度基準：電纜與匯流排均採 20°C 電阻，不另作高溫加成；自訂 R 亦應輸入 20°C 數值。內建匯流排表值按 R20 資料基準使用；若實際廠牌型錄僅提供其他溫度或運轉狀態阻抗，應先確認資料基準，不得直接視為 R20。', { size: 22 }));

  scResults.forEach(({ group, result }, gi) => {
    const s = group.settings;
    const scMVA = TAIPOWER_SC_MVA[s.sysKV];
    const lvSch = group.lvScheme && !result.startIsUpstream ? LV_SCHEMES[group.lvScheme] : null;
    children.push(h2(`2.${gi + 1} ${group.name || `短路計算 ${gi + 1}`}`, gi > 0));
    children.push(p('(1) 電網與基準', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '數值'],
        [
          ['台電配電網電壓', `${s.sysKV} kV`],
          ['台電短路容量 S″kQ（審查基準）', `${scMVA} MVA`],
          ...(lvSch
            ? [
                ['台電低壓供電方案', lvSch.label],
                ['台電配電變壓器阻抗 Z_T', result.zTrPu ? `${result.zTrPu.z.toFixed(5)} pu（%Z=${lvSch.trZPct}%，X/R=${lvSch.trXR}${s.applyKT ? '，含 K_T' : ''}）` : '—'],
                ['責任分界點電壓', `${result.startV.toFixed(0)} V（台電變壓器二次側；起始阻抗 Z = Z_Q＋Z_T = ${result.startZPu.z.toFixed(5)} pu）`],
              ]
            : []),
          ['基準容量 S_base', `${s.sBaseMVA} MVA`],
          ['電網 X/R', `${s.gridXR}`],
          ['電網標么阻抗 Z_Q', `${result.zGridPu.z.toFixed(5)} pu（R=${result.zGridPu.r.toFixed(5)}，X=${result.zGridPu.x.toFixed(5)}）`],
          ['電壓因子 c_max/c_min', `HV ${s.cMaxHV}/${s.cMinHV}，LV ${s.cMaxLV}/${s.cMinLV}`],
          ['變壓器修正因子 K_T', s.applyKT ? '套用（IEC 60909）' : '不套用'],
        ],
        [45, 55]
      )
    );
    if (result.startIsUpstream) {
      children.push(gap());
      children.push(
        p(`本組自「${result.startNode}」引入，起始阻抗沿用上游計算組之累計值 Z = ${result.startZPu.z.toFixed(5)} pu（R=${result.startZPu.r.toFixed(5)}，X=${result.startZPu.x.toFixed(5)}，含電網 Z_Q）。`, { size: 22 })
      );
    }
    children.push(gap());

    if (result.segments.length > 0) {
      children.push(p('(2) 各段阻抗', { bold: true, size: 24 }));
      children.push(
        dataTable(
          ['項次', '起訖（上游 → 下游）', '內容', 'Z (Ω)', 'Z (pu)'],
          result.segments.map((sr, i) => [
            String(i + 1),
            `${sr.seg.fromNode} → ${sr.seg.toNode}`,
            sr.desc,
            sr.zOhm ? sr.zOhm.z.toFixed(5) : '—',
            sr.unresolved ? '未串接' : sr.zPu.z.toFixed(5),
          ]),
          [6, 30, 30, 16, 18]
        )
      );
      children.push(gap());
    }

    if (group.motor.enabled && group.motor.totalKVA > 0) {
      children.push(p('(3) 馬達群貢獻', { bold: true, size: 24 }));
      children.push(
        ...mono([
          `馬達群合計 S_M = ${group.motor.totalKVA} kVA，I_LR/I_rM = ${group.motor.lrRatio}（掛於「${group.motor.atNode}」）`,
          ...(group.motor.seriesTrKVA && group.motor.seriesTrZPct
            ? [
                `高壓側簡化等效：Z_T = ${group.motor.seriesTrZPct}/100 × S_base/S_rT = ${((group.motor.seriesTrZPct / 100) * (group.settings.sBaseMVA * 1000) / group.motor.seriesTrKVA).toFixed(4)} pu（串聯最大變壓器 ${group.motor.seriesTrKVA} kVA）`,
                `Z_M = 1/${group.motor.lrRatio} × S_base/S_M + Z_T = ${result.motorZMpu !== null ? result.motorZMpu.toFixed(4) : '—'} pu`,
              ]
            : [
                `Z_M = 1/${group.motor.lrRatio} × S_base/S_M = ${result.motorZMpu !== null ? result.motorZMpu.toFixed(4) : '—'} pu`,
              ]),
          `掛載點下游各盤沿用原值不衰減（保守），與電網側短路電流相加`,
        ])
      );
    }

    children.push(p(`${group.motor.enabled ? '(4)' : '(3)'} 各盤體故障電流與啟斷容量校核`, { bold: true, size: 24 }));

    const nodeRows = (isLV: boolean) =>
      result.nodes
        .filter((n) => n.isLV === isLV && n.isEquip && n.name !== SC_ROOT)
        .map((n) => [
          n.name,
          `${n.isLV ? n.voltageV.toFixed(0) + ' V' : (n.voltageV / 1000).toFixed(2) + ' kV'}${n.singlePhase ? '（1φ）' : ''}`,
          n.zGrid.z.toFixed(5),
          n.ikMaxKA.toFixed(2),
          n.ikMotorKA > 0 ? n.ikMotorKA.toFixed(2) : '—',
          n.ikMaxTotalKA.toFixed(2),
          n.breakerKA > 0 ? String(n.breakerKA) : '—',
          n.pass === null ? '—' : n.pass ? '合格' : '不合格',
        ]);

    const nodeHead = ['盤體', '電壓', 'Z(pu)', 'I″k_max kA', '馬達 kA', '合計 kA', '啟斷 kA', '判定'];
    const nodeWidth = [20, 11, 12, 13, 11, 12, 11, 10];

    const hvRows = nodeRows(false);
    const lvRows = nodeRows(true);
    if (hvRows.length > 0) {
      children.push(p('高壓節點', { bold: true, size: 22 }));
      children.push(dataTable(nodeHead, hvRows, nodeWidth));
      children.push(gap());
    }
    if (lvRows.length > 0) {
      // 僅高低壓節點並存時才分頁
      if (hvRows.length > 0) children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(p('低壓節點', { bold: true, size: 22 }));
      children.push(dataTable(nodeHead, lvRows, nodeWidth));
      children.push(gap());
    }
  });

  // ================= 二、電壓降 =================
  const vdRoot = (state.submission.vdRoot || '').trim() ||
    (state.submission.voltageLevel === 'LV' ? FEEDER_ROOT_LV : FEEDER_ROOT);
  children.push(h1('三、電壓降計算', true));
  children.push(p(`1. 計算依據：IEC 60364-5-52:2009、屋內線路裝置規則。幹線（${vdRoot}經各盤體至末端迴路前之開關箱）各盤體累計電壓降不得超過標稱電壓 3%；支線（末端迴路）不得超過 3%；幹線累計與支線合計之總壓降不得超過 5%。`, { size: 22 }));
  children.push(
    p('2. 計算公式（依配線方式）：3φ3W ΔV = √3·I·(R·cosθ+X·sinθ)·L（基準：線電壓）；3φ4W ΔV = I·(R·cosθ+X·sinθ)·L（基準：相電壓）；1φ3W ΔV = I·(R·cosθ+X·sinθ)·L（基準：外線間電壓）；1φ2W ΔV = 2·I·(R·cosθ+X·sinθ)·L（基準：迴路電壓，火線去線與中性線回流兩段皆計）。ΔV% = ΔV/Un×100%。負載功率因數以 cosθ = 0.9 計。', { size: 22 })
  );

  const conductorLabel = (id: string, customR: number, insulation?: string) => {
    if (id === 'custom') return `自訂（R=${n4(customR * 1000)} mΩ/m）`;
    const c = conductorById(id);
    if (!c) return id;
    return c.kind === 'cable' ? `${c.label} ${insulation ?? 'XLPE'}` : c.label;
  };

  vd.groups.forEach((group, gi) => {
    const vdr = calcVoltageDrop(group.feeder, group.branches, vdRoot);
    children.push(h2(`3.${gi + 1} ${group.name || `壓降計算 ${gi + 1}`}`, gi > 0));

    // ---- 幹線 ----
    children.push(p(`(1) 幹線電壓降（${vdRoot} → 各盤體 → 末端迴路前開關箱）`, { bold: true, size: 24 }));
    const fdRows = vdr.feeder.map((r, i) => [
      String(i + 1),
      `${r.seg.fromPanel} → ${r.seg.toPanel}`,
      CIRCUIT_INFO[r.seg.circuit].label.split(' ')[0],
      conductorLabel(r.seg.conductorId, r.seg.customROhmPerM, r.seg.insulation),
      `${n2(r.seg.lengthM)}`,
      `${n2(r.seg.currentA)}`,
      `${n2(r.deltaV)} V`,
      `${n2(r.deltaVPct)} %`,
    ]);
    children.push(
      fdRows.length > 0
        ? dataTable(
            ['項次', '起訖（上游 → 下游）', '配線', '導體', '長度 m', '電流 A', 'ΔV', 'ΔV%'],
            fdRows,
            [5, 28, 8, 18, 9, 10, 11, 11]
          )
        : p('（無幹線段）', { size: 22 })
    );

    // 各末端路徑分別加總，不同幹線不混成一個數
    const segByTo = new Map<string, (typeof vdr.feeder)[number]>();
    const fromSet = new Set<string>();
    for (const r of vdr.feeder) {
      fromSet.add(r.seg.fromPanel.trim());
      if (r.seg.toPanel.trim()) segByTo.set(r.seg.toPanel.trim(), r);
    }
    const leaves = vdr.feeder
      .map((r) => r.seg.toPanel.trim())
      .filter((n) => n !== '' && !fromSet.has(n));
    if (leaves.length > 0) {
      children.push(p(`幹線累計（各末端路徑，自 ${vdRoot} 起算）`, { bold: true, size: 24 }));
      for (const leaf of leaves) {
        let cur = leaf;
        let sum = 0;
        let guard = 0;
        while (cur && cur !== vdRoot && guard < 200) {
          const r = segByTo.get(cur);
          if (!r) break;
          sum += r.deltaVPct;
          cur = r.seg.fromPanel.trim();
          guard += 1;
        }
        children.push(p(`${leaf}：${n2(sum)} %（${sum <= 3 ? '合格 ≤3%' : '超標 >3%'}）`, { size: 22 }));
      }
    }
    children.push(gap());

    // ---- 支線 ----
    children.push(p('(2) 支線電壓降（末端迴路）', { bold: true, size: 24 }));
    const brRows = vdr.branches.map((r) => [
      r.seg.name || '（未命名）',
      r.seg.fromPanel,
      CIRCUIT_INFO[r.seg.circuit].label.split(' ')[0],
      conductorLabel(r.seg.conductorId, r.seg.customROhmPerM, r.seg.insulation),
      `${n2(r.seg.lengthM)}`,
      `${n2(r.seg.currentA)}`,
      `${n2(r.deltaV)} V`,
      `${n2(r.deltaVPct)} %`,
      r.totalPct !== null ? `${n2(r.totalPct)} %` : '未串接',
      r.branchPass && r.totalPass ? '合格' : !r.branchPass ? '支線超標(>3%)' : r.totalPct === null ? '—' : '總計超標(>5%)',
    ]);
    children.push(
      brRows.length > 0
        ? dataTable(
            ['迴路', '接自盤體', '配線', '導體', '長度 m', '電流 A', 'ΔV', '支線 ΔV%', '總壓降', '判定'],
            brRows,
            [13, 13, 8, 15, 8, 8, 9, 10, 9, 7]
          )
        : p('（無支線迴路）', { size: 22 })
    );
    children.push(gap());
    children.push(p('註：總壓降 = 接自盤體之幹線累計 ΔV% ＋ 該支線 ΔV%，基準 ≤ 5%。', { size: 20 }));
  });

  // ================= 三、功因改善 =================
  children.push(h1('四、功因改善計算', true));

  pf.forEach((panel, i) => {
    const r = calcPFPanel(panel);
    const tL = Math.tan(Math.acos(PF_LIGHT));
    const t1 = Math.tan(Math.acos(PF_BEFORE));
    const t2 = Math.tan(Math.acos(PF_AFTER));
    children.push(h2(`4.${i + 1} ${panel.name || `盤體 ${i + 1}`}`, i > 0));
    children.push(p('(1) 已知條件', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '數值'],
        [
          ['燈負載', `${n2(panel.lightKW)} kW（PF ${PF_LIGHT}→${PF_AFTER}）`],
          ['力負載', `${n2(panel.powerKW)} kW（PF ${PF_BEFORE}→${PF_AFTER}）`],
          ['熱負載', `${n2(panel.heatKW)} kW（PF=1，不參與改善）`],
          ['需量因數 DF', `${(panel.df * 100).toFixed(0)} %`],
          ['系統標稱電壓', `${panel.sysVoltageV} V`],
          ['電容器標稱電壓', `${panel.capRatedV} V`],
        ],
        [40, 60]
      )
    );
    children.push(gap());
    children.push(p('(2) 計算過程（依 IEEE Std 1036 並聯電力電容器應用導則）', { bold: true, size: 24 }));
    children.push(
      ...mono([
        `tanθ_燈 = tan(acos ${PF_LIGHT}) = ${tL.toFixed(4)}，tanθ_力 = tan(acos ${PF_BEFORE}) = ${t1.toFixed(4)}，tanθ₂ = tan(acos ${PF_AFTER}) = ${t2.toFixed(4)}`,
        `燈部分 Qc_燈 = P燈×DF×(tanθ_燈−tanθ₂) = ${n2(panel.lightKW)}×${panel.df}×${(tL - t2).toFixed(4)} = ${n2(panel.lightKW * panel.df * (tL - t2))} kVAR`,
        `力部分 Qc_力 = P力×DF×(tanθ_力−tanθ₂) = ${n2(panel.powerKW)}×${panel.df}×${(t1 - t2).toFixed(4)} = ${n2(panel.powerKW * panel.df * (t1 - t2))} kVAR`,
        `Qc = Qc_燈 + Qc_力 = ${n2(r.qcKVAR)} kVAR`,
        `電壓折減率 = (V系統/V額定)² = (${panel.sysVoltageV}/${panel.capRatedV})² = ${n3(r.voltageDerate)}`,
        `應選電容器額定容量 = Qc/折減率 = ${n2(r.qcKVAR)}/${n3(r.voltageDerate)} = ${n2(r.capRatedKVAR)} kVAR`,
        ...(panel.selectedKVAR !== null && panel.selectedKVAR > 0
          ? [
              `選定容量 ${panel.selectedKVAR} kVAR，實效容量 = ${panel.selectedKVAR}×${n3(r.voltageDerate)} = ${n2(r.selectedEffKVAR ?? 0)} kVAR`,
            ]
          : []),
      ])
    );
    children.push(p('(3) 計算結果與判定', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '結果', '判定'],
        [
          ['所需補償容量 Qc', `${n2(r.qcKVAR)} kVAR`, '—'],
          [`應選額定容量（${panel.capRatedV}V 基準）`, `${n2(r.capRatedKVAR)} kVAR`, '—'],
          ...(panel.selectedKVAR !== null && panel.selectedKVAR > 0
            ? [
                [
                  `選定容量（實效 ${n2(r.selectedEffKVAR ?? 0)} kVAR）`,
                  `${panel.selectedKVAR} kVAR`,
                  r.selectedPass ? '合格（≥ 所需 Qc）' : '不合格（< 所需 Qc）',
                ],
              ]
            : [['選定容量', '未選定', '—']]),
        ],
        [38, 32, 30]
      )
    );
  });

  // ---- 高壓側集中補償（全案僅一組，與低壓卡相互獨立） ----
  if (pfHV) {
    const hr = calcPFHV(pfHV);
    const tL = Math.tan(Math.acos(PF_LIGHT));
    const t0 = Math.tan(Math.acos(PF_BEFORE));
    const tT = Math.tan(Math.acos(Math.min(0.999, Math.max(0.5, pfHV.targetPF))));
    children.push(h2(`4.${pf.length + 1} 高壓側集中補償（自設變電站一次側）`, true));
    children.push(p('(1) 已知條件', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '數值'],
        [
          ['全場燈負載', `${n2(pfHV.lightKW)} kW（PF ${PF_LIGHT}）`],
          ['全場力負載', `${n2(pfHV.powerKW)} kW（PF ${PF_BEFORE}）`],
          ['全場熱負載', `${n2(pfHV.heatKW)} kW（PF=1）`],
          ['需量因數 DF', `${(pfHV.df * 100).toFixed(0)} %`],
          ['目標功因', `${pfHV.targetPF}`],
          ['系統標稱電壓', `${pfHV.sysVoltageV} V`],
          ['電容器標稱電壓', `${pfHV.capRatedV} V`],
          ...hr.trQT.map((t, ti) => [
            `變壓器 ${ti + 1}（${t.tr.name || '未命名'}）`,
            `${n2(t.tr.kva)} kVA，%Z = ${n2(t.tr.zPct)}%，負載率 ${n2(t.tr.loadPct)}% → Q_T = ${n2(t.qKVAR)} kVAR`,
          ]),
        ],
        [40, 60]
      )
    );
    children.push(gap());
    children.push(p('(2) 計算過程（依 IEEE Std 1036 並聯電力電容器應用導則）', { bold: true, size: 24 }));
    children.push(
      ...mono([
        `tanθ_燈 = tan(acos ${PF_LIGHT}) = ${tL.toFixed(4)}，tanθ_力 = tan(acos ${PF_BEFORE}) = ${t0.toFixed(4)}，tanθ_目標 = tan(acos ${pfHV.targetPF}) = ${tT.toFixed(4)}`,
        `燈虛功 = P燈×DF×tanθ_燈 = ${n2(pfHV.lightKW)}×${pfHV.df}×${tL.toFixed(4)} = ${n2(pfHV.lightKW * pfHV.df * tL)} kVAR`,
        `力虛功 = P力×DF×tanθ_力 = ${n2(pfHV.powerKW)}×${pfHV.df}×${t0.toFixed(4)} = ${n2(pfHV.powerKW * pfHV.df * t0)} kVAR`,
        `負載虛功合計 = ${n2(hr.qLoadKVAR)} kVAR`,
        `變壓器漏抗虛功 Q_T = 負載率²×(%Z/100)×S_rT，合計 ΣQ_T = ${n2(hr.qTKVAR)} kVAR`,
        `總實功 P_總 = (P燈+P力+P熱)×DF = ${n2(hr.pTotalKW)} kW`,
        `Q_前 = ${n2(hr.qLoadKVAR)} + ${n2(hr.qTKVAR)} = ${n2(hr.qBeforeKVAR)} kVAR`,
        `Q_後 = P_總×tanθ_目標 = ${n2(hr.pTotalKW)}×${tT.toFixed(4)} = ${n2(hr.qAfterKVAR)} kVAR`,
        `Qc = Q_前 − Q_後 = ${n2(hr.qBeforeKVAR)} − ${n2(hr.qAfterKVAR)} = ${n2(hr.qcKVAR)} kVAR`,
        `改善前功因 = P_總/√(P_總²+Q_前²) = ${n3(hr.pfBefore)}`,
        `電壓折減率 = (V系統/V額定)² = (${pfHV.sysVoltageV}/${pfHV.capRatedV})² = ${n3(hr.voltageDerate)}`,
        `應選電容器額定容量 = Qc/折減率 = ${n2(hr.qcKVAR)}/${n3(hr.voltageDerate)} = ${n2(hr.capRatedKVAR)} kVAR`,
        ...(pfHV.selectedKVAR !== null && pfHV.selectedKVAR > 0
          ? [
              `選定容量 ${pfHV.selectedKVAR} kVAR，實效容量 = ${pfHV.selectedKVAR}×${n3(hr.voltageDerate)} = ${n2(hr.selectedEffKVAR ?? 0)} kVAR`,
              `補償後功因 = P_總/√(P_總²+(Q_前−Qc_實效)²) = ${n3(hr.pfAfterSelected ?? 0)}`,
            ]
          : []),
      ])
    );
    children.push(p('(3) 計算結果與判定', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '結果', '判定'],
        [
          ['需補償容量 Qc（含 Q_T）', `${n2(hr.qcKVAR)} kVAR`, '—'],
          [`應選額定容量（${pfHV.capRatedV}V 基準）`, `${n2(hr.capRatedKVAR)} kVAR`, '—'],
          ...(pfHV.selectedKVAR !== null && pfHV.selectedKVAR > 0
            ? [
                [
                  `選定容量 ${pfHV.selectedKVAR} kVAR（實效 ${n2(hr.selectedEffKVAR ?? 0)} kVAR）`,
                  `補償後功因 ${n3(hr.pfAfterSelected ?? 0)}`,
                  hr.selectedPass ? `合格（≥ 目標 ${pfHV.targetPF}）` : `不合格（< 目標 ${pfHV.targetPF}）`,
                ],
              ]
            : [['選定容量', '未選定', '—']]),
        ],
        [38, 32, 30]
      )
    );
    children.push(p('註：本案採高壓側集中補償，低壓側不另設電容器；變壓器漏抗虛功因補償點在變壓器上游，故一併計入。', { size: 20 }));
  }

  // ================= 四、接地電阻 =================
  children.push(h1('五、接地電阻計算', true));

  grResults.forEach((grr, gi) => {
    const g = grr.net;
    const methodLabel = g.method === 'rod' ? '單支接地棒' : g.method === 'rods' ? '多支接地棒並聯' : '接地網';
    children.push(h2(`5.${gi + 1} ${g.name || `接地網 ${gi + 1}`}`, gi > 0));
    children.push(p('(1) 已知條件', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '數值'],
        [
          ['接地方式', methodLabel],
          ['土壤電阻率 ρ', `${g.rho} Ω·m`],
          ...(g.method !== 'grid'
            ? [
                ['接地棒長度', g.unit === 'imperial' ? `${g.rodLenFt} ft ＝ ${n3(grr.rodLenM)} m（×0.3048）` : `${n3(grr.rodLenM)} m`],
                ['接地棒直徑', g.unit === 'imperial' ? `${g.rodDiaIn} in ＝ ${n2(grr.rodDiaMM)} mm（×25.4）` : `${n2(grr.rodDiaMM)} mm`],
                ...(g.method === 'rods'
                  ? [
                      ['棒數 n / 間距 s', `${g.rodCount} 支 / ${g.spacingM} m（s/L = ${n2(g.spacingM / grr.rodLenM)}）`],
                      ['排列方式', g.rodLayout === 'line' ? '一字排列' : g.rodLayout === 'grid' ? `矩形網格 ${g.gridRows}×${g.gridCols}` : '矩形網格（自動接近正方形）'],
                    ]
                  : []),
              ]
            : [
                ['接地網面積 A', `${g.gridAreaM2} m²`],
                ['導體總長 Lt', `${g.gridTotalConductorM} m`],
                ['埋設深度 h', `${g.gridDepthM} m`],
              ]),
          ['本案設計目標值', grr.pass === null ? '未設定（不判定）' : `≤ ${grr.targetOhm} Ω`],
        ],
        [40, 60]
      )
    );
    children.push(gap());
    children.push(p('(2) 計算過程', { bold: true, size: 24 }));
    children.push(
      ...(g.method !== 'grid'
        ? mono([
            `單位換算：${g.unit === 'imperial' ? `L = ${g.rodLenFt} ft × 0.3048 = ${n3(grr.rodLenM)} m；d = ${g.rodDiaIn} in × 25.4 = ${n2(grr.rodDiaMM)} mm` : `L = ${n3(grr.rodLenM)} m；d = ${n2(grr.rodDiaMM)} mm（公制輸入）`}`,
            `單支接地棒（Dwight 公式，IEEE Std 142）：`,
            `R₁ = ρ/(2πL)·[ln(8L/d)−1]`,
            `   = ${g.rho}/(2π×${n3(grr.rodLenM)}) × [ln(8×${n3(grr.rodLenM)}/${n4(grr.rodDiaMM / 1000)})−1]`,
            `   = ${n2(grr.rSingle ?? 0)} Ω`,
            ...(g.method === 'rods'
              ? [
                  `多支並聯（Sunde 互阻矩陣法，參考 Sunde 1968／IEEE Std 80）：`,
                  `互阻 Rm(d) = ρ/(4πL)·[ln((2L+√(4L²+d²))/d) + d/(2L) − √(1+(d/(2L))²)]`,
                  `建立 ${g.rodCount}×${g.rodCount} 電阻矩陣（對角線為自阻 R₁，非對角線為互阻 Rm）後求逆：`,
                  `R_eq = 1/ΣΣ(R⁻¹) = ${n3(grr.rEq)} Ω`,
                  `理想並聯值 R₁/n = ${n2(grr.rSingle ?? 0)}/${g.rodCount} = ${n2(grr.rIdeal ?? 0)} Ω`,
                  `並聯係數 X = R_eq·n/R₁ = ${n3(grr.parallelX ?? 0)}（理想並聯 X=1）`,
                  `每棒利用率 = 1/X = ${n2((grr.utilization ?? 0) * 100)} %`,
                  ...(grr.ieee142X !== null
                    ? [`IEEE 142 經驗值對照（n=${g.rodCount}，間距≈L）：X = ${grr.ieee142X}，本計算 X = ${n3(grr.parallelX ?? 0)}`]
                    : []),
                ]
              : []),
          ])
        : mono([
            `接地網（Sverak 公式，IEEE Std 80）：`,
            `Rg = ρ·[1/Lt + 1/√(20A)·(1 + 1/(1+h·√(20/A)))]`,
            `   = ${g.rho}×[1/${g.gridTotalConductorM} + 1/√(20×${g.gridAreaM2})×(1+1/(1+${g.gridDepthM}×√(20/${g.gridAreaM2})))]`,
            `   = ${n2(grr.rEq)} Ω`,
          ]))
    );
    children.push(p('(3) 計算結果與判定', { bold: true, size: 24 }));
    children.push(
      dataTable(
        ['項目', '結果', '判定'],
        [
          ['等效接地電阻 R', `${n2(grr.rEq)} Ω`, grr.pass === null ? '—' : `${grr.pass ? '合格' : '不合格'}（本案目標 ≤ ${grr.targetOhm} Ω）`],
          ...(grr.suggestedRodCount ? [['改善建議', `接地棒增加至 ${grr.suggestedRodCount} 支以上`, '供參考']] : []),
        ],
        [34, 36, 30]
      )
    );
  });

  // ================= 五、空間照度 =================
  children.push(h1('六、空間照度計算', true));
  children.push(p('1. 計算依據：流明法（利用係數法），基準照度依 CNS 12112 照度標準；照明率表格式依 JIS C 8030：2014（室指數 K 採 0.60～10.00 共 11 檔，反射率以天花板／壁／作業面百分率組合呈現）。', { size: 22 }));
  children.push(p('2. 計算公式：E = F·N·CU·MF / A；光源流明 F = 燈具瓦數 × 120 lm/W；室指數 K = L·W / [H·(L+W)]（H 為燈具至作業面之有效高度），計算值歸入最接近之 JIS 檔位查表；室面積 A 依實際平面計之（不規則空間不受長寬牽制）。照明率為直照式 LED 燈具典型值（作業面反射率以 30% 計，其對照明率影響約 2～4%）；照明率已知時得直接指定 CU，不經室指數查表；施工前應以選用燈具型錄之照明率表覆核。', { size: 22 }));
  roomResults.forEach((r, i) => {
    children.push(h2(`6.${i + 1} ${r.room.name || r.room.standardLabel}`, i > 0));
    children.push(
      dataTable(
        ['項目', '數值'],
        [
          ['場所類別', r.room.standardLabel],
          ...(r.room.standardLabel === WHOLE_UNIT_SPACE
            ? [['計算方式', '整戶平均（隔間未定型，以全戶總面積計）']]
            : []),
          ['CNS 基準照度', `${r.room.cnsLux} lx`],
          ['本案目標照度', `${r.room.targetLux} lx`],
          ['室面積 A', `${n2(r.room.areaM2)} m²`],
          ...(r.cuIsOverride
            ? [['照明率 CU', `${n2(r.cu)}（自訂，不經室指數查表）`]]
            : [
                ['室尺寸 長×寬（室指數用）', `${r.room.lengthM} × ${r.room.widthM} m`],
                ['有效高度 H', `${r.room.effHeightM} m（燈具至作業面）`],
                ['反射率（天花／壁／作業面）', `${r.room.ceilingRef}% / ${r.room.wallRef}% / 30%`],
              ]),
          ['燈具', `${r.room.wattPerFixture} W × ${r.room.lampCountPerFixture} 光源 × ${r.room.fixtures} 具`],
          ['維護率 MF', `${r.room.mf}`],
        ],
        [40, 60]
      )
    );
    children.push(gap());
    children.push(
      ...mono(
        r.cuIsOverride
          ? [
              `CU = ${n2(r.cu)}（自訂，不經室指數查表）`,
              `F = ${r.room.wattPerFixture} W × 120 lm/W × ${r.room.lampCountPerFixture} = ${r.fluxPerFixture.toLocaleString()} lm/具`,
              `E = F·N·CU·MF/A = ${r.fluxPerFixture.toLocaleString()}×${r.room.fixtures}×${n2(r.cu)}×${r.room.mf}/${n2(r.areaM2)} = ${r.avgLux.toFixed(0)} lx`,
            ]
          : [
              `K = L·W/[H·(L+W)] = ${n2(r.room.lengthM)}×${n2(r.room.widthM)}/[${n2(r.room.effHeightM)}×(${n2(r.room.lengthM)}+${n2(r.room.widthM)})] = ${n2(r.kCalc)}`,
              `歸入 JIS C 8030 檔位 K = ${r.kLevel}，CU = ${n2(r.cu)}（查表：天花 ${r.room.ceilingRef}%／壁 ${r.room.wallRef}%／作業面 30%）`,
              `F = ${r.room.wattPerFixture} W × 120 lm/W × ${r.room.lampCountPerFixture} = ${r.fluxPerFixture.toLocaleString()} lm/具`,
              `E = F·N·CU·MF/A = ${r.fluxPerFixture.toLocaleString()}×${r.room.fixtures}×${n2(r.cu)}×${r.room.mf}/${n2(r.areaM2)} = ${r.avgLux.toFixed(0)} lx`,
            ]
      )
    );
    children.push(
      dataTable(
        ['項目', '結果', '判定'],
        [
          ['平均照度 E', `${r.avgLux.toFixed(0)} lx`, `${r.pass ? '符合' : '不足'}（本案目標 ≥ ${r.room.targetLux} lx，CNS 基準 ${r.room.cnsLux} lx）`],
          ['設置燈具數', `${r.room.fixtures} 具`, '—'],
        ],
        [30, 25, 45]
      )
    );
  });

  // ================= 七、保護協調 =================
  if (protectionHasContent(state.protection)) {
    const pc = state.protection;
    children.push(h1('七、保護協調', true));
    children.push(p('1. 計算依據：廠商保護協調活頁簿之 CO、LCO、變壓器 ANSI／Inrush、台電電驛與熔絲資料。反時限公式 td(I) = {k/[(I/Is)^α−1]}×Lever/β；定時限 DT／DMT／Definite 之分母不減 1。台電電驛採 t = TDS×[B＋A/((I/Is)^p−1)]。', { size: 22 }));
    children.push(p('2. CT比值＝CT一次側／CT二次側；Tc＝Load×(L%/100)/(√3×Vt×CT比值)。圖中電流為換算側值，基準側＝換算側×Vt/Vb。瞬跳段依原表加 0.0000001 秒作繪圖區隔。所有設定範圍僅供核對，送審前仍須以實際原廠手冊與台電核定資料確認。', { size: 22 }));
    const png = chartPng(state);
    if (png) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 180 }, children: [new ImageRun({ type: 'png', data: png.data, transformation: { width: 650, height: Math.round(650 * png.height / png.width) } })] }));
    children.push(h2('7.1 台電側保護資料'));
    children.push(dataTable(['項目', '設定／數值'], [
      ['配電方式／電壓', `${pc.supplyMethod === 'overhead' ? '架空線路' : '地下配線'}／${pc.supplyVoltage} kV`],
      ['契約容量', pc.contractKW > 0 ? `${pc.contractKW} kW` : '未輸入'],
      ['台電熔絲鏈', pc.fuse],
      ['台電電驛', pc.tpcRelay.enabled ? `${pc.tpcRelay.name}；CT ${pc.tpcRelay.ctPrimary}/${pc.tpcRelay.ctSecondary}A；${pc.tpcRelay.curve}；Lever=${pc.tpcRelay.lever}；I>=${pc.tpcRelay.pickup || '未設定'}A；I>>=${pc.tpcRelay.i2 || '未設定'}A；t>>=${pc.tpcRelay.t2}s` : '未啟用'],
    ], [30, 70]));
    const activeTr = pc.transformers.map((t, i) => ({ t, i })).filter((x) => x.t.enabled);
    activeTr.forEach(({ t, i }) => {
      const r = calcTransformer(t);
      children.push(h2(`7.2.${i + 1} ${t.name || `變壓器${i + 1}`} ANSI／Inrush／破壞曲線`, true));
      children.push(dataTable(['項目', '基準側', '換算側'], [
        ['容量／電壓', `${t.kva} kVA／${t.vbKV} kV`, `${t.kva} kVA／${t.vtKV} kV`],
        ['一次額定電流 Ib', `${n2(r.ratedBaseA)} A`, `${n2(r.ratedConvertedA)} A`],
        ['ANSI Point（16.6倍）', `${n2(r.ansiBaseA)} A`, `${n2(r.ansiConvertedA)} A`],
        [`接法調整（×${t.connection}）`, `${n2(r.adjustedBaseA)} A`, `${n2(r.adjustedConvertedA)} A`],
        [`Inrush Point（${t.inrushMultiple}倍／0.1s）`, `${n2(r.inrushBaseA)} A`, `${n2(r.inrushConvertedA)} A`],
      ], [40, 30, 30]));
      children.push(gap());
      children.push(dataTable(['時間 s', '倍數', '基準側電流 A', '換算側電流 A'], r.damageBase.map((x, k) => [String(x.t), String([14.3, 16.6, 20, 25][k]), n2(x.i), n2(r.damageConverted[k].i)])));
    });
    const activeRelays = pc.relays.map((relay, i) => ({ relay, i })).filter((x) => x.relay.enabled);
    activeRelays.forEach(({ relay, i }) => {
      const r = calcRelay(relay), co = relayCurve(relay.brand, relay.coCurve), lco = relayCurve(relay.brand, relay.lcoCurve);
      children.push(h2(`7.3.${i + 1} ${relay.name || `電驛${i + 1}`} CO／LCO 保護設定`, true));
      children.push(p(`廠牌型號：${relay.brand} ${r.model.label}`, { bold: true, size: 22 }));
      children.push(dataTable(['項目', '數值'], [
        ['預定負載／負載百分比', `${relay.loadKVA} kVA／${relay.loadPct}%`],
        ['Vb／Vt', `${relay.vbKV}／${relay.vtKV} kV`],
        ['CT／CT比', `${relay.ctPrimary}/${relay.ctSecondary} A／${n2(r.ctRatio)}`],
        ['Tc（計算分接頭）', `${n2(r.tc)} A`],
        ['CO 曲線／Lever', `${relay.coCurve}／${relay.coLever}`],
        ['I>／Is', `${relay.coPickup} A／${n2(r.isA)} A（一次側）`],
        ['I>>／IIT／t>>', relay.coI2 ? `${relay.coI2} A／${n2(r.iitA)} A／${nSetting(relay.coT2)} s` : '未設定'],
        ['I>>>／IIT2／t>>>', relay.coI3 ? `${relay.coI3} A／${n2(r.iit2A)} A／${nSetting(relay.coT3)} s` : '未設定'],
        ...(relay.brand === 'Schneider_S' ? [['最小動作電流', `${n2(1.2 * r.isA)} A（1.2×Is）`]] : []),
      ], [38, 62]));
      children.push(gap());
      const ps = actualSetting(relay.coPickup, relay.brand, relay.ctSecondary), i2s = actualSetting(relay.coI2, relay.brand, relay.ctSecondary);
      children.push(dataTable(['實際設定項目', '設定值', '原表範圍／備註'], [
        [r.settings.ctLabel, `${relay.ctPrimary} (/ ${relay.ctSecondary}A)`, '依型號設定 CT 比'],
        [r.settings.pickupLabel, `${nSetting(ps.value)}${ps.unit}`, r.settings.co.pickup],
        [r.settings.leverLabel, String(relay.coLever), r.settings.co.lever],
        [r.settings.i2Label, relay.coI2 ? `${nSetting(i2s.value)}${i2s.unit}` : '未設定', r.settings.co.i2],
        ['t>>', `${nSetting(relay.coT2)} s`, r.settings.co.t2],
        ['CURVE', relay.coCurve, `${r.settings.co.curves}；k=${co?.k ?? '—'}，α=${co?.alfa ?? '—'}，β=${co?.beta ?? '—'}`],
      ], [32, 22, 46]));
      children.push(gap());
      children.push(dataTable(['I/Is', '基準側 A', '換算側 A', '時間 s'], r.coCheckpoints.map((x) => [String(x.multiple), x.baseA === null ? '—' : n2(x.baseA), x.convertedA === null ? '—' : n2(x.convertedA), x.timeS === null ? '—' : x.timeS.toFixed(6)])));
      if (relay.lcoEnabled) {
        children.push(p('LCO 接地／低電流過電保護', { bold: true, size: 24 }));
        const p0 = actualSetting(relay.lcoPickup, relay.brand, relay.ct0Secondary, true), i02 = actualSetting(relay.lcoI2, relay.brand, relay.ct0Secondary, true);
        children.push(dataTable(['項目', '設定／結果'], [
          ['CT0／CT0比', `${relay.ct0Primary}/${relay.ct0Secondary} A／${n2(r.ct0Ratio)}`],
          ['LCO 曲線／Lever', `${relay.lcoCurve}／${relay.lcoLever}；k=${lco?.k ?? '—'}，α=${lco?.alfa ?? '—'}，β=${lco?.beta ?? '—'}`],
          [`${r.settings.lcoPickupLabel}／Is0`, `${nSetting(p0.value)}${p0.unit}／${n2(r.is0A)} A（一次側）`],
          [`${r.settings.lcoI2Label}／IIT0／t0>>`, relay.lcoI2 ? `${nSetting(i02.value)}${i02.unit}／${n2(r.iit0A)} A／${nSetting(relay.lcoT2)} s` : '未設定'],
          ...(relay.brand === 'Schneider_S' ? [['最小動作電流', `${n2(1.2 * r.is0A)} A（1.2×Is0）`]] : []),
        ], [40, 60]));
        children.push(gap());
        children.push(dataTable(['I0/Is0', '基準側 A', '換算側 A', '時間 s'], r.lcoCheckpoints.map((x) => [String(x.multiple), x.baseA === null ? '—' : n2(x.baseA), x.convertedA === null ? '—' : n2(x.convertedA), x.timeS === null ? '—' : x.timeS.toFixed(6)])));
      }
      if (r.warnings.length) children.push(p(`設定核對提醒：${r.warnings.join('；')}`, { size: 20 }));
    });
    const sibaRows = pc.siba.map((s, i) => ({ s, i })).filter((x) => x.s.rating > 0).map(({ s, i }) => [String(i + 1), `${s.rating} A`, s.name || `SIBA熔絲${i + 1}`]);
    if (sibaRows.length) { children.push(h2('7.4 SIBA 保護熔絲', true)); children.push(dataTable(['組別', '額定', 'LBS盤代號／名稱'], sibaRows)); }
    const manuals = pc.manualCurves.map((c, i) => ({ c, i })).filter((x) => x.c.enabled && x.c.points.some((pt) => pt.i > 0 && pt.t > 0));
    manuals.forEach(({ c, i }) => {
      children.push(h2(`7.5.${i + 1} 自訂曲線－${c.name || `曲線${i + 1}`}`, true));
      children.push(dataTable(['負載', 'In', 'I>', 'I>>', 'CT', 't>'], [[c.load, c.ratedCurrent, c.pickup, c.i2, c.ct, c.lever]]));
      children.push(gap());
      children.push(dataTable(['點位', '電流 A', '時間 s'], pointRows(c.points.filter((pt) => pt.i > 0 && pt.t > 0))));
    });
  }

  // ================= 封底：另兩張封面（供列印三份） =================
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(...coverParas(true));
  children.push(...coverParas(false));

  // ================= 文件組裝 =================
  const doc = new Document({
    features: { updateFields: true }, // Word 開啟時自動更新目錄頁碼
    creator: project.engineer || '電機技師計算書系統',
    title: `${project.name} 電氣系統設計計算書`,
    numbering: {
      config: [
        {
          reference: 'none',
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1', alignment: AlignmentType.START }],
        },
      ],
    },
    styles: {
      default: {
        document: { run: { size: 24, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } } },
        heading1: { run: { size: 32, bold: true, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } } },
        heading2: { run: { size: 28, bold: true, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } } },
      },
    },
    sections: [
      {
        properties: { titlePage: true },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ children: ['第 ', PageNumber.CURRENT, ' 頁'], size: 18, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function buildOverviewDocx(state: AppState): Promise<Blob> {
  const doc = new Document({
    creator: state.project.engineer || '電機技師計算書系統',
    title: `${state.project.name} 工程概要及說明`,
    styles: { default: { document: { run: { size: 24, font: { ascii: FONT_LATIN, hAnsi: FONT_LATIN, eastAsia: FONT_EA } } } } },
    sections: [{ properties: {}, children: [
      h1('工程概要及說明'),
      p(`工程名稱：${state.project.name}`, { bold: true }),
      p(`工程地點：${state.project.location}`),
      ...overviewParagraphs(state).map((line) => p(line, { spaceAfter: 180 })),
    ] }],
  });
  return Packer.toBlob(doc);
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
