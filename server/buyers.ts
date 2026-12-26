import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { auth } from './auth.ts';
import { dbPath } from './db.ts';
import { readXlsx, type Cell } from './xlsx.ts';
import { localDate, UserError } from './util.ts';

const SHEET_ID = process.env.BUYER_SHEET_ID;
const TTL = 6 * 3600e3;   // prices are kept for 6 hours; Refresh reads them again
const bnum = (v: unknown) => { if (typeof v === 'number') return v; const n = parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return isNaN(n) ? 0 : n; };
const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const date = (v: Cell) => typeof v === 'number' && v > 20000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : v && !isNaN(Date.parse(String(v))) ? localDate(new Date(String(v))) : String(v || '');

// Same rules as buyerBuild_ in Code.gs
export function buildPrices(leads: Cell[][], ref: Cell[][], php: number) {
  const find = (rows: Cell[][], first: string) => rows.findIndex(r => String(r[0]).trim() === first), s = (v: unknown) => String(v ?? '').trim();
  const lh = find(leads, 'Date Collected'); if (lh < 0) throw new UserError('The Leads tab has no “Date Collected” header.');
  const ix = (n: string) => leads[lh].indexOf(n), cD = ix('Date Collected'), cP = ix('Pet Name'), cV = ix('Variant'), cU = ix('Unit Price (PHP)'), cS = ix('Transaction Status');
  type Item = { k: string; n: string; v: string; eb: number; bench: number; px: number[]; last: string; done: number };
  const items = new Map<string, Item>();
  const get = (n: string, v: string) => { const k = n + ' - ' + v; let i = items.get(k); if (!i) items.set(k, i = { k, n, v, eb: 0, bench: 0, px: [], last: '', done: 0 }); return i; };
  const rh = find(ref, 'Pet Name');
  if (rh >= 0) for (const r of ref.slice(rh + 1)) { if (!s(r[0])) continue; const it = get(s(r[0]), s(r[1])), pot = bnum(r[3]); it.eb = bnum(r[2]); it.bench = pot ? r2(pot * php) : 0; }
  for (const r of leads.slice(lh + 1)) {
    const st = s(r[cS]), u = bnum(r[cU]); if (!s(r[cP]) || /cancel/i.test(st) || !(u > 0)) continue;
    const it = get(s(r[cP]), s(r[cV])), d = date(r[cD]); it.px.push(u); if (d > it.last) it.last = d; if (/complet/i.test(st)) it.done++;
  }
  const out = [...items.values()].map(({ px, ...it }) => { const m = median(px), ok = px.filter(x => x >= m * .35 && x <= m * 3); return { ...it, obs: px.length, med: r2(m), lo: ok.length ? Math.min(...ok) : 0, hi: ok.length ? Math.max(...ok) : 0 }; });
  const rt = out.filter(x => x.obs >= 3 && x.bench > 0).map(x => x.med / x.bench);
  return { at: Date.now(), typ: rt.length ? Math.min(1, Math.max(.3, r2(median(rt)))) : .7, items: out };
}

let cache: ReturnType<typeof buildPrices> | null = null;
export async function getBuyerPrices(token: unknown, force: unknown) {
  auth(token);
  if (!force && cache && Date.now() - cache.at < TTL) return cache;
  const file = join(dirname(dbPath()), 'buyers.xlsx');
  let bytes: Uint8Array;
  if (existsSync(file)) bytes = readFileSync(file);
  else {
    const help = 'Couldn’t read the buyers sheet. Download it from Google Sheets as Excel and save it as data/buyers.xlsx.';
    if (!SHEET_ID) throw new UserError(help);
    try {
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx`, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok || !r.headers.get('content-type')?.includes('spreadsheetml')) throw new Error('not shared');
      bytes = new Uint8Array(await r.arrayBuffer());
    } catch { throw new UserError(help); }
  }
  const wb = readXlsx(bytes), tab = (n: string) => { const t = wb.get(n); if (!t) throw new UserError(`The buyers sheet has no tab called “${n}”.`); return t; };
  const php = tab('Settings').find(r => String(r[0]).trim() === 'PHP per Ride Potion');
  return cache = buildPrices(tab('Leads'), tab('Pet Reference'), php ? bnum(php[1]) || 20 : 20);
}
