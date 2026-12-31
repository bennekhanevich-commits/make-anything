// The maths behind the picture AI: random start, noise schedule and the DPM-Solver++ (2M) step.
export function noise(n, seed) {
  let a = seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Float32Array.from({ length: n }, () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()));
}
/** Stable Diffusion 1.x noise levels, spaced the Karras way. sigmas has one extra 0 at the end. */
export function schedule(steps) {
  let keep = 1; const all = Array.from({ length: 1000 }, (_, i) => { const b = (Math.sqrt(.00085) + i / 999 * (Math.sqrt(.012) - Math.sqrt(.00085))) ** 2; keep *= 1 - b; return Math.sqrt((1 - keep) / keep); });
  const lo = all[0] ** (1 / 7), hi = all[999] ** (1 / 7), sigmas = Array.from({ length: steps }, (_, i) => (hi + i / Math.max(1, steps - 1) * (lo - hi)) ** 7);
  const times = sigmas.map(s => { const j = all.findIndex(x => x >= s); if (j < 0) return 999; if (!j) return 0; return j - 1 + (Math.log(s) - Math.log(all[j - 1])) / (Math.log(all[j]) - Math.log(all[j - 1])); });
  return { sigmas: [...sigmas, 0], times };
}
/** One solver step. x: current latents, d: predicted clean latents, prev: the prediction before it. */
export function solve(x, d, prev, sPrev, s, sNext) {
  if (!sNext) return d;
  const h = Math.log(s / sNext), k = prev ? h / Math.log(sPrev / s) / 2 : 0, r = sNext / s, m = -Math.expm1(-h), out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = r * x[i] + m * (prev ? (1 + k) * d[i] - k * prev[i] : d[i]);
  return out;
}
