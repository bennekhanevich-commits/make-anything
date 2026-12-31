// Speaks text on this device. Three engines: Kokoro for English, BlueTTS for Hebrew, Supertonic 3 for 31 languages.
import * as ort from 'onnxruntime-web/webgpu';
import wasm from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import { modelFile, steadyFetch } from './files.js';
import * as H from './hebrew.js';
import meta from './hebrew.json';
const usual = self.fetch.bind(self); self.fetch = (u, o) => /^https:\/\/huggingface\.co\//.test(u?.url || u) && !o?.method ? steadyFetch(u, o) : usual(u, o); // large files survive a quiet connection
const say = (m, t) => self.postMessage(m, t), sizes = {}, load = (f, got, total) => { sizes[f] = [got, total]; const v = Object.values(sizes); say({ load: v.reduce((a, x) => a + x[0], 0) / Math.max(1, v.reduce((a, x) => a + x[1], 0)) }); };
const progress_callback = p => { if (p.status === 'progress' && p.total > 1e6) load(p.file, p.loaded, p.total); };
const engines = {
  async kokoro({ chunks, voice, speed }) {
    const { KokoroTTS } = await import('kokoro-js'), t = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm', progress_callback });
    for (let i = 0; i < chunks.length; i++) { say({ part: i, of: chunks.length }); const a = await t.generate(chunks[i], { voice, speed }); say({ audio: a.audio, rate: a.sampling_rate }); }
  },
  async world({ chunks, voice, speed, lang }) {
    const { pipeline } = await import('@huggingface/transformers'), R = 'open-world-group/Supertonic-3-ONNX';
    const style = new Float32Array(await modelFile(`https://huggingface.co/${R}/resolve/main/voices/${voice}.bin`)), t = await pipeline('text-to-speech', R, { device: 'wasm', dtype: { text_encoder: 'fp32', latent_denoiser: 'q8', voice_decoder: 'fp32' }, progress_callback });
    for (let i = 0; i < chunks.length; i++) { say({ part: i, of: chunks.length }); const a = await t(`<${lang}>${chunks[i].replace(/[<>]/g, ' ')}</${lang}>`, { speaker_embeddings: style, num_inference_steps: 8, speed }); say({ audio: Float32Array.from(a.audio), rate: a.sampling_rate }); }
  },
  async blue({ text, voice, speed }) {
    ort.env.wasm.wasmPaths = { wasm }; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, Math.max(1, navigator.hardwareConcurrency - 1 || 4)) : 1; ort.env.logLevel = 'error';
    const B = 'https://huggingface.co/notmax123/BlueV3-onnx/resolve/main/', G = 'https://huggingface.co/notmax123/RenikudPlus/resolve/main/model_int8.onnx', T = (t, d, s) => new ort.Tensor(t, d, s), long = (a, s) => T('int64', BigInt64Array.from(a, BigInt), s), first = o => Object.values(o)[0], json = async f => JSON.parse(new TextDecoder().decode(await modelFile(B + f)));
    const get = f => modelFile(f, (a, b) => load(f, a, b)), open = b => ort.InferenceSession.create(b, { executionProviders: ['wasm'], enableMemPattern: false });
    // The reading model is large, so it leaves memory before the voice comes in.
    let g = await open(await get(G)), ipa = ''; say({ ready: true });
    for (const line of H.tidy(text).split(/\n+/)) for (const part of line.match(/[\s\S]{1,1000}(?=\s|$)|[\s\S]{1,1000}/g) || []) {
      const t = part.trim(); if (!t) continue; const i = H.ids(t, meta), n = [1, i.length], o = await g.run({ input_ids: long(i, n), attention_mask: long(i.map(() => 1), n), speaker: long([0], [1]), target_speaker: long([0], [1]) });
      ipa += H.sounds(t, { c: o.consonant_logits.data, v: o.vowel_logits.data, s: o.stress_logits.data }, meta) + '\n';
    }
    await g.release(); g = null;
    if (/[A-Za-z]{2}/.test(text)) { const { phonemize } = await import('phonemizer'), runs = [...new Set(H.latin(H.tidy(text)))].sort((a, b) => b.length - a.length); for (const r of runs) ipa = ipa.replaceAll(r.replace(/['"]/g, ''), (await phonemize(r, 'en-us')).join(' ')); }
    const parts = H.pieces(ipa); if (!parts.length) throw new Error('nothing to say');
    const vocab = (await json('onnx/vocab.json')).char_to_id, v = await json(`voices/${voice}.json`), dp = await open(await get(B + 'onnx/duration_predictor_style.onnx')), te = await open(await get(B + 'onnx/text_encoder.onnx')), ve = await open(await get(B + 'onnx/vector_estimator.int8.onnx')), vo = await open(await get(B + 'onnx/vocoder.onnx'));
    const st = k => T('float32', Float32Array.from(v[k].data.flat(3)), v[k].dims), ttl = st('style_ttl'), sdp = st('style_dp'), one = x => T('float32', [x], [1]), ones = n => T('float32', new Float32Array(n).fill(1), [1, 1, n]);
    for (let i = 0; i < parts.length; i++) {
      say({ part: i, of: parts.length }); const q = [...'<he>', ...H.spell(parts[i]), ...'</he>'].map(c => vocab[c] ?? 0), n = q.length, ids = long(q, [1, n]), tm = ones(n);
      const secs = first(await dp.run({ text_ids: ids, style_dp: sdp, text_mask: tm })).data[0] / (speed * (v.speed_scale?.he || 1)), L = Math.max(1, Math.ceil(secs * 44100 / 3072)), emb = first(await te.run({ text_ids: ids, style_ttl: ttl, text_mask: tm })), lm = ones(L);
      let x = T('float32', Float32Array.from({ length: 144 * L }, () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())), [1, 144, L]);
      for (let s = 0; s < 8; s++) x = first(await ve.run({ noisy_latent: x, text_emb: emb, style_ttl: ttl, latent_mask: lm, text_mask: tm, current_step: one(s), total_step: one(8), cfg_scale: one(4) }));
      say({ audio: Float32Array.from(first(await vo.run({ [vo.inputNames[0]]: x })).data), rate: 44100 });
    }
  },
};
// In the release build the AI's helper threads load this same file, and they need their own handler.
if (!self.name.startsWith('em-pthread')) self.onmessage = async ({ data }) => { try { await engines[data.engine](data); say({ done: true }); } catch (e) { say({ error: String(e?.stack || e) }); } };
