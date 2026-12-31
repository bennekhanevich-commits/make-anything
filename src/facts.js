// Facts for the writing AI, which is too small to know many. Free, no key: the page asks Wikipedia directly.
const KNOWN = ['en', 'he', 'ar', 'es', 'pt', 'ru', 'fr', 'de', 'it', 'nl', 'pl', 'tr', 'uk', 'fa', 'el', 'hi', 'ja', 'ko', 'zh', 'ro', 'cs', 'sv', 'hu', 'fi', 'da', 'no', 'id', 'vi', 'bg', 'th'];
// Words that say what to make, or only join other words. They are not the topic.
const NOISE = new Set(`matter matters important stay stays help helps happen happened weekly daily monthly training good best a an the of on in for to and with about my me our your how what why who when is are was were do does did make write create give please i want need slide slides presentation report essay document paper short long small big grade class kids children school lesson plan project work works each from by at it its that this
מצגת שקפים שקף עבודה דוח דו״ח דו"ח חיבור מאמר מסמך סיכום תעשה תעשי עשה תכין תכיני הכן תכתוב תכתבי כתוב צור תיצור לי לנו שלי שלנו של על את עם או גם זה זאת מה מי איך למה כמה מתי איפה לכיתה כיתה לילדים קצר קצרה ארוך ארוכה בבקשה אני רוצה צריך עבור בשביל כל פרויקט בית ספר שיעור מערך
el la los las un una unos unas de del y en con para por sobre mi que cómo como qué quién cuándo es son presentación diapositivas informe ensayo documento trabajo clase niños corto corta haz hazme escribe crea proyecto
o os as um uma da das do dos e em na no nas nos com meu minha são quem quando apresentação relatório texto trabalho aula curto curta faça escreva crie projeto
le les des et sur dans avec pour mon ma comment pourquoi qui quand est sont présentation exposé diaporama rapport classe enfants court courte fais écris crée projet au aux du
der die das ein eine einen über und mit für mein meine wie was warum wer wann ist sind präsentation vortrag bericht aufsatz dokument referat klasse kinder kurz kurze mach schreib erstelle projekt von im zum zur den dem
презентация презентацию презентации доклад реферат отчёт отчет сочинение документ сделай напиши создай мне про о об обо и в на с со для мой моя как что почему кто когда это класса класс детей короткий короткая проект
عرض تقديمي شرائح تقرير مقال مستند بحث اكتب اصنع أنشئ لي عن في من على إلى مع و كيف ما ماذا لماذا متى هل هو هي قصير قصيرة للصف مشروع`.split(/\s+/));
const PERSONAL = /\b(letter|email|e-mail|story|poem|cv|resume|invitation|carta|cuento|poema|conto|lettre|histoire courte|poème|brief|geschichte über|gedicht|lebenslauf)\b|מכתב|מייל|סיפור|שיר |קורות חיים|הזמנה ל|письмо|рассказ|сказк|стих|резюме|رسالة|قصة|قصيدة|سيرة ذاتية/i;
const words = s => String(s).toLowerCase().normalize('NFC').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+(?:["״'’][\p{L}]+)*/gu) || [];
/** The words that name the topic. */
const SIZE = /\d+\s*(?:-\s*)?(?:slides?|pages?|words?|שקפים|שקופיות|עמודים|מילים|diapositivas|páginas|palabras|slides|palavras|слайд\p{L}*|страниц\p{L}*|слов|diapos\p{L}*|pages|mots|folien|seiten|wörter|شرائح|صفحات|كلمة)|\d+(?:st|nd|rd|th)[\s-]+grade|(?:grade|class|year|לכיתה|כיתה|clase|classe|klasse|класса?|للصف|الصف)\s+(?:\d+|[א-ת]{1,2}['׳]?(?![א-ת]))|\d+\s*(?:класс\p{L}*|\.\s*klasse|º|ª|e classe)/giu;
export const topic = p => words(String(p).replace(SIZE, ' ')).filter(w => !NOISE.has(w) && (w.length > 1 || /\d/.test(w)));
/** Letters, stories and other personal writing are never looked up. */
export const personal = p => PERSONAL.test(p);
// Endings and Hebrew or Arabic prefixes differ between the idea and the title, so words match on their core.
const cores = w => { const l = [w], a = /^[ובלכמשה]{1,2}(?=[א-ת]{3})/.exec(w), b = /^(?:وال|بال|لل|ال|و|ب|ل)(?=[\u0621-\u064a]{3})/.exec(w); if (a) for (let i = 1; i <= a[0].length; i++) l.push(w.slice(i)); if (b) l.push(w.slice(b[0].length)); return l; };
// 1 for the same word, a little less for another ending, 0 for another word.
const like = (a, b) => { let top = 0; for (const x of cores(a)) for (const y of cores(b)) { if (x === y) top = Math.max(top, 1); const n = Math.min(x.length, y.length), d = Math.abs(x.length - y.length); let k = 0; while (k < n && x[k] === y[k]) k++; if (k >= 3 && n - k <= 2 && d <= 3) top = Math.max(top, .95 - .1 * (n - k) - .08 * d); } return top; };
const same = (a, b) => like(a, b) > .5;
/** How well a title fits the topic, from 0 to 1. A title about something else gets 0. */
export function fit(title, t) {
  const w = words(title.replace(/\s*\([^)]*\)/g, '')).filter(x => !NOISE.has(x)); if (!w.length || !t.length) return 0; const best = (x, l) => { const m = Math.max(...l.map(y => /\d/.test(x + y) ? +(x === y) : like(x, y))); return m > .5 ? m : 0; }, mean = (a, b) => a.reduce((n, x) => n + best(x, b), 0) / a.length, hit = mean(w, t), cover = mean(t, w);
  // "Drone (bee)" is one meaning of several, so it needs the whole topic to agree.
  return hit < .6 || (/\(/.test(title) && cover < .85) ? 0 : hit * .5 + cover * .5;
}
// A plain " ends the text in the AI's answer and cuts a sentence like ימק"א in half, so it gets the proper signs instead.
const calm = s => s.replace(/(?<=[א-ת])"(?=[א-ת])/g, '״').replace(/"([^"\n]*)"/g, '“$1”').replace(/"/g, '”');
/** The most useful sentences of an article: its opening, then dated or numbered sentences and the start of each part, in order. */
export function pick(text, t, max) {
  const parts = String(text).split(/\n(?==+ )/), out = [], cut = s => s.replace(/\s+/g, ' ').match(/.+?[.!?。؟](?=\s+[^\p{Ll}\d]|$)/gu) || []; let used = 0, id = 0;
  const all = parts.flatMap((s, i) => { const [head, body] = i ? [/^=+ (.*?) =+/.exec(s)?.[1] || '', s.replace(/^.*\n?/, '')] : ['', s]; if (/^(see also|references|notes|external links|further reading|bibliography|ראו גם|לקריאה נוספת|קישורים חיצוניים|הערות שוליים|véase|referencias|enlaces|ver também|referências|ligações|voir aussi|notes et|liens|bibliographie|siehe auch|literatur|weblinks|einzelnachweise|см\. также|примечания|литература|ссылки|انظر أيضا|مراجع|وصلات)/i.test(head)) return [];
    return cut(body).map((x, k) => ({ x: x.trim(), id: id++, part: i, v: (i ? 0 : 6 - k * .5) + (k === 0 ? 2.5 : k === 1 ? 1 : 0) + (/\d{4}|\d+[.,]?\d*\s?%/.test(x) ? 1.5 : 0) + (head && t.some(y => words(head).some(w => same(w, y))) ? 2 : 0) - i * .12 })); }).filter(s => s.x.length > 30 && s.x.length < 420 && !/[{}\\]|displaystyle/.test(s.x));
  for (const s of [...all].sort((a, b) => b.v - a.v)) if (used + s.x.length <= max) { out.push(s); used += s.x.length + 1; }
  return calm(out.sort((a, b) => a.id - b.id).map(s => s.x).join('\n'));
}
/** Resolves to { title, url, text } from the Wikipedia in that language, or null when nothing fits. Never stops the work: no connection means no facts. */
export async function facts(p, lang, signal, { max = 2000, get = (u, o) => fetch(u, o) } = {}) {
  const l = lang || 'en', t = topic(p); if (!KNOWN.includes(l) || !t.length || personal(p)) return null;
  const ask = async (o, again = true) => { const r = await get(`https://${l}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', ...o }), { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) }); if (r.status === 429 && again) { await new Promise(k => setTimeout(k, Math.min(8, Number(r.headers.get('retry-after')) || 3) * 1000)); signal.throwIfAborted(); return ask(o, false); } if (!r.ok) throw new Error(`Wikipedia ${r.status}`); return (await r.json()).query || {}; };
  try {
    const tries = [t.slice(0, 8).join(' '), ...(t.length > 1 ? [t.slice(0, 8).map(w => cores(w).at(-1)).join(' OR ')] : [])]; let best = null, top = 0;
    for (const q of tries) { for (const x of (await ask({ list: 'search', srsearch: q, srlimit: '12', srprop: 'wordcount|redirecttitle' })).search || []) { const k = Math.max(fit(x.title, t), fit(x.redirecttitle || '', t) >= .9 ? .88 : 0), f = k + Math.min(x.wordcount, 3000) / 20000; if (k && f > top && x.wordcount > 120) { top = f; best = x; } } if (top > .75) break; }
    if (!best) return null;
    const [a] = (await ask({ prop: 'extracts', explaintext: '1', pageids: String(best.pageid) })).pages || [], text = pick(a?.extract || '', t, max);
    return text.length > 200 ? { title: a.title, url: `https://${l}.wikipedia.org/?curid=${a.pageid}`, text } : null;
  } catch (e) { signal.throwIfAborted(); console.warn('Wikipedia', e); return null; }
}
const numbers = s => String(s).replace(/^\s*\d+[.)]\s/gm, '').replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:[.,]\d+)?/g) || [];
/** Numbers in what the AI wrote that are in none of its sources. Small models invent these, so the person is told. */
export const invented = (made, ...sources) => { const known = new Set(sources.flatMap(numbers).map(n => n.replace(',', '.'))); return [...new Set(numbers(made))].filter(n => { const x = n.replace(',', '.'); return ![x, x * 1e3, x * 1e6, x / 1e3].some(y => known.has(String(y))); }); };
const texts = (o, key) => typeof o === 'string' ? (key === 'picture' || key === 'hero' ? [] : [o]) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, x]) => texts(x, k)) : [];
const count = (s, r) => (s.match(r) || []).length;
const DEBRIS = /<\/|["'“”]\s*[\]}]|[\[{]\s*["'{\[]|\w["']\s*:\s*[\["']|\*\*|^\s*(?:speaker )?notes?(?: \d+)?\s*:/i;
/** Cuts stray code marks and whatever follows them off every text. */
export const tidy = o => typeof o === 'string' ? (DEBRIS.test(o) ? o.replace(/^\s*(?:speaker )?notes?(?: \d+)?\s*:[\s*]*/i, '').replace(/\*\*/g, '').split(DEBRIS)[0].trim() : o) : Array.isArray(o) ? o.map(tidy) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, x]) => [k, tidy(x)])) : o;
/** What went wrong in an answer: 'broken' when code marks slipped into a text, 'copied' when it repeats the sample it was shown, 'foreign' when it slipped into English, or ''. */
export function mixedUp(made, sample, request, lang) {
  const all = texts(made);
  if (sample && !topic(sample[0]).some(w => w.length > 3 && topic(request).some(x => same(w, x)))) {
    const runs = new Set(texts(sample[1]).flatMap(s => { const w = words(s); return w.slice(7).map((_, i) => w.slice(i, i + 8).join(' ')); }));
    if (all.some(s => { const w = words(s); return w.slice(7).some((_, i) => runs.has(w.slice(i, i + 8).join(' '))); })) return 'copied';
  }
  if (all.some(s => DEBRIS.test(s))) return 'broken';
  return ['he', 'ar', 'fa', 'ru', 'uk', 'bg', 'el', 'hi', 'ja', 'ko', 'zh', 'th'].includes(lang) && all.some(s => s.length > 25 && count(s, /[a-z]/gi) > count(s, /\p{L}/gu) * .6) ? 'foreign' : '';
}
