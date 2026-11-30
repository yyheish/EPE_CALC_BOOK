import React from 'react';

// ============================================================
// 工程用共用 UI 元件：髮絲線框、等寬數字、語意狀態色
// ============================================================

export const num = (v: number, digits = 3): string => {
  if (!isFinite(v)) return '—';
  const abs = Math.abs(v);
  if (abs >= 1000) return v.toLocaleString('zh-TW', { maximumFractionDigits: 1 });
  if (abs >= 100) return v.toFixed(1);
  if (abs >= 1) return v.toFixed(2);
  return v.toFixed(digits);
};

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500 mb-1">
      {children}
    </label>
  );
}

const inputCls =
  'w-full h-11 px-3 bg-white border border-neutral-300 text-[15px] font-mono tabular-nums text-neutral-900 rounded-none focus:outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 transition-colors';

export function NumberField(props: {
  label: string;
  unit?: string;
  value: number;
  onChange: (v: number) => void;
  step?: number | string;
  min?: number;
  hint?: string;
}) {
  // 聚焦時以本地字串編輯（允許清空、自由輸入），失焦後才同步回數值
  const [draft, setDraft] = React.useState<string | null>(null);
  const shown = draft ?? (Number.isFinite(props.value) ? String(props.value) : '');
  return (
    <div>
      <Label>{props.label}</Label>
      <div className="flex items-stretch">
        <input
          type="number"
          inputMode="decimal"
          className={inputCls}
          value={shown}
          step={props.step ?? 'any'}
          min={props.min}
          onFocus={() => setDraft(shown)}
          onChange={(e) => {
            setDraft(e.target.value);
            if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) {
              props.onChange(Number(e.target.value));
            }
          }}
          onBlur={() => setDraft(null)}
        />
        {props.unit && (
          <span className="flex items-center px-2.5 border border-l-0 border-neutral-300 bg-neutral-100 text-[12px] text-neutral-500 font-mono whitespace-nowrap">
            {props.unit}
          </span>
        )}
      </div>
      {props.hint && <p className="mt-1 text-[11px] text-neutral-400 leading-snug">{props.hint}</p>}
    </div>
  );
}

export function TextField(props: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <Label>{props.label}</Label>
      <input
        type="text"
        className={inputCls + ' font-sans'}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

export function DateField(props: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label>{props.label}</Label>
      <input type="date" className={inputCls} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  );
}

export function SelectField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div>
      <Label>{props.label}</Label>
      <select className={inputCls + ' font-sans appearance-auto'} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckField(props: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button
      type="button"
      onClick={() => props.onChange(!props.checked)}
      className="flex items-start gap-3 text-left min-h-[44px] py-1 group"
    >
      <span
        className={
          'mt-0.5 h-5 w-5 shrink-0 border transition-colors ' +
          (props.checked ? 'bg-neutral-900 border-neutral-900' : 'bg-white border-neutral-300 group-hover:border-neutral-500')
        }
      >
        {props.checked && (
          <svg viewBox="0 0 20 20" className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="M5 10.5l3.2 3.2L15 6.5" strokeLinecap="square" />
          </svg>
        )}
      </span>
      <span>
        <span className="block text-[13px] font-semibold text-neutral-800">{props.label}</span>
        {props.hint && <span className="block text-[11px] text-neutral-400 leading-snug mt-0.5">{props.hint}</span>}
      </span>
    </button>
  );
}

export function Panel(props: { title?: string; children: React.ReactNode; className?: string; dense?: boolean }) {
  return (
    <section className={'border border-neutral-300 bg-white ' + (props.className ?? '')}>
      {props.title && (
        <header className="border-b border-neutral-300 px-4 py-2.5 flex items-center justify-between">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-600">{props.title}</h3>
        </header>
      )}
      <div className={props.dense ? 'p-3' : 'p-4'}>{props.children}</div>
    </section>
  );
}

export function FormulaBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="border border-neutral-200 bg-neutral-50 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-neutral-700 overflow-x-auto whitespace-pre-wrap">
      {children}
    </div>
  );
}

export function ResultRow(props: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 border-b border-dashed border-neutral-200 last:border-b-0">
      <span className="text-[13px] text-neutral-600">{props.label}</span>
      <span className={'font-mono tabular-nums text-neutral-900 ' + (props.strong ? 'text-[17px] font-bold' : 'text-[14px]')}>
        {props.value}
      </span>
    </div>
  );
}

export function StatusBadge({ pass, passText = '合格', failText = '不合格' }: { pass: boolean; passText?: string; failText?: string }) {
  return (
    <span
      className={
        'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] border ' +
        (pass ? 'border-emerald-600 text-emerald-700 bg-emerald-50' : 'border-red-600 text-red-700 bg-red-50')
      }
    >
      <span className={'h-1.5 w-1.5 ' + (pass ? 'bg-emerald-500' : 'bg-red-500')} />
      {pass ? passText : failText}
    </span>
  );
}

export function WarnBadge({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] border border-amber-500 text-amber-700 bg-amber-50">
      <span className="h-1.5 w-1.5 bg-amber-500" />
      {text}
    </span>
  );
}

export function SectionHeader(props: { no: string; title: string; desc: string; standard: string }) {
  return (
    <div className="border-b-2 border-neutral-900 pb-4 mb-5">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-mono text-[13px] font-bold text-neutral-400 tracking-widest">{props.no}</span>
        <h2 className="text-[22px] font-bold tracking-tight text-neutral-900">{props.title}</h2>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">{props.standard}</span>
      </div>
      <p className="mt-1.5 text-[13px] text-neutral-500 leading-relaxed max-w-3xl">{props.desc}</p>
    </div>
  );
}

export function AddButton({ onClick, text }: { onClick: () => void; text: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[44px] w-full border border-dashed border-neutral-400 text-[13px] font-semibold text-neutral-500 hover:border-neutral-900 hover:text-neutral-900 transition-colors"
    >
      ＋ {text}
    </button>
  );
}

export function DangerButton({ onClick, text }: { onClick: () => void; text: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[36px] px-3 text-[12px] font-semibold text-red-600 border border-red-200 hover:border-red-500 hover:bg-red-50 transition-colors"
    >
      {text}
    </button>
  );
}
