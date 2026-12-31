// Small jobs for the device AI: translating, measuring depth and playing music. One job per worker.
import { pipeline, AutoTokenizer, MusicgenForConditionalGeneration, RawImage } from '@huggingface/transformers';
import { steadyFetch } from './files.js';
// Large model files survive a quiet connection. Everything on this site itself loads as usual.
const usual = self.fetch.bind(self); self.fetch = (u, o) => /^https:\/\/huggingface\.co\//.test(u?.url || u) && !o?.method ? steadyFetch(u, o) : usual(u, o);
const say = (m, t) => self.postMessage(m, t), sizes = {};
const progress_callback = p => { if (p.status !== 'progress' || !(p.total > 2e6)) return; sizes[p.file] = [p.loaded, p.total]; const v = Object.values(sizes); say({ load: v.reduce((a, x) => a + x[0], 0) / v.reduce((a, x) => a + x[1], 0) }); };
const jobs = {
  async translate({ texts, from, to }) { // M2M100, 100 languages
    const t = await pipeline('translation', 'Xenova/m2m100_418M', { dtype: 'q8', device: 'wasm', progress_callback });
    for (let n = 0; n < texts.length; n++) say({ n, text: /\p{L}/u.test(texts[n]) ? (await t(texts[n], { src_lang: from, tgt_lang: to, max_new_tokens: 200, no_repeat_ngram_size: 4 }))[0].translation_text : texts[n] });
    say({ done: true });
  },
  async depth({ rgba, w, h }) {
    const p = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { dtype: 'q8', device: 'wasm', progress_callback }), { depth } = await p(new RawImage(rgba, w, h, 4).rgb());
    say({ done: true, w: depth.width, h: depth.height, grey: Uint8Array.from(depth.data) });
  },
  async music({ prompt, seconds }) {
    const id = 'Xenova/musicgen-small', [tok, m] = await Promise.all([AutoTokenizer.from_pretrained(id), MusicgenForConditionalGeneration.from_pretrained(id, { dtype: { text_encoder: 'q8', decoder_model_merged: 'q8', encodec_decode: 'fp32' }, device: 'wasm', progress_callback })]);
    const of = Math.round(seconds * 50); let step = 0; const streamer = { put() { if (++step % 10 === 0) say({ step, of }); }, end() {} };
    const a = await m.generate({ ...tok(prompt), max_new_tokens: of, do_sample: true, guidance_scale: 3, streamer }); say({ done: true, audio: Float32Array.from(a.data), rate: m.config.audio_encoder.sampling_rate });
  },
};
// In the release build the AI's helper threads load this same file, and they need their own handler.
if (!self.name.startsWith('em-pthread')) self.onmessage = async ({ data }) => { try { await jobs[data.job](data); } catch (e) { say({ error: String(e?.stack || e) }); } };
