import type { AppState } from '../state/AppState';

export function overviewParagraphs(state: AppState): string[] {
  const { project, submission, overview: o, protection: p } = state;
  if (o.mode === 'custom') return o.customText.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const lines: string[] = [];
  const building = [o.buildingUse && `用途為${o.buildingUse}`, o.floors && `樓層配置為${o.floors}`, o.totalArea && `總樓地板面積約${o.totalArea}`].filter(Boolean).join('，');
  lines.push(`本工程名稱為「${project.name || '未命名工程'}」，工程地點${project.location ? `位於${project.location}` : '詳封面資料'}${building ? `；${building}` : ''}。`);
  lines.push(`設計範圍：${o.designScope || '高低壓配電、變電站、照明、動力、接地及相關電氣設備設計。'}`);
  const supply = o.powerSupply || `${submission.voltageLevel === 'HV' ? `採高壓 ${submission.hvVoltage} kV 供電` : '採低壓供電'}${p.contractKW > 0 ? `，契約容量暫列 ${p.contractKW} kW` : ''}，實際供電電壓、契約容量及責任分界點以台電核定文件為準。`;
  lines.push(`電源及供電方式：${supply}`);
  const transformers = p.transformers.filter((t) => t.enabled && t.name.trim());
  lines.push(`變電及配電系統：${o.distribution || (transformers.length ? `設置 ${transformers.map((t) => `${t.name} ${t.kva}kVA`).join('、')}，並依負載性質配置高低壓盤體及饋線。` : '變壓器、主盤及分盤配置詳單線圖；各饋線依計算負載、電壓降及短路容量選定。')}`);
  const relays = p.relays.filter((r) => r.enabled);
  const protection = o.protection || (relays.length || p.tpcRelay.enabled ? `高壓側採 CO／LCO 保護協調，納入 ${relays.map((r) => r.name || '未命名電驛').join('、')}${p.tpcRelay.enabled ? '及台電保護曲線' : ''}；台電側熔絲選用 ${p.fuse}。保護設定值應依設備原廠手冊及台電審查意見調整。` : '各級保護設備之額定、啟斷容量及選擇性協調應與系統單線圖相符，並依實際設備資料覆核。');
  lines.push(`保護協調：${protection}`);
  lines.push(`接地系統：${o.grounding || `本計算書列有 ${state.grNets.length} 組接地計算，接地方式及目標電阻依屋內線路裝置規則、設備需求與設計圖說辦理。`}`);
  lines.push(`照明系統：${o.lighting || `一般場所照度依 CNS 12112 及使用需求設計，本計算書列有 ${state.rooms.length} 個空間之流明法計算；燈具配置與維護率詳圖說。`}`);
  if (o.emergency) lines.push(`緊急電源及消防相關：${o.emergency}`);
  if (o.other) lines.push(`其他說明：${o.other}`);
  lines.push('本概要所述容量與設定為設計計算依據；施工前應核對核定圖說、設備銘牌、原廠型錄及主管機關最新規定。');
  return lines;
}
