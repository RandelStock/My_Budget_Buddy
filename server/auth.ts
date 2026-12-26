import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { db, transaction } from './db.ts';
import { UserError } from './util.ts';

const SESSION_DAYS = 30;
type Owner = { username: string; name: string; password: string; recovery: string | null; must_change: number };
const owner = () => db().prepare('SELECT * FROM owner').get() as Owner | undefined;

const hash = (secret: string) => { const salt = randomBytes(16); return `s1$${salt.toString('base64')}$${scryptSync(secret, salt, 32).toString('base64')}`; };
const matches = (secret: string, stored: string) => { const [, salt, h] = stored.split('$'); return timingSafeEqual(scryptSync(secret, Buffer.from(salt, 'base64'), 32), Buffer.from(h, 'base64')); };
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const checkPw = (p: unknown) => { if (String(p || '').length < 6) throw new UserError('Password needs at least 6 characters.'); return String(p); };
const normCode = (c: unknown) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^(PIG|BUDDY)(?=.{8}$)/, '');

function newCode() {
  const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', raw = Array.from({ length: 8 }, () => AB[randomInt(AB.length)]).join('');
  db().prepare('UPDATE owner SET recovery = ?').run(hash(raw));
  return `BUDDY-${raw.slice(0, 4)}-${raw.slice(4)}`;
}
function newSession() {
  const t = randomBytes(32).toString('hex');
  db().prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db().prepare('INSERT INTO sessions VALUES (?, ?)').run(sha(t), Date.now() + SESSION_DAYS * 864e5);
  return t;
}
const setPw = (pw: string, must = 0) => db().prepare('UPDATE owner SET password = ?, must_change = ?').run(hash(pw), must);

// Five wrong tries lock the login for five minutes
const g = globalThis as { __bbFails?: { n: number; until: number } };
function guard<T>(ok: () => T | null, message: string): T {
  let f = g.__bbFails;
  if (!f || f.until < Date.now()) f = g.__bbFails = { n: 0, until: Date.now() + 3e5 };
  if (f.n >= 5) throw new UserError('Too many wrong tries. Please wait 5 minutes.');
  const r = ok();
  if (!r) { f.n++; f.until = Date.now() + 3e5; throw new UserError(message); }
  delete g.__bbFails;
  return r;
}

export function auth(token: unknown): Owner {
  const s = token ? db().prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').get(sha(String(token))) as { expires_at: number } | undefined : undefined;
  if (!token) throw new UserError('AUTH: Please log in.');
  if (!s || s.expires_at < Date.now()) throw new UserError('AUTH: Your session expired. Please log in again.');
  return owner()!;
}

export function signUp(username: unknown, password: unknown, name: unknown) {
  const u = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) throw new UserError('Username must be 3–20 letters, numbers, dots or underscores.');
  const pw = checkPw(password), nm = String(name || '').trim().slice(0, 40) || u;
  return transaction(() => {
    if (owner()) throw new UserError('This copy of Budget Buddy already has its owner. Please log in.');
    db().prepare('INSERT INTO owner (id, username, name, password, created_at, last_login) VALUES (1, ?, ?, ?, ?, ?)').run(u, nm, hash(pw), new Date().toISOString(), new Date().toISOString());
    return { code: newCode(), token: newSession(), user: u, name: nm, first: true };
  });
}

export function logIn(username: unknown, password: unknown) {
  const o = guard(() => { const x = owner(); return x && x.username === String(username || '').trim().toLowerCase() && matches(String(password || ''), x.password) ? x : null; }, 'Wrong username or password.');
  db().prepare('UPDATE owner SET last_login = ?').run(new Date().toISOString());
  return { token: newSession(), user: o.username, name: o.name, mustChange: !!o.must_change, noCode: !o.recovery };
}

export function resetWithCode(username: unknown, code: unknown, password: unknown) {
  const pw = checkPw(password);
  const o = guard(() => { const x = owner(); return x && x.recovery && x.username === String(username || '').trim().toLowerCase() && matches(normCode(code), x.recovery) ? x : null; }, 'That username and recovery code don’t match.');
  return transaction(() => { setPw(pw); db().exec('DELETE FROM sessions'); return { code: newCode(), token: newSession(), user: o.username, name: o.name }; });
}

export function changePassword(token: unknown, current: unknown, next: unknown) {
  const o = auth(token), pw = checkPw(next);
  if (!o.must_change && !matches(String(current || ''), o.password)) throw new UserError('Your current password is wrong.');
  return transaction(() => { setPw(pw); db().prepare('DELETE FROM sessions WHERE token_hash <> ?').run(sha(String(token))); return { code: o.recovery ? null : newCode() }; });
}

export function newRecoveryCode(token: unknown, password: unknown) {
  if (!matches(String(password || ''), auth(token).password)) throw new UserError('Your password is wrong.');
  return { code: newCode() };
}

export function setDisplayName(token: unknown, name: unknown) {
  auth(token);
  const nm = String(name || '').trim().slice(0, 40);
  if (!nm) throw new UserError('Type a name first.');
  db().prepare('UPDATE owner SET name = ?').run(nm);
  return nm;
}

export function logOut(token: unknown) { db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(String(token || ''))); return true; }

// Used by `npm run reset-password`
export function adminReset() {
  const o = owner(); if (!o) return null;
  const temp = 'buddy-' + randomBytes(4).toString('hex');
  setPw(temp, 1); db().exec('DELETE FROM sessions');
  return { username: o.username, temp };
}
