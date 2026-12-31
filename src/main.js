import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './style.css';
import { TOOLS } from './tools.js';
import * as store from './store.js';
import { getToken, setToken } from './net.js';
import * as online from './online.js';
import { slug } from './util.js';

const $ = s => document.querySelector(s);
/** Tiny element builder. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
}
const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; };
let toastT; const toast = m => { $('#toast').textContent = m; $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 4000); };
const size = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
function download(blob, name) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

let tool = TOOLS[0], job = null, items = [], cleanup = () => {}; const values = {}, results = {};
for (const t of TOOLS) values[t.id] = Object.fromEntries(t.fields.map(f => [f.id, f.def ?? (f.options ? f.options[0][0] : f.type === 'check' ? false : f.type === 'files' ? [] : '')]));

function drawTools() {
  $('#tools').replaceChildren(...TOOLS.map(t => el('button', { type: 'button', className: 'tool', 'aria-pressed': String(t === tool), onclick: () => { tool = t; drawTools(); drawForm(); drawStage(); } }, el('span', { className: 'tile' }, icon(t.icon)), t.name)));
}

function drawForm() {
  const v = values[tool.id], form = $('#form'), rows = [];
  for (const f of tool.fields) {
    if (f.if && !f.if(v)) continue;
    const id = 'f-' + f.id, set = x => { v[f.id] = x; }; let input;
    if (f.type === 'area' || f.type === 'text') {
      input = el(f.type === 'area' ? 'textarea' : 'input', { id, value: v[f.id], placeholder: f.ph || '', maxLength: f.max || 600, dir: 'auto', oninput: e => set(e.target.value) });
      if (f.type === 'area') { input.rows = f.rows || 3; input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); } }); }
      const ideas = f.id === 'prompt' && tool.ideas.length ? el('div', { className: 'ideas' }, el('span', {}, 'Try:'), tool.ideas.map(i => el('button', { type: 'button', onclick: () => { set(i); input.value = i; input.focus(); } }, i))) : null;
      rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, f.label), input, ideas));
    } else if (f.type === 'note') rows.push(el('p', { className: 'hint' }, f.text));
    else if (f.type === 'pick') {
      const hint = f.hint?.[v[f.id]];
      rows.push(el('fieldset', { className: 'field' }, el('legend', {}, f.label), el('div', { className: 'pick' }, f.options.map(([k, n]) => el('label', {}, el('input', { type: 'radio', name: f.id, value: k, checked: v[f.id] === k, onchange: () => { set(k); drawForm(); $(`#form input[name="${f.id}"][value="${k}"]`)?.focus(); } }), el('span', {}, n)))), hint && el('p', { className: 'hint' }, hint)));
    } else if (f.type === 'select') rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, f.label), el('select', { id, onchange: e => set(e.target.value) }, f.options.map(([k, n]) => el('option', { value: k, selected: v[f.id] === k }, n)))));
    else if (f.type === 'check') rows.push(el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: v[f.id], onchange: e => set(e.target.checked) }), f.label));
    else if (f.type === 'color') rows.push(el('div', { className: 'field' }, el('label', { htmlFor: id }, f.label), el('input', { id, type: 'color', value: v[f.id], oninput: e => set(e.target.value) })));
    else if (f.type === 'files') {
      const n = v[f.id].length;
      rows.push(el('div', { className: 'field' }, el('span', { className: 'lab' }, f.label), el('label', { className: 'drop' }, el('input', { id, type: 'file', accept: 'image/*', multiple: !f.single, onchange: e => { set([...e.target.files]); drawForm(); } }), n ? (f.single ? v[f.id][0].name : `${n} photo${n > 1 ? 's' : ''} chosen`) : f.single ? 'Choose a picture' : 'Choose photos'), n ? el('button', { type: 'button', className: 'link', onclick: () => { set([]); drawForm(); } }, 'Remove') : null));
    }
  }
  const busy = job && !job.done, signIn = tool.online?.(v) && !online.connected() && !online.remembered();
  if (tool.online?.(v)) online.load().catch(() => {}); // ready before the click, so the sign-in window is not blocked
  form.replaceChildren(el('h1', {}, tool.title), ...rows, el('div', { className: 'go' }, el('button', { className: 'primary', disabled: busy }, busy ? 'Working…' : signIn ? 'Sign in and ' + tool.button.toLowerCase() : tool.button), signIn && !busy ? el('p', { className: 'hint' }, 'A Puter window opens for the free sign-in. If you are new, it can start you with a guest account. This app never sees your password.') : null, busy && job.tool !== tool ? el('p', { className: 'hint' }, `Still making: ${job.tool.name.toLowerCase()}. You can make this next.`) : null));
}
$('#form').addEventListener('submit', e => { e.preventDefault(); start(); });

async function start() {
  if (job && !job.done) return;
  const t = tool, v = { ...values[t.id] }, ac = new AbortController(), me = job = { tool: t, status: 'Starting', started: Date.now(), notes: [], abort: () => ac.abort() };
  const live = () => { if (tool === t) { const s = $('#status'); if (s) s.textContent = me.status; } };
  const ctx = { signal: ac.signal, say: m => { me.status = m; live(); }, note: m => { if (!me.notes.includes(m)) me.notes.push(m); } };
  me.clock = setInterval(() => { const c = $('#clock'); if (c && tool === t) c.textContent = clock(me); }, 1000);
  results[t.id] = null; drawForm(); drawStage(); if (innerWidth < 900) $('#stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  let lock = null;
  try {
    // Sign-in comes first: browsers only allow its window right after a tap.
    if (t.online?.(v)) { ctx.say('Connecting to the online AI'); await Promise.race([online.connect(), new Promise((_, no) => ac.signal.addEventListener('abort', () => no(ac.signal.reason), { once: true }))]); onlineState(); }
    lock = await navigator.wakeLock?.request('screen').catch(() => null);
    const r = await t.run(v, ctx); ac.signal.throwIfAborted();
    const item = { id: crypto.randomUUID(), created: Date.now(), tool: t.id, ...r, note: [r.note, ...me.notes].filter(Boolean).join(' ') };
    items.unshift(item); results[t.id] = { item }; count();
    try { await store.save(item); } catch (e) { console.error(e); toast('Made, but not saved: this browser is out of space. Download it now.'); }
    if (tool !== t || $('#make').hidden) toast(`Your ${t.name.toLowerCase()} is ready`);
  } catch (e) {
    if (ac.signal.aborted) results[t.id] = null;
    else { console.error(e); results[t.id] = { error: e.name === 'Friendly' ? e.message : /unreadable|empty|memory/.test(e.message) ? e.message : 'Something went wrong while making this. Try again.', alt: e.alt }; }
  } finally { clearInterval(me.clock); me.done = true; lock?.release().catch(() => {}); drawForm(); if (tool === t && !$('#make').hidden) { drawStage(); if (innerWidth < 900) $('#stage').scrollIntoView({ block: 'start' }); } }
}
const clock = j => { const s = Math.floor((Date.now() - j.started) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function drawStage() {
  cleanup(); cleanup = () => {}; const s = $('#stage'), r = results[tool.id];
  if (job && !job.done && job.tool === tool) return s.replaceChildren(el('div', { className: 'firing' }, el('div', { className: 'bar-run', 'aria-hidden': 'true' }, el('i')), el('p', { id: 'status', className: 'status' }, job.status), el('p', { id: 'clock', className: 'clock', 'aria-hidden': 'true' }, clock(job)), el('button', { className: 'quiet', onclick: job.abort }, 'Cancel')));
  if (r?.error) return s.replaceChildren(el('div', { className: 'oops', role: 'alert' }, el('h2', {}, 'Not made this time'), el('p', {}, r.error), r.alt ? el('button', { className: 'primary', onclick: () => { Object.assign(values[tool.id], r.alt.set); results[tool.id] = null; drawForm(); drawStage(); if (r.alt.wait) $('#form').scrollIntoView({ block: 'start' }); else start(); } }, r.alt.label) : null));
  if (r?.item) { const [node, stop] = show(r.item); cleanup = stop; return s.replaceChildren(node); }
  const last = items.filter(i => i.tool === tool.id).slice(0, 6);
  s.replaceChildren(el('div', { className: 'empty' }, el('span', { className: 'big' }, icon(tool.icon)), el('p', {}, `Your ${tool.name.toLowerCase()} will appear here.`), last.length ? el('div', { className: 'recent' }, last.map(card)) : null));
}

/** Preview + downloads. Returns the node and a function that frees its memory. */
function show(it) {
  const urls = [], url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; }, k = it.view.kind, f = it.files[it.view.file || 0].blob; let view, stop = () => {}, dead = false;
  if (k === 'image') view = el('img', { src: url(f), alt: it.title });
  else if (k === 'video') view = el('video', { src: url(f), controls: true, playsInline: true, loop: true, poster: it.thumb || '' });
  else if (k === 'audio') view = el('div', { className: 'audio' }, icon(TOOLS.find(t => t.id === it.tool).icon), el('audio', { src: url(f), controls: true }));
  else if (k === 'model') { view = el('div', { className: 'viewer', role: 'img', 'aria-label': `3D model: ${it.title}. Drag to turn it.` }); import('./gen/model.js').then(m => m.mountViewer(view, f)).then(x => { if (dead) x(); else stop = x; }).catch(e => { console.error(e); view.textContent = 'The preview could not open, but the files below are fine.'; }); }
  else if (k === 'slides') view = el('div', { className: 'pages', tabIndex: 0 }, it.view.pages.map((p, i) => el('img', { src: url(p), alt: `Slide ${i + 1}`, loading: 'lazy' })));
  else if (k === 'table') { const t = it.view.table; view = el('div', { className: 'table', tabIndex: 0 }, el('table', { dir: 'auto' }, el('thead', {}, el('tr', {}, t.columns.map(c => el('th', {}, c)))), el('tbody', {}, t.rows.map(r => el('tr', {}, r.map(c => el('td', { className: typeof c === 'number' ? 'num' : '' }, String(c)))))))); }
  // Pages written by AI run in a sealed frame with no access to this app or its storage.
  else view = el('iframe', { title: it.title, sandbox: k === 'web' ? 'allow-scripts' : '', srcdoc: it.view.html });
  const node = el('article', { className: 'result' }, el('div', { className: 'view ' + k }, view), el('h2', { dir: 'auto' }, it.title), it.note ? el('p', { className: 'hint' }, it.note) : null,
    el('div', { className: 'downloads' }, it.files.map((x, i) => el('button', { className: i ? 'quiet' : 'primary', onclick: () => download(x.blob, x.name) }, icon('M12 4v11M7 11l5 5 5-5M5 20h14'), `${x.label}`, el('small', {}, size(x.blob.size)))),
      navigator.canShare?.({ files: [new File([it.files[0].blob], it.files[0].name, { type: it.files[0].blob.type })] }) ? el('button', { className: 'quiet', onclick: () => navigator.share({ files: [new File([it.files[0].blob], it.files[0].name, { type: it.files[0].blob.type })] }).catch(() => {}) }, 'Share') : null));
  return [node, () => { dead = true; stop(); urls.forEach(u => URL.revokeObjectURL(u)); }];
}

const card = it => { const t = TOOLS.find(x => x.id === it.tool); return el('button', { type: 'button', className: 'card', onclick: () => open(it) }, el('span', { className: 'pic' }, it.thumb ? el('img', { src: it.thumb, alt: '' }) : icon(t.icon)), el('span', { className: 'name', dir: 'auto' }, it.title), el('small', {}, t.name)); };
function open(it) {
  const [node, stop] = show(it), d = el('dialog', { className: 'sheet', 'aria-label': it.title }), close = () => d.close();
  d.append(el('div', { className: 'bar' }, el('button', { className: 'link danger', onclick: async () => { if (!confirm(`Delete "${it.title}" for good?`)) return; await store.remove(it.id); items = items.filter(x => x !== it); for (const k in results) if (results[k]?.item === it) results[k] = null; close(); count(); drawGrid(); drawStage(); } }, 'Delete'), el('button', { className: 'quiet', onclick: close }, 'Close')), node);
  d.addEventListener('close', () => { stop(); d.remove(); }); d.addEventListener('click', e => { if (e.target === d) close(); }); document.body.append(d); d.showModal();
}
function count() { const c = $('#count'); c.hidden = !items.length; c.textContent = items.length; }
function drawGrid() { $('#zip').hidden = !items.length; $('#grid').replaceChildren(...(items.length ? items.map(card) : [el('p', { className: 'none' }, 'Nothing here yet. ', el('a', { href: '#make' }, 'Make your first thing'))])); }
$('#zip').addEventListener('click', async e => {
  const b = e.currentTarget, was = b.textContent; b.disabled = true; b.textContent = 'Packing…';
  try { const { default: Zip } = await import('jszip'), z = new Zip(); items.forEach((it, i) => it.files.forEach(f => z.file(`${String(items.length - i).padStart(3, '0')}-${slug(it.title)}/${f.name}`, f.blob))); download(await z.generateAsync({ type: 'blob' }), 'make-anything.zip'); }
  catch (x) { console.error(x); toast('Too much to pack at once on this device. Download things one by one.'); } finally { b.disabled = false; b.textContent = was; }
});

function route() {
  const at = ['things', 'settings'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'make';
  for (const id of ['make', 'things', 'settings']) $('#' + id).hidden = id !== at;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + at ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (at === 'things') drawGrid(); if (at === 'settings') { online.load().then(onlineState).catch(() => {}); } if (at === 'make') drawStage(); else { cleanup(); cleanup = () => {}; $('#stage').replaceChildren(); } scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if (job && !job.done) e.preventDefault(); });
const tokenState = () => { $('#token').value = ''; $('#tokenMsg').textContent = getToken() ? 'Connected. Save an empty box to disconnect.' : 'Not connected.'; };
$('#tokenForm').addEventListener('submit', e => { e.preventDefault(); const t = $('#token').value.trim(); if (t && !/^hf_[A-Za-z0-9]{20,}$/.test(t)) { $('#tokenMsg').textContent = 'That does not look like a token. It starts with hf_ and has no spaces.'; return; } setToken(t); tokenState(); });

async function onlineState() {
  const on = online.connected() || online.remembered(); $('#onlineBtn').textContent = on ? 'Sign out' : 'Sign in for free'; $('#onlineMsg').textContent = on ? 'Signed in.' : 'Not signed in.';
  if (on && !$('#settings').hidden) { const a = await online.allowance(); if (a != null) $('#onlineMsg').textContent = `Signed in. ${Math.round(a * 100)}% of this month's free allowance is left.`; }
}
$('#onlineBtn').addEventListener('click', async () => { try { if (online.connected() || online.remembered()) await online.disconnect(); else await online.connect(); } catch (e) { toast(e.message); } onlineState(); drawForm(); });
tokenState(); onlineState(); drawTools(); drawForm(); route();
store.all().then(a => { items = [...items, ...a]; count(); if (!$('#things').hidden) drawGrid(); else if (!results[tool.id] && !(job && !job.done)) drawStage(); }).catch(e => { console.error(e); toast('This browser is blocking storage, so download things right after making them.'); });
