import fs from 'fs'; import test from 'node:test'; import assert from 'node:assert/strict'; import { TOOLS } from '../src/tools.js';
import { LANGS, choose, setLang, tr, text } from '../src/i18n.js'; import { latinLang, langOf } from '../src/util.js'; import { writerFor } from '../src/device.js'; import * as H from '../src/gen/hebrew.js'; import { voicesOf, SPOKEN, effect, level } from '../src/gen/voices.js';
// Collects every sentence the site can show, from the tools, the page and the code.
const K = new Set(), add = s => { if (s && /[A-Za-z]{2}/.test(s)) K.add(s); }, h = x => typeof x === 'string' ? add(x) : x?.forEach(y => add(typeof y === 'string' ? y : y[0]));
for (const t of TOOLS) { [t.name, t.title, t.button, ...t.ideas].forEach(add); for (const f of t.fields) { add(f.label); add(f.ph); if (typeof f.hint === 'function') [{ lang: 'en', voice: 'F1', engine: 'ai', kind: 'event' }, { lang: 'en', voice: 'F1', engine: 'own' }].forEach(v => h(f.hint(v))); else Object.values(f.hint || {}).forEach(h); if (f.id !== 'lang') for (const o of typeof f.options === 'function' ? ['en', 'he', 'es'].flatMap(lang => f.options({ lang })) : f.options || []) add(o[1]); } }
const html = fs.readFileSync('index.html', 'utf8'); for (const m of html.matchAll(/data-t>([^<]+)</g)) add(m[1].trim()); for (const m of html.matchAll(/data-label="([^"]+)"/g)) add(m[1]);
for (const f of ['main', 'tools', 'device', 'rules', 'util', 'gen/video', 'gen/draw']) { const s = fs.readFileSync(`src/${f}.js`, 'utf8'); for (const m of s.matchAll(/(?:\btr|say|note|toast|Friendly|Error)\(\[?(?:[\w.]+ \? )?'((?:[^'\\]|\\.)+)'/g)) add(m[1].replace(/\\'/g, "'")); for (const m of s.matchAll(/need\([\w.]+, '([^']+)'/g)) add(m[1]); for (const m of s.matchAll(/doing ?[:=] ?'([^']+)'/g)) add(m[1]); for (const m of s.matchAll(/const (?:CHECK|BRACKETS|AGAIN) = '([^']+)'/g)) add(m[1]); for (const m of s.matchAll(/file\('([^']+)'/g)) add(m[1]); }
for (const x of ['Something went wrong while making this. Try again.','Choose photos','Why come','The plan','Good to know','Why choose us','What we offer','Questions','Total','MP4 video','WebM video','First letter','These numbers are not in the article, so check them: {list}.','Reading the article, which can take two minutes','Source','No matching Wikipedia article was found.','The facts come from the Wikipedia article “{title}”. The AI can still mix things up, so check what matters.','Starting the AI','[time]','[place]','[price]','[name]','[date]','[opening hours]','Writing takes a few minutes in this language.']) add(x);
for (const x of ['OBJ','PNG','JPG','PowerPoint','PDF','Excel','CSV','SVG','Lo-fi','Word']) K.delete(x);

test('every sentence exists in every language, with its values', async () => {
  const slots = s => (s.match(/\{\w+\}/g) || []).sort().join(); assert.ok(K.size > 330);
  for (const l of Object.keys(LANGS).filter(l => l !== 'en')) { const w = (await import(`../src/lang/${l}.js`)).default; for (const k of K) { assert.ok(w[k], `${l} is missing: ${k}`); assert.equal(slots(w[k]), slots(k), `${l}: ${k}`); } assert.deepEqual(Object.keys(w).filter(k => !K.has(k)), [], l + ' has unused sentences'); }
});
test('picks a language and fills in values', async () => {
  assert.deepEqual([choose(null, ['iw-IL']), choose('fr', ['he']), choose('xx', ['zh', 'pt-BR']), choose(null, [])], ['he', 'fr', 'pt', 'en']);
  await setLang('he'); assert.equal(tr('Slide {n}', { n: 3 }), 'שקף 3'); assert.equal(tr('unknown'), 'unknown'); assert.match(text([['Slide {n}', { n: 1 }], 'Close']), /שקף 1 סגירה/); await setLang('en'); assert.equal(tr('Slide {n}', { n: 3 }), 'Slide 3');
});
const LW = Object.fromEntries(await Promise.all(['es', 'pt', 'fr', 'de'].map(async l => [l, (await import(`../src/lang/${l}.js`)).default])));
test('knows languages that share the Latin alphabet', () => {
  assert.deepEqual(['Una historia de un perro que vive en la luna', 'Uma história sobre um cão que não dorme', "L'histoire du chat dans la maison", 'Die Geschichte der Katze und der Maus', 'The history of the cat', 'A report on recycling in cities', 'La storia di un gatto che vola con il cane'].map(s => latinLang(s)), ['es', 'pt', 'fr', 'de', null, null, 'it']);
  assert.deepEqual([latinLang('Basketball', 'es'), latinLang('Basketball', 'he'), latinLang('The dog and the cat', 'es')], ['es', null, null]);
  for (const l of ['es', 'pt', 'fr', 'de']) for (const t of TOOLS) for (const i of t.ideas) assert.equal(latinLang(LW[l][i], l), l, LW[l][i]); assert.equal(langOf('שלום'), 'he');
});
test('Hebrew numbers, prices and times are read as words', () => {
  assert.deepEqual([0, 7, 14, 21, 100, 365, 1250, 2026, 30000].map(H.say), ['אפס', 'שבע', 'ארבע עשרה', 'עשרים ואחת', 'מאה', 'שלוש מאות שישים וחמש', 'אלף מאתיים וחמישים', 'אלפיים עשרים ושש', 'שלושים אלף']);
  assert.equal(H.tidy('₪25 ב-8:30, 5%'), 'עשרים וחמש שקלים בשמונה שלושים, חמש אחוז'); assert.ok(!/\d/.test(H.tidy('טלפון 050-1234567, 3.5 ו-1,000')));
  assert.equal(H.tidy('שָׁלוֹם'), 'שלום'); assert.deepEqual(H.latin('יש לי iPhone וגם Google Maps.'), ['iPhone', 'Google Maps']);
});
test('Hebrew speech is cut into sentences without losing sounds', () => {
  const s = 'ʃalˈom. ' + 'halˈaχti lesapˈeʁ, '.repeat(40) + 'sˈof.', p = H.pieces(s); assert.ok(p.length > 1 && p.every(x => x.length <= 290)); assert.equal(p.join(' ').replace(/\s/g, ''), s.replace(/\s/g, '')); assert.equal(H.spell('tʃips g'), 'ʧips ɡ.');
});
test('voices: many per language, and effects keep the sound safe', () => {
  assert.deepEqual(['en', 'he', 'es'].map(l => voicesOf(l).length), [38, 15, 10]); for (const l of SPOKEN) assert.equal(new Set(voicesOf(l).map(v => v[0])).size, voicesOf(l).length);
  const x = Float32Array.from({ length: 24000 }, (_, i) => Math.sin(i / 20)); for (const k of ['natural', 'deep', 'high', 'robot', 'hall']) { const y = level(effect(x.slice(), 24000, k)); assert.ok(y.length > 15000 && y.every(v => Math.abs(v) <= 1.0001), k); }
});
test('each language gets a writer that speaks it', () => {
  const f = (l, s) => writerFor(l, s).repo; assert.match(f(null), /LFM/); assert.match(f('es'), /LFM/); assert.match(f('he'), /Dicta/); assert.match(f('he', true), /Dicta/); assert.match(f('ru'), /Qwen3.5-2B/); assert.match(f('it', true), /0.8B/); assert.match(f('en', true), /350M/);
});
