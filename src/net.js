import { parseSse, findUrl, isBlocked } from './util.js';

const TOKEN = 'kiln.hf';
export const getToken = () => localStorage.getItem(TOKEN) || '';
export const setToken = t => t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN);

export class Friendly extends Error { constructor(msg, alt) { super(msg); this.name = "Friendly"; this.alt = alt; } }
export function checkPrompt(s) { if (isBlocked(s)) throw new Friendly('Make Anything does not make sexual or nude content. Try a different idea.'); }

/** Run a public Hugging Face engine. These have a small free allowance per day. */
export async function hfRun(space, api, data, ctx, alt) {
  const base = `https://${space.toLowerCase().replace(/[/._]/g, '-')}.hf.space/gradio_api/call/${api}`;
  const headers = { 'Content-Type': 'application/json' }, t = getToken();
  if (t) headers.Authorization = 'Bearer ' + t;
  const spent = () => new Friendly(t
    ? "This AI engine said no. Your free allowance for today may be used up, or it is busy. Try again later, or use the option below."
    : "This AI engine said no. The free allowance for today is probably used up. Use the option below, or connect a free Hugging Face account in Settings to get more.", alt);
  let out;
  try {
    const r = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ data }), signal: ctx.signal });
    if (!r.ok) throw spent();
    const { event_id } = await r.json();
    const s = await fetch(`${base}/${event_id}`, { headers, signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(300000)]) });
    out = parseSse(await s.text());
  } catch (e) {
    if (ctx.signal.aborted || e instanceof Friendly) throw e;
    throw new Friendly('This AI engine did not answer. It may be asleep or overloaded.', alt);
  }
  if (out?.event !== 'complete') throw spent();
  const url = findUrl(JSON.parse(out.data));
  if (!url) throw new Friendly('The engine finished but sent no file. Try again.', alt);
  const f = await fetch(url, { signal: ctx.signal });
  if (!f.ok) throw new Friendly('The finished file could not be fetched. Try again.', alt);
  return f.blob();
}
