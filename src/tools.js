import { slug, newSeed, cleanTable, toCsv, speechChunks, wavBytes, parseOutline, parseCells, langOf, latinLang } from './util.js';
import { tr, current, langName, phrases, isRtlLang } from './i18n.js';
import { SPOKEN, voicesOf, engineOf, sizeOf, PITCH, effect, level } from './gen/voices.js';
import { checkPrompt, Friendly } from './rules.js';
import { facts, personal, invented } from './facts.js';
import { write, writer, wrote, inEnglish, paint, depthOf, band, speak } from './device.js';

const SHAPES = { wide: [1024, 576], square: [1024, 1024], tall: [576, 1024] }, FRAMES = { wide: [1280, 720], square: [1080, 1080], tall: [720, 1280] };
const shape = { id: 'shape', type: 'pick', label: 'Shape', options: [['wide', 'Wide'], ['square', 'Square'], ['tall', 'Phone']] };
const LOOKS = { photo: 'realistic photograph, natural light, sharp detail', illus: 'bold flat illustration, clean shapes, rich colour', paint: 'expressive oil painting, visible brush strokes', toon: '3D animated film still, soft light, charming character', none: '' };
const look = { id: 'look', type: 'pick', label: 'Look', options: [['photo', 'Photo'], ['illus', 'Illustration'], ['paint', 'Painting'], ['toon', '3D cartoon'], ['none', 'As written']] };
const music = { id: 'mood', type: 'select', label: 'Music', options: [['happy', 'Happy'], ['calm', 'Calm'], ['epic', 'Epic'], ['dark', 'Dark'], ['dance', 'Dance'], ['lofi', 'Lo-fi'], ['none', 'No music']] };
const styled = (p, l) => LOOKS[l] ? `${p}. ${LOOKS[l]}` : p;
const bmp = b => createImageBitmap(b).catch(() => { throw new Friendly('That file is not a picture this browser can open. Use a JPG, PNG or WebP.'); });
const short = (s, n = 60) => { s = String(s).trim().replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s; };
const file = (label, title, ext, blob) => ({ label, name: `${slug(title)}.${ext}`, blob });
const need = (s, what) => { if (!s?.trim()) throw new Friendly(what); checkPrompt(s); return s.trim(); };
async function audioFiles(title, ch, rate) { return [file('WAV audio', title, 'wav', new Blob([wavBytes(ch, rate)], { type: 'audio/wav' }))]; }
async function modelResult(title, obj, mm, note) { const m = await import('./gen/model.js'), x = await m.exportAll(obj, mm); return { title, note, thumb: x.thumb, view: { kind: 'model', file: 1 }, files: [file('STL for 3D printing', title, 'stl', x.stl), file('GLB with colour', title, 'glb', x.glb), file('OBJ', title, 'obj', x.obj)] }; }

const ONCE = mb => [['Free and unlimited, on your device. The first time downloads the AI (about {mb} MB), so use Wi-Fi.', { mb }]];
const isAi = v => v.engine === 'ai', isOwn = v => v.engine === 'own';
const str = (n = 200, min = 0) => ({ type: 'string', maxLength: n, ...(min ? { minLength: min } : {}) }), list = (items, min, max = min) => ({ type: 'array', items, minItems: min, maxItems: max }), obj = p => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
const MONEY = /cost|price|amount|budget|total|spend|weight|calor|cost[eo]|preci|preço|valor|importe|peso|prix|coût|montant|poids|preis|kosten|betrag|gewicht|summe|מחיר|עלות|סכום|תקציב|משקל|קלורי|цена|стоимость|сумма|бюджет|вес|расход|калор|سعر|تكلفة|المبلغ|وزن/i;
const AGAIN = 'Unlimited and instant. Press again for a new one.';
const WRITE = () => { const w = writer(); return [...ONCE(w.mb), ...(w.slow ? ['Writing takes a few minutes in this language.'] : [])]; };
/** The writing AI is asked to describe pictures in English. Now and then it forgets, and then they are translated. */
const described = (list, ctx) => inEnglish(list, ctx, list.map(p => langOf(p) || latinLang(p)));
const GAPS = ['[time]', '[place]', '[price]', '[name]', '[date]', '[opening hours]'];
const FACTS = { id: 'facts', type: 'pick', label: 'Facts', options: [['wiki', 'From Wikipedia'], ['none', 'AI only']], hint: { wiki: 'Sends only the topic words to Wikipedia, which makes facts far more reliable. Letters and stories are never sent.', none: 'Nothing leaves your device, but the AI often invents facts.' } };
/** Looks the topic up. Gives the article, the words that hand it to the AI, and the credit line. */
async function lookUp(v, p, lang, ctx, long) {
  if (v.facts !== 'wiki' || ['letter', 'story', 'CV'].includes(v.type) || personal(p)) return { src: null, use: '', note: CHECK };
  ctx.say('Looking up facts on Wikipedia'); const src = await facts(p, lang, ctx.signal, { max: (/^(he|ar|fa|ru|uk|bg|el|hi|ja|ko|zh|th)$/.test(lang) ? 2000 : 3200) * (long ? 1.4 : 1) }); if (!src) return { src, use: '', note: ['No matching Wikipedia article was found.', CHECK] };
  const [from] = await phrases(lang, ['Source']);
  return { src, from, use: `\n\nNOTES from the Wikipedia article "${src.title}":\n${src.text}\n\nEND OF NOTES. Take every fact, name, date and number from the notes, keep each date with the event it belongs to, and add no facts of your own.`, note: [['The facts come from the Wikipedia article “{title}”. The AI can still mix things up, so check what matters.', { title: src.title }]] };
}
/** Adds a warning that names every number the article does not have. */
const checked = (note, src, p, made) => { const odd = src ? invented(made, src.text, src.title, p) : []; return odd.length ? [...[note].flat(1), ['These numbers are not in the article, so check them: {list}.', { list: odd.slice(0, 12).join(', ') }]] : note; };
const BRACKETS = 'Read it through and replace anything in [brackets].';
const CHECK = 'This AI is small enough to run on your device, so it often gets facts, names and dates wrong. Check them before you use this.';

// Worked examples: a small model follows these far better than long instructions.
const SHOP = ['Bike repair shop in Leeds. A tune-up costs 40, a new tyre costs 25', { title: 'Leeds Bike Repair', intro: 'Quick, honest bike repairs in the heart of Leeds, from a flat tyre to a full tune-up.', button: 'Book a repair', points: [{ name: 'Fast repairs', text: 'Most small jobs are ready the same day, so you are never without your bike for long.' }, { name: 'Clear prices', text: 'You know what you pay before we start.' }, { name: 'People who ride', text: 'We cycle every day and care for your bike like our own.' }], list: [{ name: 'Tune-up', detail: 'Brakes, gears and chain', value: '40' }, { name: 'New tyre', detail: 'Fitted while you wait', value: '25' }], questions: [{ q: 'Do I need to book?', a: 'It helps, but you can also walk in during opening hours.' }, { q: 'When are you open?', a: 'We are open [opening hours].' }] }];
const PARTY = ['School reunion with music and a barbecue', { title: 'Our School Reunion', intro: 'Come back for one evening of old friends, good music and a proper barbecue.', button: 'Tell us you are coming', points: [{ name: 'Old friends', text: 'Catch up with people you have not seen in years.' }, { name: 'Live music', text: 'Dance to the songs we all grew up with.' }, { name: 'Barbecue', text: 'Hot food from the grill, with a choice for everyone.' }], list: [{ name: 'Welcome', detail: 'Drinks and name tags', value: '[time]' }, { name: 'Barbecue', detail: 'Food and music in the yard', value: '[time]' }], questions: [{ q: 'Where is it?', a: 'We meet at [place].' }, { q: 'Can I bring someone?', a: 'Yes, partners are welcome. Please tell us how many are coming.' }] }];

// A table example in the language of the answer: the AI copies from an example in another language.
const BIRDS = { he: ['ציפורים שאני רואה בגינה', { title: 'ציפורי הגינה', columns: ['ציפור', 'אורך (ס"מ)', 'העונה הטובה', 'מה היא אוכלת'] }], ru: ['Птицы, которых я вижу в саду', { title: 'Птицы нашего сада', columns: ['Птица', 'Длина (см)', 'Лучший сезон', 'Чем питается'] }], es: ['Aves que veo en mi jardín', { title: 'Aves del jardín', columns: ['Ave', 'Longitud (cm)', 'Mejor época', 'Qué come'] }], pt: ['Pássaros que vejo no meu jardim', { title: 'Pássaros do jardim', columns: ['Pássaro', 'Comprimento (cm)', 'Melhor época', 'O que come'] }], fr: ['Les oiseaux que je vois dans mon jardin', { title: 'Oiseaux du jardin', columns: ['Oiseau', 'Longueur (cm)', 'Meilleure saison', 'Ce qu’il mange'] }], de: ['Vögel, die ich in meinem Garten sehe', { title: 'Gartenvögel', columns: ['Vogel', 'Länge (cm)', 'Beste Jahreszeit', 'Nahrung'] }], ar: ['الطيور التي أراها في حديقتي', { title: 'طيور الحديقة', columns: ['الطائر', 'الطول (سم)', 'أفضل موسم', 'ماذا يأكل'] }], en: ['Birds I can see in my garden', { title: 'Garden Birds', columns: ['Bird', 'Length (cm)', 'Best season', 'What it eats'] }] };
const DECK = ['3 slides about why we sleep', { title: 'Why We Sleep', subtitle: 'What your body does while you rest', picture: 'a child asleep in a cosy bed at night, moonlight', slides: [{ title: 'Your brain files the day away', points: ['While you sleep, your brain sorts new memories and keeps the useful ones.', 'Students who sleep well after studying usually remember more the next day.', 'Dreams happen mostly in a stage called REM sleep, when the brain is very active.'], note: 'Ask the class who remembers a dream from last night.', picture: 'an open notebook and a lamp on a desk at night' }, { title: 'Your body repairs itself', points: ['Growth hormone is released during deep sleep, which helps children grow.', 'Muscles that worked hard during the day recover and get stronger overnight.', 'People who sleep too little catch colds more easily, because the immune system needs rest.'], note: 'Link this to sports training and recovery.', picture: 'a young runner tying shoes at sunrise' }] }];

export const TOOLS = [
  { id: 'image', name: 'Picture', title: 'Make a picture', button: 'Make picture', icon: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['ai', 'AI picture'], ['art', 'Instant art']], hint: { ai: [...ONCE(600), 'A picture takes a minute or two on most computers and longer on phones.'], art: 'Unlimited and instant. Abstract wallpapers, made on your device.' } },
      { id: 'prompt', type: 'area', label: 'What should it show?', ph: 'A lighthouse made of glass at sunrise', if: isAi }, { ...look, if: isAi },
      { id: 'art', type: 'pick', label: 'Style', options: [['flow', 'Flow lines'], ['hills', 'Hills'], ['tiles', 'Tiles']], if: v => v.engine === 'art' }, shape],
    ideas: ['A fox reading a map under a lantern in a snowy forest', 'A tiny city inside a teacup', 'An astronaut watering plants on Mars'],
    async run(v, ctx) {
      const { toBlob, thumb, artwork } = await import('./gen/draw.js'), seed = newSeed(), [w, h] = SHAPES[v.shape];
      if (v.engine === 'art') { ctx.say('Drawing'); const c = artwork(w * 2, h * 2, seed, v.art), title = tr({ flow: 'Flow lines', hills: 'Hills', tiles: 'Tiles' }[v.art]) + ' ' + String(seed).slice(0, 4); return { title, thumb: await thumb(c), view: { kind: 'image' }, files: [file('PNG', title, 'png', await toBlob(c))] }; }
      const p = need(v.prompt, 'Describe the picture first.'), [en] = await inEnglish([p], ctx), [c] = await paint([styled(en, v.look)], v.shape, ctx, seed);
      return { title: short(p), thumb: await thumb(c), view: { kind: 'image' }, files: [file('PNG', p, 'png', await toBlob(c)), file('JPG', p, 'jpg', await toBlob(c, 'image/jpeg', .93))] };
    } },
  { id: 'video', name: 'Video', title: 'Make a video', button: 'Make video', icon: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made from', options: [['photos', 'My photos'], ['story', 'AI story']], hint: { photos: 'Unlimited and quick. Your photos stay on your device.', story: 'Free and unlimited. AI writes and paints the scenes, then your device adds motion, captions and music. The first time downloads about 1.3 GB. Each scene takes a minute or two.' } },
      { id: 'prompt', type: 'area', label: 'What is it about?', ph: 'A paper boat that crosses the ocean', if: v => v.engine !== 'photos' },
      { id: 'photos', type: 'files', label: 'Photos', if: v => v.engine === 'photos' },
      { id: 'headline', type: 'text', label: 'Title on screen', ph: 'Optional', if: v => v.engine === 'photos' },
      { ...look, if: v => v.engine === 'story' },
      { id: 'scenes', type: 'pick', label: 'Scenes', options: [['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], def: '2', if: v => v.engine === 'story' },
      music, shape],
    ideas: ['A day in the life of a brave snail', 'How a seed becomes a giant tree', 'A calm trip through the planets'],
    async run(v, ctx) {
      const { thumb } = await import('./gen/draw.js'), [w, h] = FRAMES[v.shape], seed = newSeed();
      const { renderVideo } = await import('./gen/video.js'); let scenes = [], title;
      if (v.engine === 'photos') {
        if (!v.photos?.length) throw new Friendly('Choose at least one photo first.');
        for (const f of v.photos.slice(0, 30)) scenes.push({ image: await bmp(f) }); title = v.headline?.trim();
      } else {
        const p = need(v.prompt, 'Say what the video is about first.'), n = Number(v.scenes), lang = wrote(p);
        const j = await write(`You write very short picture stories. Write a story in exactly ${n} scenes, from start to finish. "hero" describes how the main character looks in max 10 words. Each "caption" is one short sentence that tells the story. Each "picture" describes what we see in that scene in max 18 words. "hero" and "picture" are always in English.`, p, ctx, { lang, doing: 'Writing the story', schema: obj({ title: str(50), hero: str(80), scenes: list(obj({ caption: str(90), picture: str(140) }), n) }) });
        const images = await paint((await described(j.scenes.map(s => `${s.picture}, ${j.hero}`), ctx)).map(s => styled(s, v.look)), v.shape, ctx, seed);
        title = short(j.title || p, 60); scenes = images.map((image, i) => ({ image, caption: j.scenes[i].caption }));
      }
      const r = await renderVideo({ scenes, title, w, h, secs: v.engine === 'photos' ? 3.8 : 5, mood: v.mood, seed }, ctx);
      const t = title || tr('Photo video'); return { title: t, thumb: r.thumb, view: { kind: 'video' }, files: [file(r.ext === 'mp4' ? 'MP4 video' : 'WebM video', t, r.ext, r.blob)] };
    } },
  { id: 'model', name: '3D model', title: 'Make a 3D model', button: 'Make model', icon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['ai', 'Describe it'], ['relief', 'Picture to 3D'], ['sign', '3D name'], ['kit', 'Shape kit']], hint: { ai: [...ONCE(630), 'AI paints your idea, measures its depth and raises it into a plaque you can print.'], relief: 'Unlimited. Turns any picture into a raised plaque you can print.', sign: 'Unlimited and instant. Any word in any language, or a keychain.', kit: 'Unlimited and instant. Whole objects you can turn around, new every time.' } },
      { id: 'prompt', type: 'area', label: 'What should it be?', ph: 'A small wooden chair', if: v => v.engine === 'ai' },
      { id: 'photos', type: 'files', single: true, label: 'Your picture', if: v => v.engine === 'relief' },
      { id: 'by', type: 'pick', label: 'Raise by', options: [['depth', 'Real depth'], ['light', 'Bright parts'], ['dark', 'Dark parts']], if: v => v.engine === 'relief', hint: { depth: 'AI works out what is near and far. Best for photos. The first time downloads 30 MB.', light: 'Best for drawings on a dark background.', dark: 'Best for drawings and logos on a white background.' } },
      { id: 'word', type: 'text', label: 'Name or word', ph: 'Maya', max: 24, if: v => v.engine === 'sign' },
      { id: 'hole', type: 'check', label: 'Add a keychain hole', if: v => v.engine === 'sign' },
      { id: 'kit', type: 'pick', label: 'Shape', options: [['cat', 'Cat'], ['rocket', 'Rocket'], ['robot', 'Robot'], ['car', 'Car'], ['house', 'House'], ['tree', 'Tree'], ['vase', 'Vase'], ['gem', 'Gem']], if: v => v.engine === 'kit' },
      { id: 'color', type: 'color', label: 'Colour', def: '#e8703a', if: v => v.engine === 'sign' || v.engine === 'kit' },
      { id: 'mm', type: 'pick', label: 'Print size, longest side', options: [['50', '5 cm'], ['100', '10 cm'], ['150', '15 cm'], ['200', '20 cm']], def: '100' }],
    ideas: ['A round teapot', 'A cartoon dinosaur', 'A comfy armchair'],
    async run(v, ctx) {
      const m = await import('./gen/model.js'), mm = Number(v.mm);
      if (v.engine === 'sign') { const t = need(v.word, 'Type a name or word first.').slice(0, 24); ctx.say('Shaping the letters'); return modelResult(t, await m.sign(t, v.color, v.hole), mm); }
      if (v.engine === 'kit') { ctx.say('Putting it together'); return modelResult(tr({ cat: 'Cat', rocket: 'Rocket', robot: 'Robot', car: 'Car', house: 'House', tree: 'Tree', vase: 'Vase', gem: 'Gem' }[v.kit]), m.kit(v.kit, v.kit === 'tree' && v.color === '#e8703a' ? '#4f9a54' : v.color, newSeed()), mm); }
      if (v.engine === 'relief') {
        if (!v.photos?.length) throw new Friendly('Choose a picture first. You can make one under Picture and download it.');
        const img = await bmp(v.photos[0]), t = tr('{name} relief', { name: v.photos[0].name.replace(/\.\w+$/, '') });
        const depth = v.by === 'depth' ? await depthOf(img, ctx) : null; ctx.say('Raising the surface'); return modelResult(short(t, 40), m.relief(img, { map: depth, depth: depth ? 9 : 5, invert: v.by === 'dark' }), mm);
      }
      const p = need(v.prompt, 'Describe the object first.'), [en] = await inEnglish([p], ctx), [img] = await paint([`${en}, single object in the centre, carved stone sculpture, plain dark background, soft side light`], 'square', ctx, newSeed());
      const map = await depthOf(img, ctx); ctx.say('Raising the surface'); return modelResult(short(p, 48), m.relief(img, { map, depth: 12 }), mm);
    } },
  { id: 'slides', name: 'Slides', title: 'Make a presentation', button: 'Make slides', icon: 'M3 4h18v12H3zM12 16v4M8 20h8M7 12V9M11 12V7M15 12v-2',
    fields: [
      { id: 'engine', type: 'pick', label: 'Words by', options: [['ai', 'AI'], ['own', 'Me']], hint: v => isAi(v) ? WRITE() : 'Unlimited. The app lays out the text you paste.' },
      { id: 'prompt', type: 'area', label: 'What is it about?', ph: 'Why bees matter, for a 6th grade class', if: isAi },
      { id: 'own', type: 'area', rows: 9, max: 20000, label: 'Your text', ph: 'Name of the talk\n\nFirst slide title\n- One point\n- Another point\n\nSecond slide title\n- One point', if: isOwn },
      { id: 'count', type: 'pick', label: 'Slides', options: [['4', '4'], ['6', '6'], ['8', '8'], ['10', '10']], def: '6', if: isAi },
      { ...FACTS, if: isAi },
      { id: 'theme', type: 'pick', label: 'Colours', options: [['glaze', 'Glaze'], ['cobalt', 'Cobalt'], ['ember', 'Ember']] },
      { id: 'pics', type: 'pick', label: 'AI pictures', options: [['none', 'None'], ['cover', 'Cover'], ['all', 'Every slide']], if: isAi, hint: { cover: 'Adds a minute or two.', all: 'Each picture adds a minute or two.' } }],
    ideas: ['The history of basketball', 'How drones stay in the air', 'A plan for a school science fair'],
    async run(v, ctx) {
      const layOut = async (deck, note) => { ctx.say('Laying out the slides'); const r = await (await import('./gen/slides.js')).buildDeck(deck, v.theme); return { title: deck.title, thumb: r.thumb, view: { kind: 'slides', pages: r.previews }, files: [file('PowerPoint', deck.title, 'pptx', r.pptx), file('PDF', deck.title, 'pdf', r.pdf)], note }; };
      if (isOwn(v)) { const deck = parseOutline(need(v.own, 'Paste your text first.')); if (!deck.slides.length) throw new Friendly('Add at least one slide: leave an empty line, then write a slide title with its points below.'); return layOut(deck); }
      const p = need(v.prompt, 'Say what the presentation is about first.'), n = Number(v.count), lang = wrote(p), { src, from, use, note } = await lookUp(v, p, lang, ctx, n > 6);
      const j = await write(`You write clear, specific presentations. Write a title, a one line subtitle and exactly ${n - 1} slides. Each slide has a short title that makes a point, 3 points that are each one full, true sentence of 10 to 20 words with a concrete detail or example, and a "note" of one sentence for the speaker. Do not repeat a point. "picture" describes a photo that fits, in max 12 words, always in English.${use}`, p, ctx, { lang, room: use ? 6144 : 4096, heat: use ? .2 : .3, doing: 'Writing the slides', tokens: 2600, example: use ? null : DECK, schema: obj({ title: str(70), subtitle: str(90), picture: str(100), slides: list(obj({ title: str(60), points: list(str(170, use ? 45 : 25), 3), note: str(180), picture: str(100) }), n - 1) }) });
      const deck = { title: short(j.title || p, 80), subtitle: j.subtitle, slides: j.slides.map(s => ({ title: s.title, note: s.note, points: s.points })) };
      const wants = v.pics === 'none' ? [] : [[deck, j.picture], ...(v.pics === 'all' ? deck.slides.map((s, k) => [s, j.slides[k].picture]) : [])];
      if (wants.length) try { (await paint((await described(wants.map(w => w[1]), ctx)).map(s => styled(s, 'photo')), 'tall', ctx, newSeed())).forEach((c, k) => { wants[k][0].image = c; }); }
      catch (e) { if (ctx.signal.aborted) throw e; ctx.note('The pictures could not be made, so the slides have text only.'); }
      const told = checked(note, src, p, [deck.title, deck.subtitle, ...deck.slides.flatMap(s => [s.title, s.note, ...s.points])].join('\n')); if (src) deck.slides.push({ title: from, note: '', points: [`Wikipedia: ${src.title}`, src.url, 'CC BY-SA 4.0'] });
      return layOut(deck, told);
    } },
  { id: 'music', name: 'Music', title: 'Make music', button: 'Make music', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['synth', 'Built-in composer'], ['ai', 'AI band']], hint: { synth: 'Unlimited. Composed on your device, a new tune every time.', ai: [...ONCE(660), 'For non-commercial use only.'] } },
      { id: 'prompt', type: 'area', label: 'Describe the music', ph: 'Warm acoustic guitar with soft drums', if: v => v.engine === 'ai' },
      { id: 'long', type: 'pick', label: 'Length', options: [['5', '5 sec'], ['10', '10 sec'], ['20', '20 sec']], def: '10', if: isAi, hint: { 5: 'Takes about half a minute on most computers.', 10: 'Takes about a minute on most computers.', 20: 'Takes about two minutes on most computers.' } },
      { id: 'mood', type: 'pick', label: 'Mood', options: music.options.slice(0, 6), if: v => v.engine === 'synth' },
      { id: 'secs', type: 'pick', label: 'Length', options: [['15', '15 sec'], ['30', '30 sec'], ['60', '1 min'], ['120', '2 min']], def: '30', if: v => v.engine === 'synth' }],
    ideas: [],
    async run(v, ctx) {
      if (isAi(v)) { const p = need(v.prompt, 'Describe the music first.'), [en] = await inEnglish([p], ctx), r = await band(en, Number(v.long), ctx); return { title: short(p), view: { kind: 'audio' }, files: await audioFiles(short(p, 40), [r.audio], r.rate) }; }
      const { compose, RATE } = await import('./gen/music.js'); ctx.say('Composing'); await new Promise(r => setTimeout(r, 30));
      const seed = newSeed(), title = tr('Tune {n}: {mood}', { n: String(seed).slice(0, 4), mood: tr(music.options.find(o => o[0] === v.mood)[1]) });
      const ch = await compose({ mood: v.mood, seconds: Number(v.secs), seed }, async f => { ctx.say(tr('Composing: {n}%', { n: Math.round(f * 100) })); await new Promise(r => setTimeout(r)); ctx.signal.throwIfAborted(); });
      return { title, view: { kind: 'audio' }, files: await audioFiles(title, ch, RATE) };
    } },
  { id: 'voice', name: 'Voice', title: 'Turn text into speech', button: 'Make voice', icon: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
    fields: [
      { id: 'prompt', type: 'area', label: 'Text to read', ph: 'Welcome to my channel. Today we are building a robot.', max: 3000 },
      { id: 'lang', type: 'select', label: 'Language', options: () => SPOKEN.map(l => [l, langName(l)]), follow: true, redraw: true },
      { id: 'voice', type: 'select', label: 'Voice', options: v => voicesOf(v.lang), redraw: true },
      { id: 'sound', type: 'pick', label: 'Sound', options: [['natural', 'Natural'], ['deep', 'Deep'], ['high', 'High'], ['robot', 'Robot'], ['hall', 'Big hall']] },
      { id: 'speed', type: 'pick', label: 'Speed', options: [['0.85', 'Slow'], ['1', 'Normal'], ['1.2', 'Fast']], def: '1', hint: v => ONCE(sizeOf(engineOf(v.lang, v.voice))) }],
    ideas: ['Once upon a time, a small robot learned to paint the sky.'],
    async run(v, ctx) {
      const p = need(v.prompt, 'Type the text first.'); let { lang, voice } = v; const found = langOf(p), alike = [['ru', 'uk', 'bg'], ['ja', 'zh']];
      // The text decides when its letters cannot belong to the chosen language.
      const real = found ? found === lang || alike.some(a => a.includes(found) && a.includes(lang)) ? lang : found : ['he', 'ar', 'ru', 'uk', 'bg', 'el', 'hi', 'ja', 'ko'].includes(lang) ? latinLang(p, 'en') || 'en' : lang;
      if (!SPOKEN.includes(real)) throw new Friendly('There is no free voice for this language yet: {lang}.', { lang: langName(real) });
      if (real !== lang) { lang = real; if (!voicesOf(lang).some(o => o[0] === voice)) voice = voicesOf(lang)[0][0]; ctx.note(['The text is in another language, so this voice read it: {lang}.', { lang: langName(lang) }]); }
      ctx.say('Waking up the voice'); const engine = engineOf(lang, voice), { audio, rate } = await speak({ engine, lang, voice, text: p, chunks: speechChunks(p, ['ja', 'ko'].includes(lang) ? 110 : 260), speed: Number(v.speed) / (PITCH[v.sound] || 1) }, ctx);
      return { title: short(p, 48), view: { kind: 'audio' }, files: await audioFiles(short(p, 40), [level(effect(audio, rate, v.sound))], rate) };
    } },
  { id: 'doc', name: 'Document', title: 'Make a document', button: 'Make document', icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
    fields: [
      { id: 'engine', type: 'pick', label: 'Words by', options: [['ai', 'AI'], ['own', 'Me']], hint: v => isAi(v) ? WRITE() : 'Unlimited. Turns your text into Word and PDF. Start a line with # for a heading or - for a list.' },
      { id: 'prompt', type: 'area', label: 'What should it say?', ph: 'A letter asking the city for a new basketball court', if: isAi },
      { id: 'own', type: 'area', rows: 10, max: 60000, label: 'Your text', ph: '# Title\n\nFirst paragraph', if: isOwn },
      { id: 'type', type: 'select', label: 'Type', options: [['document', 'Any document'], ['letter', 'Letter'], ['essay', 'Essay'], ['report', 'Report'], ['story', 'Story'], ['lesson plan', 'Lesson plan'], ['CV', 'CV']], if: isAi },
      { id: 'len', type: 'pick', label: 'Text length', options: [['about 200 words', 'Short'], ['about 500 words', 'Medium'], ['about 1000 words', 'Long']], def: 'about 500 words', if: isAi },
      { ...FACTS, if: v => isAi(v) && !['letter', 'story', 'CV'].includes(v.type) }],
    ideas: ['A short scary story about a lost drone', 'A weekly training plan for a point guard', 'A report on recycling in cities'],
    async run(v, ctx) {
      const own = isOwn(v), p = own ? '' : need(v.prompt, 'Say what to write first.'), lang = wrote(p), { src, from, use, note } = own ? {} : await lookUp(v, p, lang, ctx, v.len === 'about 1000 words'); let md;
      if (own) md = need(v.own, 'Paste your text first.');
      else md = (await write(`You are a careful writer. Write the finished ${v.type} itself, ready to send or read, ${v.len}, in Markdown. If the request is for a letter, begin with a greeting and end with a sign-off. Start with one # title. Plain, specific language. Use ## headings or lists only where they help, and no tables. Do not invent names, sources or personal details: write [name] or [date] where one is missing. Reply with the ${v.type} only.${use && `${use} Do not copy sentences from the notes. Pick the most interesting facts and explain them simply in your own words, in short paragraphs under 2 to 4 ## headings.`}`, p, ctx, { lang, room: use ? 6144 : 4096, heat: .2, tokens: 2400 })).replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/, '$1').trim().replace(/([^\n|])[ \t]*\n(?=[^\s#>|*•\-\d])/g, '$1\n\n'); { const gaps = await phrases(lang, GAPS); GAPS.forEach((g, i) => { md = md.replaceAll(g, gaps[i]); }); }
      const told = checked(note, src, p, md); if (src) md += `\n\n---\n\n${from}: Wikipedia, ${src.title} (${src.url} ), CC BY-SA 4.0`;
      ctx.say('Laying out the pages');
      const d = await import('./gen/doc.js'), title = short(d.blocks(md).find(b => b.k === 'h')?.text || p || md, 70), [pdf, word] = await Promise.all([d.docPdf(md), d.docWord(title, md)]);
      return { title, thumb: pdf.thumb, view: { kind: 'doc', html: d.docHtml(title, md) }, note: own ? '' : told, files: [file('Word', title, 'docx', word), file('PDF', title, 'pdf', pdf.blob), file('Text', title, 'md', new Blob([md], { type: 'text/markdown' }))] };
    } },
  { id: 'sheet', name: 'Table', title: 'Make a spreadsheet', button: 'Make table', icon: 'M4 4h16v16H4zM4 9.5h16M4 15h16M10 4v16',
    fields: [
      { id: 'engine', type: 'pick', label: 'Filled in by', options: [['ai', 'AI'], ['own', 'Me']], hint: v => isAi(v) ? WRITE() : 'Unlimited. Paste rows with commas or tabs, column names first. The app adds totals.' },
      { id: 'prompt', type: 'area', label: 'What should it list?', ph: 'A monthly budget for a family of four', if: isAi },
      { id: 'own', type: 'area', rows: 8, max: 200000, label: 'Your rows', ph: 'Item, Price\nBall, 25\nShoes, 80', if: isOwn },
      { id: 'rows', type: 'pick', label: 'Rows', options: [['8', '8'], ['15', '15'], ['30', '30']], def: '15', if: isAi }],
    ideas: ['A packing list for a week of camping, with weights', 'A 4 week workout schedule', '15 English verbs with past forms'],
    async run(v, ctx) {
      const own = isOwn(v), p = own ? '' : need(v.prompt, 'Say what to list first.'); let raw, lang;
      if (own) { const [columns, ...rows] = parseCells(need(v.own, 'Paste your rows first.')); raw = { title: tr('{name} table', { name: short(columns[0], 30) }), columns, rows, sum: columns }; lang = langOf(v.own) || latinLang(v.own, current()); }
      else {
        lang = wrote(p); const plan = await write('You plan spreadsheets. Give a short title and 3 to 5 column names for the request. Column names are 1 to 3 words, with the unit in brackets where there is one. The first column names the item. Pick columns that hold a different useful value in every row, such as amounts, dates, places or a short note. Never yes/no columns.', p, ctx, { lang, doing: 'Planning the columns', tokens: 200, example: BIRDS[lang || 'en'] || BIRDS.en, schema: obj({ title: str(60), columns: list(str(28), 3, 5) }) });
        const j = await write(`You fill in the spreadsheet "${plan.title}". The columns are: ${plan.columns.join(' | ')}. Write exactly ${v.rows} different rows, with one value for each column in that order. The first value names the item. Use plain, realistic numbers for amounts.`, p, ctx, { lang, doing: 'Filling in the table', tokens: 2800, schema: obj({ rows: list(list({ anyOf: [{ type: 'number' }, str(60)] }, plan.columns.length), Number(v.rows)) }) });
        raw = { title: plan.title, columns: plan.columns, rows: j.rows, sum: plan.columns.filter(x => MONEY.test(x)) };
      }
      const t = cleanTable(raw); [t.total] = await phrases(lang, ['Total']);
      const { xlsx } = await import('./gen/sheet.js');
      return { title: t.title, view: { kind: 'table', table: t }, note: own ? '' : CHECK, files: [file('Excel', t.title, 'xlsx', await xlsx(t)), file('CSV', t.title, 'csv', new Blob([toCsv(t)], { type: 'text/csv' }))] };
    } },
  { id: 'web', name: 'Web page', title: 'Make a web page', button: 'Build page', icon: 'M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01M9 13l-2 2 2 2M15 13l2 2-2 2',
    fields: [
      { id: 'kind', type: 'pick', label: 'Kind', options: [['site', 'Website'], ['event', 'Invitation']], hint: v => [...(v.kind === 'event' ? ['With a live countdown.'] : []), ...WRITE()] },
      { id: 'prompt', type: 'area', label: 'What is the page for?', ph: 'My dog walking service in Haifa. 30 minutes costs 50, one hour costs 80' },
      { id: 'when', type: 'date', label: 'Date and time', if: v => v.kind === 'event' },
      { id: 'contact', type: 'text', label: 'Phone, email or link for the button', ph: 'Optional' },
      { id: 'look', type: 'pick', label: 'Colours', options: [['sea', 'Sea'], ['berry', 'Berry'], ['forest', 'Forest'], ['night', 'Night']] }],
    ideas: ['A birthday party with pizza and basketball', 'A small bakery that sells sourdough bread', 'A robotics club for teenagers'],
    async run(v, ctx) {
      const p = need(v.prompt, 'Say what the page is for first.'), event = v.kind === 'event', lang = wrote(p);
      if (event && !v.when) throw new Friendly('Choose the date and time first.');
      const row = p => obj(Object.fromEntries(Object.entries(p).map(([k, n]) => [k, str(n, 2)]))), schema = obj({ title: str(50, 3), intro: str(180, 3), button: str(24, 3), points: list(row({ name: 40, text: 140 }), 3), list: list(row({ name: 50, detail: 90, value: 20 }), 2, 5), questions: list(row({ q: 80, a: 180 }), 2, 3) });
      const j = await write(`You write the words for ${event ? 'an event invitation' : 'a small website'}. Friendly, short and specific. Use the facts from the request, prices included. When a fact is missing, write a placeholder such as [price] or [time]. Never copy the example.`, p, ctx, { lang, doing: 'Writing the page', tokens: 1500, schema, example: event ? PARTY : SHOP });
      const gaps = await phrases(lang, GAPS); (function fill(o) { for (const k in o) if (typeof o[k] === 'string') GAPS.forEach((g, i) => { o[k] = o[k].replaceAll(g, gaps[i]); }); else fill(o[k]); })(j);
      [j.pointsTitle, j.listTitle, j.questionsTitle] = await phrases(lang, event ? ['Why come', 'The plan', 'Good to know'] : ['Why choose us', 'What we offer', 'Questions']);
      const { buildPage } = await import('./gen/page.js'), title = short(j.title || p, 60), html = buildPage(j, { look: v.look, contact: v.contact?.trim(), when: event ? v.when : '', rtl: isRtlLang(lang), lang: lang || 'en' });
      return { title, note: BRACKETS, view: { kind: 'web', html }, files: [file('HTML page', title, 'html', new Blob([html], { type: 'text/html' }))] };
    } },
  { id: 'logo', name: 'Logo', title: 'Make a logo', button: 'Make logo', icon: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
    fields: [{ id: 'name', type: 'text', label: 'Name', ph: 'North Pier', max: 28 }, { id: 'tag', type: 'text', label: 'Line below', ph: 'Optional', max: 44 }, { id: 'mark', type: 'pick', label: 'Symbol', options: [['petals', 'Petals'], ['blocks', 'Blocks'], ['rings', 'Rings'], ['letter', 'First letter']], hint: { petals: AGAIN, blocks: AGAIN, rings: AGAIN, letter: AGAIN } }],
    ideas: [],
    async run(v, ctx) {
      const n = need(v.name, 'Type a name first.'); ctx.say('Drawing'); const { logoSvg } = await import('./gen/logo.js'), { canvas, toBlob, thumb, dataUrl, textBox, fontsReady, FONT } = await import('./gen/draw.js'); await fontsReady();
      const svg = logoSvg(n, v.tag?.trim(), v.mark, newSeed()), b = new Blob([svg], { type: 'image/svg+xml' }), img = new Image(); img.src = await dataUrl(b); await img.decode();
      const [c, x] = canvas(2400, 840); x.drawImage(img, 0, 0, 2400, 840); const [tc, tx] = canvas(640, 480); tx.fillStyle = '#fff'; tx.fillRect(0, 0, 640, 480); tx.drawImage(c, 20, 135, 600, 210);
      return { title: tr('{name} logo', { name: n }), thumb: await thumb(tc), view: { kind: 'image' }, files: [file('PNG', n + ' logo', 'png', await toBlob(c)), file('SVG', n + ' logo', 'svg', b)] };
    } },
];
