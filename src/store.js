// Everything made stays in this browser (IndexedDB). Nothing is uploaded.
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('kiln', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); };
});
const run = async (mode, fn) => {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction('items', mode), q = fn(t.objectStore('items'));
    t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error);
  });
};
export const save = item => { navigator.storage?.persist?.(); return run('readwrite', s => s.put(item)); };
export const all = async () => (await run('readonly', s => s.getAll())).sort((a, b) => b.created - a.created);
export const remove = id => run('readwrite', s => s.delete(id));
