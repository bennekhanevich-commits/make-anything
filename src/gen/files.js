// Model downloads are large and connections go quiet. Every download here notices, reconnects and carries on where it stopped.
const STORE = 'make-anything-models', plain = globalThis.fetch.bind(globalThis);

/** Like fetch, for large files: after `quiet` ms without data it asks for the rest again. Gives up after `tries` attempts in a row that bring nothing. */
export async function steadyFetch(input, init = {}, { quiet = 20000, tries = 6, get = plain } = {}) {
  let stop, timer; const soon = p => { clearTimeout(timer); return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => { no(new Error('the connection went quiet')); stop.abort(); }, quiet); })]).finally(() => clearTimeout(timer)); };
  const ask = from => { stop = new AbortController(); const headers = new Headers(init.headers); if (from) headers.set('Range', `bytes=${from}-`); return soon(get(input, { ...init, headers, signal: stop.signal })); };
  const rest = ms => new Promise(r => setTimeout(r, Math.min(ms, quiet))); let r, bad = 0;
  for (;;) try { r = await ask(0); break; } catch (e) { if (++bad >= tries) throw e; await rest(1000 * bad); }
  const total = Number(r.headers.get('content-length')) || 0; if (!r.ok || !r.body || r.status !== 200 || total < 1e6) return r;
  let reader = r.body.getReader(), got = 0; bad = 0;
  const body = new ReadableStream({
    async pull(out) {
      for (;;) try {
        if (!reader) { const a = await ask(got); if (a.status !== 206) throw new Error(`could not continue: ${a.status}`); reader = a.body.getReader(); }
        const { done, value } = await soon(reader.read()); if (done && got < total) throw new Error('download stopped early');
        if (done) return out.close(); got += value.length; bad = 0; return out.enqueue(value);
      } catch (e) { reader = null; if (++bad >= tries) return out.error(e); await rest(1000 * bad); }
    },
    cancel() { stop.abort(); },
  });
  const out = new Response(body, { status: 200, headers: r.headers }); Object.defineProperty(out, 'url', { value: r.url }); return out;
}

/** Downloads a model file once and keeps it in this browser. Resolves to its bytes. */
export async function modelFile(url, onLoad) {
  const c = await caches.open(STORE).catch(() => null), hit = await c?.match(url);
  if (hit) return hit.arrayBuffer();
  const r = await steadyFetch(url); if (!r.ok) throw new Error(`download ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 0, parts = [], reader = r.body.getReader(); let got = 0, last = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (got - last > 2e6) { last = got; onLoad?.(got, total); } }
  if (total && got !== total) throw new Error('download stopped early');
  const b = new Blob(parts); await c?.put(url, new Response(b, { headers: { 'content-length': String(got) } })).catch(() => {}); // no room: it still works, but downloads again next time
  return b.arrayBuffer();
}
