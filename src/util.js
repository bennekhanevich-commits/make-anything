// Pure helpers. No browser APIs, so the tests can run them in Node.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const newSeed = () => Math.floor(Math.random() * 2147483647);
export const isRtl = s => /[\u0590-\u08ff\ufb1d-\ufefc]/.test(String(s).slice(0, 400));
export const needsTranslation = s => /[^\u0000-\u024f\u2000-\u206f\u20a0-\u20cf\u{1f000}-\u{1faff}\u2600-\u27bf\ufe0f]/u.test(s);

export function slug(s, fallback = 'creation') {
  const t = String(s).normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  return t || fallback;
}

/** Pull the first complete JSON object out of a model reply, fences and chatter included. */
export function parseJson(text) {
  const s = String(text);
  for (let start = s.indexOf('{'); start >= 0; start = s.indexOf('{', start + 1)) {
    let depth = 0, inStr = false;
    for (let i = start; i < s.length; i++) {
      const c = s[i];
      if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try { return JSON.parse(s.slice(start, i + 1)); } catch { break; }
      }
    }
  }
  throw new Error('The writing AI sent back something unreadable. Press the button to try again.');
}

export function parseSse(text) {
  const events = String(text).trim().split(/\r?\n\r?\n/).map(b => ({
    event: /^event: ?(.*)$/m.exec(b)?.[1]?.trim(),
    data: /^data: ?(.*)$/m.exec(b)?.[1],
  }));
  return events.findLast(e => e.event === 'complete' || e.event === 'error') || null;
}

/** First https file link on a Hugging Face host anywhere inside an engine's answer. */
export function findUrl(v) {
  if (!v || typeof v !== 'object') return null;
  if (typeof v.url === 'string') {
    try { const u = new URL(v.url); if (u.protocol === 'https:' && u.hostname.endsWith('.hf.space')) return u.href; } catch { /* not a link */ }
  }
  for (const x of Object.values(v)) { const u = findUrl(x); if (u) return u; }
  return null;
}

const BLOCKED = /\b(nudes?|nudity|naked|nsfw|porn\w*|hentai|erotic\w*|sexual\w*|sexy|topless|lingerie|undress\w*|fetish\w*)\b|עירום|פורנו|ערומ/i;
export const isBlocked = s => BLOCKED.test(s);

const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };

/** Tidy a table from the writing AI: equal row widths, numbers as numbers. */
export function cleanTable(t) {
  const columns = (Array.isArray(t.columns) ? t.columns : []).map(c => String(c?.name ?? c)).slice(0, 26);
  if (!columns.length) throw new Error('The table came back empty. Press the button to try again.');
  const rows = (Array.isArray(t.rows) ? t.rows : []).map(r => columns.map((c, i) => {
    const v = Array.isArray(r) ? r[i] : r?.[c];
    if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) && !/^-?0\d/.test(v.trim())) return Number(v);
    return typeof v === 'number' ? v : v == null ? '' : String(v);
  }));
  const sum = (Array.isArray(t.sum) ? t.sum : []).map(String)
    .filter(c => columns.includes(c) && columns.indexOf(c) > 0 && rows.length && rows.every(r => typeof r[columns.indexOf(c)] === 'number'));
  return { title: String(t.title || 'Table'), columns, rows, sum };
}

export function sheetXml({ columns, rows, sum }) {
  const cell = (v, r, c, s = 0) => typeof v === 'number'
    ? `<c r="${colName(c)}${r}" s="${s}"><v>${v}</v></c>`
    : `<c r="${colName(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const rtl = isRtl(columns.join(' ')) ? ' rightToLeft="1"' : '';
  const widths = columns.map((c, i) => Math.min(48, Math.max(10, ...[c, ...rows.map(r => r[i])].map(v => String(v).length + 3))));
  let body = `<row r="1">${columns.map((c, i) => cell(c, 1, i, 1)).join('')}</row>`;
  rows.forEach((r, n) => { body += `<row r="${n + 2}">${r.map((v, i) => cell(v, n + 2, i)).join('')}</row>`; });
  if (sum.length) {
    const n = rows.length + 2;
    body += `<row r="${n}">${columns.map((c, i) => {
      if (i === 0) return cell(rtl ? 'סה״כ' : 'Total', n, 0, 1);
      if (!sum.includes(c)) return '';
      const total = rows.reduce((a, r) => a + r[i], 0);
      return `<c r="${colName(i)}${n}" s="1"><f>SUM(${colName(i)}2:${colName(i)}${n - 1})</f><v>${total}</v></c>`;
    }).join('')}</row>`;
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${rtl}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData></worksheet>`;
}

export function toCsv({ columns, rows }) {
  // A leading = + - @ would run as a formula when the file is opened, so text cells get a quote mark.
  const q = v => { let s = String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + [columns, ...rows].map(r => r.map(q).join(',')).join('\r\n');
}

/** 16-bit WAV from Float32 channels. */
export function wavBytes(channels, rate) {
  const n = channels[0].length, ch = channels.length, buf = new ArrayBuffer(44 + n * ch * 2), d = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); d.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true);
  d.setUint16(20, 1, true); d.setUint16(22, ch, true); d.setUint32(24, rate, true); d.setUint32(28, rate * ch * 2, true);
  d.setUint16(32, ch * 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, n * ch * 2, true);
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) d.setInt16(o, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
  return buf;
}

/** Split long text into speakable pieces without cutting words. */
export function speechChunks(text, max = 260) {
  const out = [];
  for (const s of String(text).replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]*["')\]]*\s*/g) || []) {
    let rest = s.trim();
    while (rest.length > max) { let cut = rest.lastIndexOf(' ', max); if (cut < 40) cut = max; out.push(rest.slice(0, cut)); rest = rest.slice(cut).trim(); }
    if (!rest) continue;
    if (out.length && out.at(-1).length + rest.length < 120) out[out.length - 1] += ' ' + rest; else out.push(rest);
  }
  return out;
}

/** Closed, printable solid from a height grid. Returns positions in mm (Y up while standing), indices, and the source pixel per vertex. */
export function reliefMesh(heights, w, h, widthMm, baseMm, depthMm) {
  const s = widthMm / (w - 1), pos = [], idx = [], px = [], N = w * h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { pos.push(x * s - widthMm / 2, (h - 1 - y) * s, baseMm + heights[y * w + x] * depthMm); px.push(y * w + x); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { pos.push(x * s - widthMm / 2, (h - 1 - y) * s, 0); px.push(y * w + x); }
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = y * w + x, b = a + 1, c = a + w, d = c + 1;
    idx.push(a, c, b, b, c, d, a + N, b + N, c + N, b + N, d + N, c + N);
  }
  const wall = (a, b) => idx.push(a, b, a + N, b, b + N, a + N);
  for (let x = 0; x < w - 1; x++) { wall(x, x + 1); wall((h - 1) * w + x + 1, (h - 1) * w + x); }
  for (let y = 0; y < h - 1; y++) { wall((y + 1) * w, y * w); wall(y * w + w - 1, (y + 1) * w + w - 1); }
  return { pos, idx, px };
}

/** "# Title", "## Slide", "- point" (or plain blocks split by empty lines) -> slides. */
export function parseOutline(text) {
  const deck = { title: '', subtitle: '', slides: [] }; let cur = null, gap = true;
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim(); if (!l) { gap = true; continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(l), p = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(l);
    if (h && h[1].length === 1 && !deck.title) deck.title = h[2];
    else if (h) deck.slides.push(cur = { title: h[2], points: [], note: '' });
    else if (!deck.title) deck.title = p ? p[1] : l;
    else if (!cur && !p && !gap) deck.subtitle ||= l;
    else if (!p && gap) deck.slides.push(cur = { title: l, points: [], note: '' });
    else { if (!cur) deck.slides.push(cur = { title: deck.title, points: [], note: '' }); cur.points.push(p ? p[1] : l); }
    gap = false;
  }
  // Long lists continue on another slide so the text stays readable.
  deck.slides = deck.slides.flatMap(s => { const out = []; for (let i = 0; i < Math.max(1, s.points.length); i += 5) out.push({ ...s, points: s.points.slice(i, i + 5) }); return out; }).slice(0, 60);
  return deck;
}
/** Text pasted from a sheet (tabs), or CSV, or semicolons -> rows of cells. */
export function parseCells(text) {
  const s = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, ''), first = s.split('\n')[0], d = ['\t', ';', ',', '|'].sort((x, y) => first.split(y).length - first.split(x).length)[0], rows = [[]]; let cell = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"' && s[i + 1] === '"') { cell += c; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"' && !cell.trim()) { q = true; cell = ''; } else if (c === d || c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; if (c === '\n') rows.push([]); } else cell += c; }
  rows.at(-1).push(cell.trim()); return rows.filter(r => r.some(Boolean));
}
