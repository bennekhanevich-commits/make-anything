// All AI runs here, on the person's own device. No account, no key, no server and so no limits.
// Each model downloads once from Hugging Face and is then kept in the browser. Every job frees its memory when it ends.
import { mixedUp, tidy } from './facts.js';
import { parseJson, langOf, latinLang } from './util.js';
import { tr, current } from './i18n.js';
import { Friendly, checkPrompt } from './rules.js';

// Three writers, because no small one is good at every language. Each answers straight in the person's language.
const WRITERS = {
  fast: { repo: 'LiquidAI/LFM2.5-1.2B-Instruct-GGUF', file: 'LFM2.5-1.2B-Instruct-Q4_K_M.gguf', mb: 730 }, fastSmall: { repo: 'LiquidAI/LFM2.5-350M-GGUF', file: 'LFM2.5-350M-Q4_K_M.gguf', mb: 230 },
  hebrew: { repo: 'EMD123/DictaLM-3.0-1.7B-Instruct-Q4_K_M-GGUF', file: 'dictalm-3.0-1.7b-instruct-q4_k_m.gguf', mb: 1110 },
  world: { repo: 'unsloth/Qwen3.5-2B-GGUF', file: 'Qwen3.5-2B-Q4_K_M.gguf', mb: 1280 }, worldSmall: { repo: 'unsloth/Qwen3.5-0.8B-GGUF', file: 'Qwen3.5-0.8B-Q4_K_M.gguf', mb: 530 },
};
const FAST = ['en', 'es', 'fr', 'de', 'pt', 'ar', 'ja', 'ko', 'zh'];
/** Which writer speaks this language. No language means English. */
export const writerFor = (lang, tiny = false) => { const k = lang === 'he' ? 'hebrew' : FAST.includes(lang || 'en') ? 'fast' : 'world'; return { ...(WRITERS[tiny ? k + 'Small' : k] || WRITERS[k]), slow: k !== 'fast' }; };
/** Size and speed of the writer for the language of the menus. */
export const writer = () => writerFor(current(), small());
/** The language something is written in, or null for English. */
export const wrote = p => langOf(p) || latinLang(p, current());
const named = l => l === 'pt' ? 'Brazilian Portuguese' : new Intl.DisplayNames('en', { type: 'language' }).of(l);
const small = () => (navigator.deviceMemory || 8) < 4 || /iPhone|iPad/.test(navigator.userAgent);
const pct = f => tr('Downloading the AI, first time only: {n}%', { n: Math.min(100, Math.round(f * 100)) });
const left = s => s < 50 ? tr('under a minute left') : tr('about {n} min left', { n: Math.round(s / 60) || 1 });
const keep = () => navigator.storage?.persist?.().catch(() => {});
const failed = () => new Friendly('The AI could not run here. Check your connection and free space, close other tabs, then try again. A computer with Chrome or Edge works best.');

/** Runs one job in its own worker. The worker always ends with the job, so its memory comes back. */
function work(worker, message, ctx, what, on, transfer = []) {
  return new Promise((ok, no) => {
    ctx.signal.throwIfAborted(); ctx.signal.addEventListener('abort', () => no(ctx.signal.reason), { once: true });
    worker.onerror = e => { console.error(what, e.message); no(failed()); };
    worker.onmessage = ({ data: d }) => { if (d.error) { console.error(what, d.error); no(failed()); } else if (d.load != null) ctx.say(d.load < .995 ? pct(d.load) : 'Starting the AI'); else if (d.done) ok(d); else on?.(d); };
    keep(); worker.postMessage(message, transfer);
  }).finally(() => worker.terminate());
}
const helper = () => new Worker(new URL('./gen/ai.worker.js', import.meta.url), { type: 'module' });

/** Writes text. Give a JSON schema to get an object of exactly that shape, and an example [request, answer] to show a small model what good looks like. */
export async function write(system, user, ctx, { schema, example, tokens = 1800, doing = 'Writing', lang = null, room = 4096, heat = .3 } = {}) {
  ctx.say('Starting the writing AI'); keep();
  const [{ Wllama, LoggerWithoutDebug }, { default: wasm }] = await Promise.all([import('@wllama/wllama'), import('@wllama/wllama/esm/wasm/wllama.wasm?url')]);
  const w = new Wllama({ default: wasm }, { logger: LoggerWithoutDebug }), stop = new Promise((_, no) => ctx.signal.addEventListener('abort', () => no(ctx.signal.reason), { once: true })); stop.catch(() => {});
  try {
    return await Promise.race([stop, (async () => {
      // The library continues a broken download, but does not notice a silent one. This does, and starts it again from where it was.
      for (let quiet = 0, best = 0; ;) {
        const stop = new AbortController(), end = () => stop.abort(ctx.signal.reason); let seen = Date.now(), loading = true; ctx.signal.addEventListener('abort', end);
        const watch = setInterval(() => { if (loading && Date.now() - seen > 12000) stop.abort(); }, 1000);
        try {
          await w.loadModelFromHF(writerFor(lang, small()), { n_ctx: room, n_gpu_layers: 0, signal: stop.signal, progressCallback: ({ loaded, total }) => { if (loaded > best) { best = loaded; quiet = 0; } seen = Date.now(); loading = loaded < total; ctx.say(loading ? pct(loaded / total) : 'Starting the writing AI'); } });
          break;
        } catch (e) { if (ctx.signal.aborted || !stop.signal.aborted || ++quiet > 5) throw e; } finally { clearInterval(watch); ctx.signal.removeEventListener('abort', end); }
      }
      const notes = room > 4096; for (let go = 1; ; go++) {
      ctx.say(notes ? 'Reading the article, which can take two minutes' : doing); let text = '', end;
      const s = await w.createChatCompletion({ messages: [{ role: 'system', content: schema ? `${system} Inside the texts, never use the " sign.` : system }, ...(example ? [{ role: 'user', content: example[0] }, { role: 'assistant', content: JSON.stringify(example[1]) }] : []), { role: 'user', content: lang ? `${user}\n\nWrite the whole answer in ${named(lang)}.` : user }], chat_template_kwargs: { enable_thinking: false }, max_tokens: tokens, temperature: heat + (go - 1) * .2, min_p: .1, repeat_penalty: 1.05, stream: true, ...(schema ? { response_format: { type: 'json_schema', json_schema: { name: 'answer', schema, strict: true } } } : {}) });
      for await (const c of s) { const x = c.choices?.[0]; text += x?.delta?.content || ''; end = x?.finish_reason || end; if (text) ctx.say(tr('{doing}: {n} words', { doing: tr(doing), n: text.split(/\s+/).length })); }
      if (!text.trim()) throw new Friendly('The writing AI sent an empty answer. Try again.');
      if (schema && end === 'length') throw new Friendly('That came out too long. Ask for something shorter.');
      if (!schema) return text;
      const made = parseJson(text), odd = mixedUp(made, example, user, lang); if (!odd || (odd !== 'copied' && go === 3)) return tidy(made);
      console.warn('writing AI', odd); if (go === 3) throw new Friendly('The writing AI got mixed up. Try again, or word it differently.');
      }
    })()]);
  } catch (e) { if (ctx.signal.aborted || e instanceof Friendly) throw e; console.error('writing AI', e); throw failed(); }
  finally { w.exit().catch(() => {}); }
}

/** Every prompt in English, for the picture and music AI. English ones stay as they are. */
export async function inEnglish(prompts, ctx, langs = prompts.map(wrote)) {
  const out = [...prompts]; for (const lang of new Set(langs)) { if (!lang) continue; ctx.say('Translating'); const at = prompts.flatMap((p, i) => langs[i] === lang ? [i] : []); await work(helper(), { job: 'translate', texts: at.map(i => prompts[i]), from: lang, to: 'en' }, ctx, 'translator', d => { out[at[d.n]] = d.text; }); }
  out.forEach(checkPrompt); return out;
}

const SIZES = { wide: [1024, 576], square: [1024, 1024], tall: [576, 1024] }, SIDE = 512;
/** Paints one picture per English prompt and returns canvases. The model only paints 512 px squares, so they are enlarged and cropped to the shape. */
export async function paint(prompts, shape, ctx, seed) {
  prompts.forEach(checkPrompt); const { canvas } = await import('./gen/draw.js'), [w, h] = SIZES[shape], out = [], scene = shape === 'square' ? '' : ', wide shot, subject in the centre';
  ctx.say('Starting the picture AI'); let gpu = false; try { gpu = !!await navigator.gpu?.requestAdapter(); } catch { /* no graphics chip access */ }
  const which = n => prompts.length > 1 ? tr('Painting picture {n} of {all}', { n, all: prompts.length }) : tr('Painting your picture');
  const go = device => {
    let t0 = 0, first = 0; const sofar = out.length, worker = new Worker(new URL('./gen/paint.worker.js', import.meta.url), { type: 'module' });
    return work(worker, { prompts: prompts.slice(sofar).map(p => p + scene), w: SIDE, h: SIDE, seed: seed + sofar, device }, ctx, 'picture AI', d => {
      if (d.ready) ctx.say(which(sofar + 1));
      else if (d.step) { if (!t0) { t0 = performance.now(); first = d.step; } const per = (performance.now() - t0) / 1000 / (d.step - first), now = which(Math.min(prompts.length, out.length + 1)); ctx.say(d.step > first ? `${now}: ${left(per * (d.of - d.step))}` : now); }
      else if (d.rgba) { const [a, x] = canvas(d.w, d.h), [b, y] = canvas(w, h), z = Math.max(w, h); x.putImageData(new ImageData(d.rgba, d.w, d.h), 0, 0); y.imageSmoothingQuality = 'high'; y.drawImage(a, (w - z) / 2, (h - z) * .45, z, z); out.push(b); }
    });
  };
  try { await go(gpu ? 'webgpu' : 'wasm'); } catch (e) { if (ctx.signal.aborted || !gpu) throw e; ctx.say('Trying without the graphics chip'); await go('wasm'); }
  return out;
}
/** Near is bright, far is dark. Returns a grey canvas. */
export async function depthOf(img, ctx) {
  const { canvas } = await import('./gen/draw.js'), s = Math.min(1, 768 / Math.max(img.width, img.height)), [c, x] = canvas(Math.round(img.width * s), Math.round(img.height * s)); x.drawImage(img, 0, 0, c.width, c.height);
  ctx.say('Measuring the depth'); const d = x.getImageData(0, 0, c.width, c.height).data, r = await work(helper(), { job: 'depth', rgba: d, w: c.width, h: c.height }, ctx, 'depth AI');
  const [o, y] = canvas(r.w, r.h), im = y.createImageData(r.w, r.h); r.grey.forEach((v, i) => { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }); y.putImageData(im, 0, 0); return o;
}
export async function band(prompt, seconds, ctx) {
  ctx.say('Starting the band'); let t0 = 0, first = 0;
  return work(helper(), { job: 'music', prompt, seconds }, ctx, 'AI band', d => { if (!t0) { t0 = performance.now(); first = d.step; } ctx.say(d.step > first ? `${tr('Playing')}: ${left((performance.now() - t0) / 1000 / (d.step - first) * (d.of - d.step))}` : 'Playing'); });
}

/** Reads text aloud. Resolves to one finished recording. */
export async function speak(job, ctx) {
  const parts = []; let rate = 24000;
  await work(new Worker(new URL('./gen/voice.worker.js', import.meta.url), { type: 'module' }), job, ctx, 'voice', d => { if (d.ready) ctx.say('Starting the voice'); else if (d.audio) { parts.push(d.audio); rate = d.rate; } else if (d.part != null) ctx.say(tr('Speaking part {n} of {all}', { n: d.part + 1, all: d.of })); });
  const gap = Math.round(rate * .16), audio = new Float32Array(parts.reduce((n, a) => n + a.length + gap, 0)); let o = 0; for (const a of parts) { audio.set(a, o); o += a.length + gap; } return { audio, rate };
}

const OURS = ['make-anything-models', 'transformers-cache'];
/** Bytes this site's storage uses on the device, AI downloads included. */
export const used = async () => (await navigator.storage?.estimate?.().catch(() => null))?.usage ?? null;
export async function forget() { for (const c of OURS) await caches.delete(c); const { Wllama } = await import('@wllama/wllama'); await new Wllama({ default: '' }).cacheManager.clear(); }
