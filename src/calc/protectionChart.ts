import {
  calcTransformer, FUSE_CURVES, relayCurvePoints, sibaCurve, tpcCurvePoints,
  type CurvePoint, type ProtectionState,
} from './protection';

export interface TccSeries { id: string; name: string; color: string; points: CurvePoint[]; dashed?: boolean; marker?: boolean }
const CO_COLORS = ['#111827','#2563eb','#dc2626','#059669','#7c3aed','#c2410c','#0891b2','#be185d','#4d7c0f'];
const LCO_COLORS = ['#65a30d','#0d9488','#9333ea','#ea580c','#0284c7','#e11d48','#4f46e5','#a16207','#15803d'];
const TR_COLORS = ['#0000ff','#ff0000','#009900','#ff00ff','#000099','#003300','#660066','#9bbb59','#6b7280'];
export function buildTccSeries(p: ProtectionState): TccSeries[] {
  const out: TccSeries[] = [];
  p.relays.forEach((r, i) => {
    if (!r.enabled) return;
    const name = r.name.trim() || `電驛${i + 1}`;
    out.push({ id: `co-${i}`, name: `------- ${name}`, color: CO_COLORS[i], points: relayCurvePoints(r) });
    if (r.lcoEnabled) out.push({ id: `lco-${i}`, name: `----Lco ${name}`, color: LCO_COLORS[i], points: relayCurvePoints(r, true), dashed: true });
  });
  p.transformers.forEach((t, i) => {
    if (!t.enabled || !t.name.trim() || !t.kva) return;
    const result = calcTransformer(t);
    out.push({ id: `tr-${i}`, name: `------- ${t.name}破壞曲線`, color: TR_COLORS[i], points: result.damageConverted });
    out.push({ id: `inrush-${i}`, name: `--------- ${t.name}激磁點`, color: TR_COLORS[i], points: [{ i: result.inrushConvertedA, t: 0.1 }], marker: true });
  });
  if (p.enabled) out.push({ id: 'fuse', name: `------- 台電${p.fuse}`, color: '#111111', points: FUSE_CURVES[p.fuse], dashed: true });
  if (p.tpcRelay.enabled) out.push({ id: 'tpc', name: `------- ${p.tpcRelay.name || '台電保護曲線'}`, color: '#b45309', points: tpcCurvePoints(p.tpcRelay) });
  p.siba.forEach((s, i) => {
    if (s.rating > 0) out.push({ id: `siba-${i}`, name: `------- ${s.name.trim() || `SIBA ${s.rating}A`}`, color: CO_COLORS[(i + 2) % 9], points: sibaCurve(s.rating), dashed: true });
  });
  p.manualCurves.forEach((c, i) => {
    if (c.enabled) out.push({ id: `manual-${i}`, name: `------------${c.name || `自訂曲線${i + 1}`}`, color: LCO_COLORS[(i + 3) % 9], points: c.points.filter((x) => x.i > 0 && x.t > 0), dashed: true });
  });
  return out.filter((s) => s.points.length > 0);
}

export function drawTccChart(canvas: HTMLCanvasElement, series: TccSeries[], title = ''): void {
  const legendColumns = series.length > 34 ? 2 : 1;
  const W = legendColumns === 2 ? 1700 : 1400, H = 900, left = 88, top = 72, right = 1055, bottom = 792;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.font = 'bold 25px "Microsoft JhengHei", "PingFang TC", sans-serif'; ctx.fillStyle = '#171717';
  ctx.fillText(title ? `${title}－保護協調曲線圖` : '保護協調曲線圖', left, 40);
  const x = (v: number) => left + (Math.log10(Math.max(1, Math.min(100000, v))) - 0) / 5 * (right - left);
  const y = (v: number) => bottom - (Math.log10(Math.max(0.01, Math.min(10000, v))) + 2) / 6 * (bottom - top);
  ctx.lineWidth = 1; ctx.font = '16px Consolas, monospace';
  for (let d = 0; d <= 5; d++) {
    const px = left + d / 5 * (right - left);
    ctx.strokeStyle = '#d4d4d4'; ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bottom); ctx.stroke();
    ctx.fillStyle = '#525252'; ctx.textAlign = 'center'; ctx.fillText(d === 0 ? '1' : `10^${d}`, px, bottom + 28);
    for (let m = 2; m < 10 && d < 5; m++) {
      const mx = left + (d + Math.log10(m)) / 5 * (right - left);
      ctx.strokeStyle = '#eeeeee'; ctx.beginPath(); ctx.moveTo(mx, top); ctx.lineTo(mx, bottom); ctx.stroke();
    }
  }
  for (let d = -2; d <= 4; d++) {
    const py = bottom - (d + 2) / 6 * (bottom - top);
    ctx.strokeStyle = '#d4d4d4'; ctx.beginPath(); ctx.moveTo(left, py); ctx.lineTo(right, py); ctx.stroke();
    ctx.fillStyle = '#525252'; ctx.textAlign = 'right'; ctx.fillText(d === -2 ? '0.01' : d === 0 ? '1' : `10^${d}`, left - 12, py + 5);
    for (let m = 2; m < 10 && d < 4; m++) {
      const my = bottom - (d + Math.log10(m) + 2) / 6 * (bottom - top);
      ctx.strokeStyle = '#eeeeee'; ctx.beginPath(); ctx.moveTo(left, my); ctx.lineTo(right, my); ctx.stroke();
    }
  }
  ctx.strokeStyle = '#171717'; ctx.lineWidth = 2; ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.fillStyle = '#262626'; ctx.font = '18px "Microsoft JhengHei", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('電流 I（A，換算側）', (left + right) / 2, 850);
  ctx.save(); ctx.translate(25, (top + bottom) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('時間 t（秒）', 0, 0); ctx.restore();
  for (const s of series) {
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.marker ? 2 : 2.2; ctx.setLineDash(s.dashed ? [9, 5] : []);
    if (s.marker) {
      for (const p of s.points) {
        if (p.i < 1 || p.i > 100000 || p.t < 0.01 || p.t > 10000) continue;
        ctx.beginPath(); ctx.arc(x(p.i), y(p.t), 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      }
      continue;
    }
    ctx.beginPath(); let drawing = false;
    for (const p of s.points) {
      if (!(p.i > 0 && p.t > 0) || p.i < 1 || p.i > 100000 || p.t < 0.0099 || p.t > 10001) { drawing = false; continue; }
      if (!drawing) { ctx.moveTo(x(p.i), y(p.t)); drawing = true; } else ctx.lineTo(x(p.i), y(p.t));
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#171717'; ctx.font = 'bold 18px "Microsoft JhengHei", sans-serif'; ctx.textAlign = 'left'; ctx.fillText('曲線名稱', 1080, top);
  ctx.font = '15px "Microsoft JhengHei", sans-serif';
  const legendRows = Math.ceil(series.length / legendColumns);
  series.forEach((s, i) => {
    const column = Math.floor(i / legendRows);
    const row = i % legendRows;
    const px = 1080 + column * 290;
    const py = top + 30 + row * 20;
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = 2; ctx.setLineDash(s.dashed ? [7, 4] : []);
    ctx.beginPath(); ctx.moveTo(px, py - 5); ctx.lineTo(px + 38, py - 5); ctx.stroke(); ctx.setLineDash([]);
    let label = s.name.replace(/^[-－]+/, '');
    const maxLength = legendColumns === 2 ? 16 : 19;
    if (label.length > maxLength) label = `${label.slice(0, maxLength - 1)}…`;
    ctx.fillText(label, px + 46, py);
  });
}
