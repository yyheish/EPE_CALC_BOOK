// ============================================================
// 空間照度計算（流明法／利用係數法）
// E = (F × N × CU × MF) / A
// 光源流明：F = 燈具瓦數 × 120 lm/W
// 室指數 K = L·W / [H·(L+W)]，歸入 JIS C 8030 之 11 檔查照明率
// ============================================================

import {
  cuFromRoomIndex,
  type CeilingReflectance,
  type WallReflectance,
} from '../data/electricalData';

export interface RoomInput {
  id: string;
  name: string;
  areaM2: number;          // 室面積 A（直接填寫，照度公式分母；不規則房間不受長寬牽制）
  lengthM: number;         // 以下 L/W/H 僅供室指數查 CU 用（CU 自訂時不參與計算）
  widthM: number;
  effHeightM: number;    // 有效高度 H（燈具至作業面）
  wattPerFixture: number;  // 每盞瓦數 W → F = W×120
  lampCountPerFixture: number; // 每具光源數
  fixtures: number;        // 燈具數 N
  ceilingRef: CeilingReflectance; // 天花板反射率 %
  wallRef: WallReflectance;       // 壁面反射率 %
  cuOverride: number | null;      // 自訂 CU（0/ null = 查表）
  mf: number;              // 維護率
  targetLux: number;       // 本案目標照度（選類別帶入 CNS 基準，可覆寫）
  cnsLux: number;          // 選定類別之 CNS 12112 基準照度
  standardLabel: string;   // 對應 CNS 場所名稱
}

export interface RoomResult {
  room: RoomInput;
  areaM2: number;
  kCalc: number;      // 室指數計算值
  kLevel: number;     // 歸入之 JIS 檔位
  cu: number;
  cuIsOverride: boolean;
  fluxPerFixture: number; // lm
  avgLux: number;     // 實際平均照度
  pass: boolean;
  requiredFixtures: number; // 達標所需燈具數（進位）
}

export function calcRoom(room: RoomInput): RoomResult {
  const area = Math.max(0, room.areaM2);
  const cuIsOverride = room.cuOverride !== null && room.cuOverride > 0;
  // CU 自訂時直接忽略室指數查表，僅單純計算照度公式
  const h = Math.max(0.1, room.effHeightM);
  const k = !cuIsOverride && room.lengthM * room.widthM > 0
    ? (room.lengthM * room.widthM) / (h * (room.lengthM + room.widthM))
    : 0;
  const lookup = cuIsOverride ? { cu: room.cuOverride!, kLevel: 0 } : cuFromRoomIndex(k, room.ceilingRef, room.wallRef);
  const cu = cuIsOverride ? room.cuOverride! : lookup.cu;
  const flux = room.wattPerFixture * 120 * Math.max(1, room.lampCountPerFixture);
  const avgLux = area > 0 ? (flux * room.fixtures * cu * room.mf) / area : 0;
  const required =
    flux * cu * room.mf > 0
      ? Math.ceil((room.targetLux * area) / (flux * cu * room.mf))
      : 0;
  return {
    room,
    areaM2: area,
    kCalc: k,
    kLevel: lookup.kLevel,
    cu,
    cuIsOverride,
    fluxPerFixture: flux,
    avgLux,
    pass: avgLux >= room.targetLux,
    requiredFixtures: required,
  };
}
