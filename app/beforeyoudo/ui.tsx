'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Category } from '../../shared/decisions.ts';
import { VARS, money, months, type Level, type VarKey, type Vars } from '../../shared/engine.ts';

export const Icon = ({ n }: { n: string }) => <span className="ic" aria-hidden="true">{n}</span>;
export const CAT_ICON: Record<Category, string> = { purchase: 'shopping_cart', savings: 'savings', investment: 'trending_up', loan: 'credit_card', education: 'school', travel: 'flight', housing: 'home', emergency: 'emergency', other: 'more_horiz' };
export const when = (iso: string) => new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const inMonth = (m: number) => m < 0 ? 'Not within 5 years' : m === 0 ? 'Right away' : `Month ${m}`;
export const showVar = (k: VarKey, v: Vars[VarKey]) => { const u = VARS[k].unit; return u === '₱' ? money(v as number) : u === '%' ? `${v}%` : u === 'yes' ? (v ? 'Yes' : 'No') : u === 'month' ? (v === 0 ? 'now' : `month ${v}`) : months(v as number); };

const RISK: Record<Level, [string, string]> = { low: ['check_circle', 'Low risk'], medium: ['warning', 'Medium risk'], high: ['error', 'High risk'] };
export const Risk = ({ level }: { level: Level }) => <span className={`risk ${level}`}><Icon n={RISK[level][0]} />{RISK[level][1]}</span>;
export const Tag = ({ kind }: { kind: 'yours' | 'calc' | 'guess' }) => <span className={`tag ${kind}`}>{{ yours: 'Your number', calc: 'Calculated', guess: 'Guess' }[kind]}</span>;

export function Header({ children }: { children?: ReactNode }) {
  return <header className="top"><a className="back" href="/"><Icon n="arrow_back" />Budget Buddy</a><a className="brand" href="/beforeyoudo"><img src="/app/logo.svg" alt="" width="34" height="34" />Before<b>You</b>Do</a><div className="end">{children}</div></header>;
}

// A number box you can empty while typing
export function Num({ value, onChange, k, id, blank }: { value: number; onChange: (n: number) => void; k: VarKey; id?: string; blank?: boolean }) {
  const f = VARS[k], [text, setText] = useState(value ? String(value) : ''), shown = Number(text || 0) === value ? text : String(value);
  return <span className="num">{f.unit === '₱' && <i>₱</i>}<input id={id} type="number" inputMode="decimal" min={f.min ?? 0} max={f.max} step={f.int ? 1 : 'any'} placeholder={blank ? '' : '0'} value={shown}
    onChange={e => { setText(e.target.value); const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(f.max, Math.max(f.min ?? 0, f.int ? Math.round(n) : n))); }} />{f.unit !== '₱' && f.unit !== 'month' && <i>{f.unit}</i>}</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}><div className="mhead"><h2>{title}</h2><button className="iconbtn" aria-label="Close" onClick={onClose}><Icon n="close" /></button></div>{children}</dialog>;
}
export function Confirm({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  return <Modal title={title} onClose={onClose}><p>{text}</p><div className="actions"><button className="btn danger" onClick={() => { onYes(); onClose(); }}>{yes}</button><button className="btn ghost" onClick={onClose}>Cancel</button></div></Modal>;
}
