import { actions } from '../../../server/actions.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
const MAX_BODY = 20_000_000;
const fail = (status: number, error: string) => Response.json({ error }, { status });

// POST /api/<action> with { "args": [...] }. Answers { "result": ... } or { "error": "message for the user" }.
export async function POST(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const host = req.headers.get('host') ?? '', origin = req.headers.get('origin');
  if (!LOCAL.test(host) || (origin && !LOCAL.test(origin.replace(/^https?:\/\//, '')))) return fail(403, 'Budget Buddy only answers requests from this computer.');
  if (!req.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'Send JSON.');

  const { action } = await ctx.params;
  if (!Object.hasOwn(actions, action)) return fail(404, 'Unknown action.');
  const text = await req.text();
  if (text.length > MAX_BODY) return fail(413, 'That is too much data.');
  let args: unknown;
  try { args = JSON.parse(text).args; } catch { return fail(400, 'Bad request.'); }
  if (!Array.isArray(args)) return fail(400, 'Bad request.');

  try {
    const result = await (actions[action as keyof typeof actions] as (...a: unknown[]) => unknown)(...args);
    return Response.json({ result: result ?? null });
  } catch (e) {
    const err = e as Error;
    if (err.name !== 'UserError') console.error(`[${action}]`, err);     // details stay in the terminal
    return fail(400, err.name === 'UserError' ? err.message : 'Something went wrong on the server. Nothing was changed.');
  }
}
