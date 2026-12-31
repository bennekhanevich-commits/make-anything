import test from 'node:test';
import assert from 'node:assert/strict';
import * as U from '../src/util.js';
import { compose, moods, RATE } from '../src/gen/music.js';
import { noise, schedule, solve } from '../src/gen/diffuse.js';
import { logoSvg } from '../src/gen/logo.js';

test('own text becomes slides', () => {
  const a = U.parseOutline('My talk\nby Maya\n\nWhy\n- One\n2. Two\n\nHow\nplain line');
  assert.deepEqual([a.title, a.subtitle, a.slides.map(s => [s.title, s.points])], ['My talk', 'by Maya', [['Why', ['One', 'Two']], ['How', ['plain line']]]]);
  const b = U.parseOutline('# T\n## S\n' + '- x\n'.repeat(12)); assert.deepEqual(b.slides.map(s => s.points.length), [5, 5, 2]);
  assert.equal(U.parseOutline('Only a title').slides.length, 0);
});
test('pasted cells: tabs, commas, quotes', () => {
  assert.deepEqual(U.parseCells('a\tb\n1,5\t2\n'), [['a', 'b'], ['1,5', '2']]);
  assert.deepEqual(U.parseCells('a,b\r\n"x, ""y""",2\n\n'), [['a', 'b'], ['x, "y"', '2']]);
});
test('finds JSON inside chatter, with braces in strings', () => {
  assert.deepEqual(U.parseJson('Sure {not json} ```json\n{"a":"}{","b":[1,{"c":2}]}\n``` ok'), { a: '}{', b: [1, { c: 2 }] });
  assert.throws(() => U.parseJson('{"a": 1'), /unreadable/);
});
test('knows which languages need translating', () => {
  assert.deepEqual(['שלום לכולם', 'привет мир', 'привіт їжак', 'مرحبا', 'こんにちは世界', '你好世界', '안녕하세요', 'café 🙂 “ok”', 'Hello', ''].map(U.langOf), ['he', 'ru', 'uk', 'ar', 'ja', 'zh', 'ko', null, null, null]);
});
test('picture maths: noise is steady and the solver lands on the target', () => {
  const n = noise(20000, 5), mean = n.reduce((a, b) => a + b) / n.length, v = n.reduce((a, b) => a + b * b, 0) / n.length; assert.ok(Math.abs(mean) < .03 && Math.abs(v - 1) < .05); assert.deepEqual(noise(5, 9), noise(5, 9));
  const { sigmas, times } = schedule(9); assert.equal(sigmas.length, 10); assert.equal(sigmas[9], 0); assert.ok(sigmas.every((s, i) => !i || s < sigmas[i - 1])); assert.ok(Math.abs(sigmas[0] - 14.6) < .1 && times[0] > 998 && times[8] < 1);
  const goal = Float32Array.of(.3, -.7); let x = noise(2, 1).map(a => a * sigmas[0]), prev = null; for (let i = 0; i < 9; i++) { x = solve(x, goal, prev, sigmas[i - 1], sigmas[i], sigmas[i + 1]); prev = goal; } assert.deepEqual(x, goal);
});
test('file names, languages and the content rule', () => {
  assert.equal(U.slug('A fox: in / snow!'), 'A-fox-in-snow'); assert.equal(U.slug('שלום עולם'), 'שלום-עולם'); assert.equal(U.slug('***'), 'creation');
  assert.ok(U.isRtl('שלום'));
  assert.ok(U.isBlocked('a nude person')); assert.ok(!U.isBlocked('a denuded hill in Sussex'));
});
test('tables: numbers, totals, CSV safety', () => {
  const t = U.cleanTable({ title: 'T', columns: ['Item', 'Cost', 'Code'], rows: [['a', '2.5', '007'], { Item: '=1+1', Cost: 3, Code: 'x' }], sum: ['Cost', 'Code', 'Nope'] });
  assert.deepEqual(t.rows, [['a', 2.5, '007'], ['=1+1', 3, 'x']]); assert.deepEqual(t.sum, ['Cost']);
  assert.match(U.sheetXml(t), /<f>SUM\(B2:B3\)<\/f><v>5.5<\/v>/); assert.match(U.toCsv(t), /'=1\+1/);
  assert.equal(U.colName(27), 'AB'); assert.throws(() => U.cleanTable({}), /empty/);
});
test('speech is cut without losing words', () => {
  const s = 'One. Two! ' + 'word '.repeat(150) + 'end. Last?', c = U.speechChunks(s);
  assert.equal(c.join(' ').replace(/\s+/g, ' '), s.replace(/\s+/g, ' ')); assert.ok(c.every(x => x.length <= 260));
});
test('WAV header matches its data', () => {
  const d = new DataView(U.wavBytes([new Float32Array(100), new Float32Array(100)], 44100));
  assert.equal(d.byteLength, 444); assert.equal(d.getUint32(40, true), 400); assert.equal(d.getUint32(28, true), 176400);
});
test('relief is a closed solid that faces outward', () => {
  const h = Float32Array.from({ length: 30 }, (_, i) => (i % 7) / 7), { pos, idx } = U.reliefMesh(h, 6, 5, 100, 2, 5), e = new Map(); let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]]; for (let k = 0; k < 3; k++) { const key = t[k] + '_' + t[(k + 1) % 3]; assert.ok(!e.has(key)); e.set(key, 1); }
    const [a, b, c] = t.map(v => pos.slice(v * 3, v * 3 + 3)); vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  for (const k of e.keys()) assert.ok(e.has(k.split('_').reverse().join('_')), 'open edge ' + k);
  assert.ok(vol > 0);
});
for (const mood of moods) test('music: ' + mood, async () => {
  const [l, r] = await compose({ mood, seconds: 12, seed: 5 }); let peak = 0, sum = 0;
  for (const v of l) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); sum += v * v; }
  assert.equal(l.length, 12 * RATE); assert.equal(r.length, l.length); assert.ok(peak <= .9 && peak > .3); assert.ok(Math.sqrt(sum / l.length) > .02);
});
test('logo names cannot inject markup', () => { for (const s of ['petals', 'blocks', 'rings', 'letter']) assert.ok(!logoSvg('<script>', '"&', s, 3).includes('<script>')); });
test('a large download survives silence and dropped connections', async () => {
  const { steadyFetch } = await import('../src/gen/files.js'), data = Uint8Array.from({ length: 1.5e6 }, (_, i) => i * 7 % 251), asked = [];
  const get = async (u, o) => { const from = Number(/bytes=(\d+)/.exec(o.headers.get('Range') || '')?.[1] || 0), n = asked.push(from); let sent = from;
    if (n === 3) return new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('aborted')))); // never answers
    return new Response(new ReadableStream({ pull(c) { if (sent >= data.length) return c.close(); if (sent - from >= 5e5 && n < 5) return n === 2 ? c.error(new Error('dropped')) : new Promise(() => {}); c.enqueue(data.slice(sent, sent += 1e5)); } }), { status: from ? 206 : 200, headers: { 'content-length': String(data.length - from) } }); };
  const r = await steadyFetch('x', {}, { quiet: 60, get }); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), data); assert.ok(asked.length > 2 && asked[1] > 0, asked.join());
  await assert.rejects(steadyFetch('x', {}, { quiet: 5, tries: 2, get: () => new Promise(() => {}) }), /quiet/);
});
