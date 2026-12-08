import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { SCSettings, SCSegment, SCNodeInfo, MotorGroup, LVSchemeId } from '../calc/shortCircuit';
import { LV_SCHEMES, SC_ROOT } from '../calc/shortCircuit';
import type { VDGroup } from '../calc/voltageDrop';
import type { PFPanel, PFHVConfig } from '../calc/powerFactor';
import type { GroundNet } from '../calc/grounding';
import { newGroundNet } from '../calc/grounding';
import type { RoomInput } from '../calc/illuminance';
import { defaultProtection, normalizeProtection, type ProtectionState } from '../calc/protection';

export interface EngineeringOverview {
  mode: 'auto' | 'custom';
  buildingUse: string;
  floors: string;
  totalArea: string;
  designScope: string;
  powerSupply: string;
  distribution: string;
  protection: string;
  grounding: string;
  lighting: string;
  emergency: string;
  other: string;
  customText: string;
}

export interface ProjectInfo {
  name: string;
  owner: string;
  location: string;
  engineer: string;
  licenseNo: string;
  date: string;
}

/** 送審資料（自主檢查表／認定表／封面／審驗紀錄單） */
export interface SubmissionInfo {
  /** 供電別：高壓／低壓（低壓時高壓設備自動勾「無此設備」） */
  voltageLevel: 'HV' | 'LV';
  hvVoltage: '11.4' | '22.8';
  supplyLetter: boolean;
  publicBuilding: boolean;
  sixFloors: boolean;
  coverCategory: '新建' | '建築物' | '工廠' | '變更設計' | '其他';
  /** 壓降計算的受電點名稱；空白＝依供電別自動（低壓受電箱／高壓變壓器二次側） */
  vdRoot: string;
  buildingType: string; // 新建／增建／改建／變更設計…
  buildingPermit: string;
  acceptNo: string;
  firm: string;
  firmAddress: string;
  phone: string;
  fax: string;
  contact: string;
  client: string;
  floorArea: string;
  drawingVolume: string;
  drawingTotal: string;
  copies: {
    checklist: number;
    recognition: number;
    cover: number;
    audit: number;
  };
}

export interface SCGroup {
  id: string;
  name: string;
  settings: SCSettings;
  segments: SCSegment[];
  nodes: SCNodeInfo[];
  motor: MotorGroup;
  lvScheme: LVSchemeId | null; // 台電低壓供電方案（責分點=台電變壓器二次側，Z_Q+Z_T 內建）；null = 高壓/自設變電站組
}

export interface AppState {
  project: ProjectInfo;
  submission: SubmissionInfo;
  scGroups: SCGroup[];
  vd: { groups: VDGroup[] };
  pf: PFPanel[];
  pfHV: PFHVConfig | null; // 高壓側集中補償（全案僅一組，null=未啟用）
  grNets: GroundNet[];
  rooms: RoomInput[];
  overview: EngineeringOverview;
  protection: ProtectionState;
}

const today = new Date().toISOString().slice(0, 10);

const defaultSCGroup: SCGroup = {
  id: 'scg-1',
  name: '低壓主盤饋線系統',
  settings: {
    sysKV: '22.8',
    sBaseMVA: 1,
    gridXR: 6,
    cMaxHV: 1.1,
    cMinHV: 1.0,
    cMaxLV: 1.1,
    cMinLV: 0.95,
    applyKT: true,
  },
  // 台電低壓供電：責任分界點位於台電變壓器二次側（380V），Z_Q+Z_T 內建，段列僅下游線路
  segments: [
    {
      id: 'sc-s5', fromNode: '台電責任分界點', toNode: '一樓動力盤', kind: 'line',
      conductorId: 'cable-150', insulation: 'XLPE', customROhmPerM: 0.000122, customXOhmPerM: 0.00008,
      parallelRuns: 1, lengthM: 35, voltageV: 380,
      trPhase: '3ph', trKVA: 500, trZPct: 6, trXR: 6, trPrimaryV: 22800, trSecondaryV: 380,
    },
  ],
  nodes: [
    { name: '台電責任分界點', voltageV: 380, breakerKA: 42 },
    { name: '一樓動力盤', voltageV: 380, breakerKA: 25 },
  ],
  // 低壓側：僅該變壓器供電之馬達
  motor: { enabled: true, totalKVA: 50, lrRatio: 6.7, xrRatio: 6, atNode: '台電責任分界點', seriesTrKVA: null, seriesTrZPct: null },
  lvScheme: '3ph500',
};

export const defaultState: AppState = {
  project: {
    name: '○○大樓新建工程',
    owner: '',
    location: '',
    engineer: '',
    licenseNo: '',
    date: today,
  },
  submission: {
    voltageLevel: 'HV',
    hvVoltage: '22.8',
    supplyLetter: true,
    publicBuilding: false,
    sixFloors: false,
    coverCategory: '新建',
    vdRoot: '',
    buildingType: '新建',
    buildingPermit: '',
    acceptNo: '',
    firm: '',
    firmAddress: '',
    phone: '',
    fax: '',
    contact: '',
    client: '',
    floorArea: '',
    drawingVolume: '1',
    drawingTotal: '1',
    copies: { checklist: 3, recognition: 2, cover: 2, audit: 3 },
  },
  scGroups: [defaultSCGroup],
  vd: {
    groups: [
      {
        id: 'vdg-1',
        name: '示例：低壓主盤饋線系統',
        feeder: [
          {
            id: 'fd-1',
            fromPanel: '變壓器二次側',
            toPanel: '低壓主盤',
            circuit: '3ph3w',
            conductorId: 'cu-2000', insulation: 'XLPE',
            customROhmPerM: 0.000019,
            customXOhmPerM: 0.0000095,
            parallelRuns: 1,
            lengthM: 10,
            currentA: 1400,
            voltageV: 380,
          },
          {
            id: 'fd-2',
            fromPanel: '低壓主盤',
            toPanel: '一樓動力盤',
            circuit: '3ph3w',
            conductorId: 'cable-150', insulation: 'XLPE',
            customROhmPerM: 0.000122,
            customXOhmPerM: 0.00008,
            parallelRuns: 1,
            lengthM: 35,
            currentA: 180,
            voltageV: 380,
          },
        ],
        branches: [
          {
            id: 'br-1',
            name: '排風機迴路',
            fromPanel: '一樓動力盤',
            circuit: '3ph3w',
            conductorId: 'cable-14', insulation: 'XLPE',
            customROhmPerM: 0.0013,
            customXOhmPerM: 0.000089,
            parallelRuns: 1,
            lengthM: 25,
            currentA: 30,
            voltageV: 380,
          },
        ],
      },
    ],
  },
  pf: [
    {
      id: 'pf-1',
      name: '低壓主盤',
      lightKW: 60,
      powerKW: 120,
      heatKW: 40,
      df: 0.8,
      sysVoltageV: 380,
      capRatedV: 440,
      selectedKVAR: 100,
    },
  ],
  pfHV: null,
  grNets: [{ ...newGroundNet('gn-1', '本館接地網') }],
  rooms: [
    {
      id: 'room-1',
      name: '辦公室',
      areaM2: 108,
      lengthM: 12,
      widthM: 9,
      effHeightM: 2.8,
      wattPerFixture: 40,
      lampCountPerFixture: 1,
      fixtures: 12,
      ceilingRef: 70,
      wallRef: 50,
      cuOverride: null,
      mf: 0.75,
      targetLux: 500,
      cnsLux: 500,
      standardLabel: '辦公室（一般）',
    },
  ],
  overview: {
    mode: 'auto', buildingUse: '', floors: '', totalArea: '',
    designScope: '高低壓配電、變電站、照明、插座、動力、接地及防雷等電氣系統設計。',
    powerSupply: '', distribution: '', protection: '', grounding: '', lighting: '', emergency: '', other: '', customText: '',
  },
  protection: defaultProtection,
};

const STORAGE_KEY = 'ee-calc-book-state-v13';

interface Ctx {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
  resetAll: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw);
    // 淺層合併，避免新版本欄位缺漏
    return {
      ...defaultState,
      ...parsed,
      project: { ...defaultState.project, ...parsed.project },
      submission: { ...defaultState.submission, ...(parsed.submission ?? {}) },
      // 舊資料遷移：低壓供電組移除「責分點→台電變壓器→二次側」隱藏段，下游改掛責分點（責分點即低壓側，Z_T 由引擎內建）
      scGroups: (parsed.scGroups ?? defaultState.scGroups).map((g: SCGroup) => {
        let lvScheme = g.lvScheme;
        if (lvScheme === undefined) {
          const tp = g.segments.find((x) => x.kind === 'transformer' && x.fromNode.trim() === SC_ROOT);
          if (!tp) lvScheme = null;
          else {
            const hit = (Object.entries(LV_SCHEMES) as [LVSchemeId, (typeof LV_SCHEMES)[LVSchemeId]][]).find(
              ([, s]) => s.trKVA === tp.trKVA && s.trPhase === tp.trPhase
            );
            lvScheme = hit ? hit[0] : '3ph500';
          }
        }
        if (lvScheme === null) return { ...g, lvScheme };
        const tpSeg = g.segments.find((x) => x.kind === 'transformer' && x.fromNode.trim() === SC_ROOT);
        if (!tpSeg) return { ...g, lvScheme };
        const lvName = tpSeg.toNode.trim() || '低壓主盤';
        return {
          ...g,
          lvScheme,
          segments: g.segments
            .filter((x) => x.id !== tpSeg.id)
            .map((x) => (x.fromNode.trim() === lvName ? { ...x, fromNode: SC_ROOT } : x)),
          nodes: g.nodes.filter((n) => n.name.trim() !== lvName),
          motor: g.motor.atNode.trim() === lvName ? { ...g.motor, atNode: SC_ROOT } : g.motor,
        };
      }),
      vd: { groups: parsed.vd?.groups ?? defaultState.vd.groups },
      pf: parsed.pf ?? defaultState.pf,
      pfHV: parsed.pfHV ?? null,
      grNets: parsed.grNets ?? defaultState.grNets,
      // 舊資料補 areaM2（原以長×寬計算）
      rooms: (parsed.rooms ?? defaultState.rooms).map((r: RoomInput) => ({
        ...r,
        areaM2: r.areaM2 ?? r.lengthM * r.widthM,
      })),
      overview: { ...defaultState.overview, ...(parsed.overview ?? {}) },
      protection: normalizeProtection(parsed.protection),
    };
  } catch {
    return defaultState;
  }
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* 忽略寫入失敗 */
    }
  }, [state]);

  const value = useMemo(
    () => ({
      state,
      setState,
      resetAll: () => {
        localStorage.removeItem(STORAGE_KEY);
        setState(defaultState);
      },
    }),
    [state]
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useAppState(): Ctx {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}
