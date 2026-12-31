// Hebrew is written without vowels, so a model works out how each word sounds. These are the steps around that model.
// The decoding follows RenikudPlus (Maxim Melichov, Apache-2.0).
const ONES = ['אפס', 'אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע', 'עשר'], TENS = ['', '', 'עשרים', 'שלושים', 'ארבעים', 'חמישים', 'שישים', 'שבעים', 'שמונים', 'תשעים'];
const TEENS = ['', 'אחת עשרה', 'שתים עשרה', 'שלוש עשרה', 'ארבע עשרה', 'חמש עשרה', 'שש עשרה', 'שבע עשרה', 'שמונה עשרה', 'תשע עשרה'], THOUSANDS = ['', 'אלף', 'אלפיים', 'שלושת אלפים', 'ארבעת אלפים', 'חמשת אלפים', 'ששת אלפים', 'שבעת אלפים', 'שמונת אלפים', 'תשעת אלפים', 'עשרת אלפים'];
/** A whole number in Hebrew words, in the counting (feminine) form. */
export function say(n) {
  if (n >= 1e9) return [...String(n)].map(d => ONES[d]).join(' ');
  const out = [], m = Math.floor(n / 1e6), k = Math.floor(n % 1e6 / 1000), r = n % 1000;
  if (m) out.push(m === 1 ? 'מיליון' : m === 2 ? 'שני מיליון' : `${say(m)} מיליון`);
  if (k) out.push(k <= 10 ? THOUSANDS[k] : `${say(k)} אלף`);
  const h = Math.floor(r / 100), t = r % 100; if (h) out.push(h === 1 ? 'מאה' : h === 2 ? 'מאתיים' : `${ONES[h]} מאות`);
  if (t > 10 && t < 20) out.push(TEENS[t - 10]); else if (t && t <= 10) out.push(ONES[t]); else if (t) { out.push(TENS[Math.floor(t / 10)]); if (t % 10) out.push(ONES[t % 10]); }
  if (!out.length) return ONES[0];
  if (out.length > 1) out[out.length - 1] = 'ו' + out.at(-1); return out.join(' ');
}
const digits = s => [...s].map(d => ONES[d]).join(' ');
export const numbers = text => text
  .replace(/(?<![א-ת])([ובכלמהש]{1,2})-?(?=[\d₪$€])/g, '$1').replace(/([א-ת]{3})-?(?=\d)/g, '$1 ')
  .replace(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g, (_, h, m) => say(+h) + (+m ? ` ${+m < 10 ? 'ו' + say(+m) : say(+m)}` : ''))
  .replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/[₪]\s*([\d.]+)/g, '$1 שקלים').replace(/\$\s*([\d.]+)/g, '$1 דולר').replace(/€\s*([\d.]+)/g, '$1 אירו').replace(/₪/g, ' שקלים').replace(/(\d)\s*%/g, '$1 אחוז')
  .replace(/(\d+)\.(\d+)/g, (_, a, b) => `${say(+a)} נקודה ${digits(b)}`).replace(/(^|[^\d])(0\d+)/g, (_, a, b) => a + digits(b)).replace(/\d+/g, d => say(+d));
/** Points, odd quotes and emoji away, numbers into words. */
export const tidy = text => numbers(text.normalize('NFKC').normalize('NFD').replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, '').replace(/[\p{Extended_Pictographic}\ufe0f\u200d-\u200f\u202a-\u202e*_#`~|<>[\]{}]/gu, ' ').replace(/[׳’‘´]/g, "'").replace(/[״“”„]/g, '"').replace(/[־–—]/g, ' ').replace(/…/g, '.')).replace(/[ \t]+/g, ' ').trim();

export const ids = (text, meta) => [meta.cls, ...[...text].map(c => meta.vocab[c] ?? meta.vocab['[UNK]'] ?? 0), meta.sep];
const isHe = c => c >= 'א' && c <= 'ת';
const logSoft = a => { const m = Math.max(...a), s = Math.log(a.reduce((t, x) => t + Math.exp(x - m), 0)); return a.map(x => x - m - s); }, soft = a => logSoft(a).map(Math.exp);
/** Letters plus the model's scores in, sounds out. Picks the best consonant, vowel and one stress per word together. */
export function sounds(text, scores, meta) {
  const { wvc, wsc, wsv } = meta, C = wvc.length, V = wvc[0].length, chars = [...text], best = chars.map((ch, i) => {
    if (!isHe(ch)) return null; const row = (a, n) => Array.from(a.subarray((i + 1) * n, (i + 2) * n));
    const cl = row(scores.c, C), vl = row(scores.v, V), sl = row(scores.s, 2), pc = soft(cl), pv = soft(vl), lc = logSoft(cl);
    const bv = vl.map((x, v) => x - pc.reduce((t, p, c) => t + p * wvc[c][v], 0)), bs = sl.map((x, s) => x - pc.reduce((t, p, c) => t + p * wsc[c][s], 0) - pv.reduce((t, p, v) => t + p * wsv[v][s], 0));
    const ok = meta.allowed[ch] || lc.map((_, c) => c); let u = { e: -Infinity }, s = { e: -Infinity };
    for (const c of ok) { const lv = logSoft(bv.map((x, v) => x + wvc[c][v])); for (let v = 0; v < V; v++) { const ls = logSoft(bs.map((x, k) => x + wsc[c][k] + wsv[v][k])), e = lc[c] + lv[v]; if (e + ls[0] > u.e) u = { e: e + ls[0], c, v }; if (v && e + ls[1] > s.e) s = { e: e + ls[1], c, v }; } }
    return { u, s };
  });
  const stressed = new Set(); for (const m of text.matchAll(/\S+/g)) { let top = -Infinity, at = -1; for (let i = m.index; i < m.index + m[0].length; i++) if (best[i] && best[i].s.e - best[i].u.e > top) { top = best[i].s.e - best[i].u.e; at = i; } if (at >= 0) stressed.add(at); }
  return chars.map((ch, i) => {
    if (!best[i]) return ch === "'" || ch === '"' ? '' : ch;
    const st = stressed.has(i), { c, v } = st ? best[i].s : best[i].u, vowel = meta.vowels[v] === '∅' ? '' : meta.vowels[v], mark = st && vowel ? 'ˈ' : ''; let con = meta.consonants[c] === '∅' ? '' : meta.consonants[c];
    if (chars[i + 1] === "'" && meta.geresh[ch]) con = meta.geresh[ch];
    return ch === 'ח' && vowel === 'a' && !/\p{L}/u.test(chars[i + 1] || '') ? `${mark}aχ` : con + mark + vowel;
  }).join('');
}
/** The voice's own spelling of sounds. */
export const spell = ipa => { const t = ipa.normalize('NFD').replace(/r/g, 'ʁ').replace(/g/g, 'ɡ').replace(/t͡?ʃ/g, 'ʧ').replace(/d͡?ʒ/g, 'ʤ').replace(/\s+([,.!?;:])/g, '$1').replace(/\s+/g, ' ').trim(); return /[.!?;:,]$/.test(t) ? t : t + '.'; };
/** Sentences of at most 280 sounds. Very short ones join the next. */
export function pieces(ipa) {
  const out = []; let hold = '';
  for (const line of ipa.split(/\n+/)) for (let s of line.match(/[^.!?]+[.!?]*/g) || []) {
    s = s.trim(); if (!/\p{L}/u.test(s)) continue; s = hold ? `${hold} ${s}` : s; hold = '';
    while (s.length > 280) { let n = Math.max(...[',', ';', ':'].map(m => s.lastIndexOf(m, 279))) + 1; if (n < 70) n = s.lastIndexOf(' ', 279); if (n < 1) n = 280; out.push(s.slice(0, n).trim()); s = s.slice(n).trim(); }
    if (s.split(' ').length < 3) hold = s; else out.push(s);
  }
  if (hold) out.push(hold); return out;
}
/** Runs of Latin words inside Hebrew text. They are read as English. */
export const latin = text => text.match(/[A-Za-z](?:[A-Za-z0-9'’. \-]*[A-Za-z0-9])?/g) || [];
