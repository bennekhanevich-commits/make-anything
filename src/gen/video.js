import { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, AudioBufferSource, getFirstEncodableVideoCodec, getFirstEncodableAudioCodec } from 'mediabunny';
import { canvas, cover, textBox, fontsReady, thumb } from './draw.js';
import { compose, RATE } from './music.js';
import { Friendly } from '../rules.js';
import { tr } from '../i18n.js';

/** Some browsers' AAC encoders turn very pure tones into loud bursts. Encode, decode and look before trusting one. */
async function survives(codec, buffer) {
  try {
    const o = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() }), a = new AudioBufferSource({ codec, bitrate: 160000 });
    o.addAudioTrack(a); await o.start(); await a.add(buffer); a.close(); await o.finalize();
    const d = await new OfflineAudioContext(2, RATE, RATE).decodeAudioData(o.target.buffer);
    for (let c = 0; c < d.numberOfChannels; c++) for (const v of d.getChannelData(c)) if (!(Math.abs(v) < 1.3)) return false;
    return true;
  } catch { return false; }
}
async function soundtrack(mood, seconds, seed, format, ctx) {
  ctx.say('Composing the music');
  const ch = await compose({ mood, seconds, seed }, () => new Promise(r => setTimeout(r))), b = new AudioBuffer({ length: ch[0].length, numberOfChannels: 2, sampleRate: RATE });
  ch.forEach((d, i) => { for (let k = 0; k < d.length; k++) d[k] += (Math.random() - .5) * .003; b.copyToChannel(d, i); }); // inaudible noise steadies those encoders
  const ask = { numberOfChannels: 2, sampleRate: RATE, bitrate: 160000 };
  for (const list of [['aac'], ['opus'], ['mp3']]) { const codec = await getFirstEncodableAudioCodec(list.filter(c => format.getSupportedAudioCodecs().includes(c)), ask); if (codec && await survives(codec, b)) return { codec, buffer: b }; }
  ctx.note('This browser cannot add music to videos, so this one is silent.'); return null;
}

const FPS = 30, ease = t => t * t * (3 - 2 * t);
/** scenes: [{ image, caption }] -> finished video file, encoded on this device. */
export async function renderVideo({ scenes, title, w, h, secs, mood, seed }, ctx) {
  if (!('VideoEncoder' in window)) throw new Friendly('This browser cannot build videos. Update it, or open this page in Chrome, Edge or a recent Safari.');
  await fontsReady();
  const opts = { width: w, height: h, bitrate: 6e6 };
  let format = new Mp4OutputFormat({ fastStart: 'in-memory' }), codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'av1', 'vp9'], opts);
  if (!codec) { format = new WebMOutputFormat(); codec = await getFirstEncodableVideoCodec(['vp9', 'vp8'], opts); }
  if (!codec) throw new Friendly('This device has no video encoder this app can use. Try Chrome on a computer.');
  const out = new Output({ format, target: new BufferTarget() }), [c, x] = canvas(w, h);
  const video = new CanvasSource(c, { codec, bitrate: 6e6, keyFrameInterval: 2 });
  out.addVideoTrack(video, { frameRate: FPS });
  const fade = .6, step = secs - fade, total = step * scenes.length + fade, frames = Math.round(total * FPS);
  let audio = null, track = null;
  if (mood !== 'none') {
    track = await soundtrack(mood, total, seed, format, ctx);
    if (track) { audio = new AudioBufferSource({ codec: track.codec, bitrate: 160000 }); out.addAudioTrack(audio); }
  }
  await out.start();
  const paint = async () => {
    const s = Math.min(w, h), moves = [[1, 1.14, 0, 0], [1.14, 1.02, .5, 0], [1.1, 1.1, -.9, .9], [1.02, 1.15, 0, -.5]];
    const scene = (i, t) => {
      const m = moves[(i + seed) % 4], k = Math.min(1, t / secs); x.save();
      cover(x, scenes[i].image, 0, 0, w, h, m[0] + (m[1] - m[0]) * k, m[0] === m[1] ? m[2] + (m[3] - m[2]) * k : m[2], 0);
      const cap = scenes[i].caption, isTitle = i === 0 && title;
      if (cap || isTitle) {
        const g = x.createLinearGradient(0, h * .45, 0, h); g.addColorStop(0, 'rgba(8,16,20,0)'); g.addColorStop(1, 'rgba(8,16,20,.82)'); x.fillStyle = g; x.fillRect(0, h * .45, w, h * .55);
        const a = ease(Math.min(1, Math.max(0, (t - .35) / .6))), pad = s * .07, up = (1 - a) * s * .03; x.globalAlpha *= a;
        if (isTitle) { textBox(x, title, { left: pad, top: h * .5 + up, width: w - pad * 2, height: h * .5 - pad - (cap ? s * .15 : 0), size: s * .115, min: s * .05, color: '#fff', valign: 'bottom', lead: 1.05 }); if (cap) textBox(x, cap, { left: pad, top: h - pad - s * .125 + up, width: w - pad * 2, height: s * .125, size: s * .046, min: s * .03, weight: 500, color: '#fff', valign: 'bottom' }); }
        else textBox(x, cap, { left: pad, top: h * .6 + up, width: w - pad * 2, height: h * .4 - pad, size: s * .062, min: s * .034, color: '#fff', valign: 'bottom' });
      }
      x.restore();
    };
    for (let f = 0; f < frames; f++) {
      ctx.signal.throwIfAborted();
      const t = f / FPS, i = Math.min(scenes.length - 1, Math.floor(t / step)), local = t - i * step;
      x.globalAlpha = 1;
      if (i > 0 && local < fade) { scene(i - 1, local + step); x.globalAlpha = ease(local / fade); }
      scene(i, local); x.globalAlpha = 1;
      const edge = Math.min(1, t / .4, (total - t) / .6); if (edge < 1) { x.fillStyle = `rgba(0,0,0,${1 - Math.max(0, edge)})`; x.fillRect(0, 0, w, h); }
      await video.add(t, 1 / FPS);
      if (f % 15 === 0) { ctx.say(tr('Building the video: {n}%', { n: Math.round(f / frames * 100) })); await new Promise(r => setTimeout(r)); }
    }
    video.close();
  };
  const sound = async () => {
    if (!audio) return;
    await audio.add(track.buffer); audio.close();
  };
  try { await Promise.all([paint(), sound()]); await out.finalize(); }
  catch (e) { await out.cancel().catch(() => {}); throw e; }
  const mp4 = format instanceof Mp4OutputFormat;
  return { blob: new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm', seconds: total, thumb: await thumb(scenes[0].image) };
}
