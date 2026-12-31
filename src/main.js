import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './style.css';
import { TOOLS } from './tools.js';
import * as store from './store.js';
import { used, forget } from './device.js';
import { slug } from './util.js';
import { LANGS, tr, text, current, choose, setLang, isRtlLang } from './i18n.js';

const $ = s => document.querySelector(s);
/** Tiny element builder. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
}
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
let toastT; const toast = m => { $('#toast').textContent = tr(m); $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 4000); };
const size = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
function download(blob, name) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

let tool = TOOLS[0], job = null, items = [], cleanup = () => {}; const values = {}, results = {};
for (const t of TOOLS) values[t.id] = Object.fromEntries(t.fields.map(f => [f.id, f.def ?? (Array.isArray(f.options) ? f.options[0][0] : f.type === 'check' ? false : f.type === 'files' ? [] : '')]));

function drawTools() {
  $('#tools').replaceChildren(...TOOLS.map(t => el('button', { type: 'button', className: 'tool', 'aria-pressed': String(t === tool), onclick: () => { tool = t; drawTools(); drawForm(); drawStage(); } }, el('span', { className: 'tile' }, icon(t.icon)), tr(t.name))));
}

function drawForm() {
  const v = values[tool.id], form = $('#form'), rows = [];
  for (const f of tool.fields) {
    if (f.if && !f.if(v)) continue;
    const id = 'f-' + f.id, set = x => { v[f.id] = x; }, options = typeof f.options === 'function' ? f.options(v) : f.options, name = o => o[2] ? tr(o[1], o[2]) : tr(o[1]); let input;
    if (typeof f.options === 'function' && !options.some(o => o[0] === v[f.id])) set(options[0][0]);
    if (f.type === 'area' || f.type === 'text') {
      input = el(f.type === 'area' ? 'textarea' : 'input', { id, value: v[f.id], placeholder: tr(f.ph || ''), maxLength: f.max || 600, dir: 'auto', oninput: e => set(e.target.value) });
      if (f.type === 'area') { input.rows = f.rows || 3; input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); } }); }
      const ideas = f.id === 'prompt' && tool.ideas.length ? el('div', { className: 'ideas' }, el('span', {}, tr('Try:')), tool.ideas.map(k => tr(k)).map(i => el('button', { type: 'button', onclick: () => { set(i); input.value = i; input.focus(); } }, i))) : null;
      rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, tr(f.label)), input, ideas));
    } else if (f.type === 'date') rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, tr(f.label)), el('input', { id, type: 'datetime-local', value: v[f.id], oninput: e => set(e.target.value) })));
    else if (f.type === 'pick') {
      const hint = text(typeof f.hint === 'function' ? f.hint(v) : f.hint?.[v[f.id]]);
      rows.push(el('fieldset', { className: 'field' }, el('legend', {}, tr(f.label)), el('div', { className: 'pick' }, options.map(o => [o[0], name(o)]).map(([k, n]) => el('label', {}, el('input', { type: 'radio', name: f.id, value: k, checked: v[f.id] === k, onchange: () => { set(k); drawForm(); $(`#form input[name="${f.id}"][value="${k}"]`)?.focus(); } }), el('span', {}, n)))), hint && el('p', { className: 'hint' }, hint)));
    } else if (f.type === 'select') rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, tr(f.label)), el('select', { id, onchange: e => { set(e.target.value); if (f.follow) picked.add(tool.id + f.id); if (f.redraw) { drawForm(); $('#' + id)?.focus(); } } }, options.map(o => [o[0], name(o)]).map(([k, n]) => el('option', { value: k, selected: v[f.id] === k }, n)))));
    else if (f.type === 'check') rows.push(el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: v[f.id], onchange: e => set(e.target.checked) }), tr(f.label)));
    else if (f.type === 'color') rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, tr(f.label)), el('input', { id, type: 'color', value: v[f.id], oninput: e => set(e.target.value) })));
    else if (f.type === 'files') {
      const n = v[f.id].length;
      rows.push(el('div', { className: 'field' }, el('span', { className: 'lab' }, tr(f.label)), el('label', { className: 'drop' }, el('input', { id, type: 'file', accept: 'image/*', multiple: !f.single, onchange: e => { set([...e.target.files]); drawForm(); } }), n ? (f.single ? v[f.id][0].name : tr('Photos chosen: {n}', { n })) : tr(f.single ? 'Choose a picture' : 'Choose photos')), n ? el('button', { type: 'button', className: 'link', onclick: () => { set([]); drawForm(); } }, tr('Remove')) : null));
    }
  }
  const busy = job && !job.done;
  form.replaceChildren(el('h1', {}, tr(tool.title)), ...rows, el('div', { className: 'go' }, el('button', { className: 'primary', disabled: busy }, tr(busy ? 'Working…' : tool.button)), busy && job.tool !== tool ? el('p', { className: 'hint' }, tr('Still making: {name}. You can make this next.', { name: tr(job.tool.name) })) : null));
}
$('#form').addEventListener('submit', e => { e.preventDefault(); start(); });

async function start() {
  if (job && !job.done) return;
  const t = tool, v = { ...values[t.id] }, ac = new AbortController(), me = job = { tool: t, status: tr('Starting'), started: Date.now(), notes: [], abort: () => ac.abort() };
  const live = () => { if (tool === t) { const s = $('#status'); if (s) s.textContent = me.status; } };
  const ctx = { signal: ac.signal, say: m => { me.status = tr(m); live(); }, note: m => { if (!me.notes.includes(m)) me.notes.push(m); } };
  me.clock = setInterval(() => { const c = $('#clock'); if (c && tool === t) c.textContent = clock(me); }, 1000);
  results[t.id] = null; drawForm(); drawStage(); if (innerWidth < 900) $('#stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  let lock = null;
  try {
    lock = await navigator.wakeLock?.request('screen').catch(() => null);
    const r = await t.run(v, ctx); ac.signal.throwIfAborted();
    const item = { id: crypto.randomUUID(), created: Date.now(), tool: t.id, ...r, note: [...[r.note].flat(), ...me.notes].filter(Boolean) };
    items.unshift(item); results[t.id] = { item }; count();
    try { await store.save(item); } catch (e) { console.error(e); toast('Made, but not saved: this browser is out of space. Download it now.'); }
    if (tool !== t || $('#make').hidden) toast(tr('Ready: {name}', { name: tr(t.name) }));
  } catch (e) {
    if (ac.signal.aborted) results[t.id] = null;
    else { console.error(e); results[t.id] = { error: e.name === 'Friendly' ? e.message : tr(/unreadable|empty|memory/.test(e.message) ? e.message : 'Something went wrong while making this. Try again.') }; }
  } finally { clearInterval(me.clock); me.done = true; lock?.release().catch(() => {}); drawForm(); if (tool === t && !$('#make').hidden) { drawStage(); if (innerWidth < 900) $('#stage').scrollIntoView({ block: 'start' }); } }
}
const clock = j => { const s = Math.floor((Date.now() - j.started) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function drawStage() {
  cleanup(); cleanup = () => {}; const s = $('#stage'), r = results[tool.id];
  if (job && !job.done && job.tool === tool) return s.replaceChildren(el('div', { className: 'firing' }, el('div', { className: 'bar-run', 'aria-hidden': 'true' }, el('i')), el('p', { id: 'status', className: 'status' }, job.status), el('p', { id: 'clock', className: 'clock', 'aria-hidden': 'true' }, clock(job)), el('button', { className: 'quiet', onclick: job.abort }, tr('Cancel'))));
  if (r?.error) return s.replaceChildren(el('div', { className: 'oops', role: 'alert' }, el('h2', {}, tr('Not made this time')), el('p', {}, r.error)));
  if (r?.item) { const [node, stop] = show(r.item); cleanup = stop; return s.replaceChildren(node); }
  const last = items.filter(i => i.tool === tool.id).slice(0, 6);
  s.replaceChildren(el('div', { className: 'empty' }, el('span', { className: 'big' }, icon(tool.icon)), el('p', {}, tr('What you make will appear here.')), last.length ? el('div', { className: 'recent' }, last.map(card)) : null));
}

/** Preview + downloads. Returns the node and a function that frees its memory. */
function show(it) {
  const urls = [], url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; }, k = it.view.kind, f = it.files[it.view.file || 0].blob; let view, stop = () => {}, dead = false;
  if (k === 'image') view = el('img', { src: url(f), alt: it.title });
  else if (k === 'video') view = el('video', { src: url(f), controls: true, playsInline: true, loop: true, poster: it.thumb || '' });
  else if (k === 'audio') view = el('div', { className: 'audio' }, icon(TOOLS.find(t => t.id === it.tool).icon), el('audio', { src: url(f), controls: true }));
  else if (k === 'model') { view = el('div', { className: 'viewer', role: 'img', 'aria-label': tr('3D model: {name}. Drag to turn it.', { name: it.title }) }); import('./gen/model.js').then(m => m.mountViewer(view, f)).then(x => { if (dead) x(); else stop = x; }).catch(e => { console.error(e); view.textContent = tr('The preview could not open, but the files below are fine.'); }); }
  else if (k === 'slides') view = el('div', { className: 'pages', tabIndex: 0 }, it.view.pages.map((p, i) => el('img', { src: url(p), alt: tr('Slide {n}', { n: i + 1 }), loading: 'lazy' })));
  else if (k === 'table') { const t = it.view.table; view = el('div', { className: 'table', tabIndex: 0 }, el('table', { dir: 'auto' }, el('thead', {}, el('tr', {}, t.columns.map(c => el('th', {}, c)))), el('tbody', {}, t.rows.map(r => el('tr', {}, r.map(c => el('td', { className: typeof c === 'number' ? 'num' : '' }, String(c)))))))); }
  // Pages written by AI run in a sealed frame with no access to this app or its storage.
  else view = el('iframe', { title: it.title, sandbox: k === 'web' ? 'allow-scripts' : '', srcdoc: it.view.html });
  const node = el('article', { className: 'result' }, el('div', { className: 'view ' + k }, view), el('h2', { dir: 'auto' }, it.title), it.note?.length ? el('p', { className: 'hint' }, text(it.note)) : null,
    el('div', { className: 'downloads' }, it.files.map((x, i) => el('button', { className: i ? 'quiet' : 'primary', onclick: () => download(x.blob, x.name) }, icon('M12 4v11M7 11l5 5 5-5M5 20h14'), tr(x.label), el('small', {}, size(x.blob.size)))),
      navigator.canShare?.({ files: [new File([it.files[0].blob], it.files[0].name, { type: it.files[0].blob.type })] }) ? el('button', { className: 'quiet', onclick: () => navigator.share({ files: [new File([it.files[0].blob], it.files[0].name, { type: it.files[0].blob.type })] }).catch(() => {}) }, tr('Share')) : null));
  return [node, () => { dead = true; stop(); urls.forEach(u => URL.revokeObjectURL(u)); }];
}

const card = it => { const t = TOOLS.find(x => x.id === it.tool); return el('button', { type: 'button', className: 'card', onclick: () => open(it) }, el('span', { className: 'pic' }, it.thumb ? el('img', { src: it.thumb, alt: '' }) : icon(t.icon)), el('span', { className: 'name', dir: 'auto' }, it.title), el('small', {}, tr(t.name))); };
function open(it) {
  const [node, stop] = show(it), d = el('dialog', { className: 'sheet', 'aria-label': it.title }), close = () => d.close();
  d.append(el('div', { className: 'bar' }, el('button', { className: 'link danger', onclick: async () => { if (!confirm(tr('Delete “{name}” for good?', { name: it.title }))) return; await store.remove(it.id); items = items.filter(x => x !== it); for (const k in results) if (results[k]?.item === it) results[k] = null; close(); count(); drawGrid(); drawStage(); } }, tr('Delete')), el('button', { className: 'quiet', onclick: close }, tr('Close'))), node);
  d.addEventListener('close', () => { stop(); d.remove(); }); d.addEventListener('click', e => { if (e.target === d) close(); }); document.body.append(d); d.showModal();
}
function count() { const c = $('#count'); c.hidden = !items.length; c.textContent = items.length; }
function drawGrid() { $('#zip').hidden = !items.length; $('#grid').replaceChildren(...(items.length ? items.map(card) : [el('p', { className: 'none' }, tr('Nothing here yet.') + ' ', el('a', { href: '#make' }, tr('Make your first thing')))])); }
$('#zip').addEventListener('click', async e => {
  const b = e.currentTarget, was = b.textContent; b.disabled = true; b.textContent = tr('Packing…');
  try { const { default: Zip } = await import('jszip'), z = new Zip(); items.forEach((it, i) => it.files.forEach(f => z.file(`${String(items.length - i).padStart(3, '0')}-${slug(it.title)}/${f.name}`, f.blob))); download(await z.generateAsync({ type: 'blob' }), 'make-anything.zip'); }
  catch (x) { console.error(x); toast('Too much to pack at once on this device. Download things one by one.'); } finally { b.disabled = false; b.textContent = was; }
});

function route() {
  const at = ['things', 'settings'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'make';
  for (const id of ['make', 'things', 'settings']) $('#' + id).hidden = id !== at;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + at ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (at === 'things') drawGrid(); if (at === 'settings') space(); if (at === 'make') drawStage(); else { cleanup(); cleanup = () => {}; $('#stage').replaceChildren(); } scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if (job && !job.done) e.preventDefault(); });
async function space() { const b = await used(); $('#space').textContent = b == null ? '' : tr('This site uses {size} here, your creations included.', { size: b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : size(b) }); }
$('#forget').addEventListener('click', async e => {
  if (job && !job.done) return toast('Wait until the current job is done.');
  if (!confirm(tr('Remove the downloaded AI? Your creations stay. The AI downloads again when you next use it.'))) return;
  const b = e.currentTarget; b.disabled = true; try { await forget(); toast('The downloaded AI is gone.'); } catch (x) { console.error(x); toast('That did not work. Close other tabs of this site and try again.'); } b.disabled = false; space();
});
// Earlier versions kept sign-ins for outside services here. They are no longer used.
try { for (const k of Object.keys(localStorage)) if (k === 'kiln.hf' || k.startsWith('puter.')) localStorage.removeItem(k); } catch { /* storage is blocked */ }

const picked = new Set(), remember = l => { try { if (l) localStorage.setItem('language', l); return localStorage.getItem('language'); } catch { return l; } };
/** Puts the whole page into a language, right to left where needed. Typed text and finished things stay as they are. */
async function speakIn(l) {
  try { await setLang(l); } catch (e) { console.error(e); await setLang('en'); toast('That language could not load. Check your connection.'); }
  const root = document.documentElement; root.lang = current(); root.dir = isRtlLang(current()) ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(n => { n.dataset.t ||= n.textContent.trim(); n.textContent = tr(n.dataset.t); }); document.querySelectorAll('[data-label]').forEach(n => n.setAttribute('aria-label', tr(n.dataset.label)));
  document.title = 'Make Anything: ' + tr('create it, keep it, free'); $('#language').value = current();
  for (const t of TOOLS) for (const f of t.fields) if (f.follow && !picked.has(t.id + f.id)) values[t.id][f.id] = current();
  drawTools(); drawForm(); route();
}
$('#language').append(...Object.entries(LANGS).map(([k, n]) => el('option', { value: k, lang: k }, n)));
$('#language').addEventListener('change', e => { remember(e.target.value); speakIn(e.target.value); });
await speakIn(choose(remember(), navigator.languages));
store.all().then(a => { items = [...items, ...a]; count(); if (!$('#things').hidden) drawGrid(); else if (!results[tool.id] && !(job && !job.done)) drawStage(); }).catch(e => { console.error(e); toast('This browser is blocking storage, so download things right after making them.'); });
