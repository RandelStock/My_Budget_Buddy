// Talks to the server. The screens were written for Apps Script's google.script.run, so this offers the same calls over HTTP:
//   google.script.run.withSuccessHandler(ok).withFailureHandler(bad).getData(token)   ->   POST /api/getData
(() => {
  const call = async (action, args) => {
    let res;
    try { res = await fetch('/api/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ args }) }); }
    catch { throw new Error('I can’t reach Budget Buddy. Is it still running in your terminal?'); }
    const body = await res.json().catch(() => ({ error: 'The server sent an answer I couldn’t read.' }));
    if (body.error) throw new Error(body.error);
    return body.result;
  };
  const runner = (ok, bad) => new Proxy({}, {
    get: (_, name) => name === 'withSuccessHandler' ? f => runner(f, bad) : name === 'withFailureHandler' ? f => runner(ok, f)
      : (...args) => { call(name, args).then(r => ok?.(r), e => bad ? bad(e) : console.error(name, e)); },
  });
  window.google = { script: { get run() { return runner(); } } };
})();
