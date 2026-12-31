import { canvas, cover, textBox, toBlob, dataUrl, fontsReady, thumb, BODY } from './draw.js';
import { isRtl } from '../util.js';
export const THEMES = {
  glaze: { name: 'Glaze', bg: '#eef4f2', ink: '#17262b', soft: '#40565c', accent: '#1d7f6b', cover: '#17262b', coverInk: '#ffffff' },
  cobalt: { name: 'Cobalt', bg: '#ffffff', ink: '#141c3a', soft: '#444f78', accent: '#2f55e6', cover: '#2446c7', coverInk: '#ffffff' },
  ember: { name: 'Ember', bg: '#1d1a19', ink: '#fff4ea', soft: '#d5c5b8', accent: '#ff8f52', cover: '#ff8f52', coverInk: '#1d1a19' },
};
// One layout in inches (13.333 x 7.5) drives the preview, the PDF and the PowerPoint file.
const W = 13.333, H = 7.5, PX = 120;
function layout(s, i, deck) {
  const rtl = isRtl(s.title + (s.points || []).join('')), pic = !!s.image;
  if (i === 0) return { cover: true, rtl, img: pic && { x: rtl ? 0 : W / 2, y: 0, w: W / 2, h: H }, title: { x: rtl && pic ? W / 2 + .7 : .8, y: 1.5, w: pic ? W / 2 - 1.5 : W - 1.6, h: 3 }, sub: { x: rtl && pic ? W / 2 + .7 : .8, y: 4.75, w: pic ? W / 2 - 1.5 : W - 1.6, h: 1.4 } };
  const tw = pic ? 7 : W - 1.6, x = rtl && pic ? W - .8 - tw : .8;
  return { rtl, img: pic && { x: rtl ? 0 : W - 4.7, y: 0, w: 4.7, h: H }, title: { x, y: .65, w: tw, h: 1.35 }, body: { x, y: 2.3, w: tw, h: 4.4 } };
}
export async function buildDeck(deck, themeKey, wantPdf = true) {
  await fontsReady();
  const T = THEMES[themeKey] || THEMES.glaze, previews = [], slides = [{ title: deck.title, sub: deck.subtitle, image: deck.image, note: '' }, ...deck.slides];
  const [{ default: Pptx }, { jsPDF }] = await Promise.all([import('pptxgenjs'), import('jspdf')]);
  const p = new Pptx(); p.layout = 'LAYOUT_WIDE'; p.title = deck.title;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'in', format: [W, H], compress: true });
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i], L = layout(s, i, deck), ink = L.cover ? T.coverInk : T.ink, bg = L.cover ? T.cover : T.bg;
    const [c, x] = canvas(W * PX, H * PX), at = b => ({ left: b.x * PX, top: b.y * PX, width: b.w * PX, height: b.h * PX });
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    const ps = p.addSlide(); ps.background = { color: bg.slice(1) };
    const hex = k => k.slice(1), al = L.rtl ? 'right' : 'left', font = 'Segoe UI';
    if (L.img) {
      const [ic, ix] = canvas(L.img.w * PX, L.img.h * PX); cover(ix, s.image, 0, 0, ic.width, ic.height); x.drawImage(ic, L.img.x * PX, 0);
      ps.addImage({ data: await dataUrl(await toBlob(ic, 'image/jpeg', .88)), ...L.img, altText: s.title });
    }
    textBox(x, s.title, { ...at(L.title), size: L.cover ? 82 : 58, min: 30, color: ink, valign: L.cover ? 'bottom' : 'middle', lead: 1.06, align: al });
    ps.addText(s.title, { ...L.title, fontSize: L.cover ? 46 : 32, bold: true, color: hex(ink), align: al, valign: L.cover ? 'bottom' : 'middle', fontFace: font, margin: 0, fit: 'shrink', rtlMode: L.rtl });
    if (L.cover && s.sub) { textBox(x, s.sub, { ...at(L.sub), size: 34, min: 22, weight: 500, font: BODY, color: ink, align: al }); ps.addText(s.sub, { ...L.sub, fontSize: 20, color: hex(ink), align: al, valign: 'top', fontFace: font, margin: 0, fit: 'shrink', rtlMode: L.rtl }); }
    if (L.body) {
      const pts = s.points, row = L.body.h / Math.max(4, pts.length);
      pts.forEach((t, k) => {
        const y = L.body.y + k * row, mx = L.rtl ? L.body.x + L.body.w - .12 : L.body.x;
        x.fillStyle = T.accent; x.fillRect(mx * PX, (y + .06) * PX, .12 * PX, (row - .3) * PX);
        ps.addShape('rect', { x: mx, y: y + .06, w: .12, h: row - .3, fill: { color: hex(T.accent) }, line: { color: hex(T.accent), width: 0 } });
        const b = { x: L.rtl ? L.body.x : L.body.x + .4, y, w: L.body.w - .5, h: row - .18 };
        textBox(x, t, { ...at(b), size: 33, min: 18, weight: 500, font: BODY, color: T.soft, valign: 'middle', lead: 1.22, align: al });
        ps.addText(t, { ...b, fontSize: 19, color: hex(T.soft), align: al, valign: 'middle', fontFace: font, margin: 0, fit: 'shrink', rtlMode: L.rtl });
      });
    }
    if (s.note) ps.addNotes(s.note);
    const jpg = await toBlob(c, 'image/jpeg', .9); previews.push(jpg);
    if (i) pdf.addPage([W, H], 'landscape'); pdf.addImage(await dataUrl(jpg), 'JPEG', 0, 0, W, H);
    if (i === 0) deck.thumb = await thumb(c, true);
  }
  return { pptx: await p.write({ outputType: 'blob' }), pdf: pdf.output('blob'), previews, thumb: deck.thumb };
}
