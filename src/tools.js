import { slug, newSeed, cleanTable, toCsv, speechChunks, wavBytes, isRtl, parseOutline, parseCells } from './util.js';
import { hfRun, checkPrompt, Friendly } from './net.js';
import { askText, englishPrompt, makeImage } from './online.js';

const SHAPES = { wide: [1024, 576], square: [1024, 1024], tall: [576, 1024] }, FRAMES = { wide: [1280, 720], square: [1080, 1080], tall: [720, 1280] };
const shape = { id: 'shape', type: 'pick', label: 'Shape', options: [['wide', 'Wide'], ['square', 'Square'], ['tall', 'Phone']] };
const LOOKS = { photo: 'realistic photograph, natural light, sharp detail', illus: 'bold flat illustration, clean shapes, rich colour', paint: 'expressive oil painting, visible brush strokes', toon: '3D animated film still, soft light, charming character', none: '' };
const look = { id: 'look', type: 'pick', label: 'Look', options: [['photo', 'Photo'], ['illus', 'Illustration'], ['paint', 'Painting'], ['toon', '3D cartoon'], ['none', 'As written']] };
const music = { id: 'mood', type: 'select', label: 'Music', options: [['happy', 'Happy'], ['calm', 'Calm'], ['epic', 'Epic'], ['dark', 'Dark'], ['dance', 'Dance'], ['lofi', 'Lo-fi'], ['none', 'No music']] };
const styled = (p, l) => LOOKS[l] ? `${p}. ${LOOKS[l]}` : p;
const bmp = b => createImageBitmap(b).catch(() => { throw new Friendly('That file is not a picture this browser can open. Use a JPG, PNG or WebP.'); });
const short = (s, n = 60) => { s = String(s).trim().replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s; };
const file = (label, title, ext, blob) => ({ label, name: `${slug(title)}.${ext}`, blob });
const lang = p => isRtl(p) ? 'Write everything in the same language as the request.' : 'Write in the language of the request.';
const need = (s, what) => { if (!s?.trim()) throw new Friendly(what); checkPrompt(s); return s.trim(); };
async function audioFiles(title, ch, rate) { return [file('WAV audio', title, 'wav', new Blob([wavBytes(ch, rate)], { type: 'audio/wav' }))]; }
async function modelResult(title, obj, mm, note) { const m = await import('./gen/model.js'), x = await m.exportAll(obj, mm); return { title, note, thumb: x.thumb, view: { kind: 'model', file: 1 }, files: [file('STL for 3D printing', title, 'stl', x.stl), file('GLB with colour', title, 'glb', x.glb), file('OBJ', title, 'obj', x.obj)] }; }

const ONLINE = 'AI writes it. Needs one free sign-in, then uses your free monthly allowance.';
const isAi = v => v.engine === 'ai', isOwn = v => v.engine === 'own';
const ownText = { set: { engine: 'own' }, wait: true, label: 'Use my own text instead' };

export const TOOLS = [
  { id: 'image', name: 'Picture', title: 'Make a picture', button: 'Make picture', online: isAi, icon: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['try', 'AI, no account'], ['ai', 'AI, free account'], ['art', 'Instant art']], hint: { try: 'A few per day are free.', ai: 'Many more pictures. Needs one free sign-in, then uses your free monthly allowance.', art: 'Unlimited and instant. Abstract wallpapers, made on your device.' } },
      { id: 'prompt', type: 'area', label: 'What should it show?', ph: 'A lighthouse made of glass at sunrise', if: v => v.engine !== 'art' }, { ...look, if: v => v.engine !== 'art' },
      { id: 'art', type: 'pick', label: 'Style', options: [['flow', 'Flow lines'], ['hills', 'Hills'], ['tiles', 'Tiles']], if: v => v.engine === 'art' }, shape],
    ideas: ['A fox reading a map under a lantern in a snowy forest', 'A tiny city inside a teacup', 'An astronaut watering plants on Mars'],
    async run(v, ctx) {
      const { toBlob, thumb, artwork } = await import('./gen/draw.js'), seed = newSeed(), [w, h] = SHAPES[v.shape];
      if (v.engine === 'art') { ctx.say('Drawing'); const c = artwork(w * 2, h * 2, seed, v.art), title = { flow: 'Flow lines', hills: 'Hills', tiles: 'Tiles' }[v.art] + ' ' + String(seed).slice(0, 4); return { title, thumb: await thumb(c), view: { kind: 'image' }, files: [file('PNG', title, 'png', await toBlob(c))] }; }
      const p = need(v.prompt, 'Describe the picture first.'), en = styled(await englishPrompt(p, ctx), v.look); ctx.say('Painting your picture');
      const raw = v.engine === 'try' ? await hfRun('mrfakename/Z-Image-Turbo', 'generate_image', [en, h, w, 9, seed, false], ctx, { set: { engine: 'ai' }, label: 'Use the free account AI instead' }) : await makeImage(en, { w, h }, ctx, { set: { engine: 'try' }, label: 'Try the AI without an account' });
      const img = await bmp(raw), { canvas } = await import('./gen/draw.js'), [c, x] = canvas(img.width, img.height); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0);
      return { title: short(p), thumb: await thumb(img), view: { kind: 'image' }, files: [file('PNG', p, 'png', await toBlob(c)), file('JPG', p, 'jpg', await toBlob(c, 'image/jpeg', .93))] };
    } },
  { id: 'video', name: 'Video', title: 'Make a video', button: 'Make video', online: v => v.engine === 'story', icon: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made from', options: [['photos', 'My photos'], ['story', 'AI story'], ['clip', 'AI moving clip']], hint: { story: 'AI writes and paints the scenes, then your device adds motion, captions and music. Needs one free sign-in, then uses your free monthly allowance.', photos: 'Unlimited and quick, no account. Your photos stay on your device.', clip: 'Real AI motion, 2 to 5 seconds. The free daily allowance is small and can run out.' } },
      { id: 'prompt', type: 'area', label: 'What is it about?', ph: 'A paper boat that crosses the ocean', if: v => v.engine !== 'photos' },
      { id: 'photos', type: 'files', label: 'Photos', if: v => v.engine === 'photos' },
      { id: 'headline', type: 'text', label: 'Title on screen', ph: 'Optional', if: v => v.engine === 'photos' },
      { ...look, if: v => v.engine === 'story' },
      { id: 'scenes', type: 'pick', label: 'Scenes', options: [['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']], def: '3', if: v => v.engine === 'story' },
      { id: 'clipSecs', type: 'pick', label: 'Seconds', options: [['2', '2'], ['3', '3'], ['5', '5']], if: v => v.engine === 'clip' },
      { ...music, if: v => v.engine !== 'clip' }, shape],
    ideas: ['A day in the life of a brave snail', 'How a seed becomes a giant tree', 'A calm trip through the planets'],
    async run(v, ctx) {
      const { thumb } = await import('./gen/draw.js'), [w, h] = FRAMES[v.shape], seed = newSeed();
      if (v.engine === 'clip') {
        const p = need(v.prompt, 'Describe the clip first.'), en = await englishPrompt(p, ctx), [cw, ch] = { wide: [704, 416], square: [512, 512], tall: [416, 704] }[v.shape]; ctx.say('Filming your clip. This can take a few minutes');
        const b = await hfRun('Lightricks/ltx-video-distilled', 'text_to_video', [en, 'worst quality, inconsistent motion, blurry, jittery, distorted', '', '', ch, cw, 'text-to-video', Number(v.clipSecs), 9, seed, false, 1, true], ctx, { set: { engine: 'story' }, label: 'Make an AI story video instead' });
        const el = document.createElement('video'); el.muted = true; el.playsInline = true; el.src = URL.createObjectURL(b); const t = await new Promise(ok => { el.onloadeddata = async () => { const { canvas } = await import('./gen/draw.js'), [c, x] = canvas(el.videoWidth, el.videoHeight); x.drawImage(el, 0, 0); ok(await thumb(c)); }; el.onerror = () => ok(null); setTimeout(() => ok(null), 8000); }); URL.revokeObjectURL(el.src);
        return { title: short(p), thumb: t, view: { kind: 'video' }, files: [file('MP4 video', p, 'mp4', new Blob([b], { type: 'video/mp4' }))] };
      }
      const { renderVideo } = await import('./gen/video.js'); let scenes = [], title;
      if (v.engine === 'photos') {
        if (!v.photos?.length) throw new Friendly('Choose at least one photo first.');
        for (const f of v.photos.slice(0, 30)) scenes.push({ image: await bmp(f) }); title = v.headline?.trim();
      } else {
        const p = need(v.prompt, 'Say what the video is about first.'), n = Number(v.scenes); ctx.say('Writing the story'); const alt = { set: { engine: 'photos' }, wait: true, label: 'Make one from my photos instead' };
        const j = await askText(`You write short visual stories. Reply with JSON only: {"title":"max 6 words","scenes":[{"caption":"one short sentence, max 12 words","picture":"vivid English description of the scene, 20 to 35 words"}]}. Exactly ${n} scenes that tell one story from start to finish. Repeat the main character's exact appearance in every picture description. title and caption: ${lang(p)} Never put text in the pictures.`, p, ctx, { alt });
        const list = (Array.isArray(j.scenes) ? j.scenes : []).filter(s => s?.picture).slice(0, n); if (!list.length) throw new Friendly('The story came back empty. Try again.'); title = short(j.title || p, 60);
        let done = 0; const step = () => ctx.say(`Painting the scenes: ${done} of ${list.length} ready`); step();
        scenes = await Promise.all(list.map(async s => { const image = await bmp(await makeImage(styled(String(s.picture), v.look), { w: SHAPES[v.shape][0], h: SHAPES[v.shape][1] }, ctx, alt)); done++; step(); return { caption: String(s.caption || ''), image }; }));
      }
      const r = await renderVideo({ scenes, title, w, h, secs: v.engine === 'photos' ? 3.8 : 5, mood: v.mood, seed }, ctx);
      const t = title || 'Photo video'; return { title: t, thumb: r.thumb, view: { kind: 'video' }, files: [file(`${r.ext.toUpperCase()} video`, t, r.ext, r.blob)] };
    } },
  { id: 'model', name: '3D model', title: 'Make a 3D model', button: 'Make model', icon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['ai', 'AI sculptor'], ['relief', 'Picture to 3D'], ['sign', '3D name'], ['kit', 'Shape kit']], hint: { ai: 'Sculpts any object you describe. A few per day are free. Shapes are simple and a little rough.', relief: 'Unlimited, no account. Turns any picture into a raised plaque you can print.', sign: 'Unlimited and instant. Any word in any language, or a keychain.', kit: 'Unlimited and instant. A new variation every time.' } },
      { id: 'prompt', type: 'area', label: 'What should it be?', ph: 'A small wooden chair', if: v => v.engine === 'ai' },
      { id: 'photos', type: 'files', single: true, label: 'Your picture', if: v => v.engine === 'relief' },
            { id: 'invert', type: 'check', label: 'Raise the dark parts instead of the bright ones', if: v => v.engine === 'relief' },
      { id: 'word', type: 'text', label: 'Name or word', ph: 'Maya', max: 24, if: v => v.engine === 'sign' },
      { id: 'hole', type: 'check', label: 'Add a keychain hole', if: v => v.engine === 'sign' },
      { id: 'kit', type: 'pick', label: 'Shape', options: [['cat', 'Cat'], ['rocket', 'Rocket'], ['robot', 'Robot'], ['car', 'Car'], ['house', 'House'], ['tree', 'Tree'], ['vase', 'Vase'], ['gem', 'Gem']], if: v => v.engine === 'kit' },
      { id: 'color', type: 'color', label: 'Colour', def: '#e8703a', if: v => v.engine === 'sign' || v.engine === 'kit' },
      { id: 'mm', type: 'pick', label: 'Print size, longest side', options: [['50', '5 cm'], ['100', '10 cm'], ['150', '15 cm'], ['200', '20 cm']], def: '100' }],
    ideas: ['A round teapot', 'A cartoon dinosaur', 'A comfy armchair'],
    async run(v, ctx) {
      const m = await import('./gen/model.js'), mm = Number(v.mm);
      if (v.engine === 'sign') { const t = need(v.word, 'Type a name or word first.').slice(0, 24); ctx.say('Shaping the letters'); return modelResult(t, await m.sign(t, v.color, v.hole), mm); }
      if (v.engine === 'kit') { ctx.say('Putting it together'); return modelResult({ cat: 'Cat', rocket: 'Rocket', robot: 'Robot', car: 'Car', house: 'House', tree: 'Tree', vase: 'Vase', gem: 'Gem' }[v.kit], m.kit(v.kit, v.kit === 'tree' && v.color === '#e8703a' ? '#4f9a54' : v.color, newSeed()), mm); }
      if (v.engine === 'relief') {
        if (!v.photos?.length) throw new Friendly('Choose a picture first. You can make one under Picture and download it.');
        const img = await bmp(v.photos[0]), t = v.photos[0].name.replace(/\.\w+$/, '') + ' relief';
        ctx.say('Raising the surface'); return modelResult(short(t, 40), m.relief(img, { invert: v.invert }), mm);
      }
      const p = need(v.prompt, 'Describe the object first.'), en = await englishPrompt(p, ctx); ctx.say('Sculpting. This can take a minute');
      const glb = await hfRun('hysts/Shap-E', 'text-to-3d', [en, newSeed(), 15, 64], ctx, { set: { engine: 'kit' }, wait: true, label: 'Pick a shape from the kit instead' });
      return modelResult(short(p, 48), await m.loadGlb(glb), mm);
    } },
  { id: 'slides', name: 'Slides', title: 'Make a presentation', button: 'Make slides', online: isAi, icon: 'M3 4h18v12H3zM12 16v4M8 20h8M7 12V9M11 12V7M15 12v-2',
    fields: [
      { id: 'engine', type: 'pick', label: 'Words by', options: [['ai', 'AI'], ['own', 'Me']], hint: { ai: ONLINE, own: 'Unlimited, no account. The app lays out the text you paste.' } },
      { id: 'prompt', type: 'area', label: 'What is it about?', ph: 'Why bees matter, for a 6th grade class', if: isAi },
      { id: 'own', type: 'area', rows: 9, max: 20000, label: 'Your text', ph: 'Name of the talk\n\nFirst slide title\n- One point\n- Another point\n\nSecond slide title\n- One point', if: isOwn },
      { id: 'count', type: 'pick', label: 'Slides', options: [['4', '4'], ['6', '6'], ['8', '8'], ['10', '10']], def: '6', if: isAi },
      { id: 'theme', type: 'pick', label: 'Colours', options: [['glaze', 'Glaze'], ['cobalt', 'Cobalt'], ['ember', 'Ember']] },
      { id: 'pics', type: 'pick', label: 'AI pictures', options: [['cover', 'Cover'], ['all', 'Every slide'], ['none', 'None']], if: isAi }],
    ideas: ['The history of basketball', 'How drones stay in the air', 'A plan for a school science fair'],
    async run(v, ctx) {
      const layOut = async (deck, note) => { ctx.say('Laying out the slides'); const r = await (await import('./gen/slides.js')).buildDeck(deck, v.theme); return { title: deck.title, thumb: r.thumb, view: { kind: 'slides', pages: r.previews }, files: [file('PowerPoint', deck.title, 'pptx', r.pptx), file('PDF', deck.title, 'pdf', r.pdf)], note }; };
      if (isOwn(v)) { const deck = parseOutline(need(v.own, 'Paste your text first.')); if (!deck.slides.length) throw new Friendly('Add at least one slide: leave an empty line, then write a slide title with its points below.'); return layOut(deck); }
      const p = need(v.prompt, 'Say what the presentation is about first.'), n = Number(v.count); ctx.say('Writing the slides');
      const j = await askText(`You write clear, specific presentations. Reply with JSON only: {"title":"max 8 words","subtitle":"one short line","picture":"English description of a cover picture","slides":[{"title":"max 7 words, says the point","points":["one full idea, 8 to 18 words"],"note":"2 sentences for the speaker","picture":"English description of a fitting picture"}]}. Exactly ${n - 1} slides, 3 or 4 points each. Use concrete facts you are sure of, no filler, no markdown. ${lang(p)}`, p, ctx, { alt: ownText });
      const deck = { title: short(j.title || p, 80), subtitle: String(j.subtitle || ''), slides: (Array.isArray(j.slides) ? j.slides : []).slice(0, n - 1).map(s => ({ title: String(s?.title || ''), points: (Array.isArray(s?.points) ? s.points : [s?.points || '']).map(x => String(x?.text ?? x).replace(/\*\*/g, '')).filter(Boolean).slice(0, 5), note: String(s?.note || ''), picture: s?.picture })).filter(s => s.title) };
      if (!deck.slides.length) throw new Friendly('The slides came back empty. Try again.');
      const wants = v.pics === 'none' ? [] : [[deck, j.picture || deck.title], ...(v.pics === 'all' ? deck.slides.map(s => [s, s.picture || s.title]) : [])];
      if (wants.length) ctx.say(wants.length > 1 ? 'Painting the pictures' : 'Painting the cover');
      await Promise.all(wants.map(async ([s, d]) => {
        try { s.image = await bmp(await makeImage(`${d}. Editorial photograph, no text`, { w: 768, h: 1024 }, ctx)); }
        catch (e) { if (ctx.signal.aborted) throw e; ctx.note('Some pictures could not be made, so those slides have text only.'); }
      }));
      return layOut(deck, 'AI can get facts wrong. Check them before you present.');
    } },
  { id: 'music', name: 'Music', title: 'Make music', button: 'Make music', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    fields: [
      { id: 'engine', type: 'pick', label: 'Made by', options: [['synth', 'Built-in composer'], ['ai', 'AI band']], hint: { synth: 'Unlimited. Composed on your device, a new tune every time.', ai: 'Real AI music, about 12 seconds. A few per day are free.' } },
      { id: 'prompt', type: 'area', label: 'Describe the music', ph: 'Warm acoustic guitar with soft drums', if: v => v.engine === 'ai' },
      { id: 'mood', type: 'pick', label: 'Mood', options: music.options.slice(0, 6), if: v => v.engine === 'synth' },
      { id: 'secs', type: 'pick', label: 'Length', options: [['15', '15 sec'], ['30', '30 sec'], ['60', '1 min'], ['120', '2 min']], def: '30', if: v => v.engine === 'synth' }],
    ideas: [],
    async run(v, ctx) {
      if (v.engine === 'ai') { const p = need(v.prompt, 'Describe the music first.'), en = await englishPrompt(p, ctx); ctx.say('The band is playing'); const b = await hfRun('facebook/MusicGen', 'predict_batched', [en, null], ctx, { set: { engine: 'synth' }, label: 'Use the unlimited composer instead' }), ext = /mp4/.test(b.type) ? 'mp4' : /mpeg/.test(b.type) ? 'mp3' : 'wav'; return { title: short(p), view: { kind: 'audio' }, files: [file(ext.toUpperCase(), p, ext, b)] }; }
      const { compose, RATE } = await import('./gen/music.js'); ctx.say('Composing'); await new Promise(r => setTimeout(r, 30));
      const seed = newSeed(), title = `${music.options.find(o => o[0] === v.mood)[1]} tune ${String(seed).slice(0, 4)}`;
      const ch = await compose({ mood: v.mood, seconds: Number(v.secs), seed }, async f => { ctx.say(`Composing: ${Math.round(f * 100)}%`); await new Promise(r => setTimeout(r)); ctx.signal.throwIfAborted(); });
      return { title, view: { kind: 'audio' }, files: await audioFiles(title, ch, RATE) };
    } },
  { id: 'voice', name: 'Voice', title: 'Turn text into speech', button: 'Make voice', icon: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
    fields: [
      { id: 'prompt', type: 'area', label: 'Text to read (English)', ph: 'Welcome to my channel. Today we are building a robot.', max: 3000 },
      { id: 'voice', type: 'select', label: 'Voice', options: [['af_heart', 'Heart, American woman'], ['af_bella', 'Bella, American woman'], ['am_michael', 'Michael, American man'], ['am_fenrir', 'Fenrir, American man'], ['bf_emma', 'Emma, British woman'], ['bm_george', 'George, British man']] },
      { id: 'speed', type: 'pick', label: 'Speed', options: [['0.85', 'Slow'], ['1', 'Normal'], ['1.2', 'Fast']], def: '1', hint: { '0.85': '', 1: 'Unlimited, on your device. The first time downloads the voice (about 90 MB), so use Wi-Fi.', 1.2: '' } }],
    ideas: ['Once upon a time, a small robot learned to paint the sky.'],
    async run(v, ctx) {
      const p = need(v.prompt, 'Type the text first.'); if (isRtl(p)) throw new Friendly('The voices speak English only for now. Type the text in English.');
      const chunks = speechChunks(p); ctx.say('Waking up the voice');
      const w = new Worker(new URL('./gen/voice.worker.js', import.meta.url), { type: 'module' }), parts = []; let rate = 24000;
      try {
        await new Promise((ok, no) => {
          ctx.signal.addEventListener('abort', () => no(ctx.signal.reason), { once: true }); w.onerror = () => no(new Friendly('The voice could not start in this browser. Try Chrome or Edge.'));
          w.onmessage = ({ data: d }) => { if (d.load != null) ctx.say(`Downloading the voice: ${Math.round(d.load * 100)}%`); else if (d.part != null) ctx.say(`Speaking part ${d.part + 1} of ${chunks.length}`); else if (d.audio) { parts.push(d.audio); rate = d.rate; } else if (d.done) ok(); else if (d.error) { console.error(d.error); no(new Friendly('The voice could not be made. Check your connection and free memory, then try again.')); } };
          w.postMessage({ chunks, voice: v.voice, speed: Number(v.speed) });
        });
      } finally { w.terminate(); }
      const gap = Math.round(rate * .18), all = new Float32Array(parts.reduce((n, a) => n + a.length + gap, 0)); let o = 0; for (const a of parts) { all.set(a, o); o += a.length + gap; }
      return { title: short(p, 48), view: { kind: 'audio' }, files: await audioFiles(short(p, 40), [all], rate) };
    } },
  { id: 'doc', name: 'Document', title: 'Make a document', button: 'Make document', online: isAi, icon: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
    fields: [
      { id: 'engine', type: 'pick', label: 'Words by', options: [['ai', 'AI'], ['own', 'Me']], hint: { ai: ONLINE, own: 'Unlimited, no account. Turns your text into Word and PDF. Start a line with # for a heading or - for a list.' } },
      { id: 'prompt', type: 'area', label: 'What should it say?', ph: 'A letter asking the city for a new basketball court', if: isAi },
      { id: 'own', type: 'area', rows: 10, max: 60000, label: 'Your text', ph: '# Title\n\nFirst paragraph', if: isOwn },
      { id: 'type', type: 'select', label: 'Type', options: [['document', 'Any document'], ['letter', 'Letter'], ['essay', 'Essay'], ['report', 'Report'], ['story', 'Story'], ['lesson plan', 'Lesson plan'], ['CV', 'CV']], if: isAi },
      { id: 'len', type: 'pick', label: 'Length', options: [['about 200 words', 'Short'], ['about 500 words', 'Medium'], ['about 1000 words', 'Long']], def: 'about 500 words', if: isAi }],
    ideas: ['A short scary story about a lost drone', 'A weekly training plan for a point guard', 'A report on recycling in cities'],
    async run(v, ctx) {
      const own = isOwn(v), p = own ? '' : need(v.prompt, 'Say what to write first.'); ctx.say('Writing');
      let md = own ? need(v.own, 'Paste your text first.') : await askText(`You are a careful writer. Write a ${v.type}, ${v.len}, in Markdown. Start with one # title. Plain, specific language. Use headings, lists or a table only where they help. Do not invent sources, quotes or personal details: leave [brackets] for the user to fill in. ${lang(p)} Reply with the ${v.type} only.`, p, ctx, { json: false, alt: ownText });
      md = md.replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$/, '$1').trim(); ctx.say('Laying out the pages');
      const d = await import('./gen/doc.js'), title = short(d.blocks(md).find(b => b.k === 'h')?.text || p || md, 70), [pdf, word] = await Promise.all([d.docPdf(md), d.docWord(title, md)]);
      return { title, thumb: pdf.thumb, view: { kind: 'doc', html: d.docHtml(title, md) }, note: own ? '' : 'AI can get facts wrong. Check anything important.', files: [file('Word', title, 'docx', word), file('PDF', title, 'pdf', pdf.blob), file('Text', title, 'md', new Blob([md], { type: 'text/markdown' }))] };
    } },
  { id: 'sheet', name: 'Table', title: 'Make a spreadsheet', button: 'Make table', online: isAi, icon: 'M4 4h16v16H4zM4 9.5h16M4 15h16M10 4v16',
    fields: [
      { id: 'engine', type: 'pick', label: 'Filled in by', options: [['ai', 'AI'], ['own', 'Me']], hint: { ai: ONLINE.replace('writes', 'fills'), own: 'Unlimited, no account. Paste rows with commas or tabs, column names first. The app adds totals.' } },
      { id: 'prompt', type: 'area', label: 'What should it list?', ph: 'A monthly budget for a family of four', if: isAi },
      { id: 'own', type: 'area', rows: 8, max: 200000, label: 'Your rows', ph: 'Item, Price\nBall, 25\nShoes, 80', if: isOwn },
      { id: 'rows', type: 'pick', label: 'Rows', options: [['8', '8'], ['15', '15'], ['30', '30']], def: '15', if: isAi }],
    ideas: ['A packing list for a week of camping, with weights', 'A 4 week workout schedule', '15 English verbs with past forms'],
    async run(v, ctx) {
      const own = isOwn(v), p = own ? '' : need(v.prompt, 'Say what to list first.'); ctx.say('Filling in the table'); let raw;
      if (own) { const [columns, ...rows] = parseCells(need(v.own, 'Paste your rows first.')); raw = { title: `${short(columns[0], 30)} table`, columns, rows, sum: columns }; }
      const t = cleanTable(raw || await askText(`You build useful spreadsheets. Reply with JSON only: {"title":"short","columns":["..."],"rows":[["..."]],"sum":["names of number columns where a total makes sense"]}. 3 to 7 columns, about ${v.rows} rows. Numbers as plain JSON numbers, with the unit in the column name. ${lang(p)}`, p, ctx, { alt: ownText }));
      const { xlsx } = await import('./gen/sheet.js');
      return { title: t.title, view: { kind: 'table', table: t }, note: own ? '' : 'AI can get facts and numbers wrong. Check them before you rely on them.', files: [file('Excel', t.title, 'xlsx', await xlsx(t)), file('CSV', t.title, 'csv', new Blob([toCsv(t)], { type: 'text/csv' }))] };
    } },
  { id: 'web', name: 'Web page', title: 'Make a web page', button: 'Build page', online: () => true, icon: 'M3 5h18v14H3zM3 9h18M6 7h.01M8.5 7h.01M9 13l-2 2 2 2M15 13l2 2-2 2',
    fields: [{ id: 'prompt', type: 'area', label: 'What page do you need?', ph: 'A page for my dog walking service, with prices' }, { id: 'how', type: 'note', text: ONLINE.replace('writes', 'builds') }],
    ideas: ['A birthday invitation with a countdown', 'A tic-tac-toe game for two players', 'A tip calculator'],
    async run(v, ctx) {
      const p = need(v.prompt, 'Describe the page first.'); ctx.say('Building the page');
      let h = await askText(`You are an expert web designer. Reply with one complete HTML file only, no explanation. All CSS and JavaScript inline, no outside files, images or fonts. Works on phones and computers, readable contrast, a distinct colour palette that fits the topic, large tap targets. Everything must really work. Do not use localStorage. Do not collect passwords or payments. Under 300 lines. ${lang(p)}`, p, ctx, { json: false });
      const m = /<!doctype html[\s\S]*<\/html>/i.exec(h) || /<html[\s\S]*<\/html>/i.exec(h); if (!m) throw new Friendly('The page came back unfinished. Try again, or ask for something simpler.'); h = m[0];
      const title = short(/<title>([^<]*)/i.exec(h)?.[1] || p, 60);
      return { title, view: { kind: 'web', html: h }, files: [file('HTML page', title, 'html', new Blob([h], { type: 'text/html' }))] };
    } },
  { id: 'logo', name: 'Logo', title: 'Make a logo', button: 'Make logo', icon: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
    fields: [{ id: 'name', type: 'text', label: 'Name', ph: 'North Pier', max: 28 }, { id: 'tag', type: 'text', label: 'Line below', ph: 'Optional', max: 44 }, { id: 'mark', type: 'pick', label: 'Symbol', options: [['petals', 'Petals'], ['blocks', 'Blocks'], ['rings', 'Rings'], ['letter', 'Letter']], hint: { petals: 'Unlimited and instant. Press again for a new one.', blocks: 'Unlimited and instant. Press again for a new one.', rings: 'Unlimited and instant. Press again for a new one.', letter: 'Unlimited and instant. Press again for a new one.' } }],
    ideas: [],
    async run(v, ctx) {
      const n = need(v.name, 'Type a name first.'); ctx.say('Drawing'); const { logoSvg } = await import('./gen/logo.js'), { canvas, toBlob, thumb, dataUrl, textBox, fontsReady, FONT } = await import('./gen/draw.js'); await fontsReady();
      const svg = logoSvg(n, v.tag?.trim(), v.mark, newSeed()), b = new Blob([svg], { type: 'image/svg+xml' }), img = new Image(); img.src = await dataUrl(b); await img.decode();
      const [c, x] = canvas(2400, 840); x.drawImage(img, 0, 0, 2400, 840); const [tc, tx] = canvas(640, 480); tx.fillStyle = '#fff'; tx.fillRect(0, 0, 640, 480); tx.drawImage(c, 20, 135, 600, 210);
      return { title: `${n} logo`, thumb: await thumb(tc), view: { kind: 'image' }, files: [file('PNG', n + ' logo', 'png', await toBlob(c)), file('SVG', n + ' logo', 'svg', b)] };
    } },
];
