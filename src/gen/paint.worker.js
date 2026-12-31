// Paints pictures on this device: Tiny-SD (Segmind) with the TAESD decoder, packed for browsers by Vikas Ghodke.
import * as ort from 'onnxruntime-web/webgpu';
import wasm from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import { AutoTokenizer } from '@huggingface/transformers';
import { modelFile } from './files.js';
import { noise, schedule, solve } from './diffuse.js';
const BASE = 'https://huggingface.co/vikasghodke/tiny-sd-webgpu-500mb/resolve/main/', AVOID = 'blurry, low quality, distorted, deformed, ugly, text, watermark, nude, nsfw';
ort.env.wasm.wasmPaths = { wasm }; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(8, Math.max(1, navigator.hardwareConcurrency - 1 || 4)) : 1; ort.env.logLevel = 'error';
const say = m => self.postMessage(m);
let tok, enc, unet, vae;
const open = async (name, device) => ort.InferenceSession.create(await modelFile(BASE + name, (got, total) => say({ load: got / total, part: name })), { executionProviders: [device], enableMemPattern: false });
async function words(text) {
  const ids = (await tok(text, { padding: 'max_length', max_length: 77, truncation: true })).input_ids.data, key = enc.inputNames[0];
  let r; try { r = await enc.run({ [key]: new ort.Tensor('int32', Int32Array.from(ids, Number), [1, 77]) }); } catch { r = await enc.run({ [key]: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, 77]) }); }
  return new ort.Tensor('float32', Float32Array.from(r[enc.outputNames[0]].data), [1, 77, 768]);
}
// In the release build the AI's helper threads load this same file, and they need their own handler.
if (!self.name.startsWith('em-pthread')) self.onmessage = async ({ data: { prompts, w, h, steps = 9, guide = 7, seed, device } }) => {
  try {
    tok ||= await AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32');
    enc ||= await open('text_encoder_q4.onnx', 'wasm'); const no = await words(AVOID), yes = []; for (const p of prompts) yes.push(await words(p));
    unet ||= await open('unet_q4.onnx', device); vae ||= await open('taesd_decoder_fp16.onnx', 'wasm'); say({ ready: true });
    const { sigmas, times } = schedule(steps), dims = [1, 4, h / 8, w / 8], out = unet.outputNames[0];
    for (let n = 0; n < prompts.length; n++) {
      let x = noise(4 * h * w / 64, seed + n), prev = null; for (let i = 0; i < x.length; i++) x[i] *= sigmas[0];
      for (let s = 0; s < steps; s++) {
        const scale = 1 / Math.sqrt(sigmas[s] ** 2 + 1), sample = new ort.Tensor('float32', x.map(v => v * scale), dims), timestep = new ort.Tensor('int64', [BigInt(Math.round(times[s]))], [1]);
        const run = async e => Float32Array.from((await unet.run({ sample, timestep, encoder_hidden_states: e }))[out].data);
        const b = await run(yes[n]), a = s < steps * .6 ? await run(no) : b, d = new Float32Array(x.length); for (let i = 0; i < d.length; i++) d[i] = x[i] - sigmas[s] * (a[i] + guide * (b[i] - a[i]));
        if (!Number.isFinite(d[0])) throw new Error('bad numbers from this graphics chip');
        x = solve(x, d, prev, sigmas[s - 1], sigmas[s], sigmas[s + 1]); prev = d; say({ step: n * steps + s + 1, of: prompts.length * steps });
      }
      const px = (await vae.run({ [vae.inputNames[0]]: new ort.Tensor('float32', x, dims) }))[vae.outputNames[0]].data, q = w * h, rgba = new Uint8ClampedArray(q * 4);
      for (let i = 0; i < q; i++) { rgba[i * 4] = (px[i] + 1) * 127.5; rgba[i * 4 + 1] = (px[i + q] + 1) * 127.5; rgba[i * 4 + 2] = (px[i + 2 * q] + 1) * 127.5; rgba[i * 4 + 3] = 255; }
      say({ picture: n, rgba, w, h });
    }
    say({ done: true });
  } catch (e) { say({ error: String(e?.message || e) }); }
};
