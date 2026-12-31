// AI text and pictures through Puter. Each person signs in once and uses their own free monthly allowance,
// so the app needs no server, no key and no payment.
import { parseJson, needsTranslation } from './util.js';
import { Friendly, checkPrompt } from './net.js';
export const TEXT_MODEL = 'claude-haiku-5-5', IMAGE_MODELS = ['black-forest-labs/flux-2-klein-4b', 'black-forest-labs/flux-schnell'];

let sdk = null, loading = null;
export const load = () => loading ||= import('@heyputer/puter.js').then(m => sdk = m.puter || m.default).catch(e => { loading = null; throw e; });
const get = async () => { try { return await load(); } catch { throw new Friendly('The online AI could not load. Check your connection and try again.'); } };
export const connected = () => !!sdk?.auth.isSignedIn();
// Before the library has loaded, a stored sign-in is the best hint we have.
export const remembered = () => { if (sdk) return connected(); try { return ['puter.auth.token.v2', 'puter.auth.token'].some(k => localStorage.getItem(k)); } catch { return false; } };
const codeOf = e => String(e?.error?.code || e?.code || e?.error?.message || e?.msg || e?.message || e?.error || e || '');

export async function connect() {
  const p = await get(); if (p.auth.isSignedIn()) return;
  try { await p.auth.signIn({ attempt_temp_user_creation: true }); }
  catch (e) { throw new Friendly(/popup_blocked/.test(codeOf(e)) ? 'Your browser blocked the sign-in window. Allow pop-ups for this page, then press the button again.' : 'The sign-in was not finished. Press the button to try again, or pick an option that needs no account.'); }
}
export async function disconnect() { (await get()).auth.signOut(); }
/** Share of this month's free allowance that is left, 0 to 1, or null if unknown. */
export async function allowance() {
  try { const a = (await (await get()).auth.getMonthlyUsage())?.allowanceInfo; return a?.monthUsageAllowance > 0 ? Math.max(0, Math.min(1, a.remaining / a.monthUsageAllowance)) : null; } catch { return null; }
}

const abortable = (p, signal, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Friendly('The online AI took too long to answer. Try again.')), ms);
  signal.addEventListener('abort', () => no(signal.reason), { once: true }); p.then(ok, no).finally(() => clearTimeout(t));
});
function explain(e, alt) {
  const c = codeOf(e); console.error('Online AI:', e);
  if (/insufficient_funds|usage.?limit|credit|allowance/i.test(c)) return new Friendly('Your free AI allowance for this month is used up. It fills up again next month.', alt);
  if (/token|unauthori|auth|401/i.test(c)) return new Friendly('The online AI signed you out. Press the button to connect again.', alt);
  if (/moderat|safety|policy|flagged|sensitive/i.test(c)) return new Friendly('The AI declined this idea. Try different words.');
  if (/rate|429|too many/i.test(c)) return new Friendly('Too many requests at once. Wait a minute and try again.', alt);
  return new Friendly('The online AI did not manage that. Try again in a moment.', alt);
}
export async function askText(system, user, ctx, { json = true, alt } = {}) {
  const p = await get(); let r;
  try { r = await abortable(p.ai.chat([{ role: 'system', content: system }, { role: 'user', content: user }], { model: TEXT_MODEL, max_tokens: 9000 }), ctx.signal, 180000); }
  catch (e) { if (ctx.signal.aborted || e instanceof Friendly) throw e; throw explain(e, alt); }
  const c = r?.message?.content, text = Array.isArray(c) ? c.map(x => x?.text || '').join('') : String(c ?? '');
  if (!text.trim()) throw new Friendly('The writing AI sent an empty answer. Try again.', alt);
  return json ? parseJson(text) : text;
}
export async function makeImage(prompt, { w, h }, ctx, alt) {
  checkPrompt(prompt); const p = await get(); let last;
  for (const model of IMAGE_MODELS) {
    try {
      const img = await abortable(p.ai.txt2img({ prompt: prompt.slice(0, 1500), model, width: w, height: h }), ctx.signal, 150000);
      // The picture may be a data link or a short-lived web address, so copy the bytes right away.
      const r = await fetch(img.src).catch(() => p.net.fetch(img.src)), b = await r.blob(); if (r.ok && b.size > 500) return b; last = new Error('empty picture');
    } catch (e) { if (ctx.signal.aborted) throw e; last = e; if (/insufficient|usage.?limit|auth|token|moderat|safety|policy|flagged/i.test(codeOf(e))) break; }
  }
  throw last instanceof Friendly ? last : explain(last, alt);
}
/** The picture and 3D engines understand English best. */
export async function englishPrompt(prompt, ctx) {
  if (!needsTranslation(prompt)) return prompt;
  if (!connected()) { ctx.note('This AI understands English best, so describe it in English for a closer match.'); return prompt; }
  ctx.say('Translating your idea'); let en;
  try { en = String((await askText('Translate the image description to plain, vivid English. Reply with JSON only: {"english":"..."}', prompt, ctx)).english || ''); } catch (e) { if (ctx.signal.aborted) throw e; }
  if (en) { checkPrompt(en); return en; } return prompt;
}
