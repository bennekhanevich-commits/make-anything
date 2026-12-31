// GitHub Pages cannot send these two headers, so this adds them. They let the on-device AI use every processor core.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const r = e.request; if (new URL(r.url).origin !== location.origin || (r.cache === 'only-if-cached' && r.mode !== 'same-origin')) return;
  e.respondWith(fetch(r).then(a => { if (!a.status || a.type === 'opaqueredirect') return a; const h = new Headers(a.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response([204, 304].includes(a.status) ? null : a.body, { status: a.status, statusText: a.statusText, headers: h }); }));
});
