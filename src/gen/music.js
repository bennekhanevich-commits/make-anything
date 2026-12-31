// A small composer and synthesiser. Pure maths, so it is instant, unlimited and free to use.
import { rng } from '../util.js';
export const RATE = 44100;
const M = {
  calm:   { bpm: 72,  minor: false, chords: [[0,4,5,3],[0,3,5,4],[5,3,0,4]], drums: 0,  bass: .7, lead: .45, pad: 1 },
  happy:  { bpm: 116, minor: false, chords: [[0,4,5,3],[0,3,4,4],[0,5,3,4]], drums: 1,  bass: 1,  lead: .9,  pad: .6 },
  epic:   { bpm: 92,  minor: true,  chords: [[0,5,2,6],[0,3,5,6],[0,6,5,6]], drums: .9, bass: 1.1,lead: .7,  pad: 1.2 },
  dark:   { bpm: 80,  minor: true,  chords: [[0,0,5,4],[0,3,0,6],[0,5,3,4]], drums: .4, bass: 1.2,lead: .35, pad: 1.1 },
  dance:  { bpm: 124, minor: true,  chords: [[0,5,2,6],[5,6,0,0],[0,2,6,5]], drums: 1.3,bass: 1.2,lead: .8,  pad: .5 },
  lofi:   { bpm: 78,  minor: true,  chords: [[3,6,2,5],[0,3,6,2],[5,3,0,4]], drums: .7, bass: .9, lead: .5,  pad: .9 },
};
export const moods = Object.keys(M);
export function moodFrom(text) {
  const t = String(text).toLowerCase(), has = r => r.test(t);
  if (has(/lo-?fi|chill|study|rain|coffee/)) return 'lofi';
  if (has(/dance|techno|house|edm|party|club|electro/)) return 'dance';
  if (has(/epic|battle|hero|trailer|cinema|adventure|space|orchestr/)) return 'epic';
  if (has(/dark|horror|scary|myster|sad|night|tense/)) return 'dark';
  if (has(/calm|relax|sleep|meditat|soft|peace|ambient|gentle/)) return 'calm';
  return 'happy';
}
export async function compose({ mood = 'happy', seconds = 30, seed = 1, tempo = 0 }, tick = async () => {}) {
  const m = M[mood] || M.happy, r = rng(seed), beat = 60 / (m.bpm * (1 + tempo)), n = Math.round(seconds * RATE);
  const L = new Float32Array(n), R = new Float32Array(n), send = new Float32Array(n);
  const scale = m.minor ? [0,2,3,5,7,8,10] : [0,2,4,5,7,9,11], root = 45 + Math.floor(r() * 8);
  const hz = d => 440 * 2 ** ((root + 12 * Math.floor(d / 7) + scale[((d % 7) + 7) % 7] - 69) / 12);
  const add = (t, len, vol, pan, wet, f) => {
    const s = Math.floor(t * RATE), e = Math.min(n, s + Math.floor(len * RATE)), gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    for (let i = Math.max(0, s); i < e; i++) { const v = f((i - s) / RATE) * vol; L[i] += v * gl; R[i] += v * gr; send[i] += v * wet; }
  };
  const TAU = Math.PI * 2;
  const pad = (t, len, f, v, p) => add(t, len + .5, v, p, .5, x => Math.min(1, x / .35) * Math.min(1, Math.max(0, (len + .5 - x) / .5)) * (Math.sin(TAU * f * x) + .5 * Math.sin(TAU * f * 1.004 * x) + .22 * Math.sin(TAU * f * 2 * x + Math.sin(x * 1.7))));
  const pluck = (t, f, v, p) => add(t, 1.1, v, p, .55, x => Math.min(1, x / .004) * Math.exp(-x * 4.2) * (Math.sin(TAU * f * x + 1.4 * Math.exp(-x * 9) * Math.sin(TAU * f * 2 * x)) + .2 * Math.sin(TAU * f * 3 * x) * Math.exp(-x * 9)));
  const bass = (t, len, f, v) => add(t, len, v, 0, .04, x => Math.min(1, x / .01) * Math.min(1, (len - x) / .05) * Math.exp(-x * 1.1) * Math.tanh(1.6 * Math.sin(TAU * f * x) + .4 * Math.sin(TAU * 2 * f * x)));
  const kick = (t, v) => add(t, .32, v, 0, .02, x => Math.exp(-x * 11) * Math.sin(TAU * (46 * x + 9 * (1 - Math.exp(-x * 34)))));
  const noise = (t, len, v, decay, p, wet) => { let last = 0; add(t, len, v, p, wet, x => { const w = r() * 2 - 1, h = w - last; last = w; return h * Math.exp(-x * decay); }); };
  const prog = m.chords[Math.floor(r() * m.chords.length)], bars = Math.ceil(seconds / (beat * 4));
  const motif = Array.from({ length: 8 }, () => (r() < .62 ? Math.floor(r() * 5) : null)), rhythm = r() < .5 ? [0, 1.5, 2, 3] : [0, 1, 2.5, 3];
  for (let b = 0; b < bars; b++) {
    const t = b * beat * 4, c = prog[b % 4], quiet = b < 2 || b >= bars - 1, lift = b % 16 >= 8;
    [0, 2, 4, 7].forEach((d, i) => pad(t, beat * 4, hz(c + d + (c > 3 ? 0 : 7)), .05 * m.pad, (i - 1.5) * .4));
    if (b >= 1) rhythm.forEach(x => bass(t + x * beat, beat * .9, hz(c) / 2, .2 * m.bass));
    if (!quiet || m.drums < .5) motif.forEach((s, i) => { if (s != null && r() < .9) pluck(t + i * beat / 2 + (mood === 'lofi' && i % 2 ? beat * .08 : 0), hz(c + [0, 2, 4, 7, 9][(s + (b % 4 === 3 ? i % 3 : 0)) % 5] + 14 + (lift && i % 4 === 0 ? 7 : 0)), .12 * m.lead, Math.sin(i * 2.1) * .5); });
    if (m.drums && !quiet) for (let q = 0; q < 4; q++) {
      const u = t + q * beat;
      if (mood === 'dance' || q % 2 === 0) kick(u, .5 * m.drums);
      if (q % 2) noise(u, .2, .13 * m.drums, 20, 0, .3);
      noise(u + beat / 2, .06, .05 * m.drums, 70, .3, .05);
      if (mood !== 'epic') noise(u, .04, .03 * m.drums, 90, -.3, .05);
    }
    if (b % 4 === 3) await tick(b / bars);
  }
  // Simple room: four feedback delays, spread left and right.
  [[.0297, .78, L], [.0411, .74, L], [.0353, .76, R], [.0437, .73, R]].forEach(([d, g, out]) => {
    const len = Math.floor(d * RATE), buf = new Float32Array(len); let low = 0;
    for (let i = 0, j = 0; i < n; i++, j = (j + 1) % len) { const y = buf[j]; low += (y - low) * .45; buf[j] = send[i] + low * g; out[i] += y * .16; }
  });
  let peak = .0001; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const fade = Math.min(2.5, seconds / 5) * RATE;
  for (let i = 0; i < n; i++) { const g = .88 / peak * Math.min(1, i / 400) * Math.min(1, (n - 1 - i) / fade); L[i] *= g; R[i] *= g; }
  return [L, R];
}
