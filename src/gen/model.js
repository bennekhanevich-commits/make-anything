import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { rng, reliefMesh, isRtl } from '../util.js';
import { canvas, cover, fontsReady, FONT } from './draw.js';

const mat = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, ...o });
function put(g, geo, c, p = [0, 0, 0], r = [0, 0, 0], o) { const m = new THREE.Mesh(geo, c.isMaterial ? c : mat(c, o)); m.position.set(...p); m.rotation.set(...r); g.add(m); return m; }
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n = 40) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 40, 28).scale(x, y, z), cone = (r, h, n = 40) => new THREE.ConeGeometry(r, h, n), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 10, 24);
const turn = pts => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72);
const both = f => { f(1); f(-1); };

/** A tube with both ends filled, so slicers see a solid. */
function closedTube(curve, seg, r, sides) {
  const t = new THREE.TubeGeometry(curve, seg, r, sides), p = [...t.attributes.position.array], idx = [...t.index.array], last = seg * (sides + 1), g = new THREE.BufferGeometry();
  for (const [ring, at, flip] of [[0, 0, false], [last, 1, true]]) { const c = p.length / 3; p.push(...curve.getPoint(at).toArray()); for (let i = 0; i < sides; i++) { const a = ring + i, b = a + 1; idx.push(c, ...(flip ? [b, a] : [a, b])); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const KIT = {
  vase(g, r, c) { const a = .7 + r() * .6, b = .35 + r() * .35, k = r() * 6, out = [], inn = []; for (let i = 0; i <= 36; i++) { const t = i / 36, rad = b + (a - b) * Math.sin(t * Math.PI * (.75 + r.shape)) ** 2 + .05 * Math.sin(t * 9 + k) + .12 * t * t; out.push([rad, t * 3]); if (t > .05) inn.unshift([Math.max(.1, rad - .12), t * 3]); } put(g, turn([[0, 0], ...out, ...inn, [0, .15]]), mat(c, { roughness: .25, side: THREE.DoubleSide })); },
  rocket(g, r, c) { put(g, turn([[0, .3], [.45, .3], [.62, .8], [.7, 1.6], [.64, 2.5], [.42, 3.3], [.16, 3.85], [0, 4]]), '#f1f3f2'); put(g, turn([[0, 3.2], [.455, 3.2], [.18, 3.86], [0, 4.03]]), c); put(g, cyl(.3, .44, .34), '#39474c', [0, .2, 0]); const n = 3 + Math.floor(r() * 2); for (let i = 0; i < n; i++) { const s = new THREE.Shape([[.4, .55], [.65, 1.35], [1.25, .4], [1.25, 0], [.95, .25]].map(p => new THREE.Vector2(...p))), f = new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: false }).translate(0, 0, -.06); put(g, f, c, [0, 0, 0], [0, i * Math.PI * 2 / n + .4, 0]); } put(g, new THREE.TorusGeometry(.26, .06, 16, 40), c, [0, 2.35, .62], [-.08, 0, 0]); put(g, ball(.25, 1, 1, .4), '#6fc3e8', [0, 2.35, .6], [0, 0, 0], { roughness: .1 }); put(g, cyl(.71, .705, .12), c, [0, 1.6, 0]); },
  robot(g, r, c) { put(g, box(1.5, 1.6, 1), c, [0, 1.9, 0]); put(g, box(.9, .6, .1), '#24343a', [0, 2.1, .5]); for (let i = 0; i < 3; i++) put(g, ball(.09), ['#ff8f52', '#ffd166', '#8fd3b6'][i], [-.28 + i * .28, 2.1, .56]); put(g, cyl(.22, .22, .35), '#7d8c91', [0, 2.8, 0]); const h = r() < .5; put(g, h ? box(1.3, .95, .95) : cyl(.68, .68, .95), c, [0, 3.35, 0]); both(s => { put(g, ball(.17), '#fdf6e3', [s * .3, 3.42, h ? .46 : .6]); put(g, ball(.08), '#111a1d', [s * .3, 3.42, h ? .6 : .74]); put(g, ball(.24), '#7d8c91', [s * .85, 2.45, 0]); put(g, cap(.17, .8), c, [s * .98, 1.9, 0], [0, 0, s * .12]); put(g, closedTube(new THREE.CatmullRomCurve3(Array.from({ length: 10 }, (_, i) => new THREE.Vector3(Math.cos(i * .51) * .2, Math.sin(i * .51) * .2, 0))), 28, .08, 14), '#7d8c91', [s * 1.06, 1.22, 0], [0, 0, 2.4]); put(g, cyl(.2, .2, .9), '#7d8c91', [s * .4, .75, 0]); put(g, box(.55, .32, .85), '#24343a', [s * .4, .16, .1]); }); put(g, cyl(.05, .05, .5), '#7d8c91', [0, 4, 0]); put(g, ball(.14), '#ff8f52', [0, 4.3, 0]); },
  cat(g, r, c) { const w = '#fff6ea'; put(g, ball(1, .85, 1.05, .9), c, [0, 1.05, 0]); put(g, ball(.62, .85, 1.1, .6), w, [0, 1, .52]); put(g, ball(.8, 1.05, .9, .92), c, [0, 2.45, .2]); put(g, ball(.36, 1.15, .7, .8), w, [0, 2.2, .75]); put(g, ball(.09, 1.3, .8, 1), '#e8788a', [0, 2.36, 1.02]); both(s => { put(g, cone(.32, .62, 4), c, [s * .48, 3.18, .15], [0, Math.PI / 4, -s * .28]); put(g, cone(.18, .4, 4), '#f2b3b9', [s * .47, 3.13, .27], [.1, Math.PI / 4, -s * .28]); put(g, ball(.15, .8, 1.15, .6), '#1b2a2f', [s * .33, 2.58, .84]); put(g, ball(.045), '#fff', [s * .3, 2.65, .94]); put(g, cap(.2, .75), c, [s * .36, .55, .72], [.12, 0, 0]); put(g, ball(.26, 1, .65, 1.3), w, [s * .36, .17, .9]); put(g, ball(.48, .7, 1, 1.1), c, [s * .7, .48, .1]); }); const cu = new THREE.CatmullRomCurve3([[0, .3, -.7], [.7, .25, -1.1], [1.25, .7, -.9], [1.15, 1.4, -.8], [1.45 + r() * .2, 1.9, -.8]].map(p => new THREE.Vector3(...p))); put(g, closedTube(cu, 60, .16, 18), c); put(g, ball(.17), w, cu.getPoint(1).toArray()); },
  house(g, r, c) { const h = 1.6 + r() * .5; put(g, box(2.6, h, 2.2), '#f4ead9', [0, h / 2 + .1, 0]); put(g, box(3.2, .2, 2.8), '#7fa86b', [0, .05, 0]); const s = new THREE.Shape([[-1.6, 0], [1.6, 0], [0, 1.25]].map(p => new THREE.Vector2(...p))); put(g, new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false }), c, [0, h + .08, -1.3]); put(g, box(.32, 1, .32), '#a4573d', [.8, h + .95, -.4]); put(g, box(.55, 1, .1), c, [0, .65, 1.1]); put(g, ball(.05), '#ffd166', [.17, .65, 1.18]); both(k => { put(g, box(.56, .56, .1), '#fff', [k * .82, h * .6, 1.1]); put(g, box(.44, .44, .12), '#7fc4de', [k * .82, h * .6, 1.11]); put(g, box(.05, .44, .15), '#fff', [k * .82, h * .6, 1.11]); put(g, box(.44, .05, .15), '#fff', [k * .82, h * .6, 1.11]); }); },
  car(g, r, c) { const s = new THREE.Shape(), lo = r() * .25; s.moveTo(-2, .45); s.lineTo(2, .45); s.quadraticCurveTo(2.15, .95, 1.9, 1.1); s.lineTo(1.05, 1.22); s.lineTo(.45, 1.85 - lo); s.lineTo(-.95, 1.9 - lo); s.lineTo(-1.6, 1.25); s.lineTo(-2, 1.15); s.lineTo(-2, .45); const e = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelSize: .1, bevelThickness: .1, bevelSegments: 5 }).translate(0, 0, -.75); put(g, e, mat(c, { roughness: .25, metalness: .2 })); const w = new THREE.Shape([[-.85, 1.27], [.72, 1.27], [.34, 1.74 - lo], [-.86, 1.78 - lo]].map(p => new THREE.Vector2(...p))); put(g, new THREE.ExtrudeGeometry(w, { depth: 1.76, bevelEnabled: false }).translate(0, 0, -.88), mat('#22343c', { roughness: .1 })); put(g, box(.07, .6, 1.78), c, [-.1, 1.5, 0]); both(z => { [-1.2, 1.2].forEach(x => { put(g, cyl(.45, .45, .34), '#1a2124', [x, .45, z * .78], [Math.PI / 2, 0, 0]); put(g, cyl(.25, .25, .38), '#cfd8da', [x, .45, z * .78], [Math.PI / 2, 0, 0]); }); put(g, ball(.15, .5, 1, 1), '#fff3c4', [2.08, .85, z * .5]); put(g, box(.08, .16, .34), '#d63a2f', [-2.1, .95, z * .5]); }); },
  tree(g, r, c) { put(g, cyl(.16, .3, 1.8, 14), '#8a5a3b', [0, .9, 0]); const m = mat(c, { roughness: .9, flatShading: true }); if (r() < .45) for (let i = 0; i < 4; i++) put(g, cone(1.25 - i * .24, 1.2, 9), m, [0, 1.6 + i * .65, 0], [0, i * .5, 0]); else for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i ? .62 : 0; put(g, new THREE.IcosahedronGeometry(.65 + r() * .28, 1), m, [Math.cos(a) * d, 2.3 + r() * .9, Math.sin(a) * d], [r() * 3, r() * 3, 0]); } put(g, cyl(.9, 1, .18, 28), '#8fb36a', [0, .02, 0]); },
  gem(g, r, c) { const n = 6 + Math.floor(r() * 5), k = .55 + r() * .3; put(g, new THREE.LatheGeometry([[0, 0], [1.3, 1.6], [1.3, 1.7], [k, 2.3], [0, 2.3]].map(p => new THREE.Vector2(...p)), n).toNonIndexed(), mat(c, { roughness: .08, metalness: .15, flatShading: true })); },
};
export function kit(name, color, seed) { const r = rng(seed); r.shape = r() * .6; const g = new THREE.Group(); KIT[name](g, r, color); return g; }

function gridModel(c, heights, widthMm, base, depth, colorAt) {
  const { pos, idx, px } = reliefMesh(heights, c.width, c.height, widthMm, base, depth), geo = new THREE.BufferGeometry(), col = new Float32Array(pos.length), k = new THREE.Color();
  px.forEach((p, i) => { colorAt(k, p); col.set([k.r, k.g, k.b], i * 3); });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }))); return g;
}
/** Picture -> raised plaque you can 3D print. Bright areas stand up (or the reverse). */
export function relief(img, { depth = 5, invert = false, map = null }) {
  const s = 230 / Math.max(img.width, img.height), [c, x] = canvas(Math.round(img.width * s), Math.round(img.height * s)); x.filter = 'blur(.7px)'; cover(x, img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height; let lo = 1, hi = 0; const h = new Float32Array(n);
  let g = d; if (map) { const [mc, mx] = canvas(c.width, c.height); mx.filter = 'blur(1px)'; mx.drawImage(map, 0, 0, c.width, c.height); g = mx.getImageData(0, 0, c.width, c.height).data; }
  for (let i = 0; i < n; i++) { h[i] = (g[i * 4] * .3 + g[i * 4 + 1] * .59 + g[i * 4 + 2] * .11) / 255; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  for (let i = 0; i < n; i++) { h[i] = (h[i] - lo) / (hi - lo || 1); if (invert) h[i] = 1 - h[i]; }
  return gridModel(c, h, c.width >= c.height ? 100 : 100 * c.width / c.height, 2, depth, (k, p) => k.setRGB(d[p * 4] / 255, d[p * 4 + 1] / 255, d[p * 4 + 2] / 255, THREE.SRGBColorSpace));
}
/** Any text, any language -> raised sign. */
export async function sign(text, color, hole) {
  await fontsReady(); const [, mx] = canvas(8, 8), f = `800 84px ${FONT}`; mx.font = f; const tw = Math.min(900, Math.ceil(mx.measureText(text).width)), side = hole ? 62 : 34;
  const [c, x] = canvas(tw + side + 34, 134); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.font = f; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = isRtl(text) ? 'rtl' : 'ltr'; x.fillText(text, side + tw / 2, 70, tw);
  if (hole) { x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(32, 67, 17, 0, 7); x.stroke(); }
  const d = x.getImageData(0, 0, c.width, c.height).data, h = Float32Array.from({ length: c.width * c.height }, (_, i) => Math.min(1, Math.max(0, (d[i * 4] / 255 - .3) * 2.5)));
  const top = new THREE.Color(color), under = new THREE.Color('#f4f6f5');
  const g = gridModel(c, h, Math.min(160, c.width * .22), 2.4, 2.6, (k, p) => k.copy(h[p] > .5 ? top : under));
  if (hole) { // Cut a real hole: drop the faces inside the ring and join front to back.
    const geo = g.children[0].geometry, src = geo.index.array, W = c.width, N = W * c.height, inside = v => { const p = v % N; return (p % W - 32) ** 2 + (Math.floor(p / W) - 67) ** 2 < 144; }, keep = [], edges = new Map();
    for (let i = 0; i < src.length; i += 3) { const t = [src[i], src[i + 1], src[i + 2]]; if (t.some(inside)) { if (t[0] < N && t[1] < N && t[2] < N) for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], back = b + '_' + a; edges.has(back) ? edges.delete(back) : edges.set(a + '_' + b, [a, b]); } } else keep.push(...t); }
    for (const [a, b] of edges.values()) keep.push(a, b, a + N, b, b + N, a + N);
    geo.setIndex(keep); geo.computeVertexNormals();
  }
  return g;
}

/** Stand on the floor, centred, longest side = 1. */
function normalise(o) { const b = new THREE.Box3().setFromObject(o, true), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = 1 / Math.max(s.x, s.y, s.z), w = new THREE.Group(); o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); w.add(o); w.scale.setScalar(k); w.updateMatrixWorld(true); return w; }
export const loadGlb = async blob => (await new GLTFLoader().parseAsync(await blob.arrayBuffer(), '')).scene;
export async function exportAll(obj, sizeMm) {
  const n = normalise(obj), glb = new Blob([await new GLTFExporter().parseAsync(n, { binary: true })], { type: 'model/gltf-binary' });
  const p = new THREE.Group(); p.add(n); p.rotation.x = Math.PI / 2; p.scale.setScalar(sizeMm); p.updateMatrixWorld(true); // printers use Z up, in mm
  const stl = new Blob([new STLExporter().parse(p, { binary: true })], { type: 'model/stl' });
  p.remove(n); n.updateMatrixWorld(true); const objf = new Blob([new OBJExporter().parse(n)], { type: 'model/obj' });
  return { glb, stl, obj: objf, thumb: snapshot(n) };
}
function scene() { const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#9fb0b2', 1.9)); const k = new THREE.DirectionalLight('#fff4e6', 2.6); k.position.set(2, 3, 2.5); s.add(k); const f = new THREE.DirectionalLight('#cfe4ff', .9); f.position.set(-3, 1, -1); s.add(f); return s; }
function frame(cam, o, aspect) { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, half = Math.min(cam.fov / 2 * Math.PI / 180, Math.atan(Math.tan(cam.fov / 2 * Math.PI / 180) * aspect)), d = r / Math.sin(half) * 1.03; cam.position.copy(c).add(new THREE.Vector3(.5, .32, .85).normalize().multiplyScalar(d)); cam.lookAt(c); return c; }
function snapshot(o) { const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(320, 240, false); const s = scene(); s.background = new THREE.Color('#dfe8e8'); const old = o.parent; s.add(o); const cam = new THREE.PerspectiveCamera(32, 4 / 3, .01, 50); frame(cam, o, 4 / 3); r.render(s, cam); const u = r.domElement.toDataURL('image/jpeg', .85); s.remove(o); old?.add(o); r.dispose(); r.forceContextLoss(); return u; }
export async function mountViewer(el, blob) {
  const o = normalise(await loadGlb(blob)), r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), s = scene(), cam = new THREE.PerspectiveCamera(32, 1, .01, 50); r.setPixelRatio(Math.min(2, devicePixelRatio)); s.add(o); el.append(r.domElement);
  const c = new OrbitControls(cam, r.domElement); c.enableDamping = true; c.enablePan = false; c.minDistance = .8; c.maxDistance = 7; c.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; c.autoRotateSpeed = 1.6; c.addEventListener('start', () => { c.autoRotate = false; });
  let first = true; const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; if (first) { c.target.copy(frame(cam, o, w / h)); first = false; } cam.updateProjectionMatrix(); r.render(s, cam); };
  const ro = new ResizeObserver(size); ro.observe(el); size(); r.setAnimationLoop(() => { c.update(); r.render(s, cam); });
  return () => { ro.disconnect(); r.setAnimationLoop(null); c.dispose(); s.traverse(m => { m.geometry?.dispose(); }); r.dispose(); r.forceContextLoss(); r.domElement.remove(); };
}
