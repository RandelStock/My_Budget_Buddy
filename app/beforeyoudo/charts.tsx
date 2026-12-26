'use client';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Item } from '../../shared/decisions.ts';
import { money, project, type Row } from '../../shared/engine.ts';

// Slot colors stay with a scenario while it is selected. Letters and line styles repeat the meaning without color.
export const SLOTS = ['A', 'B', 'C', 'D'], DASH = ['', '7 4', '2 4', '12 4 2 4'];
const DARK = { lines: ['#3987e5', '#c98500', '#d55181', '#e8ebff'], base: '#8b93bd', grid: '#262c4d', ink: '#aab1d6' };
const PAPER = { lines: ['#2a78d6', '#b87400', '#c23d6f', '#222738'], base: '#8a8fa3', grid: '#e4e6ee', ink: '#555b70' };
export const slotColor = (i: number, paper = false) => (paper ? PAPER : DARK).lines[i];
export type Metric = 'total' | 'free' | 'owed';
export const METRICS: Record<Metric, [string, (r: Row) => number]> = { total: ['Total money', r => r.total], free: ['Free each month', r => r.left - r.put], owed: ['Still owed', r => r.owed] };
export const HORIZONS: [number, string][] = [[1, '1 month'], [3, '3 months'], [6, '6 months'], [12, '1 year'], [36, '3 years'], [60, '5 years']];
const short = (n: number) => { const a = Math.abs(n), s = n < 0 ? '−₱' : '₱'; return a >= 1e6 ? `${s}${+(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${s}${+(a / 1e3).toFixed(1)}k` : s + Math.round(a); };

export function Future({ items, slots, baseline, metric, span, paper }: { items: Item[]; slots: (string | null)[]; baseline: Row[]; metric: Metric; span: number; paper?: boolean }) {
  const C = paper ? PAPER : DARK, f = METRICS[metric][1], from = metric === 'free' ? 1 : 0;
  const lines = slots.flatMap((id, i) => { const x = items.find(y => y.s.id === id); return x ? [{ i, name: `${SLOTS[i]} · ${x.s.title}`, rows: project(x.v, span) }] : []; });
  const data = Array.from({ length: span + 1 - from }, (_, k) => { const m = k + from, o: Record<string, number> = { m, base: f(baseline[m]) }; lines.forEach(l => { o['s' + l.i] = f(l.rows[m]); }); return o; });
  // Lines that end at the same place share one label
  const last = (i: number) => data[data.length - 1]['s' + i], vals = data.flatMap(o => Object.entries(o).filter(([k]) => k !== 'm').map(([, v]) => v)), near = (Math.max(...vals, 0) - Math.min(...vals, 0)) * .05;
  const endLabel = (i: number) => { const same = lines.filter(l => Math.abs(last(l.i) - last(i)) <= near); return same[0].i === i ? same.map(l => SLOTS[l.i]).join('') : ''; };
  const chart = <LineChart data={data} margin={{ top: 18, right: 44, left: 4, bottom: 4 }} {...(paper ? { width: 680, height: 260 } : {})}>
    <CartesianGrid stroke={C.grid} vertical={false} />
    <XAxis dataKey="m" stroke={C.grid} tick={{ fill: C.ink, fontSize: 12 }} tickFormatter={m => m === 0 ? 'Now' : span > 12 ? `Yr ${+(m / 12).toFixed(1)}` : `M${m}`} ticks={span > 12 ? Array.from({ length: span / 12 + 1 }, (_, i) => i * 12).filter(m => m >= from) : undefined} interval={span > 12 ? 0 : 'preserveStartEnd'} />
    <YAxis stroke="none" width={62} tick={{ fill: C.ink, fontSize: 12 }} tickFormatter={short} />
    <ReferenceLine y={0} stroke={C.ink} strokeWidth={1} />
    {!paper && <Tooltip content={({ active, payload, label }) => active && payload?.length ? <div className="tip"><b>{label === 0 ? 'Now' : `Month ${label}`}</b>{payload.map(p => <div key={String(p.dataKey)}><i style={{ background: String(p.stroke) }} />{p.name}<span>{money(Number(p.value))}</span></div>)}</div> : null} />}
    <Line dataKey="base" name="If you change nothing" stroke={C.base} strokeWidth={1.5} strokeDasharray="3 5" dot={false} isAnimationActive={false} />
    {lines.map(l => <Line key={l.i} dataKey={'s' + l.i} name={l.name} stroke={C.lines[l.i]} strokeWidth={2} strokeDasharray={DASH[l.i]} isAnimationActive={false} activeDot={{ r: 5 }}
      dot={span <= 12 && !paper ? { r: 3, fill: C.lines[l.i], strokeWidth: 0 } : false}
      label={(p: { index?: number; x?: number | string; y?: number | string }) => p.index === data.length - 1 ? <text key="end" x={Number(p.x) + 8} y={Number(p.y) + 4} fill={C.ink} fontSize={12} fontWeight={700}>{endLabel(l.i)}</text> : <g key={p.index} />} />)}
  </LineChart>;
  return paper ? chart : <div className="chart" role="img" aria-label={`${METRICS[metric][0]} over ${span} months. The same numbers are in the timeline table.`}><ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer></div>;
}

export function Timeline({ v }: { v: Item }) {
  const rows = project(v.v), at = HORIZONS.map(([m]) => rows[m]), pot = rows.some(r => r.pot > 0), sofar = (m: number) => rows.slice(0, m + 1).reduce((s, r) => s + r.paid + r.loan + r.upkeep, 0);
  const L: [string, (r: Row) => number][] = [['Total money', r => r.total], ...(pot ? [['Part set aside', r => r.pot] as [string, (r: Row) => number]] : []), ['Income that month', r => r.income], ['Expenses that month', r => r.spending + r.bills + r.debt + r.upkeep], ...(v.v.finance ? [['Installment that month', r => r.loan] as [string, (r: Row) => number]] : []), ...(pot ? [['Set aside that month', r => r.put] as [string, (r: Row) => number]] : []), ['Free that month', r => r.left - r.put], ['Still owed', r => r.owed], ['Paid for this decision so far', r => sofar(r.m)]];
  return <div className="scroll"><table className="grid"><thead><tr><th>{v.s.title}</th>{HORIZONS.map(([m, t]) => <th key={m}>{t}</th>)}</tr></thead><tbody>{L.map(([t, f]) => <tr key={t}><th>{t}</th>{at.map(r => <td key={r.m} className={f(r) < 0 ? 'neg' : ''}>{money(Math.round(f(r) * 100) / 100)}</td>)}</tr>)}</tbody></table></div>;
}

export function useSlots(ids: string[]) {
  const [slots, set] = useState<(string | null)[]>([null, null, null, null]);
  const live = slots.map(s => s && ids.includes(s) ? s : null), shown = live.some(Boolean) ? live : [0, 1, 2, 3].map(i => ids[i] ?? null);
  const toggle = (id: string) => { const n = [...shown], at = n.indexOf(id); if (at >= 0) { if (n.filter(Boolean).length > 1) n[at] = null; } else { const free = n.indexOf(null); if (free < 0) return false; n[free] = id; } set(n); return true; };
  return { slots: shown, toggle };
}
