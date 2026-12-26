// An error whose message is safe and useful to show on screen
export class UserError extends Error { override name = 'UserError'; }

export const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const str = (v: unknown, max = 500) => String(v ?? '').slice(0, max);
export const cents = (v: unknown) => Math.round(num(v) * 100 + (num(v) < 0 ? -1e-7 : 1e-7));
export const pesos = (c: unknown) => Number(c) / 100;
export const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export const shortDate = (s: string) => s ? new Date(s + 'T00:00:00').toLocaleString('en-US', { month: 'short', day: 'numeric' }) : '—';
