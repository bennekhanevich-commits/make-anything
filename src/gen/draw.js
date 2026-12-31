// Canvas helpers shared by slides, videos, logos and documents.
import { rng, isRtl } from '../util.js';
export const FONT = '"Bricolage Grotesque Variable", "Segoe UI", Arial, sans-serif', BODY = '"Figtree Variable", "Segoe UI", Arial, sans-serif';
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export const toBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('This device ran out of memory while saving the picture.')), type, q));
export const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function fontsReady() { await Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`500 40px ${BODY}`), document.fonts.load(`700 40px ${BODY}`)]).catch(() => {}); }
export function wrap(x, text, max) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/)) {
      while (x.measureText(word).width > max && word.length > 1) { let k = word.length; while (k > 1 && x.measureText(word.slice(0, k)).width > max) k--; if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, k)); word = word.slice(k); }
      const next = line ? line + ' ' + word : word;
      if (line && x.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}
/** Draw wrapped text that shrinks until it fits. Returns the y below it. */
export function textBox(x, text, { left, top, width, height, size, min = 14, weight = 700, font = FONT, color, align, lead = 1.15, valign = 'top' }) {
  const rtl = isRtl(text); let lines;
  for (;; size -= 2) { x.font = `${weight} ${size}px ${font}`; lines = wrap(x, text, width); if (lines.length * size * lead <= height || size <= min) break; }
  x.fillStyle = color; x.direction = rtl ? 'rtl' : 'ltr'; x.textBaseline = 'alphabetic';
  const a = align || (rtl ? 'right' : 'left'); x.textAlign = a;
  const px = a === 'center' ? left + width / 2 : a === 'right' ? left + width : left, tall = lines.length * size * lead;
  let y = valign === 'bottom' ? top + height - tall : valign === 'middle' ? top + (height - tall) / 2 : top;
  for (const l of lines) { x.fillText(l, px, y + size * .92); y += size * lead; }
  return y;
}
export function cover(x, img, l, t, w, h, zoom = 1, dx = 0, dy = 0) {
  const iw = img.width, ih = img.height, s = Math.max(w / iw, h / ih) * zoom, sw = w / s, sh = h / s;
  x.drawImage(img, (iw - sw) / 2 * (1 + dx), (ih - sh) / 2 * (1 + dy), sw, sh, l, t, w, h);
}
export async function thumb(src, whole = false) { const [c, x] = canvas(320, 240); x.fillStyle = whole ? '#c9dbf7' : '#fff'; x.fillRect(0, 0, 320, 240); if (whole) { const h = 296 * src.height / src.width; x.drawImage(src, 12, (240 - h) / 2, 296, h); } else cover(x, src, 0, 0, 320, 240); return c.toDataURL('image/jpeg', .8); }

const PALS = [['#0b2f3a','#1f7a8c','#8fd3b6','#ffd166','#ff8f52'],['#1b1f4b','#3f5efb','#7fb2ff','#ffe3a3','#ff6b6b'],['#23331f','#4c8c4a','#b7d968','#f7f0c6','#e4572e'],['#3a1230','#a23b72','#f49bb5','#ffd9c0','#2ec4b6'],['#101418','#38434a','#a9b8bd','#f2f5f5','#ff5a36']];
/** Instant wallpaper art made on the device. */
export function artwork(w, h, seed, style) {
  const r = rng(seed), [c, x] = canvas(w, h), p = PALS[Math.floor(r() * PALS.length)], m = Math.max(w, h);
  x.fillStyle = p[0]; x.fillRect(0, 0, w, h);
  if (style === 'hills') {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, p[1]); g.addColorStop(.7, p[3]); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = p[4]; x.beginPath(); x.arc(w * (.2 + r() * .6), h * (.25 + r() * .2), m * (.05 + r() * .05), 0, 7); x.fill();
    for (let k = 0; k < 6; k++) { const a = r() * 9, b = 1 + r() * 3, base = h * (.42 + k * .1); x.fillStyle = p[0]; x.globalAlpha = .2 + k * .14; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 4) x.lineTo(i, base + Math.sin(i / w * 6 * b + a) * h * .05 + Math.sin(i / w * 17 + a * 2) * h * .022); x.lineTo(w, h); x.fill(); }
    x.globalAlpha = 1;
  } else if (style === 'tiles') {
    const n = 5 + Math.floor(r() * 5), s = Math.ceil(Math.min(w, h) / n);
    for (let i = 0; i < w; i += s) for (let j = 0; j < h; j += s) {
      x.save(); x.beginPath(); x.rect(i, j, s, s); x.clip(); x.fillStyle = p[Math.floor(r() * 5)]; x.fillRect(i, j, s, s); x.fillStyle = p[Math.floor(r() * 5)]; x.beginPath();
      const k = Math.floor(r() * 4), cx = i + (k & 1) * s, cy = j + (k >> 1) * s;
      if (r() < .6) { x.moveTo(cx, cy); x.arc(cx, cy, s, 0, 7); } else if (r() < .5) x.arc(i + s / 2, j + s / 2, s * .32, 0, 7); else { x.moveTo(i, j); x.lineTo(i + s, j + (k & 1) * s); x.lineTo(i, j + s); }
      x.fill(); x.restore();
    }
  } else {
    const a = Array.from({ length: 4 }, () => [r() * 6, (1 + r() * 3) / m * 3, (1 + r() * 3) / m * 3]);
    x.lineCap = 'round';
    for (let k = 0; k < 1500; k++) {
      let px = r() * w, py = r() * h; x.strokeStyle = p[1 + Math.floor(r() * 4)]; x.globalAlpha = .5; x.lineWidth = m * (.0008 + r() * .0035); x.beginPath(); x.moveTo(px, py);
      for (let i = 0; i < 70; i++) { const t = a.reduce((s, [o, u, v]) => s + Math.sin(px * u + o) + Math.cos(py * v - o), 0); px += Math.cos(t) * m * .004; py += Math.sin(t) * m * .004; x.lineTo(px, py); }
      x.stroke();
    }
    x.globalAlpha = 1;
  }
  return c;
}
