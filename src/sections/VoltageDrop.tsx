import { useMemo, useState } from 'react';
import { useAppState, uid } from '../state/AppState';
import {
  calcVoltageDrop, feederNodes, newFeederSegment, newBranchCircuit,
  CIRCUIT_INFO, FEEDER_ROOT, FEEDER_ROOT_LV, FEEDER_LIMIT, BRANCH_LIMIT, TOTAL_LIMIT,
  type CircuitType, type VDGroup, type FeederSegment, type BranchCircuit,
  type FeederSegResult, type BranchResult,
} from '../calc/voltageDrop';
import { ALL_CONDUCTORS, conductorById, conductorOhmPerM, INSULATION_TYPES, VD_TEMP_C } from '../data/electricalData';
import {
  NumberField, SelectField, Panel, ResultRow, StatusBadge, WarnBadge,
  SectionHeader, AddButton, DangerButton, num, Label,
} from '../components/eng';

type LineFields = FeederSegment | BranchCircuit;

const conductorOptions = [
  { value: 'custom', label: '自訂阻抗' },
  ...ALL_CONDUCTORS.map((c) => ({ value: c.id, label: c.label })),
];

const circuitOptions = (Object.keys(CIRCUIT_INFO) as CircuitType[]).map((k) => ({
  value: k,
  label: CIRCUIT_INFO[k].label,
}));

const panelInputCls =
  'w-full h-11 px-3 bg-white border border-neutral-300 text-[14px] focus:outline-none focus:border-neutral-900 min-w-0';

/** 幹線段／支線共用的線路參數欄位群 */
function LineFieldsGrid({ seg, onChange }: { seg: LineFields; onChange: (p: Partial<LineFields>) => void }) {
  const info = CIRCUIT_INFO[seg.circuit];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div className="col-span-2">
        <SelectField label="配線方式" value={seg.circuit} onChange={(v) => onChange({ circuit: v as CircuitType })} options={circuitOptions} />
        <p className="mt-1 font-mono text-[11px] text-neutral-400">{info.formula}</p>
      </div>
      <SelectField label="導體規格" value={seg.conductorId} onChange={(v) => onChange({ conductorId: v })} options={conductorOptions} />
      {conductorById(seg.conductorId)?.kind === 'cable' && (
        <SelectField
          label="線種"
          value={seg.insulation ?? 'XLPE'}
          onChange={(v) => onChange({ insulation: v as LineFields['insulation'] })}
          options={INSULATION_TYPES.map((t) => ({ value: t, label: t }))}
        />
      )}
      <NumberField label="長度" unit="m" value={seg.lengthM} onChange={(v) => onChange({ lengthM: v })} />
      <NumberField label="並聯迴數" value={seg.parallelRuns} min={1} step={1} onChange={(v) => onChange({ parallelRuns: Math.max(1, Math.round(v)) })} />
      <NumberField label="負載電流" unit="A" value={seg.currentA} onChange={(v) => onChange({ currentA: v })} hint="功率因數以 0.9 計" />
      <NumberField label="基準電壓" unit="V" value={seg.voltageV} onChange={(v) => onChange({ voltageV: v })} hint={info.voltageHint} />
      {seg.conductorId === 'custom' ? (
        <>
          <NumberField label="自訂 R" unit="mΩ/m" value={seg.customROhmPerM * 1000} step={0.001} onChange={(v) => onChange({ customROhmPerM: v / 1000 })} />
          <NumberField label="自訂 X" unit="mΩ/m" value={seg.customXOhmPerM * 1000} step={0.001} onChange={(v) => onChange({ customXOhmPerM: v / 1000 })} />
        </>
      ) : (
        <div>
          <Label>資料庫阻抗</Label>
          <div className="h-11 px-3 flex items-center border border-neutral-200 bg-neutral-100 font-mono text-[12px] text-neutral-600 tabular-nums">
            {(() => {
              const c = conductorById(seg.conductorId);
              if (!c) return '—';
              const { r, x } = conductorOhmPerM(c, VD_TEMP_C);
              return `R ${num(r * 1000, 4)} · X ${num(x * 1000, 4)} mΩ/m`;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

function FeederCard({ r, index, nodes, onChange, onDelete }: {
  r: FeederSegResult; index: number; nodes: string[];
  onChange: (p: Partial<FeederSegment>) => void; onDelete: () => void;
}) {
  const seg = r.seg;
  return (
    <div className="border border-neutral-200 p-3 space-y-3 bg-neutral-50/50">
      <div className="flex items-center gap-2">
        <span className="shrink-0 font-mono text-[11px] font-bold text-neutral-400 w-7">{String(index + 1).padStart(2, '0')}</span>
        <select
          className={panelInputCls}
          value={seg.fromPanel}
          onChange={(e) => onChange({ fromPanel: e.target.value })}
        >
          <option value="">接自盤體…</option>
          {nodes.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <span className="shrink-0 text-neutral-400 font-mono">→</span>
        <input className={panelInputCls} value={seg.toPanel} placeholder="下游盤體（如：一樓動力盤）" onChange={(e) => onChange({ toPanel: e.target.value })} />
        <DangerButton text="刪除" onClick={onDelete} />
      </div>
      <LineFieldsGrid seg={seg} onChange={onChange} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-dashed border-neutral-200">
        <span className="font-mono text-[13px] tabular-nums text-neutral-800">
          ΔV = {num(r.deltaV, 2)} V（{num(r.deltaVPct, 2)} %）
        </span>
        <span className="font-mono text-[13px] tabular-nums font-bold text-neutral-900">
          累計 {r.cumPct !== null ? `${num(r.cumPct, 2)} %` : '—'}
        </span>
        {r.unresolved ? (
          <WarnBadge text={`找不到上游盤體「${seg.fromPanel}」`} />
        ) : (
          <StatusBadge pass={r.pass} passText={`累計 ≤ ${FEEDER_LIMIT}% 合格`} failText={`累計 > ${FEEDER_LIMIT}% 超標`} />
        )}
      </div>
    </div>
  );
}

function BranchCard({ r, nodes, onChange, onDelete }: {
  r: BranchResult; nodes: string[];
  onChange: (p: Partial<BranchCircuit>) => void; onDelete: () => void;
}) {
  const seg = r.seg;
  return (
    <div className="border border-neutral-200 p-3 space-y-3 bg-neutral-50/50">
      <div className="flex items-center gap-2">
        <input className={panelInputCls} value={seg.name} placeholder="末端迴路名稱（如：排風機迴路）" onChange={(e) => onChange({ name: e.target.value })} />
        <DangerButton text="刪除" onClick={onDelete} />
      </div>
      <div className="max-w-xs">
        <SelectField label="接自盤體" value={seg.fromPanel} onChange={(v) => onChange({ fromPanel: v })} options={nodes.map((n) => ({ value: n, label: n }))} />
      </div>
      <LineFieldsGrid seg={seg} onChange={onChange} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 border-t border-dashed border-neutral-200">
        <span className="font-mono text-[13px] tabular-nums text-neutral-800">
          ΔV = {num(r.deltaV, 2)} V（{num(r.deltaVPct, 2)} %）
        </span>
        <StatusBadge pass={r.branchPass} passText={`支線 ≤ ${BRANCH_LIMIT}% 合格`} failText={`支線 > ${BRANCH_LIMIT}% 超標`} />
        {r.totalPct !== null ? (
          <>
            <span className="font-mono text-[13px] tabular-nums font-bold text-neutral-900">
              總計（幹線 {num(r.cumAtPanel ?? 0, 2)}% ＋支線 {num(r.deltaVPct, 2)}%）= {num(r.totalPct, 2)} %
            </span>
            <StatusBadge pass={r.totalPass} passText={`總計 ≤ ${TOTAL_LIMIT}% 合格`} failText={`總計 > ${TOTAL_LIMIT}% 超標`} />
          </>
        ) : (
          <WarnBadge text={`接自盤體「${seg.fromPanel}」不在幹線上`} />
        )}
      </div>
    </div>
  );
}

export default function VoltageDropSection() {
  const { state, setState } = useAppState();
  const groups = state.vd.groups;
  const autoRoot = state.submission.voltageLevel === 'LV' ? FEEDER_ROOT_LV : FEEDER_ROOT;
  const root = (state.submission.vdRoot || '').trim() || autoRoot;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const setRootName = (name: string) =>
    setState((s) => {
      const oldRoot = (s.submission.vdRoot || '').trim() || autoRoot;
      const newRoot = name.trim() || autoRoot;
      return {
        ...s,
        submission: { ...s.submission, vdRoot: name },
        vd: {
          groups: s.vd.groups.map((g) => ({
            ...g,
            feeder: g.feeder.map((f) => (f.fromPanel.trim() === oldRoot ? { ...f, fromPanel: newRoot } : f)),
            branches: g.branches.map((b) => (b.fromPanel.trim() === oldRoot ? { ...b, fromPanel: newRoot } : b)),
          })),
        },
      };
    });

  const feederDefaultV = () =>
    state.submission.voltageLevel === 'LV' ? 380 : Number(state.submission.hvVoltage) * 1000;

  const setGroup = (id: string, patch: Partial<VDGroup>) =>
    setState((s) => ({ ...s, vd: { groups: s.vd.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) } }));
  const delGroup = (id: string) =>
    setState((s) => ({ ...s, vd: { groups: s.vd.groups.filter((g) => g.id !== id) } }));

  const setFeeder = (gid: string, id: string, patch: Partial<FeederSegment>) =>
    setState((s) => ({
      ...s,
      vd: {
        groups: s.vd.groups.map((g) =>
          g.id === gid ? { ...g, feeder: g.feeder.map((f) => (f.id === id ? { ...f, ...patch } : f)) } : g
        ),
      },
    }));
  const setBranch = (gid: string, id: string, patch: Partial<BranchCircuit>) =>
    setState((s) => ({
      ...s,
      vd: {
        groups: s.vd.groups.map((g) =>
          g.id === gid ? { ...g, branches: g.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)) } : g
        ),
      },
    }));

  const groupResults = useMemo(
    () =>
      groups.map((g) => ({
        group: g,
        result: calcVoltageDrop(g.feeder, g.branches, root),
        nodes: feederNodes(g.feeder, root),
      })),
    [groups, root]
  );

  return (
    <div>
      <SectionHeader
        no="02"
        title="電壓降計算"
        standard="IEC 60364-5-52 · 屋內線路裝置規則"
        desc={`計算範圍自「${root}」起（之前不計壓降）。每一組＝一條幹線＋其支線：由${root}逐段經各盤體至末端迴路前開關箱，各盤體累計 ≤ ${FEEDER_LIMIT}%；支線 ≤ ${BRANCH_LIMIT}%；合計 ≤ ${TOTAL_LIMIT}%。不同系統按最下方「新增一組」另開。`}
      />

      <Panel className="mb-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          <div>
            <Label>受電點名稱（幹線起點）</Label>
            <input
              className={panelInputCls}
              value={state.submission.vdRoot}
              placeholder={autoRoot}
              onChange={(e) => setRootName(e.target.value)}
            />
          </div>
        </div>
        <p className="mt-2 text-[11px] text-neutral-400">
          空白時自動使用「{autoRoot}」；改名時幹線起點會一起更新。
        </p>
      </Panel>

      <div className="space-y-6">
        {groupResults.map(({ group, result, nodes }, gi) => {
          const open = !collapsed[group.id];
          return (
            <div key={group.id} className="border border-neutral-300 bg-white">
              <div className="flex items-center gap-3 px-4 py-3 border-b border-neutral-300">
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => ({ ...c, [group.id]: open }))}
                  className="shrink-0 w-8 h-8 border border-neutral-300 text-[14px] font-bold text-neutral-600 hover:border-neutral-900 hover:text-neutral-900"
                  title={open ? '收合' : '展開'}
                >
                  {open ? '−' : '＋'}
                </button>
                <span className="shrink-0 font-mono text-[11px] font-bold tracking-[0.18em] text-neutral-400">
                  計算 {String(gi + 1).padStart(2, '0')}
                </span>
                <input
                  className={panelInputCls + ' font-bold'}
                  value={group.name}
                  placeholder="計算名稱（如：一樓動力盤幹線系統）"
                  onChange={(e) => setGroup(group.id, { name: e.target.value })}
                />
                <StatusBadge pass={result.allPass} passText="合格" failText="超標" />
                <DangerButton text="刪除此組" onClick={() => delGroup(group.id)} />
              </div>

              {open && (
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 p-4">
                  <div className="space-y-5 min-w-0">
                    <Panel title={`幹線與支線（${root} → 各盤體 → 末端迴路）`}>
                      <div className="space-y-4">
                        {result.feeder.map((r, i) => (
                          <FeederCard
                            key={r.seg.id}
                            r={r}
                            index={i}
                            nodes={nodes}
                            onChange={(p) => setFeeder(group.id, r.seg.id, p)}
                            onDelete={() => setGroup(group.id, { feeder: group.feeder.filter((f) => f.id !== r.seg.id) })}
                          />
                        ))}
                        <AddButton
                          text="新增幹線段（盤體間線路）"
                          onClick={() => {
                            const last = group.feeder[group.feeder.length - 1];
                            const seg = newFeederSegment(uid(), last ? last.toPanel : root);
                            seg.voltageV = last ? last.voltageV : feederDefaultV();
                            setGroup(group.id, { feeder: [...group.feeder, seg] });
                          }}
                        />
                        <div className="mt-2 pt-4 border-t border-neutral-200">
                          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                            支線（末端迴路）
                          </p>
                          <div className="space-y-4">
                            {result.branches.map((r) => (
                              <BranchCard
                                key={r.seg.id}
                                r={r}
                                nodes={nodes}
                                onChange={(p) => setBranch(group.id, r.seg.id, p)}
                                onDelete={() => setGroup(group.id, { branches: group.branches.filter((b) => b.id !== r.seg.id) })}
                              />
                            ))}
                            <AddButton
                              text="新增支線迴路"
                              onClick={() =>
                                setGroup(group.id, {
                                  branches: [...group.branches, newBranchCircuit(uid(), nodes[nodes.length - 1] ?? root)],
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </Panel>
                  </div>

                  <div className="space-y-5 min-w-0">
                    <Panel title="本組計算結果">
                      <div>
                        <ResultRow label={`幹線最大累計 ΔV（≤ ${FEEDER_LIMIT}%）`} value={`${num(result.maxFeederCumPct, 2)} %`} strong />
                        <ResultRow label={`支線最大 ΔV（≤ ${BRANCH_LIMIT}%）`} value={`${num(result.maxBranchPct, 2)} %`} strong />
                        <ResultRow label={`最大總壓降（≤ ${TOTAL_LIMIT}%）`} value={`${num(result.maxTotalPct, 2)} %`} strong />
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <StatusBadge pass={result.allPass} passText="本組全部合格" failText="本組有迴路超標" />
                        {result.feeder.some((r) => r.unresolved) && (
                          <WarnBadge text={`${result.feeder.filter((r) => r.unresolved).length} 段上游盤體未串接`} />
                        )}
                      </div>
                    </Panel>
                    <Panel title="各盤體累計電壓降一覽">
                      <div className="max-h-64 overflow-y-auto">
                        <ResultRow label={root} value="0.00 %" />
                        {result.feeder
                          .filter((r) => r.cumPct !== null && r.seg.toPanel.trim())
                          .map((r) => (
                            <ResultRow key={r.seg.id} label={r.seg.toPanel} value={`${num(r.cumPct ?? 0, 2)} %`} />
                          ))}
                      </div>
                    </Panel>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() =>
            setState((s) => {
              const first = newFeederSegment(uid(), root);
              first.voltageV = feederDefaultV();
              return {
                ...s,
                vd: {
                  groups: [...s.vd.groups, { id: uid(), name: '', feeder: [first], branches: [] }],
                },
              };
            })
          }
          className="min-h-[56px] w-full border-2 border-dashed border-neutral-400 text-[15px] font-bold text-neutral-500 hover:border-neutral-900 hover:text-neutral-900 transition-colors"
        >
          ＋ 新增一組（幹線＋支線）
        </button>
      </div>
    </div>
  );
}
