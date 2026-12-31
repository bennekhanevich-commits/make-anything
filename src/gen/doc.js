import { marked } from 'marked';
import { canvas, textBox, wrap, toBlob, dataUrl, fontsReady, thumb, FONT, BODY } from './draw.js';
import { isRtl } from '../util.js';
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = s => String(s || '').replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]{1,3}(\S(?:.*?\S)?)[*_`]{1,3}/g, '$1').replace(/&nbsp;/g, ' ');
/** Flatten Markdown to simple blocks that the PDF and Word writers both understand. */
export function blocks(md) {
  const out = [];
  for (const t of marked.lexer(md)) {
    if (t.type === 'heading') out.push({ k: 'h', level: Math.min(3, t.depth), text: plain(t.text) });
    else if (t.type === 'list') { const add = (l, depth) => l.items.forEach((it, i) => { const sub = it.tokens.filter(x => x.type === 'list'); out.push({ k: 'li', n: l.ordered ? (l.start || 1) + i : 0, depth, text: plain(it.tokens.filter(x => x.type !== 'list').map(x => x.text || '').join(' ')) }); sub.forEach(s => add(s, depth + 1)); }); add(t, 0); }
    else if (t.type === 'table') out.push({ k: 'table', rows: [t.header, ...t.rows].map(r => r.map(c => plain(c.text))) });
    else if (t.type === 'blockquote') out.push({ k: 'q', text: plain(t.text) });
    else if (t.type === 'code') out.push({ k: 'p', text: t.text });
    else if (t.type === 'paragraph' || t.type === 'text') out.push({ k: 'p', text: plain(t.text) });
  }
  return out;
}
export function docHtml(title, md) {
  const rtl = isRtl(md), body = marked.parse(md.replace(/<[^>]*>/g, ''));
  return `<!doctype html><html dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>body{font:17px/1.65 "Segoe UI",system-ui,sans-serif;color:#17262b;background:#fff;max-width:44rem;margin:0 auto;padding:clamp(20px,5vw,56px)}h1{font-size:2em;line-height:1.15}h2{margin-top:1.8em;line-height:1.25}table{border-collapse:collapse;width:100%}td,th{border:1px solid #c5d0d2;padding:.5em .7em;text-align:start}blockquote{margin:1.2em 0;padding:.2em 1em;background:#eef4f2}</style></head><body>${body}</body></html>`;
}
export async function docPdf(md) {
  await fontsReady();
  const { jsPDF } = await import('jspdf'), pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const W = 1240, H = 1754, M = 130, pages = []; let c, x, y;
  const page = () => { [c, x] = canvas(W, H); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); y = M; pages.push(c); };
  const rtl = isRtl(md), need = h => { if (y + h > H - M) page(); };
  const write = (text, size, weight, font, indent, gap, mark) => {
    x.font = `${weight} ${size}px ${font}`; const width = W - M * 2 - indent, lines = wrap(x, text, width), lh = size * (weight === 700 ? 1.2 : 1.5);
    if (weight === 700) need(lh * lines.length + 90);
    lines.forEach((l, i) => {
      need(lh); x.font = `${weight} ${size}px ${font}`; x.fillStyle = '#17262b'; x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left';
      x.fillText(l, rtl ? W - M - indent : M + indent, y + size);
      if (mark && !i) x.fillText(mark, rtl ? W - M - indent + 38 : M + indent - 38, y + size);
      y += lh;
    }); y += gap;
  };
  page();
  for (const b of blocks(md)) {
    if (b.k === 'h') { if (y > M) y += 22; write(b.text, [58, 40, 31][b.level - 1], 700, FONT, 0, 16); }
    else if (b.k === 'li') write(b.text, 27, 500, BODY, 48 + b.depth * 42, 8, b.n ? b.n + '.' : '•');
    else if (b.k === 'table') {
      y += 12; const cols = b.rows[0].length, cw = (W - M * 2) / cols;
      b.rows.forEach((r, ri) => {
        x.font = `${ri ? 500 : 700} 23px ${BODY}`; const cells = r.map(t => wrap(x, t, cw - 28)), h = Math.max(...cells.map(l => l.length)) * 33 + 22; need(h);
        cells.forEach((ls, i) => { const l = rtl ? W - M - (i + 1) * cw : M + i * cw; x.fillStyle = ri ? '#fff' : '#e3eeeb'; x.fillRect(l, y, cw, h); x.strokeStyle = '#b9c8ca'; x.lineWidth = 2; x.strokeRect(l, y, cw, h); x.fillStyle = '#17262b'; x.font = `${ri ? 500 : 700} 23px ${BODY}`; x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left'; ls.forEach((t, k) => x.fillText(t, rtl ? l + cw - 14 : l + 14, y + 36 + k * 33)); });
        y += h;
      }); y += 26;
    } else write(b.text, 27, 500, BODY, b.k === 'q' ? 40 : 0, 18);
  }
  for (let i = 0; i < pages.length; i++) { if (i) pdf.addPage(); pdf.addImage(await dataUrl(await toBlob(pages[i], 'image/jpeg', .92)), 'JPEG', 0, 0, 595.28, 841.89); }
  const [tc, tx] = canvas(W, 930); tx.drawImage(pages[0], 0, 0);
  return { blob: pdf.output('blob'), thumb: await thumb(tc) };
}
export async function docWord(title, md) {
  const D = await import('docx'), rtl = isRtl(md), run = (text, o) => new D.TextRun({ text, rightToLeft: rtl, ...o }), H = [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3];
  const border = { style: D.BorderStyle.SINGLE, size: 4, color: 'B9C8CA' }, borders = { top: border, bottom: border, left: border, right: border };
  let list = 0, prev = '';
  const children = blocks(md).flatMap(b => {
    if (b.n === 1 && b.depth === 0 && prev !== 'n') list++;
    prev = b.n && b.n !== 0 ? (b.k === 'li' ? 'n' : '') : '';
    if (b.k === 'h') return new D.Paragraph({ heading: H[b.level - 1], bidirectional: rtl, spacing: { before: 280, after: 120 }, children: [run(b.text)] });
    if (b.k === 'li') return new D.Paragraph({ bidirectional: rtl, spacing: { after: 80 }, ...(b.n ? { numbering: { reference: 'num', level: Math.min(b.depth, 2), instance: list } } : { bullet: { level: Math.min(b.depth, 2) } }), children: [run(b.text)] });
    if (b.k === 'table') { const n = b.rows[0].length, w = Math.floor(9000 / n); return [new D.Table({ visuallyRightToLeft: rtl, width: { size: w * n, type: D.WidthType.DXA }, columnWidths: Array(n).fill(w), rows: b.rows.map((r, i) => new D.TableRow({ tableHeader: !i, children: r.map(t => new D.TableCell({ borders, width: { size: w, type: D.WidthType.DXA }, margins: { top: 80, bottom: 80, left: 120, right: 120 }, children: [new D.Paragraph({ bidirectional: rtl, children: [run(t, { bold: !i })] })] })) })) }), new D.Paragraph('')]; }
    return new D.Paragraph({ bidirectional: rtl, spacing: { after: 160 }, indent: b.k === 'q' ? { left: 500 } : undefined, children: [run(b.text, { italics: b.k === 'q' })] });
  });
  const lvl = [0, 1, 2].map(level => ({ level, format: D.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: D.AlignmentType.START, style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } } }));
  return D.Packer.toBlob(new D.Document({ title, numbering: { config: [{ reference: 'num', levels: lvl }] }, styles: { default: { document: { run: { font: 'Segoe UI', size: 23 } } } }, sections: [{ children }] }));
}
