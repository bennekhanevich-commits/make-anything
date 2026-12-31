import { KokoroTTS } from 'kokoro-js';
let tts;
self.onmessage = async ({ data: { chunks, voice, speed } }) => {
  try {
    tts ||= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm', progress_callback: p => { if (p.status === 'progress' && p.total > 1e6) self.postMessage({ load: p.loaded / p.total }); } });
    for (let i = 0; i < chunks.length; i++) { self.postMessage({ part: i }); const a = await tts.generate(chunks[i], { voice, speed }); self.postMessage({ audio: a.audio, rate: a.sampling_rate }, [a.audio.buffer]); }
    self.postMessage({ done: true });
  } catch (e) { self.postMessage({ error: String(e?.message || e) }); }
};
