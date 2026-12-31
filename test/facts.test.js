import test from 'node:test'; import assert from 'node:assert/strict'; import { facts, fit, pick, topic, personal } from '../src/facts.js';
const live = () => new AbortController().signal;
test('only the topic words are looked up', () => {
  assert.deepEqual(topic('תעשה לי מצגת על דולפינים לכיתה ה'), ['דולפינים']); assert.deepEqual(topic('make 5 slides about how volcanoes work for grade 6'), ['volcanoes']); assert.deepEqual(topic('Why bees matter, for a 6th grade class'), ['bees']); assert.deepEqual(topic('Apollo 11'), ['apollo', '11']);
  for (const p of ['מכתב קצר למורה שלי', 'A letter to my teacher', 'Письмо другу', 'Una carta a mi profesora', 'סיפור על רחפן']) assert.ok(personal(p), p); for (const p of ['The history of basketball', 'A report on recycling', 'מערכת השמש']) assert.ok(!personal(p), p);
});
test('titles must be about the topic', () => {
  const f = (t, p) => fit(t, topic(p)); for (const [t, p] of [['כדורסל', 'ההיסטוריה של הכדורסל'], ['דולפין', 'מצגת על דולפינים'], ['Recycling', 'A report on recycling in cities'], ['Volcano', 'how volcanoes work'], ['Apollo 11', 'Apollo 11'], ['Баскетбол', 'История баскетбола'], ['Bee', 'Why bees matter']]) assert.ok(f(t, p) > .4, t);
  for (const [t, p] of [['דולפינריום', 'מצגת על דולפינים'], ['Drone (bee)', 'How drones stay in the air'], ['D-21 Drone', 'How drones stay in the air'], ['Apollo 13', 'Apollo 11'], ['Football', 'The history of basketball']]) assert.equal(f(t, p), 0, t);
});
test('picks real sentences within the limit and skips references', () => {
  const a = 'Basketball is a team sport played on a court. '.repeat(1) + 'It has two teams of five players each on it.\n\n\n== History ==\nJames Naismith invented it in December 1891 in Springfield. The first game had nine players on each side.\n\n\n== References ==\nThis is a reference from 1999 that must not be used.', x = pick(a, ['history'], 200);
  assert.match(x, /1891/); assert.ok(x.length <= 200); assert.doesNotMatch(x, /1999/);
});
test('finds an article, waits when asked to, and never stops the work', async () => {
  let n = 0; const asked = [], ok = o => new Response(JSON.stringify({ query: o })), get = async u => { asked.push(new URL(u)); if (n++ === 0) return new Response('', { status: 429, headers: { 'retry-after': '0.01' } }); return u.includes('list=search') ? ok({ search: [{ title: 'Football', pageid: 1, wordcount: 900 }, { title: 'Basketball', pageid: 2, wordcount: 900 }] }) : ok({ pages: [{ pageid: 2, title: 'Basketball', extract: 'Basketball was invented by James Naismith in Springfield in 1891. '.repeat(5) }] }); };
  const f = await facts('The history of basketball', null, live(), { get }); assert.deepEqual([f.title, f.url], ['Basketball', 'https://en.wikipedia.org/?curid=2']); assert.match(f.text, /1891/); assert.equal(asked[0].searchParams.get('srsearch'), 'history basketball');
  assert.equal(await facts('A letter to my teacher', null, live(), { get: () => assert.fail('was sent') }), null); const warn = console.warn; console.warn = () => {}; assert.equal(await facts('Volcanoes', null, live(), { get: async () => { throw new Error('offline'); } }), null); console.warn = warn;
  const stop = new AbortController(); stop.abort(); await assert.rejects(facts('Volcanoes', null, stop.signal, { get: async () => { throw new Error('x'); } }));
});
