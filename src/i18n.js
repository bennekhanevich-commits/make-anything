// Every sentence on the site is looked up here. The English sentence is the key, so the code stays readable.
export const LANGS = { en: 'English', he: 'עברית', ar: 'العربية', es: 'Español', pt: 'Português', ru: 'Русский', fr: 'Français', de: 'Deutsch' };
export const isRtlLang = l => ['he', 'ar', 'fa', 'ur', 'yi'].includes(l);
const files = { he: () => import('./lang/he.js'), ar: () => import('./lang/ar.js'), es: () => import('./lang/es.js'), pt: () => import('./lang/pt.js'), ru: () => import('./lang/ru.js'), fr: () => import('./lang/fr.js'), de: () => import('./lang/de.js') };
let lang = 'en', words = {};
export const current = () => lang;
/** The first of the person's languages that the site speaks. */
export function choose(saved, wanted = []) { for (const l of [saved, ...wanted]) { const s = String(l || '').toLowerCase().split('-')[0].replace(/^iw$/, 'he'); if (LANGS[s]) return s; } return 'en'; }
export async function setLang(l) { const w = files[l] ? (await files[l]()).default : {}; lang = LANGS[l] ? l : 'en'; words = w; }
/** tr('Hello {name}', { name }) */
export const tr = (s, p) => { const t = words[s] ?? s; return p ? t.replace(/\{(\w+)\}/g, (m, k) => p[k] ?? m) : t; };
/** Fixed text can be a sentence, or a list of sentences and [sentence, values] pairs. */
export const text = h => h == null ? '' : typeof h === 'string' ? tr(h) : h.map(x => typeof x === 'string' ? tr(x) : tr(...x)).join(' ');
export const langName = l => { try { const n = new Intl.DisplayNames([lang], { type: 'language' }).of(l); return n.charAt(0).toLocaleUpperCase(lang) + n.slice(1); } catch { return LANGS[l] || l; } };
/** The same sentences in the language of what is being made, which can differ from the menus. English when the site does not know the language. */
export async function phrases(l, list) { const w = l && files[l] ? (await files[l]()).default : {}; return list.map(s => w[s] ?? s); }
