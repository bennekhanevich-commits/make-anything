// Who can speak what. Every voice runs on the person's own device.
const kokoro = { af: ['Heart', 'Bella', 'Nicole', 'Aoede', 'Kore', 'Sarah', 'Nova', 'Sky', 'Alloy', 'Jessica', 'River'], am: ['Michael', 'Fenrir', 'Puck', 'Echo', 'Eric', 'Liam', 'Onyx', 'Adam', 'Santa'], bf: ['Emma', 'Isabella', 'Alice', 'Lily'], bm: ['George', 'Fable', 'Lewis', 'Daniel'] };
const who = { af: '{name}, American woman', am: '{name}, American man', bf: '{name}, British woman', bm: '{name}, British man' };
const blue = { woman: ['Noa', 'Shira', 'Maya', 'Tamar', 'Yael', 'Sara', 'Emma', 'Lily'], man: ['Daniel', 'David', 'Jonathan', 'Ariel', 'Michael', 'Adam', 'Ethan'] };
export const SPOKEN = ['en', 'he', 'ar', 'es', 'pt', 'ru', 'fr', 'de', 'it', 'uk', 'tr', 'hi', 'ja', 'ko', 'pl', 'nl', 'ro', 'el', 'cs', 'sv', 'da', 'fi', 'hu', 'bg', 'hr', 'sk', 'sl', 'lt', 'lv', 'et', 'id', 'vi'];
const world = [1, 2, 3, 4, 5].flatMap(n => [[`F${n}`, 'Woman {n}', { n }], [`M${n}`, 'Man {n}', { n }]]);
/** [id, sentence, values] for each voice of a language. */
export const voicesOf = lang => lang === 'he' ? [...blue.woman.map(name => [name.toLowerCase(), '{name}, woman', { name }]), ...blue.man.map(name => [name.toLowerCase(), '{name}, man', { name }])]
  : lang === 'en' ? [...Object.entries(kokoro).flatMap(([k, l]) => l.map(name => [`${k}_${name.toLowerCase()}`, who[k], { name }])), ...world] : world;
export const engineOf = (lang, voice) => lang === 'he' ? 'blue' : /^[FM]\d$/.test(voice) ? 'world' : 'kokoro';
export const sizeOf = e => ({ blue: 510, world: 210, kokoro: 90 })[e];

/** Changes the character of a finished voice. Deep and high voices were spoken faster or slower first, so the pace stays the same. */
export const PITCH = { deep: .84, high: 1.2 };
export function effect(x, rate, kind) {
  if (PITCH[kind]) { const p = PITCH[kind], y = new Float32Array(Math.floor(x.length / p)); for (let i = 0; i < y.length; i++) { const s = i * p, k = Math.floor(s), f = s - k; y[i] = (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f; } return y; }
  if (kind === 'robot') { const d = Math.round(rate * .008), y = Float32Array.from(x, (v, i) => v * (.35 + .65 * Math.sign(Math.sin(2 * Math.PI * 70 * i / rate))) * .8); for (let i = d; i < y.length; i++) y[i] += y[i - d] * .45; return y; }
  if (kind === 'hall') { const y = new Float32Array(x.length + Math.round(rate * 1.2)); y.set(x); for (const [t, g] of [[.031, .3], [.047, .26], [.071, .22], [.113, .18]]) { const d = Math.round(rate * t); for (let i = d; i < y.length; i++) y[i] += y[i - d] * g * .6; } return y; }
  return x;
}
/** Quieter only when needed, so nothing crackles. */
export const level = x => { let m = 0; for (const v of x) { const a = Math.abs(v); if (a > m) m = a; } if (m > .95) for (let i = 0; i < x.length; i++) x[i] *= .95 / m; return x; };
