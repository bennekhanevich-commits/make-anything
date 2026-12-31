/** Downloads a model file once and keeps it in this browser. Resolves to its bytes. */
const STORE = 'make-anything-models';
export async function modelFile(url, onLoad) {
  const c = await caches.open(STORE).catch(() => null), hit = await c?.match(url);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url); if (!r.ok) throw new Error(`download ${r.status}`);
  const total = Number(r.headers.get('content-length')) || 0, parts = [], reader = r.body.getReader(); let got = 0, last = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (got - last > 2e6) { last = got; onLoad?.(got, total); } }
  if (total && got !== total) throw new Error('download stopped early');
  const b = new Blob(parts); await c?.put(url, new Response(b, { headers: { 'content-length': String(got) } })).catch(() => {}); // no room: it still works, but downloads again next time
  return b.arrayBuffer();
}
