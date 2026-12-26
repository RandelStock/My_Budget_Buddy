import type { actions } from '../../server/actions.ts';

type A = typeof actions;
type Tail<T extends unknown[]> = T extends [unknown, ...infer R] ? R : [];
const token = () => { try { return localStorage.getItem('bb_tok') || sessionStorage.getItem('bb_tok') || ''; } catch { return ''; } };

// Calls the server with your login. Without one, it goes back to the login screen.
export async function api<K extends keyof A>(action: K, ...args: Tail<Parameters<A[K]>>): Promise<Awaited<ReturnType<A[K]>>> {
  let res: Response;
  try { res = await fetch('/api/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ args: [token(), ...args] }) }); }
  catch { throw new Error('I can’t reach Budget Buddy. Is it still running in your terminal?'); }
  const body = await res.json().catch(() => ({ error: 'The server sent an answer I couldn’t read.' }));
  if (body.error?.startsWith('AUTH')) { location.href = '/'; return new Promise<never>(() => {}); }
  if (body.error) throw new Error(body.error);
  return body.result as Awaited<ReturnType<A[K]>>;
}
export const newId = () => crypto.randomUUID();
