// 廠商「宏致電子-1120313(東技11.4KV).xlsb」功能與數值移植。
// 曲線常數、設定範圍、熔絲資料與取樣倍數均依原活頁簿；送審前仍須以實際設備手冊覆核。

export type BrandId = 'TOYO' | 'Schneider_S' | 'Schneider_M' | 'Schneider_V.P3' | 'ABB';
export type FamilyId = 'TDOG' | 'F40' | 'Sepam' | 'MiCOM' | 'Sepam80' | 'V50' | 'V200' | 'ABB';
export type SettingUnit = 'A' | 'In' | 'Ien' | 'pu';
export type TpcVoltage = 11.4 | 22.8;
export type SupplyMethod = 'overhead' | 'underground';
export type FuseId = '15T' | '25T' | '40T' | '65T' | 'DS' | 'NX40A' | 'PF65E' | 'PF125E' | 'NX200A' | 'LBS600A';
export interface CurvePoint { i: number; t: number }

export interface RelayModel { id: string; label: string; brand: BrandId; family: FamilyId }
export const BRANDS: Array<{ id: BrandId; label: string }> = [
  { id: 'TOYO', label: 'TOYO' },
  { id: 'Schneider_S', label: 'Schneider（SEPAM／F40）' },
  { id: 'Schneider_M', label: 'Schneider（MiCOM）' },
  { id: 'Schneider_V.P3', label: 'Schneider（VAMP／P3）' },
  { id: 'ABB', label: 'ABB' },
];
export const RELAY_MODELS: RelayModel[] = [
  { id: 'TDOG_31', label: 'TDOG-31', brand: 'TOYO', family: 'TDOG' },
  { id: 'TDOG_31D', label: 'TDOG-31D', brand: 'TOYO', family: 'TDOG' },
  { id: 'TDOG_31X', label: 'TDOG-31X', brand: 'TOYO', family: 'TDOG' },
  { id: 'TDOG_31DX', label: 'TDOG-31DX', brand: 'TOYO', family: 'TDOG' },
  { id: 'F40_', label: 'F40', brand: 'Schneider_S', family: 'F40' },
  ...['S20', 'M20', 'S40', 'S41', 'S42', 'M41'].map((x) => ({ id: `Sepam_${x}`, label: `SEPAM ${x}`, brand: 'Schneider_S' as BrandId, family: 'Sepam' as FamilyId })),
  ...['S60', 'S80', 'S81', 'S82', 'M87'].map((x) => ({ id: `Sepam_${x}`, label: `SEPAM ${x}`, brand: 'Schneider_S' as BrandId, family: 'Sepam80' as FamilyId })),
  { id: 'P111Enh', label: 'MiCOM P111Enh', brand: 'Schneider_M', family: 'MiCOM' },
  { id: 'V11F', label: 'VAMP 11F', brand: 'Schneider_M', family: 'MiCOM' },
  { id: 'V50_', label: 'VAMP V50', brand: 'Schneider_V.P3', family: 'V50' },
  { id: 'V52_', label: 'VAMP V52', brand: 'Schneider_V.P3', family: 'V50' },
  { id: 'V57_', label: 'VAMP V57', brand: 'Schneider_V.P3', family: 'V50' },
  { id: 'V230_', label: 'VAMP V230', brand: 'Schneider_V.P3', family: 'V200' },
  { id: 'V255_', label: 'VAMP V255', brand: 'Schneider_V.P3', family: 'V200' },
  { id: 'V257_', label: 'VAMP V257', brand: 'Schneider_V.P3', family: 'V200' },
  { id: 'P3U20', label: 'P3U20', brand: 'Schneider_V.P3', family: 'V50' },
  { id: 'P3U30', label: 'P3U30', brand: 'Schneider_V.P3', family: 'V50' },
  { id: 'P3F30', label: 'P3F30', brand: 'Schneider_V.P3', family: 'V50' },
  { id: '_SPAJ140C', label: 'SPAJ140C', brand: 'ABB', family: 'ABB' },
  { id: '_REF610', label: 'REF610', brand: 'ABB', family: 'ABB' },
];

export interface RelayCurve { brand: BrandId; curve: string; k: number; alfa: number; beta: number }
const standard = (brand: BrandId, beta: number, definite = 'DT'): RelayCurve[] => [
  { brand, curve: definite, k: 1, alfa: 0, beta: 1 },
  { brand, curve: 'EI', k: 80, alfa: 2, beta },
  { brand, curve: 'NI', k: 0.14, alfa: 0.02, beta },
  { brand, curve: 'VI', k: 13.5, alfa: 1, beta },
  { brand, curve: 'LI', k: 120, alfa: 1, beta },
];
export const RELAY_CURVES: RelayCurve[] = [
  ...standard('TOYO', 10),
  ...standard('Schneider_V.P3', 1),
  ...standard('ABB', 1).filter((x) => x.curve !== 'LI'),
  { brand: 'Schneider_S', curve: 'Definite', k: 1, alfa: 0, beta: 1 },
  { brand: 'Schneider_S', curve: 'EIT', k: 80, alfa: 2, beta: 0.808 },
  { brand: 'Schneider_S', curve: 'LTI', k: 120, alfa: 1, beta: 13.33 },
  { brand: 'Schneider_S', curve: 'SIT', k: 0.14, alfa: 0.02, beta: 2.97 },
  { brand: 'Schneider_S', curve: 'UIT', k: 315.2, alfa: 2.5, beta: 1 },
  { brand: 'Schneider_S', curve: 'VIT', k: 13.5, alfa: 1, beta: 1.5 },
  { brand: 'Schneider_S', curve: 'IEC EIT /C', k: 80, alfa: 2, beta: 0.808 },
  { brand: 'Schneider_S', curve: 'IEC LTI /B', k: 120, alfa: 1, beta: 13.33 },
  { brand: 'Schneider_S', curve: 'IEC SIT /A', k: 0.14, alfa: 0.02, beta: 2.97 },
  { brand: 'Schneider_S', curve: 'IEC VIT /B', k: 13.5, alfa: 1, beta: 1.5 },
  { brand: 'Schneider_M', curve: 'DMT', k: 1, alfa: 0, beta: 1 },
  { brand: 'Schneider_M', curve: 'IEC SI', k: 0.14, alfa: 0.02, beta: 1 },
  { brand: 'Schneider_M', curve: 'IEC VI', k: 13.5, alfa: 1, beta: 1 },
  { brand: 'Schneider_M', curve: 'IEC EI', k: 80, alfa: 2, beta: 1 },
  { brand: 'Schneider_M', curve: 'IEC LTI', k: 120, alfa: 1, beta: 1 },
];
export function curvesForBrand(brand: BrandId): RelayCurve[] { return RELAY_CURVES.filter((c) => c.brand === brand) }
export function relayCurve(brand: BrandId, curve: string): RelayCurve | undefined {
  return RELAY_CURVES.find((c) => c.brand === brand && c.curve === curve);
}
export function relayTripTime(c: RelayCurve, multiple: number, lever: number): number {
  const definite = /^(DT|DMT|Definite)$/i.test(c.curve);
  if (!(multiple > 0) || !(lever >= 0)) return Infinity;
  if (!definite && multiple <= 1) return Infinity;
  const denominator = Math.pow(multiple, c.alfa) - (definite ? 0 : 1);
  return denominator > 0 ? c.k / denominator * (lever / c.beta) : Infinity;
}

export interface TpcCurve { name: string; a: number; b: number; p: number }
export const TPC_CURVES: TpcCurve[] = [
  { name: 'IEEE MI', a: 0.0515, b: 0.114, p: 0.02 },
  { name: 'IEEE VI', a: 19.61, b: 0.491, p: 2 },
  { name: 'IEEE EI', a: 28.2, b: 0.1217, p: 2 },
  { name: 'USA SEL MI', a: 0.0104, b: 0.0226, p: 0.02 },
  { name: 'USA SEL VI', a: 3.88, b: 0.0963, p: 2 },
  { name: 'USA SEL EI', a: 5.67, b: 0.0352, p: 2 },
  { name: 'USA SEL I', a: 5.95, b: 0.18, p: 2 },
  { name: 'IEC SI C1', a: 0.14, b: 0, p: 0.02 },
  { name: 'IEC VI C2', a: 13.5, b: 0, p: 1 },
  { name: 'IEC EI C3', a: 80, b: 0, p: 2 },
  { name: 'IEC LTI C4', a: 120, b: 0, p: 1 },
];
export function tpcTripTime(curve: TpcCurve, multiple: number, lever: number): number {
  const denominator = Math.pow(multiple, curve.p) - 1;
  return denominator > 0 && multiple > 1 ? lever * (curve.b + curve.a / denominator) : Infinity;
}

export interface FamilySettings {
  leverLabel: string; ctLabel: string; pickupLabel: string; i2Label: string; i3Label: string;
  lcoCtLabel: string; lcoPickupLabel: string; lcoI2Label: string;
  pickupUnit: SettingUnit; lcoUnit: SettingUnit;
  co: { pickup: string; lever: string; i2: string; t2: string; i3: string; t3: string; curves: string };
  lco: { pickup: string; lever: string; i2: string; t2: string; curves: string };
  ranges: { pickup: [number, number]; i2: [number, number]; i3: [number, number]; lcoPickup: [number, number]; lcoI2: [number, number] };
}
const labels: Record<FamilyId, Pick<FamilySettings, 'leverLabel' | 'ctLabel' | 'pickupLabel' | 'i2Label' | 'i3Label' | 'lcoCtLabel' | 'lcoPickupLabel' | 'lcoI2Label'>> = {
  TDOG: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'C/T Rat (CT比)', pickupLabel: 'TOC (I>)', i2Label: 'IOC (I>>)', i3Label: '―', lcoCtLabel: 'C/T Rat (CT0比)', lcoPickupLabel: 'TOG (I0>)', lcoI2Label: 'IOG (I0>>)' },
  F40: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'P_CT_RAT (CT比)', pickupLabel: 'TOCR PICKUP (I>)', i2Label: 'IOCR PICKUP (I>>)', i3Label: '―', lcoCtLabel: 'G_CT_RAT (CT0比)', lcoPickupLabel: 'TOCGR In_PKP (I0>)', lcoI2Label: 'IOCGR In_PKP (I0>>)' },
  Sepam: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'CT比', pickupLabel: '始動值：Is', i2Label: '始動值：I>>(瞬跳)', i3Label: '始動值：I>>>(瞬跳)', lcoCtLabel: 'CT0比', lcoPickupLabel: '始動值：Is0', lcoI2Label: '始動值：I0>>(瞬跳)' },
  Sepam80: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'CT比', pickupLabel: '始動值：Is', i2Label: '始動值：I>>(瞬跳)', i3Label: '始動值：I>>(瞬跳)', lcoCtLabel: 'CT0比', lcoPickupLabel: '始動值：Is0', lcoI2Label: '始動值：I0>>(瞬跳)' },
  MiCOM: { leverLabel: '時間標置(TMS)：t>', ctLabel: 'Line CT Primary/Sec', pickupLabel: 'I> Threshold', i2Label: 'I>> Threshold', i3Label: 'I>>> Threshold', lcoCtLabel: 'E/Gnd CT Primary/Sec', lcoPickupLabel: 'IN_1 Threshold', lcoI2Label: 'IN_2 Threshold' },
  V50: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'Inom/Isec：CT比', pickupLabel: 'I>', i2Label: 'I>>', i3Label: 'I>>>', lcoCtLabel: 'Io1nom/Io1sec：CT0比', lcoPickupLabel: 'I0>', lcoI2Label: 'I0>>' },
  V200: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'Inom/Isec：CT比', pickupLabel: 'I>', i2Label: 'I>>', i3Label: 'I>>>', lcoCtLabel: 'Io1nom/Io1sec：CT0比', lcoPickupLabel: 'I0>', lcoI2Label: 'I0>>' },
  ABB: { leverLabel: '時間標置(Lever)：t>', ctLabel: 'CT RATIO：CT比', pickupLabel: 'I>', i2Label: 'I>>', i3Label: 'I>>>', lcoCtLabel: 'CT RATIO：CT0比', lcoPickupLabel: 'I0>', lcoI2Label: 'I0>>' },
};
const commonText = {
  TDOG: { pickup: '0.2～25A (0.1A間隔)', lever: '0.1～40 (0.1間隔)', i2: '5～120A (1A間隔)', t2: '約10~40ms (固定值不用設定)', i3: '―', t3: '―', curves: 'EI、VI、NI、DT' },
  F40: { pickup: '0.2～16A (0.1A間隔)', lever: '0.05～10 (0.05間隔)', i2: '1～100A (0.5A間隔)', t2: 'inst<40ms, dt=0.04~60s (0.01s間隔)', i3: '―', t3: '―', curves: 'EI、VI、NI、LI、DT' },
  Sepam: { pickup: '0.1～2.4In (0.01間隔)', lever: '0.1～12.5s在10Is (0.01間隔)', i2: '0.1～24In (0.01間隔)', t2: '0s(Inst.),50ms～300s (0.01間隔)', i3: '0.1～24In (0.01間隔)', t3: '0s(Inst.),50ms～300s (0.01間隔)', curves: 'SIT、LTI、VIT、EIT、UIT等' },
  Sepam80: { pickup: '0.05～2.4In (0.01間隔)', lever: '0.1～12.5s在10Is (0.01間隔)', i2: '0.05～24In (0.01間隔)', t2: '0s(Inst.),50ms～300s (0.01間隔)', i3: '0.05～24In (0.01間隔)', t3: '0s(Inst.),50ms～300s (0.01間隔)', curves: 'SIT、LTI、VIT、EIT、UIT等' },
  MiCOM: { pickup: '0.1～40In (0.01間隔)', lever: '0.02～200s (0.01間隔)', i2: '0.1～40In (0.01間隔)', t2: '0.05～200s (0.01間隔)', i3: '1～40In (0.01間隔)', t3: '0～200s (0.01間隔)', curves: 'DMT、IEC SI/VI/EI/LTI' },
  V50: { pickup: '0.05～5In (0.01間隔)', lever: 'k=0.05～20 (0.01間隔)', i2: '0.1～20In (0.01間隔)', t2: '0.04～1800s (0.01間隔)', i3: '0.1～40In (0.01間隔)', t3: '0.03～300s (0.01間隔)', curves: 'EI、VI、NI、LI、DT' },
  V200: { pickup: '0.1～5In (0.01間隔)', lever: 'k=0.05～20 (0.01間隔)', i2: '0.1～20In (0.01間隔)', t2: '0.04～1800s (0.01間隔)', i3: '0.1～40In (0.01間隔)', t3: '0.03～300s (0.01間隔)', curves: 'EI、VI、NI、LI、DT' },
  ABB: { pickup: '0.3～5In (0.01間隔)', lever: '0.05～1.0 (0.01間隔)', i2: '0.5～35In (0.01間隔)', t2: '0.04～300s (0.01間隔)', i3: '0.5～35In (0.01間隔)', t3: '0.04～30s (0.01間隔)', curves: 'EI、VI、NI、DT' },
} as const;
const lcoText: Record<FamilyId, FamilySettings['lco']> = {
  TDOG: { pickup: '0.2～20A (0.1A間隔)', lever: '0.1～40 (0.1間隔)', i2: '1～80A (1A間隔)', t2: '約10~40ms (固定值不用設定)', curves: 'EI、VI、NI、DT' },
  F40: { pickup: '0.1～10A (0.1A間隔)', lever: '0.05～10 (0.05間隔)', i2: '0.5～50A (0.1A間隔)', t2: 'inst<40ms, dt=0.04~60s (0.01s間隔)', curves: 'EI、VI、NI、LI、DT' },
  Sepam: { pickup: '0.1～1In0 (0.01間隔)', lever: '0.1～12.5s在10Is0 (0.01間隔)', i2: '0.1～15In0 (0.01間隔)', t2: '0s(Inst.),50ms~300s (0.01間隔)', curves: 'SIT、LTI、VIT、EIT、UIT等' },
  Sepam80: { pickup: '0.01～1In0 (0.01間隔)', lever: '0.1～12.5s在10Is0 (0.01間隔)', i2: '0.01～15In0 (0.01間隔)', t2: '0s(Inst.),50ms~300s (0.01間隔)', curves: 'SIT、LTI、VIT、EIT、UIT等' },
  MiCOM: { pickup: '0.05～12Ien (0.01間隔)', lever: '0.02～200s (0.01間隔)', i2: '0.05～12Ien (0.01間隔)', t2: '0～200s (0.01間隔)', curves: 'DMT、IEC SI/VI/EI/LTI' },
  V50: { pickup: '0.05～20Pu (0.01間隔)', lever: 'k=0.05～20 (0.01間隔)', i2: '0.05～20Pu (0.01間隔)', t2: '0.04～300s (0.01間隔)', curves: 'EI、VI、NI、LI、DT' },
  V200: { pickup: '0.05～20Pu (0.01間隔)', lever: 'k=0.05～20 (0.01間隔)', i2: '0.05～20Pu (0.01間隔)', t2: '0.04～300s (0.01間隔)', curves: 'EI、VI、NI、LI、DT' },
  ABB: { pickup: '0.01～1In (0.01間隔)', lever: '0.05～1.0 (0.01間隔)', i2: '0.05～8In (0.01間隔)', t2: '0.05～300s (0.01間隔)', curves: 'EI、VI、NI、DT' },
};
const rangeData: Record<FamilyId, FamilySettings['ranges']> = {
  TDOG: { pickup: [0.2, 25], i2: [5, 120], i3: [0, 0], lcoPickup: [0.2, 20], lcoI2: [1, 80] },
  F40: { pickup: [0.2, 16], i2: [1, 100], i3: [0, 0], lcoPickup: [0.1, 10], lcoI2: [0.5, 50] },
  Sepam: { pickup: [0.1, 2.4], i2: [0.1, 24], i3: [0.1, 24], lcoPickup: [0.1, 1], lcoI2: [0.1, 15] },
  Sepam80: { pickup: [0.05, 2.4], i2: [0.05, 24], i3: [0.05, 24], lcoPickup: [0.01, 1], lcoI2: [0.01, 15] },
  MiCOM: { pickup: [0.1, 40], i2: [0.1, 40], i3: [1, 40], lcoPickup: [0.05, 12], lcoI2: [0.05, 12] },
  V50: { pickup: [0.05, 5], i2: [0.1, 20], i3: [0.1, 40], lcoPickup: [0.005, 8], lcoI2: [0.01, 8] },
  V200: { pickup: [0.1, 5], i2: [0.1, 20], i3: [0.1, 40], lcoPickup: [0.005, 8], lcoI2: [0.01, 8] },
  ABB: { pickup: [0.3, 5], i2: [0.5, 35], i3: [0.5, 35], lcoPickup: [0.01, 1], lcoI2: [0.05, 8] },
};
export function familySettings(family: FamilyId): FamilySettings {
  return { ...labels[family], pickupUnit: family === 'TDOG' || family === 'F40' ? 'A' : 'In', lcoUnit: family === 'TDOG' || family === 'F40' ? 'A' : family === 'MiCOM' ? 'Ien' : family === 'V50' || family === 'V200' ? 'pu' : 'In', co: commonText[family], lco: lcoText[family], ranges: rangeData[family] };
}

export const VOLTAGE_FOR_METHOD: Record<SupplyMethod, TpcVoltage> = { overhead: 11.4, underground: 22.8 };
export interface FuseRule { method: SupplyMethod; voltage: TpcVoltage; minKW: number; maxKW: number | null; fuse: FuseId }
export const FUSE_RULES: FuseRule[] = [
  { method: 'overhead', voltage: 11.4, minKW: 100, maxKW: 150, fuse: '15T' },
  { method: 'overhead', voltage: 11.4, minKW: 151, maxKW: 250, fuse: '25T' },
  { method: 'overhead', voltage: 11.4, minKW: 251, maxKW: 600, fuse: '40T' },
  { method: 'overhead', voltage: 11.4, minKW: 601, maxKW: 1000, fuse: '65T' },
  { method: 'overhead', voltage: 11.4, minKW: 1001, maxKW: null, fuse: 'DS' },
  { method: 'underground', voltage: 11.4, minKW: 100, maxKW: 600, fuse: 'NX40A' },
  { method: 'underground', voltage: 11.4, minKW: 601, maxKW: 1000, fuse: 'PF65E' },
  { method: 'underground', voltage: 11.4, minKW: 1001, maxKW: 2000, fuse: 'PF125E' },
  { method: 'underground', voltage: 11.4, minKW: 2001, maxKW: null, fuse: 'LBS600A' },
  { method: 'underground', voltage: 22.8, minKW: 100, maxKW: 1200, fuse: 'NX40A' },
  { method: 'underground', voltage: 22.8, minKW: 1201, maxKW: 2000, fuse: 'PF65E' },
  { method: 'underground', voltage: 22.8, minKW: 2001, maxKW: 4000, fuse: 'PF125E' },
  { method: 'underground', voltage: 22.8, minKW: 4001, maxKW: null, fuse: 'LBS600A' },
];
export function fuseRuleFor(contractKW: number, method: SupplyMethod, voltage: TpcVoltage = VOLTAGE_FOR_METHOD[method]): FuseRule | null {
  return FUSE_RULES.find((r) => r.method === method && r.voltage === voltage && contractKW >= r.minKW && (r.maxKW === null || contractKW <= r.maxKW)) ?? null;
}
export const FUSE_IDS: FuseId[] = ['15T', '25T', '40T', '65T', 'DS', 'NX40A', 'PF65E', 'PF125E', 'NX200A', 'LBS600A'];
const fuse = (currents: number[], times: number[]): CurvePoint[] => currents.map((i, k) => ({ i, t: times[k] })).filter((p) => p.i > 0 && p.t > 0);
export const FUSE_CURVES: Record<FuseId, CurvePoint[]> = {
  '15T': fuse([33.7623,34.3069,36.1019,39.3441,45.0308,56.2804,73.7991,95.6165,135.686,185.368,299.269,514.062,876.856,1228.24], [299.122,149.284,57.1596,26.1238,12.464,6.12172,3.09207,1.72778,0.830971,0.437289,0.168105,0.057202,0.019621,0.01]),
  '25T': fuse([53.482,57.4173,61.151,67.3798,75.5917,85.9139,105.145,133.933,174.922,238.017,414.98,709.346,1278.37,2004.88], [300.621,98.5782,47.4581,22.5976,12.2907,7.19829,4.08713,2.27923,1.30975,0.707399,0.235472,0.080286,0.024918,0.01]),
  '40T': fuse([86.5174,90.4092,97.5481,106.627,118.669,141.082,174.398,227.316,313.357,476.917,828.273,1376.55,2242.49,3269.33], [298.823,167.981,72.2295,33.8807,16.8921,7.81343,4.1282,2.18768,1.09509,0.467123,0.154871,0.056294,0.021426,0.01]),
  '65T': fuse([138.704,145.379,164.736,183.157,205.89,234.708,287.822,365.528,490.46,708.637,1111.36,1803.24,3220.66,5210.03], [299.122,157.252,44.9184,19.9623,10.4944,5.91708,3.42069,2.01948,1.12619,0.537858,0.220212,0.083395,0.026117,0.01]),
  DS: fuse([700,800,1000,1600,3000], [10,7,3,1,0.35]),
  LBS600A: fuse([700,800,1000,1600,3000], [10,7,3,1,0.35]),
  NX40A: fuse([135,210,240,260,280,325,350,375,420,450,525,620,720,1000], [100,10,5,3,2,1,0.7,0.5,0.3,0.2,0.1,0.05,0.03,0.01]),
  PF65E: fuse([128.372,128.5,130.965,140.18,152.77,173.804,210.594,269.598,379.909,510.776,789.13,1417.89,2464.95,3133.57], [601.757,569.554,115.451,29.1614,12.5264,5.83482,2.94421,1.48563,0.68512,0.370774,0.156115,0.048308,0.016112,0.01]),
  PF125E: fuse([292.344,292.929,300.345,327.645,362.466,409.088,468.685,575.898,721.932,1037.87,1565.45,2575.83,4554.76,6197.67], [604.773,418.573,83.2501,24.4553,9.90307,4.74857,2.56726,1.39074,0.788865,0.359816,0.157526,0.058299,0.018589,0.01]),
  NX200A: fuse([685,700,1000,1500,2000,3500,4000,5000,6000,7000], [100,85,19,3,0.8,0.09,0.055,0.0275,0.015,0.01]),
};
export function fuseTripTime(id: FuseId, currentA: number): number | null {
  const points = FUSE_CURVES[id];
  if (!(currentA > 0) || !points?.length) return null;
  if (currentA <= points[0].i) return points[0].t;
  if (currentA >= points[points.length - 1].i) return points[points.length - 1].t;
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k], b = points[k + 1];
    if (currentA >= a.i && currentA <= b.i) {
      const f = (Math.log(currentA) - Math.log(a.i)) / (Math.log(b.i) - Math.log(a.i));
      return Math.exp(Math.log(a.t) + f * (Math.log(b.t) - Math.log(a.t)));
    }
  }
  return null;
}

export const SIBA_RATINGS = [6, 10, 16, 20, 25, 30, 40, 50, 63, 80, 100, 125, 160, 200, 250] as const;
const SIBA_CURRENTS = [
  [21,22.5,26.1,34.3,39.1,61.6], [30.7,34.02,41.7,58.46,67.38,100.1],
  [55.42,60.4,70.25,100.8,118,180], [73.35,84.2,108.6,160.1,188.8,295.8],
  [94.9,107.5,136.25,204,242.5,390], [110.5,126.5,162.7,241,290,477],
  [136.8,156.4,202.1,320,384.1,630], [177,210.85,269,416,500,820],
  [212.6,254.5,335.9,570,701,1210], [275.8,326.5,452,781.5,965,1700],
  [332,398,563.5,995,1232,2170], [396,485.2,700,1248,1549.5,2630],
  [498,638,919,1673,2070,3479], [563,720,1039,1900,2340,3930],
  [710,1000,1650,3050,3910,7000],
];
export function sibaCurve(rating: number): CurvePoint[] {
  const index = (SIBA_RATINGS as readonly number[]).indexOf(rating);
  return index < 0 ? [] : SIBA_CURRENTS[index].map((i, k) => ({ i, t: [100,10,1,0.1,0.05,0.01][k] }));
}

export interface TransformerInput {
  enabled: boolean; name: string; kva: number; vbKV: number; vtKV: number;
  connection: '0.58' | '0.87' | '1'; inrushMultiple: number;
}
export interface RelayInput {
  enabled: boolean; brand: BrandId; model: string; name: string; loadKVA: number;
  vbKV: number; vtKV: number; loadPct: number; ctPrimary: number; ctSecondary: number;
  coCurve: string; coLever: number; coPickup: number; coI2: number; coT2: number; coI3: number; coT3: number;
  lcoEnabled: boolean; ct0Primary: number; ct0Secondary: number; lcoCurve: string; lcoLever: number;
  lcoPickup: number; lcoI2: number; lcoT2: number;
}
export interface TpcRelayInput { enabled: boolean; name: string; vbKV: number; vtKV: number; ctPrimary: number; ctSecondary: number; curve: string; lever: number; pickup: number; i2: number; t2: number }
export interface SibaSelection { rating: number; name: string }
export interface ManualCurve { enabled: boolean; name: string; load: string; ratedCurrent: string; pickup: string; i2: string; ct: string; lever: string; points: CurvePoint[] }
export interface ProtectionState {
  enabled: boolean; contractKW: number; supplyMethod: SupplyMethod; supplyVoltage: TpcVoltage; fuse: FuseId;
  transformers: TransformerInput[]; relays: RelayInput[]; tpcRelay: TpcRelayInput;
  siba: SibaSelection[]; manualCurves: ManualCurve[];
}
export function emptyRelay(): RelayInput {
  return { enabled: false, brand: 'Schneider_V.P3', model: 'P3U30', name: '', loadKVA: 1000, vbKV: 11.4, vtKV: 11.4, loadPct: 100, ctPrimary: 100, ctSecondary: 5,
    coCurve: 'EI', coLever: 0.1, coPickup: 2.6, coI2: 22, coT2: 0.05, coI3: 0, coT3: 0,
    lcoEnabled: false, ct0Primary: 100, ct0Secondary: 5, lcoCurve: 'EI', lcoLever: 1, lcoPickup: 0.5, lcoI2: 5, lcoT2: 0.04 };
}
export function emptyTransformer(): TransformerInput { return { enabled: false, name: '', kva: 1000, vbKV: 11.4, vtKV: 11.4, connection: '0.58', inrushMultiple: 8 } }
export const defaultProtection: ProtectionState = {
  enabled: false, contractKW: 0, supplyMethod: 'overhead', supplyVoltage: 11.4, fuse: '40T',
  transformers: Array.from({ length: 9 }, emptyTransformer), relays: Array.from({ length: 9 }, () => emptyRelay()),
  tpcRelay: { enabled: false, name: '台電保護曲線', vbKV: 11.4, vtKV: 11.4, ctPrimary: 1000, ctSecondary: 5, curve: 'USA SEL EI', lever: 1, pickup: 0, i2: 0, t2: 0 },
  siba: Array.from({ length: 6 }, () => ({ rating: 0, name: '' })),
  manualCurves: Array.from({ length: 6 }, () => ({ enabled: false, name: '', load: '', ratedCurrent: '', pickup: '', i2: '', ct: '', lever: '', points: Array.from({ length: 9 }, () => ({ i: 0, t: 0 })) })),
};
export const VENDOR_EXAMPLE: ProtectionState = {
  ...defaultProtection, enabled: true, fuse: '40T',
  transformers: defaultProtection.transformers.map((t, i) => i < 4 ? { ...t, enabled: true, name: `2TR${i + 1}`, kva: i === 3 ? 200 : 1000 } : t),
  relays: defaultProtection.relays.map((r, i) => i < 5 ? { ...r, enabled: true, name: i === 0 ? '2MVCB' : `2VCB${i}`, loadKVA: [3200,1000,1000,1000,200][i], ctPrimary: [300,100,100,100,20][i], ct0Primary: [300,100,100,100,20][i], coLever: i === 4 ? 1 : 0.1, coPickup: [1.1,2.6,2.6,2.6,1.2][i], coI2: [7.6,22,22,22,30][i], coT2: i === 4 ? 0.04 : 0.05, lcoEnabled: true } : r),
  tpcRelay: { ...defaultProtection.tpcRelay, enabled: true },
};

export const CURVE_MULTIPLIERS = [1,1.001,1.002,1.003,1.004,1.005,1.006,1.007,1.008,1.009,1.01,1.011,1.012,1.013,1.014,1.015,1.016,1.017,1.018,1.019,1.02,1.03,1.04,1.05,1.06,1.07,1.08,1.09,1.1,1.11,1.12,1.13,1.14,1.15,1.16,1.17,1.18,1.19,1.2,1.21,1.22,1.23,1.24,1.25,1.26,1.27,1.28,1.29,1.3,1.31,1.32,1.33,1.34,1.35,1.36,1.37,1.38,1.39,1.4,1.45,1.5,1.55,1.6,1.65,1.7,1.75,1.8,1.85,1.9,1.95,2,2.1,2.2,2.3,2.4,2.5,2.6,2.7,2.8,2.9,3,3.1,3.2,3.3,3.4,3.5,3.6,3.7,3.8,3.9,4,4.1,4.2,4.3,4.4,4.5,4.6,4.7,4.8,4.9,5,5.1,5.2,5.3,5.4,5.5,5.6,5.7,5.8,5.9,6,6.1,6.2,6.3,6.4,6.5,6.6,6.7,6.8,6.9,7,7.1,7.2,7.3,7.4,7.5,7.6,7.7,7.8,7.9,8,8.1,8.2,8.3,8.4,8.5,8.6,8.7,8.8,8.9,9,9.1,9.2,9.3,9.4,9.5,9.6,9.7,9.8,9.9,10,10.1,10.2,10.3,10.4,10.5,10.6,10.7,10.8,10.9,11,11.1,11.2,11.3,11.4,11.5,11.6,11.7,11.8,11.9,12,12.1,12.2,12.3,12.4,12.5,12.6,12.7,12.8,12.9,13,13.5,14,14.5,15,15.5,16,16.5,17,17.5,18,18.5,19,19.5,20,21,22,23,24,25,26,27,28,29,30,35,40,45,50,55,60,65,70,75,80,85,90,95,100,150,200,250,300,350,400,450,500,550,600,650,700,750,800,850,900,950,200000];
export const INSTANT_OFFSET = 0.0000001;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export function modelById(id: string): RelayModel { return RELAY_MODELS.find((m) => m.id === id) ?? RELAY_MODELS.find((m) => m.id === 'P3U30')! }
export function primaryFactor(brand: BrandId, ctPrimary: number, ctSecondary: number): number {
  const ratio = ctSecondary > 0 ? ctPrimary / ctSecondary : 0;
  return brand === 'TOYO' || brand === 'Schneider_V.P3' ? ratio : ctPrimary;
}
export function actualSetting(value: number, brand: BrandId, ctSecondary: number, lco = false): { value: number; unit: SettingUnit } {
  if (brand === 'TOYO') return { value, unit: 'A' };
  if (brand === 'Schneider_S') return { value: value * ctSecondary, unit: 'A' };
  if (brand === 'Schneider_M') return { value, unit: lco ? 'Ien' : 'In' };
  return { value: ctSecondary > 0 ? value / ctSecondary : 0, unit: lco && brand === 'Schneider_V.P3' ? 'pu' : 'In' };
}
export interface CurveCheckPoint { multiple: number; baseA: number | null; convertedA: number | null; timeS: number | null }
export interface RelayResult {
  model: RelayModel; settings: FamilySettings; ctRatio: number; ct0Ratio: number; tc: number;
  isA: number; iitA: number; iit2A: number; is0A: number; iit0A: number;
  coCheckpoints: CurveCheckPoint[]; lcoCheckpoints: CurveCheckPoint[]; warnings: string[];
}
function checkRange(warnings: string[], label: string, actual: number, range: [number, number], unit: string, text: string) {
  if (actual > 0 && (actual < range[0] || actual > range[1])) warnings.push(`${label} ${actual}${unit} 超出原表設定範圍（${text}）`);
}
export function calcRelay(input: RelayInput): RelayResult {
  const model = modelById(input.model);
  const settings = familySettings(model.family);
  const ctRatio = input.ctSecondary > 0 ? input.ctPrimary / input.ctSecondary : 0;
  const ct0Ratio = input.ct0Secondary > 0 ? input.ct0Primary / input.ct0Secondary : 0;
  const tc = input.vbKV > 0 && ctRatio > 0 ? round2(input.loadKVA * (input.loadPct / 100) / (Math.sqrt(3) * input.vtKV * ctRatio)) : 0;
  const isA = input.coPickup * primaryFactor(input.brand, input.ctPrimary, input.ctSecondary);
  const iitA = input.coI2 > 0 ? input.coI2 * primaryFactor(input.brand, input.ctPrimary, input.ctSecondary) : 0;
  const iit2A = input.coI3 > 0 ? input.coI3 * primaryFactor(input.brand, input.ctPrimary, input.ctSecondary) : 0;
  const is0A = input.lcoPickup * primaryFactor(input.brand, input.ct0Primary, input.ct0Secondary);
  const iit0A = input.lcoI2 > 0 ? input.lcoI2 * primaryFactor(input.brand, input.ct0Primary, input.ct0Secondary) : 0;
  const curve = relayCurve(input.brand, input.coCurve);
  const lcoCurve = relayCurve(input.brand, input.lcoCurve);
  const rows = (lco: boolean): CurveCheckPoint[] => {
    const pickup = lco ? is0A : isA, thresholds = lco ? [iit0A] : [iitA, iit2A];
    const active = thresholds.filter((x) => x > 0);
    const c = lco ? lcoCurve : curve, lever = lco ? input.lcoLever : input.coLever;
    return Array.from({ length: 9 }, (_, k) => k + 2).map((multiple) => {
      const current = pickup * multiple;
      const suppressed = !c || !pickup || active.some((x) => current > x);
      return { multiple, baseA: suppressed ? null : current, convertedA: suppressed || input.vbKV <= 0 ? null : current * input.vtKV / input.vbKV, timeS: suppressed ? null : relayTripTime(c, multiple, lever) };
    });
  };
  const warnings: string[] = [];
  if (input.enabled) {
    if (!input.name.trim()) warnings.push('曲線名稱空白，報表將以電驛編號命名。');
    if (!curve) warnings.push(`CO 找不到 ${input.brand}／${input.coCurve} 曲線參數。`);
    if (input.lcoEnabled && !lcoCurve) warnings.push(`LCO 找不到 ${input.brand}／${input.lcoCurve} 曲線參數。`);
    if (input.ctSecondary <= 0 || input.ctPrimary <= 0) warnings.push('CT 一、二次側必須大於 0。');
    const p = actualSetting(input.coPickup, input.brand, input.ctSecondary);
    const i2 = actualSetting(input.coI2, input.brand, input.ctSecondary);
    const i3 = actualSetting(input.coI3, input.brand, input.ctSecondary);
    checkRange(warnings, settings.pickupLabel, p.value, settings.ranges.pickup, p.unit, settings.co.pickup);
    if (input.coI2 > 0) checkRange(warnings, settings.i2Label, i2.value, settings.ranges.i2, i2.unit, settings.co.i2);
    if (input.coI3 > 0) checkRange(warnings, settings.i3Label, i3.value, settings.ranges.i3, i3.unit, settings.co.i3);
    if (input.lcoEnabled) {
      const p0 = actualSetting(input.lcoPickup, input.brand, input.ct0Secondary, true);
      const i02 = actualSetting(input.lcoI2, input.brand, input.ct0Secondary, true);
      checkRange(warnings, settings.lcoPickupLabel, p0.value, settings.ranges.lcoPickup, p0.unit, settings.lco.pickup);
      if (input.lcoI2 > 0) checkRange(warnings, settings.lcoI2Label, i02.value, settings.ranges.lcoI2, i02.unit, settings.lco.i2);
    }
  }
  return { model, settings, ctRatio, ct0Ratio, tc, isA, iitA, iit2A, is0A, iit0A, coCheckpoints: rows(false), lcoCheckpoints: rows(true), warnings };
}

export function relayCurvePoints(input: RelayInput, lco = false): CurvePoint[] {
  const r = calcRelay(input), curve = relayCurve(input.brand, lco ? input.lcoCurve : input.coCurve);
  const pickup = lco ? r.is0A : r.isA;
  if (!curve || !pickup || input.vbKV <= 0) return [];
  const lever = lco ? input.lcoLever : input.coLever;
  const thresholds = (lco ? [{ i: r.iit0A, t: input.lcoT2 }] : [{ i: r.iitA, t: input.coT2 }, { i: r.iit2A, t: input.coT3 }]).filter((x) => x.i > 0).sort((a, b) => a.i - b.i);
  const ratio = input.vtKV / input.vbKV;
  return CURVE_MULTIPLIERS.map((multiple) => {
    const raw = pickup * multiple * ratio;
    const hit = thresholds.find((x) => pickup * multiple >= x.i);
    if (hit) return { i: hit.i * ratio, t: Math.max(0.01, hit.t + INSTANT_OFFSET) };
    const time = relayTripTime(curve, multiple, lever);
    return { i: raw, t: Number.isFinite(time) ? Math.min(10000, Math.max(0.01, time)) : 10000 };
  }).filter((p) => p.i > 0);
}
export function tpcCurvePoints(input: TpcRelayInput): CurvePoint[] {
  const curve = TPC_CURVES.find((c) => c.name === input.curve);
  if (!curve || !input.pickup || !input.ctSecondary || !input.vbKV) return [];
  const ratio = input.ctPrimary / input.ctSecondary, pickup = input.pickup * ratio, iit = input.i2 * ratio;
  return CURVE_MULTIPLIERS.map((m) => {
    const raw = pickup * m * input.vtKV / input.vbKV;
    if (iit > 0 && pickup * m >= iit) return { i: iit * input.vtKV / input.vbKV, t: Math.max(0.01, input.t2 + INSTANT_OFFSET) };
    const time = tpcTripTime(curve, m, input.lever);
    return { i: raw, t: Number.isFinite(time) ? Math.min(10000, Math.max(0.01, time)) : 10000 };
  });
}
export interface TransformerResult { ratedBaseA: number; ratedConvertedA: number; ansiBaseA: number; ansiConvertedA: number; adjustedBaseA: number; adjustedConvertedA: number; inrushBaseA: number; inrushConvertedA: number; damageBase: CurvePoint[]; damageConverted: CurvePoint[] }
export function calcTransformer(input: TransformerInput): TransformerResult {
  const ib = input.vbKV > 0 ? round2(input.kva / (Math.sqrt(3) * input.vbKV)) : 0;
  const it = input.vtKV > 0 ? round2(input.kva / (Math.sqrt(3) * input.vtKV)) : 0;
  const factor = Number(input.connection);
  const ansiB = round2(ib * 16.6), ansiT = round2(it * 16.6);
  const multipliers = [14.3, 16.6, 20, 25], times = [5, 4, 3, 2];
  return {
    ratedBaseA: ib, ratedConvertedA: it, ansiBaseA: ansiB, ansiConvertedA: ansiT,
    adjustedBaseA: round2(ansiB * factor), adjustedConvertedA: round2(ansiT * factor),
    inrushBaseA: round2(ib * input.inrushMultiple), inrushConvertedA: round2(it * input.inrushMultiple),
    damageBase: multipliers.map((m, k) => ({ i: round2(ib * factor * m), t: times[k] })),
    damageConverted: multipliers.map((m, k) => ({ i: round2(it * factor * m), t: times[k] })),
  };
}
export function protectionHasContent(p: ProtectionState): boolean {
  return p.enabled || p.relays.some((r) => r.enabled) || p.transformers.some((t) => t.enabled) || p.tpcRelay.enabled || p.siba.some((s) => s.rating > 0) || p.manualCurves.some((c) => c.enabled);
}

export function normalizeProtection(value?: Partial<ProtectionState>): ProtectionState {
  const p = value ?? {};
  return {
    ...defaultProtection, ...p,
    tpcRelay: { ...defaultProtection.tpcRelay, ...(p.tpcRelay ?? {}) },
    transformers: Array.from({ length: 9 }, (_, i) => ({ ...emptyTransformer(), ...(p.transformers?.[i] ?? {}) })),
    relays: Array.from({ length: 9 }, (_, i) => ({ ...emptyRelay(), ...(p.relays?.[i] ?? {}) })),
    siba: Array.from({ length: 6 }, (_, i) => ({ rating: 0, name: '', ...(p.siba?.[i] ?? {}) })),
    manualCurves: Array.from({ length: 6 }, (_, i) => {
      const base = defaultProtection.manualCurves[i], saved = p.manualCurves?.[i];
      return { ...base, ...(saved ?? {}), points: Array.from({ length: 9 }, (_, k) => ({ i: 0, t: 0, ...(saved?.points?.[k] ?? {}) })) };
    }),
  };
}
