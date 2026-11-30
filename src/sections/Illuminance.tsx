import { useMemo } from 'react';
import { useAppState, uid } from '../state/AppState';
import { calcRoom, type RoomInput } from '../calc/illuminance';
import { ILLUMINANCE_STANDARDS, WHOLE_UNIT_SPACE } from '../data/electricalData';
import {
  NumberField, SelectField, Panel, ResultRow, StatusBadge,
  SectionHeader, FormulaBlock, AddButton, DangerButton, num,
} from '../components/eng';

export function newRoom(id: string): RoomInput {
  return {
    id,
    name: '',
    areaM2: 80,
    lengthM: 10,
    widthM: 8,
    effHeightM: 2.8,
    wattPerFixture: 40,
    lampCountPerFixture: 1,
    fixtures: 8,
    ceilingRef: 70,
    wallRef: 50,
    cuOverride: null,
    mf: 0.75,
    targetLux: 500,
    cnsLux: 500,
    standardLabel: '辦公室（一般）',
  };
}

export default function IlluminanceSection() {
  const { state, setState } = useAppState();
  const rooms = state.rooms;

  const setRoom = (id: string, patch: Partial<RoomInput>) =>
    setState((s) => ({ ...s, rooms: s.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const results = useMemo(() => rooms.map(calcRoom), [rooms]);

  return (
    <div>
      <SectionHeader
        no="05"
        title="空間照度計算"
        standard="流明法 · CNS 12112 · JIS C 8030"
        desc="以流明法計算平均照度 E = F·N·CU·MF / A，光源流明以燈具瓦數 × 120 lm/W 計。室指數 K = L·W/[H·(L+W)] 歸入 JIS C 8030 之 11 檔查照明率（反射率：天花板／壁面可選，作業面以 30% 計；照明率為直照式燈具典型值，送審前請以燈具型錄覆核，亦可直接自訂 CU）。目標照度選類別時帶入 CNS 12112 基準，可覆寫以符合業主要求。"
      />

      <div className="space-y-5">
        {results.map((res, idx) => {
          const room = res.room;
          const cuOn = res.cuIsOverride;
          return (
            <div key={room.id} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5">
              <Panel title={`場所 ${idx + 1} — ${room.name || '未命名'}`}>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <div className="col-span-2 sm:col-span-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 mb-1">場所名稱</span>
                    <input
                      className="w-full h-11 px-3 bg-white border border-neutral-300 text-[14px] focus:outline-none focus:border-neutral-900"
                      value={room.name}
                      onChange={(e) => setRoom(room.id, { name: e.target.value })}
                    />
                  </div>
                  <SelectField
                    label="場所類別（CNS 12112）"
                    value={room.standardLabel}
                    onChange={(v) => {
                      const std = ILLUMINANCE_STANDARDS.find((k) => k.space === v);
                      setRoom(room.id, {
                        standardLabel: v,
                        targetLux: std?.lux ?? room.targetLux,
                        cnsLux: std?.lux ?? room.cnsLux,
                        name: room.name || v,
                        // 整戶平均模式：隔間未定型，以全戶總面積計，帶入建議 CU
                        ...(std?.wholeUnit ? { cuOverride: std.wholeUnit.cu } : {}),
                      });
                    }}
                    options={ILLUMINANCE_STANDARDS.map((k) => ({ value: k.space, label: `${k.space}（${k.lux} lx）` }))}
                  />
                  <NumberField
                    label="目標照度（可覆寫）"
                    unit="lx"
                    value={room.targetLux}
                    onChange={(v) => setRoom(room.id, { targetLux: v })}
                    hint={`CNS 基準 ${room.cnsLux} lx`}
                  />
                  <NumberField label="室面積 A" unit="m²" value={room.areaM2} step={1} min={0} onChange={(v) => setRoom(room.id, { areaM2: v })} hint={room.standardLabel === WHOLE_UNIT_SPACE ? '整戶室內總面積（含各室）' : '直接填寫，不規則房間適用'} />
                  {cuOn && (
                    <div className="col-span-2 sm:col-span-3 text-[12px] text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2">
                      已自訂 CU，以下室指數參數（長、寬、高度、反射率）不參與計算，僅單純以 E = F·N·CU·MF/A 求照度。
                    </div>
                  )}
                  <fieldset disabled={cuOn} className={`contents ${cuOn ? 'opacity-40' : ''}`}>
                    <NumberField label="室長 L（室指數用）" unit="m" value={room.lengthM} step={0.5} onChange={(v) => setRoom(room.id, { lengthM: v })} />
                    <NumberField label="室寬 W（室指數用）" unit="m" value={room.widthM} step={0.5} onChange={(v) => setRoom(room.id, { widthM: v })} />
                    <NumberField label="有效高度 H" unit="m" value={room.effHeightM} step={0.1} onChange={(v) => setRoom(room.id, { effHeightM: v })} hint="燈具至作業面之高度" />
                    <SelectField
                      label="天花板反射率"
                      value={String(room.ceilingRef)}
                      onChange={(v) => setRoom(room.id, { ceilingRef: Number(v) as RoomInput['ceilingRef'] })}
                      options={[
                        { value: '80', label: '80 %' },
                        { value: '70', label: '70 %' },
                        { value: '50', label: '50 %' },
                      ]}
                    />
                    <SelectField
                      label="壁面反射率"
                      value={String(room.wallRef)}
                      onChange={(v) => setRoom(room.id, { wallRef: Number(v) as RoomInput['wallRef'] })}
                      options={[
                        { value: '50', label: '50 %' },
                        { value: '30', label: '30 %' },
                        { value: '10', label: '10 %' },
                      ]}
                    />
                  </fieldset>
                  <NumberField label="每盞瓦數" unit="W" value={room.wattPerFixture} onChange={(v) => setRoom(room.id, { wattPerFixture: v })} hint="流明 = 瓦數 × 120 lm/W" />
                  <NumberField label="每具光源數" value={room.lampCountPerFixture} min={1} step={1} onChange={(v) => setRoom(room.id, { lampCountPerFixture: Math.max(1, Math.round(v)) })} />
                  <NumberField label="燈具數量 N" value={room.fixtures} min={0} step={1} onChange={(v) => setRoom(room.id, { fixtures: Math.max(0, Math.round(v)) })} />
                  <NumberField label="維護率 MF" value={room.mf} step={0.05} min={0.3} onChange={(v) => setRoom(room.id, { mf: Math.min(1, v) })} hint="一般辦公 0.75，潔淨場所 0.8" />
                  <NumberField
                    label="自訂 CU（0 = 查表）"
                    value={room.cuOverride ?? 0}
                    step={0.01}
                    onChange={(v) => setRoom(room.id, { cuOverride: v > 0 ? Math.min(1, v) : null })}
                    hint={room.standardLabel === WHOLE_UNIT_SPACE ? '整戶平均建議 0.7（隔間未定型，裝修不明）' : undefined}
                  />
                  <div className="flex items-end">
                    <DangerButton text="刪除此場所" onClick={() => setState((s) => ({ ...s, rooms: s.rooms.filter((r) => r.id !== room.id) }))} />
                  </div>
                </div>
              </Panel>

              <Panel title="計算結果">
                <FormulaBlock>
{cuOn
  ? `CU = ${num(res.cu, 2)}（自訂，不經室指數查表）
F = ${room.wattPerFixture} W × 120 × ${room.lampCountPerFixture}
  = ${num(res.fluxPerFixture, 0)} lm/具
E = F·N·CU·MF / A
  = ${num(res.fluxPerFixture, 0)}×${room.fixtures}×${num(res.cu, 2)}×${room.mf}
    / ${num(res.areaM2, 1)}`
  : `K = L·W / [H·(L+W)]
  = ${num(res.kCalc, 2)} → 歸入 JIS 檔位 K=${res.kLevel}
CU = ${num(res.cu, 2)}（查表：天花 ${room.ceilingRef}%／壁 ${room.wallRef}%／作業面 30%）
F = ${room.wattPerFixture} W × 120 × ${room.lampCountPerFixture}
  = ${num(res.fluxPerFixture, 0)} lm/具
E = F·N·CU·MF / A
  = ${num(res.fluxPerFixture, 0)}×${room.fixtures}×${num(res.cu, 2)}×${room.mf}
    / ${num(res.areaM2, 1)}`}
                </FormulaBlock>
                <div className="mt-3">
                  {!cuOn && <ResultRow label="室指數 K（計算 → 歸檔）" value={`${num(res.kCalc, 2)} → ${res.kLevel}`} />}
                  <ResultRow label="照明率 CU" value={`${num(res.cu, 2)}${cuOn ? '（自訂）' : ''}`} />
                  <ResultRow label="室面積 A" value={`${num(res.areaM2, 1)} m²`} />
                  <ResultRow label="平均照度 E" value={`${num(res.avgLux, 0)} lx`} strong />
                  <ResultRow label="CNS 基準照度" value={`${room.cnsLux} lx`} />
                  <ResultRow label="本案目標照度" value={`${room.targetLux} lx`} />
                  <ResultRow label="達標所需燈具數" value={`${res.requiredFixtures} 具`} />
                </div>
                <div className="mt-4">
                  <StatusBadge
                    pass={res.pass}
                    passText={`符合（${num(res.avgLux, 0)} ≥ ${room.targetLux} lx）`}
                    failText={`不足（${num(res.avgLux, 0)} < ${room.targetLux} lx）`}
                  />
                </div>
              </Panel>
            </div>
          );
        })}
        <AddButton
          text="新增場所"
          onClick={() =>
            setState((s) => ({
              ...s,
              rooms: [...s.rooms, newRoom(uid())],
            }))
          }
        />
      </div>
    </div>
  );
}
