import { useMemo, useState } from 'react';
import { useAppState, uid, type SCGroup } from '../state/AppState';
import {
  calcShortCircuit, newSCSegment, scNodes,
  SC_ROOT, TAIPOWER_SC_MVA, LV_SCHEMES,
  type SCSegment, type MotorGroup, type UpstreamRef, type LVSchemeId,
} from '../calc/shortCircuit';
import { ALL_CONDUCTORS, conductorById, conductorOhmPerM, INSULATION_TYPES, SC_TEMP_C } from '../data/electricalData';
import {
  NumberField, SelectField, CheckField, Panel, StatusBadge, WarnBadge,
  SectionHeader, AddButton, DangerButton, num, Label,
} from '../components/eng';

const conductorOptions = [
  { value: 'custom', label: '自訂阻抗' },
  ...ALL_CONDUCTORS.map((c) => ({ value: c.id, label: c.label })),
];

const txtCls =
  'w-full h-11 px-3 bg-white border border-neutral-300 text-[14px] focus:outline-none focus:border-neutral-900 min-w-0';

export default function ShortCircuitSection() {
  const { state, setState } = useAppState();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const groups = state.scGroups;

  const setGroup = (id: string, patch: Partial<SCGroup>) =>
    setState((s) => ({ ...s, scGroups: s.scGroups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const setSeg = (gid: string, id: string, patch: Partial<SCSegment>) =>
    setState((s) => ({
      ...s,
      scGroups: s.scGroups.map((g) =>
        g.id === gid ? { ...g, segments: g.segments.map((x) => (x.id === id ? { ...x, ...patch } : x)) } : g
      ),
    }));

  // 變更台電供電電壓：同組所有高壓側電壓（>1000V）連動同步，一次側不再亂跳
  const setSysKV = (gid: string, sysKV: SCGroup['settings']['sysKV']) =>
    setState((s) => ({
      ...s,
      scGroups: s.scGroups.map((g) => {
        if (g.id !== gid) return g;
        const v = Number(sysKV) * 1000;
        return {
          ...g,
          settings: { ...g.settings, sysKV },
          segments: g.segments.map((seg) => {
            if (seg.kind === 'transformer' && seg.trPrimaryV > 1000) {
              return { ...seg, trPrimaryV: v, voltageV: v };
            }
            if (seg.kind === 'line' && seg.voltageV > 1000) {
              return { ...seg, voltageV: v };
            }
            return seg;
          }),
          nodes: g.nodes.map((n) => (n.voltageV > 1000 ? { ...n, voltageV: v } : n)),
        };
      }),
    }));

  // 依上游節點決定新增段落的預設電壓（低壓組責分點 = 方案二次側電壓；高壓組責分點 = 配電網電壓；下游節點沿用其電壓）
  const defaultVoltageFor = (group: SCGroup, fromNode: string): number => {
    const from = fromNode.trim();
    const rootV = group.lvScheme ? LV_SCHEMES[group.lvScheme].secondaryV : Number(group.settings.sysKV) * 1000;
    if (from === '' || from === SC_ROOT) return rootV;
    for (const seg of group.segments) {
      if (seg.toNode.trim() === from) {
        return seg.kind === 'transformer' ? seg.trSecondaryV : seg.voltageV;
      }
    }
    return rootV;
  };
  const setMotor = (gid: string, patch: Partial<MotorGroup>) =>
    setState((s) => ({
      ...s,
      scGroups: s.scGroups.map((g) => (g.id === gid ? { ...g, motor: { ...g.motor, ...patch } } : g)),
    }));

  const groupResults = useMemo(() => {
    // 依組別順序解析：若本組第一段為變壓器段且其接自節點屬於先前組，起始阻抗引用該組該節點累計 pu
    const out: Array<{ group: (typeof groups)[number]; result: ReturnType<typeof calcShortCircuit> }> = [];
    const knownNodes = new Map<string, UpstreamRef>(); // 節點名 → 累計 pu（跨組引用用）
    for (const g of groups) {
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
  }, [groups]);

  return (
    <div>
      <SectionHeader
        no="01"
        title="三相短路電流計算"
        standard="IEC 60909-0 · 標么制"
        desc="全標么制計算（基準容量預設 1 MVA）。電網 Z_Q(pu) = S_base/S″kQ；各段線路、變壓器阻抗換算 pu 後逐盤串接累加；I″k = c·I_base/Z(pu)。各段以「接自盤體（變壓器）」下拉選擇上游，下游名稱手動輸入並可供後段引用（樹狀串接，支援同一盤體分接多條下游）。馬達倒灌全系統填一筆群組，掛第一低壓盤，下游各盤沿用原值（保守，不衰減）。導體電阻統一採 20°C 基準；內建匯流排表值按 R20 使用，若實際型錄為其他溫度或運轉狀態阻抗，不得直接視為 R20。"
      />

      <div className="mb-6">
        <button
          type="button"
          disabled={groups.some((g) => g.name.startsWith('高壓箱體'))}
          onClick={() => {
            const sysV = Number('22.8') * 1000;
            const hvGroup: SCGroup = {
              id: uid(),
              name: '高壓箱體（責分點→MOF→MVCB）',
              settings: { sysKV: '22.8', sBaseMVA: 1, gridXR: 6, cMaxHV: 1.1, cMinHV: 1.0, cMaxLV: 1.1, cMinLV: 0.95, applyKT: true },
              segments: [
                { ...newSCSegment(uid(), SC_ROOT, 'line', sysV), toNode: 'MOF', conductorId: 'hv-38', lengthM: 30 },
                { ...newSCSegment(uid(), 'MOF', 'line', sysV), toNode: 'MVCB', conductorId: 'hv-38', lengthM: 5 },
              ],
              nodes: [
                { name: 'MOF', voltageV: sysV, breakerKA: 25 },
                { name: 'MVCB', voltageV: sysV, breakerKA: 25 },
              ],
              motor: { enabled: false, totalKVA: 0, lrRatio: 6.7, xrRatio: 6, atNode: '', seriesTrKVA: null, seriesTrZPct: null },
              lvScheme: null,
            };
            setState((st) => ({ ...st, scGroups: [hvGroup, ...st.scGroups] }));
          }}
          className="min-h-[48px] px-5 border-2 border-neutral-900 text-[14px] font-bold text-neutral-900 hover:bg-neutral-900 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-neutral-900"
        >
          ＋ 加入高壓箱體（自設變電站案件：責分點 → MOF → MVCB）
        </button>
        <p className="mt-2 text-[12px] text-neutral-400 leading-relaxed">
          預設為台電低壓供電：責任分界點位於台電配電變壓器二次側（220／380 V），電網阻抗 Z_Q 與台電變壓器阻抗 Z_T 已內建計入，自責分點開始填下游線路段即可。自設變電站案件請按此鈕加入高壓箱體群組，再將低壓組第一段變壓器的「接自盤體」改選高壓組節點（如 MVCB），起始阻抗自動引用高壓組累計值。
        </p>
      </div>

      <div className="space-y-8">
        {groupResults.map(({ group, result }, gi) => {
          const nodeNames = scNodes(group.segments, group.nodes.map((n) => n.name));
          const otherGroupNodes = groupResults
            .filter(({ group: og }) => og.id !== group.id)
            .flatMap(({ group: og }) => scNodes(og.segments, og.nodes.map((n) => n.name)).filter((n) => n !== SC_ROOT).map((n) => ({ name: n, groupName: og.name || '未命名組' })))
            .filter((x) => !nodeNames.includes(x.name));
          const setS = (patch: Partial<SCGroup['settings']>) => setGroup(group.id, { settings: { ...group.settings, ...patch } });
          // 台電低壓供電組：責任分界點位於台電變壓器二次側，Z_Q+Z_T 由引擎內建，段列僅下游線路
          const scheme = group.lvScheme ? LV_SCHEMES[group.lvScheme] : null;
          const setScheme = (sid: LVSchemeId) => {
            const sc = LV_SCHEMES[sid];
            setState((st) => ({
              ...st,
              scGroups: st.scGroups.map((g) => {
                if (g.id !== group.id) return g;
                // 方案二次側電壓連動：責分點節點與直掛責分點之線路段電壓同步
                return {
                  ...g,
                  lvScheme: sid,
                  segments: g.segments.map((x) =>
                    x.kind === 'line' && x.fromNode.trim() === SC_ROOT ? { ...x, voltageV: sc.secondaryV } : x
                  ),
                  nodes: g.nodes.map((n) =>
                    n.name.trim() === SC_ROOT ? { ...n, voltageV: sc.secondaryV } : n
                  ),
                };
              }),
            }));
          };

          return (
            <div key={group.id} className="space-y-5 border-t-2 border-neutral-900 pt-5 first:border-t-0 first:pt-0">
              {/* 組名稱 */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => ({ ...c, [group.id]: !c[group.id] }))}
                  className="shrink-0 w-8 h-8 border border-neutral-300 text-[14px] font-bold text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
                  title={collapsed[group.id] ? '展開' : '收合'}
                >
                  {collapsed[group.id] ? '＋' : '−'}
                </button>
                <span className="shrink-0 font-mono text-[11px] font-bold tracking-[0.18em] text-neutral-400">
                  計算 {String(gi + 1).padStart(2, '0')}
                </span>
                <input
                  className={txtCls + ' font-bold max-w-md'}
                  value={group.name}
                  placeholder="計算名稱（如：高壓受電系統）"
                  onChange={(e) => setGroup(group.id, { name: e.target.value })}
                />
                <DangerButton
                  text="刪除此組"
                  onClick={() => setState((s) => ({ ...s, scGroups: s.scGroups.filter((g) => g.id !== group.id) }))}
                />
              </div>

              <div className={'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5' + (collapsed[group.id] ? ' hidden' : '')}>
                {/* ===== 左：輸入 ===== */}
                <div className="space-y-5 min-w-0">
                  <Panel title="電網與基準設定">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {group.lvScheme !== null && (
                        <SelectField
                          label="台電低壓供電方案"
                          value={group.lvScheme}
                          onChange={(v) => setScheme(v as LVSchemeId)}
                          options={(Object.entries(LV_SCHEMES) as [LVSchemeId, (typeof LV_SCHEMES)[LVSchemeId]][]).map(([id, sc]) => ({ value: id, label: sc.label }))}
                        />
                      )}
                      <SelectField
                        label="台電配電網電壓"
                        value={group.settings.sysKV}
                        onChange={(v) => setSysKV(group.id, v as SCGroup['settings']['sysKV'])}
                        options={[
                          { value: '22.8', label: '22.8 kV' },
                          { value: '11.4', label: '11.4 kV' },
                        ]}
                      />
                      <div>
                        <Label>台電短路容量（審查基準）</Label>
                        <div className="h-11 px-3 flex items-center border border-neutral-200 bg-neutral-100 font-mono text-[14px] tabular-nums text-neutral-800">
                          {TAIPOWER_SC_MVA[group.settings.sysKV]} MVA（固定）
                        </div>
                      </div>
                      <NumberField label="基準容量 S_base" unit="MVA" value={group.settings.sBaseMVA} step={0.1} min={0.1} onChange={(v) => setS({ sBaseMVA: Math.max(0.1, v) })} />
                      <NumberField label="電網 X/R" value={group.settings.gridXR} step={0.5} onChange={(v) => setS({ gridXR: v })} hint="預設 6" />
                      <NumberField label="c_max 高壓" value={group.settings.cMaxHV} step={0.01} onChange={(v) => setS({ cMaxHV: v })} hint="IEC 60909：1.1" />
                      <NumberField label="c_max 低壓 / c_min 低壓" value={group.settings.cMaxLV} step={0.01} onChange={(v) => setS({ cMaxLV: v })} hint="低壓 1.1／0.95" />
                    </div>
                    <div className="mt-4 border-t border-neutral-200 pt-3 flex flex-wrap gap-x-8 gap-y-2">
                      <CheckField
                        label="套用 IEC 60909 變壓器修正因子 K_T"
                        checked={group.settings.applyKT}
                        onChange={(v) => setS({ applyKT: v })}
                      />
                    </div>
                    <p className="mt-3 font-mono text-[12px] text-neutral-500">
                      電網 Z_Q = {group.settings.sBaseMVA}/{TAIPOWER_SC_MVA[group.settings.sysKV]} = {num(result.zGridPu.z, 5)} pu
                      （R={num(result.zGridPu.r, 5)}，X={num(result.zGridPu.x, 5)}）
                    </p>
                    {scheme && result.zTrPu && (
                      <p className="mt-2 font-mono text-[12px] text-neutral-500">
                        台電變壓器 Z_T = {scheme.trZPct}%×S_base/{scheme.trKVA} kVA{group.settings.applyKT ? '（含 K_T）' : ''} = {num(result.zTrPu.z, 5)} pu
                        　→　責任分界點（{scheme.secondaryV} V）起始 Z = Z_Q＋Z_T = {num(result.startZPu.z, 5)} pu
                      </p>
                    )}
                    {result.startIsUpstream && (
                      <p className="mt-2 text-[12px] text-blue-800 bg-blue-50 border border-blue-200 px-3 py-2">
                        本組自「{result.startNode}」引入，起始阻抗沿用上游計算組之累計值 Z = {num(result.startZPu.z, 5)} pu（含電網 Z_Q）。
                      </p>
                    )}
                  </Panel>

                  <Panel title="線路段與變壓器段（接自盤體 → 本段盤體／變壓器）">
                    <div className="space-y-4">
                      {scheme && (
                        <div className="border border-neutral-300 bg-neutral-100 px-3 py-2.5 text-[13px] text-neutral-700 leading-relaxed">
                          台電配電變壓器：{scheme.label}。責任分界點位於其二次側（{scheme.secondaryV} V），Z_Q 與變壓器阻抗（%Z={scheme.trZPct}%、X/R={scheme.trXR}）已內建計入，請自責分點開始填下游線路段。
                        </div>
                      )}
                      {result.segments.map((sr, i) => {
                        const seg = sr.seg;
                        return (
                          <div key={seg.id} className="border border-neutral-200 p-3 space-y-3 bg-neutral-50/50">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="shrink-0 font-mono text-[11px] font-bold text-neutral-400 w-7">{String(i + 1).padStart(2, '0')}</span>
                              <button
                                type="button"
                                onClick={() => setSeg(group.id, seg.id, { kind: seg.kind === 'line' ? 'transformer' : 'line' })}
                                className={
                                  'shrink-0 min-h-[40px] px-3 text-[12px] font-bold tracking-wider border ' +
                                  (seg.kind === 'transformer'
                                    ? 'border-amber-600 text-amber-700 bg-amber-50'
                                    : 'border-neutral-400 text-neutral-600')
                                }
                              >
                                {seg.kind === 'transformer' ? '變壓器段' : '線路段'}
                              </button>
                              <select
                                className={txtCls + ' flex-1'}
                                value={seg.fromNode}
                                onChange={(e) => setSeg(group.id, seg.id, { fromNode: e.target.value })}
                              >
                                <option value="">接自盤體（變壓器）…</option>
                                <optgroup label="本組節點">
                                  {nodeNames.map((n) => (
                                    <option key={n} value={n}>{n === SC_ROOT && scheme ? `${n}（${scheme.secondaryV} V）` : n}</option>
                                  ))}
                                </optgroup>
                                {otherGroupNodes.length > 0 && (
                                  <optgroup label="其他組節點（引用上游阻抗）">
                                    {otherGroupNodes.map((x) => (
                                      <option key={x.name} value={x.name}>{x.name}（{x.groupName}）</option>
                                    ))}
                                  </optgroup>
                                )}
                              </select>
                              <span className="shrink-0 text-neutral-400 font-mono">→</span>
                              <input className={txtCls + ' flex-1'} value={seg.toNode} placeholder="盤體（變壓器）名稱" onChange={(e) => setSeg(group.id, seg.id, { toNode: e.target.value })} />
                              <DangerButton text="刪除" onClick={() => setGroup(group.id, { segments: group.segments.filter((x) => x.id !== seg.id) })} />
                            </div>

                            {seg.kind === 'line' ? (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <SelectField label="導體規格" value={seg.conductorId} onChange={(v) => setSeg(group.id, seg.id, { conductorId: v })} options={conductorOptions} />
                                {conductorById(seg.conductorId)?.kind === 'cable' && (
                                  <SelectField
                                    label="線種"
                                    value={seg.insulation ?? 'XLPE'}
                                    onChange={(v) => setSeg(group.id, seg.id, { insulation: v as SCSegment['insulation'] })}
                                    options={INSULATION_TYPES.map((t) => ({ value: t, label: t }))}
                                  />
                                )}
                                <NumberField label="長度" unit="m" value={seg.lengthM} onChange={(v) => setSeg(group.id, seg.id, { lengthM: v })} />
                                <NumberField label="並聯迴數" value={seg.parallelRuns} min={1} step={1} onChange={(v) => setSeg(group.id, seg.id, { parallelRuns: Math.max(1, Math.round(v)) })} />
                                <NumberField label="基準電壓（線）" unit="V" value={seg.voltageV} onChange={(v) => setSeg(group.id, seg.id, { voltageV: v })} />
                                {seg.conductorId === 'custom' ? (
                                  <>
                                    <NumberField label="自訂 R（20°C）" unit="mΩ/m" value={seg.customROhmPerM * 1000} step={0.001} onChange={(v) => setSeg(group.id, seg.id, { customROhmPerM: v / 1000 })} />
                                    <NumberField label="自訂 X" unit="mΩ/m" value={seg.customXOhmPerM * 1000} step={0.001} onChange={(v) => setSeg(group.id, seg.id, { customXOhmPerM: v / 1000 })} />
                                  </>
                                ) : (
                                  <div className="col-span-2">
                                    <Label>資料庫阻抗（20°C）</Label>
                                    <div className="h-11 px-3 flex items-center border border-neutral-200 bg-neutral-100 font-mono text-[12px] text-neutral-600 tabular-nums">
                                      {(() => {
                                        const c = conductorById(seg.conductorId);
                                        if (!c) return '—';
                                        const { r, x } = conductorOhmPerM(c, SC_TEMP_C);
                                        return `R ${num(r * 1000, 4)} · X ${num(x * 1000, 4)} mΩ/m`;
                                      })()}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <SelectField
                                  label="相別"
                                  value={seg.trPhase}
                                  onChange={(v) => setSeg(group.id, seg.id, { trPhase: v as '1ph' | '3ph', trKVA: v === '1ph' ? 167 : 500 })}
                                  options={[
                                    { value: '3ph', label: '三相（預設 500 kVA）' },
                                    { value: '1ph', label: '單相（預設 167 kVA）' },
                                  ]}
                                />
                                <NumberField label="容量 S_rT" unit="kVA" value={seg.trKVA} onChange={(v) => setSeg(group.id, seg.id, { trKVA: v })} />
                                <NumberField label="%Z" unit="%" value={seg.trZPct} step={0.1} onChange={(v) => setSeg(group.id, seg.id, { trZPct: v })} hint="預設 6%" />
                                <NumberField label="X/R" value={seg.trXR} step={0.5} onChange={(v) => setSeg(group.id, seg.id, { trXR: v })} />
                                <NumberField label="一次側電壓" unit="V" value={seg.trPrimaryV} onChange={(v) => setSeg(group.id, seg.id, { trPrimaryV: v })} />
                                <NumberField label="二次側電壓" unit="V" value={seg.trSecondaryV} onChange={(v) => setSeg(group.id, seg.id, { trSecondaryV: v })} hint="下游盤體基準電壓" />
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-dashed border-neutral-200">
                              <span className="font-mono text-[12px] tabular-nums text-neutral-700">
                                {sr.desc}｜Z = {num(sr.zPu.z, 5)} pu
                                {sr.zOhm && `（${num(sr.zOhm.z * 1000, 3)} mΩ）`}
                              </span>
                              {sr.unresolved && <WarnBadge text={`上游「${seg.fromNode}」未串接`} />}
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex gap-3">
                        <AddButton
                          text="新增線路段"
                          onClick={() => {
                            const from = group.segments.length > 0 ? group.segments[group.segments.length - 1].toNode : SC_ROOT;
                            setGroup(group.id, {
                              segments: [...group.segments, newSCSegment(uid(), from, 'line', defaultVoltageFor(group, from))],
                            });
                          }}
                        />
                        <AddButton
                          text="新增變壓器段"
                          onClick={() => {
                            const from = group.segments.length > 0 ? group.segments[group.segments.length - 1].toNode : SC_ROOT;
                            const v = defaultVoltageFor(group, from);
                            setGroup(group.id, {
                              segments: [...group.segments, { ...newSCSegment(uid(), from, 'transformer', v), kind: 'transformer', trPrimaryV: v, trSecondaryV: 380 }],
                            });
                          }}
                        />
                      </div>
                    </div>
                  </Panel>

                  <Panel title="各盤體設備啟斷容量（變壓器段下游不列，歸上游盤體檢討）">
                    <div className="space-y-2">
                      {result.nodes.filter((n) => n.isEquip && n.name !== SC_ROOT).map((n) => (
                        <div key={n.name} className="flex items-center gap-3 flex-wrap">
                          <span className="font-mono text-[13px] font-semibold text-neutral-800 min-w-[8rem] truncate">{n.name}</span>
                          <span className="font-mono text-[11px] text-neutral-400">{n.isLV ? `${num(n.voltageV, 0)} V` : `${num(n.voltageV / 1000, 2)} kV`}</span>
                          <div className="w-36">
                            <NumberField
                              label="啟斷容量"
                              unit="kA"
                              value={n.breakerKA}
                              onChange={(v) =>
                                setGroup(group.id, {
                                  nodes: [
                                    ...group.nodes.filter((x) => x.name.trim() !== n.name),
                                    { name: n.name, voltageV: n.voltageV, breakerKA: v },
                                  ],
                                })
                              }
                            />
                          </div>
                          {n.pass === null ? (
                            <span className="text-[11px] text-neutral-400">未填啟斷容量</span>
                          ) : (
                            <StatusBadge pass={n.pass} passText="啟斷容量合格" failText="啟斷容量不足" />
                          )}
                        </div>
                      ))}
                    </div>
                  </Panel>

                  <Panel title="馬達負載（本計算群組一筆，掛載點下游不衰減）">
                    <CheckField
                      label="計入馬達倒灌電流"
                      checked={group.motor.enabled}
                      onChange={(v) => setMotor(group.id, { enabled: v })}
                      hint="高壓側：全場馬達總和並串聯最大變壓器 %Z；低壓側：僅該變壓器供電之馬達"
                    />
                    {group.motor.enabled && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                        <NumberField label="馬達群合計" unit="kVA" value={group.motor.totalKVA} onChange={(v) => setMotor(group.id, { totalKVA: v })} />
                        <NumberField label="I_LR/I_rM" value={group.motor.lrRatio} step={0.1} onChange={(v) => setMotor(group.id, { lrRatio: v })} hint="IEC 60909 建議 6.7" />
                        <NumberField label="馬達 X/R" value={group.motor.xrRatio} step={0.5} onChange={(v) => setMotor(group.id, { xrRatio: v })} />
                        <SelectField
                          label="掛載盤體"
                          value={group.motor.atNode}
                          onChange={(v) => setMotor(group.id, { atNode: v })}
                          options={nodeNames.map((n) => ({ value: n, label: n === SC_ROOT && scheme ? `${n}（${scheme.secondaryV} V）` : n }))}
                        />
                        <NumberField
                          label="串聯變壓器容量（高壓側用）"
                          unit="kVA"
                          value={group.motor.seriesTrKVA ?? 0}
                          min={0}
                          onChange={(v) => setMotor(group.id, { seriesTrKVA: v > 0 ? v : null })}
                          hint="高壓側簡化等效：填最大變壓器容量；低壓側填 0"
                        />
                        <NumberField
                          label="串聯變壓器 %Z（高壓側用）"
                          unit="%"
                          value={group.motor.seriesTrZPct ?? 0}
                          min={0}
                          step={0.5}
                          onChange={(v) => setMotor(group.id, { seriesTrZPct: v > 0 ? v : null })}
                          hint="低壓側填 0"
                        />
                      </div>
                    )}
                  </Panel>
                </div>

                {/* ===== 右：結果 ===== */}
                <div className="space-y-5 min-w-0">
                  <Panel title="各盤體故障電流">
                    <div className="space-y-3">
                      {result.nodes.filter((n) => n.isEquip && n.name !== SC_ROOT).map((n) => (
                        <div key={n.name} className="border border-neutral-200 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-bold text-neutral-900 truncate">{n.name}</span>
                            <span className="font-mono text-[11px] text-neutral-400">{n.isLV ? '低壓' : '高壓'}</span>
                          </div>
                          <div className="mt-2 font-mono text-[12px] tabular-nums text-neutral-700 space-y-0.5">
                            <div>Z = {num(n.zGrid.z, 5)} pu</div>
                            <div className="flex justify-between"><span>I″k_max</span><span className="font-bold text-neutral-900">{num(n.ikMaxKA)} kA</span></div>
                            {n.ikMotorKA > 0 && (
                              <div className="flex justify-between text-neutral-500">
                                <span>＋馬達{n.motorNegligible ? '（≤1% 可忽略）' : ''}</span><span>{num(n.ikMotorKA)} kA</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-dashed border-neutral-200 pt-0.5">
                              <span>合計 I″k</span><span className="font-bold text-neutral-900">{num(n.ikMaxTotalKA)} kA</span>
                            </div>
                          </div>
                          {n.pass !== null && (
                            <div className="mt-2">
                              <StatusBadge pass={n.pass} passText={`≤ ${n.breakerKA} kA 合格`} failText={`> ${n.breakerKA} kA 不足`} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {result.unresolvedCount > 0 && (
                      <div className="mt-3">
                        <WarnBadge text={`${result.unresolvedCount} 段上游未串接`} />
                      </div>
                    )}
                  </Panel>
                </div>
              </div>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() =>
            setState((s) => {
              const hv = s.scGroups.find((g) => g.name.startsWith('高壓箱體'));
              const blankMotor = { enabled: false, totalKVA: 0, lrRatio: 6.7, xrRatio: 6, atNode: '', seriesTrKVA: null, seriesTrZPct: null };
              const ng: SCGroup = hv
                ? {
                    // 複製既有高壓組設定（責分點→…→最後高壓節點），各自獨立可微調
                    id: uid(),
                    name: '',
                    settings: { ...hv.settings },
                    segments: hv.segments.map((x) => ({ ...x, id: uid() })),
                    nodes: hv.nodes.map((x) => ({ ...x })),
                    motor: { ...hv.motor },
                    lvScheme: null,
                  }
                : (() => {
                    // 無高壓箱體：台電低壓供電組，責分點＝台電變壓器二次側（Z_Q＋Z_T 內建），方案選擇器可自由切換
                    const sc = LV_SCHEMES['3ph500'];
                    return {
                      id: uid(),
                      name: '',
                      settings: { sysKV: '22.8', sBaseMVA: 1, gridXR: 6, cMaxHV: 1.1, cMinHV: 1.0, cMaxLV: 1.1, cMinLV: 0.95, applyKT: true },
                      segments: [],
                      nodes: [{ name: SC_ROOT, voltageV: sc.secondaryV, breakerKA: 0 }],
                      motor: { ...blankMotor, atNode: SC_ROOT },
                      lvScheme: '3ph500' as LVSchemeId,
                    };
                  })();
              return { ...s, scGroups: [...s.scGroups, ng] };
            })
          }
          className="min-h-[56px] w-full border-2 border-dashed border-neutral-400 text-[15px] font-bold text-neutral-500 hover:border-neutral-900 hover:text-neutral-900 transition-colors"
        >
          ＋ 新增短路計算（自動套用既有高壓設定，可再微調）
        </button>
      </div>
    </div>
  );
}
