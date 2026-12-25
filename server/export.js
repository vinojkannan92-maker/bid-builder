// Turn a draft into a PowerPoint deck, Word document, PDF or Excel workbook,
// in the company's colours and with its logo.
const PptxGenJS = require('pptxgenjs');
const docx = require('docx');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');

const KIND_LABEL = { bid: 'Bid response', sow: 'Statement of Work', custom: 'Document' };
const hex = (c, d = '0A2540') => (/^#?[0-9a-f]{6}$/i.test(c || '') ? c.replace('#', '').toUpperCase() : d);
const usd = (n) => (n >= 1e6 ? '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : '$' + Math.round(n || 0));
const fmtVal = (v, u) => (u === '$' ? usd(v) : u === '%' ? Math.round(v) + '%' : String(Math.round(v * 10) / 10));
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

function parseLogo(dataUrl) {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(dataUrl || '');
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  const type = m[1].toLowerCase().startsWith('jp') ? 'jpg' : 'png';
  let w = 300, h = 100;
  try {
    if (type === 'png') { w = buf.readUInt32BE(16); h = buf.readUInt32BE(20); }
    else { let i = 2; while (i < buf.length) { if (buf[i] !== 0xff) break; const mk = buf[i + 1], len = buf.readUInt16BE(i + 2); if (mk >= 0xc0 && mk <= 0xc3) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; } i += 2 + len; } }
  } catch (_) { /* keep defaults */ }
  return { buf, type, w, h, b64: m[2], mime: type === 'jpg' ? 'image/jpeg' : 'image/png' };
}
const fit = (lg, maxW, maxH) => { const r = Math.min(maxW / lg.w, maxH / lg.h); return { w: lg.w * r, h: lg.h * r }; };

// Split a section body into paragraphs and bullet points.
function blocks(body) {
  return String(body || '').split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const b = /^([•\-*–]|\d+[.)])\s+(.*)$/.exec(l);
    return b ? { bullet: true, num: /^\d/.test(b[1]) ? b[1] : null, text: b[2] } : { bullet: false, text: l };
  });
}

function meta(r, ws) {
  const p = r.prop || {};
  return {
    title: p.title || r.name, kind: KIND_LABEL[r.kind || 'bid'], company: (ws && ws.company) || '', customer: r.customer || '',
    color: hex(ws && ws.brand && ws.brand.color), accent: hex(ws && ws.brand && ws.brand.accent, 'FF5C8A'),
    logo: parseLogo(ws && ws.brand && ws.brand.logo), sections: p.sections || [], team: (p.team || []).filter((m) => !/not proposed/i.test(m.role || '')),
    pricing: p.pricing || {}, compliance: p.compliance || [], rationale: p.rationale || {}, deadline: r.deadline || '',
  };
}

// ─────────────────────────── PowerPoint ───────────────────────────
async function toPptx(r, ws) {
  const m = meta(r, ws);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  pptx.title = m.title; pptx.company = m.company; pptx.author = m.company;
  const W = 13.33, FONT = 'Calibri';
  const logoOn = (s, x, y, mw, mh) => { if (!m.logo) return; const d = fit(m.logo, mw, mh); s.addImage({ data: `${m.logo.mime};base64,${m.logo.b64}`, x: x + (mw - d.w), y, w: d.w, h: d.h }); };
  const frame = (s, title, n) => {
    s.background = { color: 'FFFFFF' };
    s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.12, fill: { color: m.color }, line: { color: m.color } });
    s.addText(title, { x: 0.6, y: 0.35, w: W - 3.2, h: 0.9, fontFace: FONT, fontSize: 28, bold: true, color: m.color, valign: 'middle' });
    logoOn(s, W - 2.4, 0.4, 1.8, 0.7);
    s.addShape(pptx.ShapeType.line, { x: 0.6, y: 1.3, w: W - 1.2, h: 0, line: { color: 'D9E2EC', width: 1 } });
    s.addText([{ text: m.company || '', options: { color: '6A7F96' } }, { text: n ? `   ${n}` : '', options: { color: m.accent, bold: true } }], { x: 0.6, y: 7.0, w: W - 1.2, h: 0.3, fontFace: FONT, fontSize: 10, align: 'right' });
  };

  // Title slide
  let s = pptx.addSlide();
  s.background = { color: m.color };
  if (m.logo) { const d = fit(m.logo, 2.6, 1.1); s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 0.6, w: d.w + 0.4, h: d.h + 0.3, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' }, rectRadius: 0.08 }); s.addImage({ data: `${m.logo.mime};base64,${m.logo.b64}`, x: 0.8, y: 0.75, w: d.w, h: d.h }); }
  s.addText(m.kind.toUpperCase(), { x: 0.6, y: 2.4, w: 10, h: 0.4, fontFace: FONT, fontSize: 14, color: 'BFD7EE', charSpacing: 2 });
  s.addText(m.title, { x: 0.6, y: 2.8, w: 11.5, h: 2.0, fontFace: FONT, fontSize: 40, bold: true, color: 'FFFFFF', valign: 'top', fit: 'shrink' });
  s.addText([m.customer && { text: 'Prepared for ' + m.customer, options: { breakLine: true } }, { text: (m.company ? m.company + ' · ' : '') + today() }].filter(Boolean), { x: 0.6, y: 5.6, w: 11, h: 0.9, fontFace: FONT, fontSize: 16, color: 'DCE8F5' });
  s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 5.35, w: 1.4, h: 0.08, fill: { color: m.accent }, line: { color: m.accent } });

  // Agenda
  s = pptx.addSlide(); frame(s, 'Agenda', 2);
  s.addText(m.sections.map((x, i) => ({ text: `${String(i + 1).padStart(2, '0')}   ${x.title}`, options: { breakLine: true } })), { x: 0.9, y: 1.6, w: 11.5, h: 5.2, fontFace: FONT, fontSize: 20, color: '13263D', valign: 'top', paraSpaceAfter: 10, fit: 'shrink' });

  let n = 3;
  for (const sec of m.sections) {
    const bl = blocks(sec.body), hasChart = sec.chart && Array.isArray(sec.chart.values) && sec.chart.values.length;
    // Long sections continue on extra slides.
    const pages = []; let cur = [], len = 0, max = hasChart ? 650 : 1100;
    for (const b of bl) { if (len + b.text.length > max && cur.length) { pages.push(cur); cur = []; len = 0; max = 1100; } cur.push(b); len += b.text.length; }
    if (cur.length || !pages.length) pages.push(cur);
    pages.forEach((pg, pi) => {
      s = pptx.addSlide(); frame(s, sec.title + (pi ? ' (continued)' : ''), n++);
      const chartHere = hasChart && pi === 0;
      const tw = chartHere ? 6.6 : W - 1.2;
      // The opening sentence of a section is its key message: set it larger.
      s.addText(pg.map((b, k) => ({ text: b.text, options: { bullet: b.bullet ? (b.num ? { type: 'number' } : { code: '25CF', indent: 18 }) : false, breakLine: true, color: k === 0 && pi === 0 && !b.bullet ? m.color : '13263D', fontSize: k === 0 && pi === 0 && !b.bullet ? 22 : 18, bold: k === 0 && pi === 0 && !b.bullet } })), { x: 0.6, y: 1.6, w: tw, h: 5.2, fontFace: FONT, valign: 'top', paraSpaceAfter: 12, fit: 'shrink' });
      if (chartHere) {
        const c = sec.chart, type = c.type === 'pie' ? pptx.ChartType.doughnut : c.type === 'line' ? pptx.ChartType.line : pptx.ChartType.bar;
        const colors = [m.color, m.accent, '3FA9E6', '7FB3D5', 'C2185B', '9AA9B8', '1F6FB2'];
        s.addChart(type, [{ name: c.title || '', labels: (c.labels || []).map(String), values: c.values.map((v) => +v || 0) }], {
          x: 7.4, y: 1.6, w: 5.4, h: 4.9, chartColors: colors, showTitle: true, title: c.title || '', titleFontSize: 14, titleColor: '13263D',
          showLegend: c.type === 'pie', legendPos: 'b', legendFontSize: 11, showValue: c.type !== 'pie', showPercent: c.type === 'pie', dataLabelFontSize: 10,
          barDir: 'bar', holeSize: 55, lineSize: 3, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
          dataLabelFormatCode: c.type === 'pie' ? '0%' : c.unit === '$' ? '$#,##0' : c.unit === '%' ? '0"%"' : '#,##0',
          valAxisLabelFormatCode: c.unit === '$' ? '$#,##0' : '#,##0', dataLabelColor: c.type === 'pie' ? 'FFFFFF' : '13263D',
        });
      }
    });
  }

  if (m.team.length) {
    s = pptx.addSlide(); frame(s, 'Proposed team', n++);
    const rows = [[{ text: 'Name', options: { bold: true, color: 'FFFFFF', fill: { color: m.color } } }, { text: 'Role', options: { bold: true, color: 'FFFFFF', fill: { color: m.color } } }, { text: 'Why them', options: { bold: true, color: 'FFFFFF', fill: { color: m.color } } }]]
      .concat(m.team.slice(0, 10).map((t) => [t.name, t.role, t.why].map((x) => ({ text: String(x || '') }))));
    s.addTable(rows, { x: 0.6, y: 1.55, w: W - 1.2, colW: [2.6, 3.0, W - 1.2 - 5.6], fontFace: FONT, fontSize: 13, color: '13263D', border: { type: 'solid', color: 'D9E2EC', pt: 1 }, autoPage: true, autoPageRepeatHeader: true });
  }
  if ((m.pricing.strategies || []).length) {
    s = pptx.addSlide(); frame(s, 'How we deliver at ' + (m.pricing.suggested_price ? usd(m.pricing.suggested_price) : 'this price'), n++);
    const rows = [['Lever', 'How', 'Saves'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: m.color } } }))].concat(m.pricing.strategies.map((x) => [x.lever, x.how, x.saves].map((t) => ({ text: String(t || '') }))));
    s.addTable(rows, { x: 0.6, y: 1.55, w: W - 1.2, colW: [3.0, W - 1.2 - 4.6, 1.6], fontFace: FONT, fontSize: 13, color: '13263D', border: { type: 'solid', color: 'D9E2EC', pt: 1 }, autoPage: true });
  }
  if (m.compliance.length && r.kind !== 'sow') {
    s = pptx.addSlide(); frame(s, 'Compliance matrix', n++);
    const rows = [['Requirement', 'Answered in', 'Status'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: m.color } } }))].concat(m.compliance.map((c) => [c.req, c.where, c.status === 'met' ? 'Met' : c.status === 'partial' ? 'Partial' : 'Gap'].map((t) => ({ text: String(t || '') }))));
    s.addTable(rows, { x: 0.6, y: 1.55, w: W - 1.2, colW: [W - 1.2 - 5.2, 3.6, 1.6], fontFace: FONT, fontSize: 12, color: '13263D', border: { type: 'solid', color: 'D9E2EC', pt: 1 }, autoPage: true, autoPageRepeatHeader: true });
  }
  // Closing
  s = pptx.addSlide(); s.background = { color: m.color };
  s.addText('Thank you', { x: 0.6, y: 2.6, w: 12, h: 1.2, fontFace: FONT, fontSize: 48, bold: true, color: 'FFFFFF' });
  s.addText(m.company || '', { x: 0.6, y: 3.8, w: 12, h: 0.6, fontFace: FONT, fontSize: 20, color: 'DCE8F5' });
  if (m.logo) { const d = fit(m.logo, 2.6, 1.1); s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 5.0, w: d.w + 0.4, h: d.h + 0.3, fill: { color: 'FFFFFF' }, line: { color: 'FFFFFF' }, rectRadius: 0.08 }); s.addImage({ data: `${m.logo.mime};base64,${m.logo.b64}`, x: 0.8, y: 5.15, w: d.w, h: d.h }); }

  return pptx.write({ outputType: 'nodebuffer' });
}

// ─────────────────────────── Word ───────────────────────────
async function toDocx(r, ws) {
  const m = meta(r, ws);
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ImageRun, AlignmentType, ShadingType, Footer, PageNumber, LevelFormat, BorderStyle } = docx;
  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: 'D9E2EC' };
  const table = (head, rows, widths) => new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ tableHeader: true, children: head.map((h, i) => new TableCell({ width: { size: widths[i], type: WidthType.PERCENTAGE }, shading: { type: ShadingType.CLEAR, fill: m.color, color: 'auto' }, children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF' })] })] })) })]
      .concat(rows.map((r2) => new TableRow({ children: r2.map((c, i) => new TableCell({ width: { size: widths[i], type: WidthType.PERCENTAGE }, borders: { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder }, children: [new Paragraph({ children: [new TextRun(String(c ?? ''))] })] })) }))),
  });
  const kids = [];
  if (m.logo) { const d = fit(m.logo, 220, 90); kids.push(new Paragraph({ children: [new ImageRun({ type: m.logo.type, data: m.logo.buf, transformation: { width: Math.round(d.w), height: Math.round(d.h) } })], spacing: { after: 600 } })); }
  kids.push(new Paragraph({ children: [new TextRun({ text: m.kind.toUpperCase(), color: m.accent, bold: true, size: 22 })], spacing: { before: 1200 } }));
  kids.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: m.title, color: m.color })] }));
  if (m.customer) kids.push(new Paragraph({ children: [new TextRun({ text: 'Prepared for ' + m.customer, size: 28 })] }));
  kids.push(new Paragraph({ children: [new TextRun({ text: (m.company ? m.company + ' · ' : '') + today(), color: '6A7F96', size: 24 })], pageBreakBefore: false, spacing: { after: 400 } }));
  m.sections.forEach((sec, i) => {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: i === 0, children: [new TextRun({ text: sec.title, color: m.color })] }));
    for (const b of blocks(sec.body)) kids.push(new Paragraph(b.bullet ? { numbering: { reference: b.num ? 'nums' : 'bullets', level: 0 }, children: [new TextRun(b.text)] } : { children: [new TextRun(b.text)], spacing: { after: 160 } }));
    const c = sec.chart;
    if (c && Array.isArray(c.values) && c.values.length) {
      kids.push(new Paragraph({ children: [new TextRun({ text: c.title || 'Figures', bold: true, color: m.color })], spacing: { before: 200, after: 80 } }));
      const tot = c.values.reduce((a, v) => a + (+v || 0), 0) || 1;
      kids.push(table(['Item', 'Value'].concat(c.type === 'pie' ? ['Share'] : []), c.values.map((v, k) => [String((c.labels || [])[k] || ''), fmtVal(+v || 0, c.unit)].concat(c.type === 'pie' ? [Math.round((+v || 0) / tot * 100) + '%'] : [])), c.type === 'pie' ? [55, 25, 20] : [65, 35]));
    }
  });
  if (m.team.length) { kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Proposed team', color: m.color })] })); kids.push(table(['Name', 'Role', 'Why them'], m.team.map((t) => [t.name, t.role, t.why]), [22, 25, 53])); }
  if ((m.pricing.strategies || []).length) { kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Pricing approach', color: m.color })] })); kids.push(table(['Lever', 'How', 'Saves'], m.pricing.strategies.map((x) => [x.lever, x.how, x.saves]), [25, 60, 15])); }
  if (m.compliance.length && r.kind !== 'sow') { kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: 'Compliance matrix', color: m.color })] })); kids.push(table(['Requirement', 'Answered in', 'Status'], m.compliance.map((c) => [c.req, c.where, c.status]), [55, 30, 15])); }

  const doc = new Document({
    creator: m.company || 'Bid Builder', title: m.title,
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } }, paragraphStyles: [{ id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { size: 32, bold: true, font: 'Calibri' }, paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 0 } }, { id: 'Title', name: 'Title', basedOn: 'Normal', run: { size: 56, bold: true, font: 'Calibri' }, paragraph: { spacing: { after: 200 } } }] },
    numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }, { reference: 'nums', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }] },
    sections: [{ properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } } }, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: (m.company ? m.company + '   ' : ''), color: '6A7F96', size: 18 }), new TextRun({ children: [PageNumber.CURRENT], color: '6A7F96', size: 18 })] })] }) }, children: kids }],
  });
  return Packer.toBuffer(doc);
}

// ─────────────────────────── PDF ───────────────────────────
const PDF_MAP = { '→': '->', '←': '<-', '↔': '<->', '≥': '>=', '≤': '<=', '≈': '~', '×': 'x', '✓': 'v', '✔': 'v', '★': '*', '\u00a0': ' ' };
const pdfSafe = (t) => String(t ?? '').replace(/[→←↔≥≤≈×✓✔★\u00a0]/g, (c) => PDF_MAP[c]).replace(/[^\x00-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '');
function toPdf(r, ws) {
  const m0 = meta(r, ws);
  const clean = (o) => (typeof o === 'string' ? pdfSafe(o) : Array.isArray(o) ? o.map(clean) : o && typeof o === 'object' && !Buffer.isBuffer(o) && !(o.buf) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, clean(v)])) : o);
  const m = { ...clean({ ...m0, logo: null }), logo: m0.logo };
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'LETTER', margins: { top: 64, bottom: 64, left: 64, right: 64 }, info: { Title: m.title, Author: m.company }, bufferPages: true });
    const out = []; doc.on('data', (c) => out.push(c)); doc.on('end', () => resolve(Buffer.concat(out))); doc.on('error', reject);
    const C = '#' + m.color, A = '#' + m.accent, INK = '#13263D', MUTE = '#6A7F96', L = 64, R = doc.page.width - 64, WIDTH = R - L;
    // Cover
    doc.rect(0, 0, doc.page.width, doc.page.height).fill(C);
    if (m.logo) { const d = fit(m.logo, 180, 70); doc.roundedRect(L - 10, 60, d.w + 20, d.h + 20, 6).fill('#FFFFFF'); doc.image(m.logo.buf, L, 70, { width: d.w, height: d.h }); }
    doc.fillColor('#BFD7EE').font('Helvetica-Bold').fontSize(12).text(m.kind.toUpperCase(), L, 300, { characterSpacing: 2 });
    doc.fillColor('#FFFFFF').fontSize(32).text(m.title, L, 324, { width: WIDTH });
    doc.rect(L, doc.y + 18, 80, 5).fill(A);
    doc.fillColor('#DCE8F5').font('Helvetica').fontSize(14).text([m.customer && 'Prepared for ' + m.customer, (m.company ? m.company + ' · ' : '') + today()].filter(Boolean).join('\n'), L, doc.y + 40, { width: WIDTH });
    const heading = (t) => { if (doc.y > doc.page.height - 160) doc.addPage(); doc.moveDown(0.6); doc.fillColor(C).font('Helvetica-Bold').fontSize(18).text(t, L, doc.y, { width: WIDTH }); doc.moveTo(L, doc.y + 4).lineTo(R, doc.y + 4).strokeColor('#D9E2EC').lineWidth(1).stroke(); doc.moveDown(0.8); };
    const tableP = (head, rows, w) => {
      const cols = w.map((p) => p * WIDTH), pad = 5;
      const drawRow = (cells, isHead) => {
        doc.font(isHead ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
        const hts = cells.map((c, i) => doc.heightOfString(String(c ?? ''), { width: cols[i] - pad * 2 })); const h = Math.max(...hts) + pad * 2;
        if (doc.y + h > doc.page.height - 64) { doc.addPage(); }
        let x = L; const y = doc.y;
        cells.forEach((c, i) => { if (isHead) doc.rect(x, y, cols[i], h).fill(C); else doc.rect(x, y, cols[i], h).strokeColor('#D9E2EC').lineWidth(0.5).stroke(); doc.fillColor(isHead ? '#FFFFFF' : INK).text(String(c ?? ''), x + pad, y + pad, { width: cols[i] - pad * 2 }); x += cols[i]; });
        doc.y = y + h; doc.x = L;
      };
      drawRow(head, true); rows.forEach((r2) => drawRow(r2, false)); doc.moveDown(0.8);
    };
    doc.addPage();
    m.sections.forEach((sec) => {
      heading(sec.title);
      for (const b of blocks(sec.body)) {
        doc.fillColor(INK).font('Helvetica').fontSize(11);
        if (b.bullet) doc.text((b.num || '•') + '  ' + b.text, L + 14, doc.y, { width: WIDTH - 14, indent: -12, paragraphGap: 4 });
        else doc.text(b.text, L, doc.y, { width: WIDTH, paragraphGap: 8 });
      }
      const c = sec.chart;
      if (c && Array.isArray(c.values) && c.values.length) {
        if (doc.y > doc.page.height - 64 - 30 - c.values.length * 22) doc.addPage();
        doc.moveDown(0.4); doc.fillColor(C).font('Helvetica-Bold').fontSize(11).text(c.title || '', L, doc.y); doc.moveDown(0.3);
        const mx = Math.max(...c.values.map((v) => +v || 0)) || 1, tot = c.values.reduce((a, v) => a + (+v || 0), 0) || 1;
        c.values.forEach((v, k) => {
          const y = doc.y, lw = 150, bw = WIDTH - lw - 90, val = +v || 0;
          doc.fillColor(INK).font('Helvetica').fontSize(10).text(String((c.labels || [])[k] || ''), L, y + 2, { width: lw - 8, ellipsis: true, lineBreak: false });
          doc.rect(L + lw, y + 2, bw, 10).fill('#E3EAF2'); doc.rect(L + lw, y + 2, Math.max(2, bw * val / mx), 10).fill(k % 2 ? A : C);
          doc.fillColor(INK).font('Helvetica-Bold').text(fmtVal(val, c.unit) + (c.type === 'pie' ? `  (${Math.round(val / tot * 100)}%)` : ''), L + lw + bw + 8, y + 1, { width: 82, lineBreak: false });
          doc.y = y + 20; doc.x = L;
        });
        doc.moveDown(0.6);
      }
    });
    if (m.team.length) { heading('Proposed team'); tableP(['Name', 'Role', 'Why them'], m.team.map((t) => [t.name, t.role, t.why]), [0.22, 0.25, 0.53]); }
    if ((m.pricing.strategies || []).length) { heading('Pricing approach'); tableP(['Lever', 'How', 'Saves'], m.pricing.strategies.map((x) => [x.lever, x.how, x.saves]), [0.25, 0.6, 0.15]); }
    if (m.compliance.length && r.kind !== 'sow') { heading('Compliance matrix'); tableP(['Requirement', 'Answered in', 'Status'], m.compliance.map((c) => [c.req, c.where, c.status]), [0.55, 0.3, 0.15]); }
    // Footers with page numbers (skip the cover)
    const range = doc.bufferedPageRange();
    for (let i = 1; i < range.count; i++) {
      doc.switchToPage(i);
      if (m.logo) { const d = fit(m.logo, 70, 22); doc.image(m.logo.buf, R - d.w, 26, { width: d.w, height: d.h }); }
      doc.fillColor(MUTE).font('Helvetica').fontSize(9).text(`${m.company ? m.company + '   ' : ''}${i + 1}`, L, doc.page.height - 44, { width: WIDTH, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

// ─────────────────────────── Excel ───────────────────────────
async function toXlsx(r, ws) {
  const m = meta(r, ws);
  const wb = new ExcelJS.Workbook(); wb.creator = m.company || 'Bid Builder'; wb.created = new Date();
  const headStyle = (row) => { row.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + m.color } }; c.alignment = { vertical: 'middle', wrapText: true }; }); row.height = 22; };
  const sheet = (name, cols) => { const s = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] }); s.columns = cols; headStyle(s.getRow(1)); return s; };

  const sum = wb.addWorksheet('Summary');
  sum.columns = [{ width: 26 }, { width: 80 }];
  sum.addRow([m.kind]).font = { bold: true, color: { argb: 'FF' + m.accent } };
  const t = sum.addRow([m.title]); t.font = { bold: true, size: 18, color: { argb: 'FF' + m.color } };
  sum.addRow([]);
  [['Company', m.company], ['Customer', m.customer], ['Deadline', m.deadline], ['Suggested price', m.pricing.suggested_price || ''], ['Estimate / ceiling', m.pricing.estimate || ''], ['Margin %', m.pricing.margin_pct || ''], ['Why this can win', m.rationale.why || '']]
    .forEach(([k, v]) => { const row = sum.addRow([k, v]); row.getCell(1).font = { bold: true }; row.getCell(2).alignment = { wrapText: true, vertical: 'top' }; if (/price|estimate/i.test(k) && typeof v === 'number') row.getCell(2).numFmt = '$#,##0'; });

  const sec = sheet('Sections', [{ header: '#', key: 'n', width: 5 }, { header: 'Section', key: 't', width: 34 }, { header: 'Content', key: 'b', width: 110 }]);
  m.sections.forEach((x, i) => { const row = sec.addRow({ n: i + 1, t: x.title, b: x.body }); row.alignment = { wrapText: true, vertical: 'top' }; });

  // Every chart's numbers, plus a total
  m.sections.filter((x) => x.chart && Array.isArray(x.chart.values) && x.chart.values.length).forEach((x, i) => {
    const c = x.chart, s = sheet(('Data ' + (i + 1) + ' ' + (c.title || x.title)).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31), [{ header: 'Item', key: 'l', width: 40 }, { header: c.unit === '$' ? 'Amount ($)' : c.unit === '%' ? 'Percent' : 'Value', key: 'v', width: 18 }]);
    c.values.forEach((v, k) => { const row = s.addRow({ l: String((c.labels || [])[k] || ''), v: +v || 0 }); row.getCell(2).numFmt = c.unit === '$' ? '$#,##0' : '#,##0.##'; });
    if (c.type === 'pie' || c.unit === '$') { const n = c.values.length + 1; const row = s.addRow({ l: 'Total', v: { formula: `SUM(B2:B${n})` } }); row.font = { bold: true }; row.getCell(2).numFmt = c.unit === '$' ? '$#,##0' : '#,##0.##'; }
  });
  if ((m.pricing.strategies || []).length) { const s = sheet('Pricing levers', [{ header: 'Lever', key: 'a', width: 30 }, { header: 'How', key: 'b', width: 70 }, { header: 'Saves', key: 'c', width: 14 }, { header: 'Who has done this', key: 'd', width: 60 }]); m.pricing.strategies.forEach((x) => { s.addRow({ a: x.lever, b: x.how, c: x.saves, d: x.precedent }).alignment = { wrapText: true, vertical: 'top' }; }); }
  if (m.team.length) { const s = sheet('Team', [{ header: 'Name', key: 'a', width: 24 }, { header: 'Role', key: 'b', width: 30 }, { header: 'Fit (0-100)', key: 'c', width: 12 }, { header: 'Why', key: 'd', width: 80 }]); (r.prop.team || []).forEach((x) => { s.addRow({ a: x.name, b: x.role, c: +x.fit || 0, d: x.why }).alignment = { wrapText: true, vertical: 'top' }; }); }
  if (m.compliance.length) { const s = sheet('Compliance', [{ header: 'Requirement', key: 'a', width: 60 }, { header: 'Answered in', key: 'b', width: 30 }, { header: 'Proof', key: 'c', width: 40 }, { header: 'Status', key: 'd', width: 12 }]); m.compliance.forEach((x) => { s.addRow({ a: x.req, b: x.where, c: x.evidence, d: x.status }).alignment = { wrapText: true, vertical: 'top' }; }); }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ─────────────────────────── HTML ───────────────────────────
async function toHtml(r, ws) {
  const m = meta(r, ws);
  const e = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const C = '#' + m.color, A = '#' + m.accent;
  const logo = m.logo ? `<img class="logo" src="data:${m.logo.mime};base64,${m.logo.b64}" alt="${e(m.company)} logo">` : '';
  const body = (b) => { let out = '', list = null; for (const x of blocks(b)) { if (x.bullet) { const tag = x.num ? 'ol' : 'ul'; if (list !== tag) { if (list) out += `</${list}>`; out += `<${tag}>`; list = tag; } out += `<li>${e(x.text)}</li>`; } else { if (list) { out += `</${list}>`; list = null; } out += `<p>${e(x.text)}</p>`; } } return out + (list ? `</${list}>` : ''); };
  const chart = (c) => { if (!c || !Array.isArray(c.values) || !c.values.length) return ''; const mx = Math.max(...c.values.map((v) => +v || 0)) || 1, tot = c.values.reduce((a, v) => a + (+v || 0), 0) || 1;
    return `<figure><figcaption>${e(c.title)}</figcaption>${c.values.map((v, k) => `<div class="bar"><span>${e((c.labels || [])[k])}</span><i style="width:${(+v || 0) / mx * 100}%;background:${k % 2 ? A : C}"></i><b>${e(fmtVal(+v || 0, c.unit))}${c.type === 'pie' ? ` · ${Math.round((+v || 0) / tot * 100)}%` : ''}</b></div>`).join('')}</figure>`; };
  const table = (h, rows) => `<table><thead><tr>${h.map((x) => `<th>${e(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r2) => `<tr>${r2.map((x) => `<td>${e(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return Buffer.from(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(m.title)}</title><style>
body{margin:0;font:17px/1.6 Calibri,"Segoe UI",system-ui,sans-serif;color:#13263d;background:#f4f7fb}header{background:${C};color:#fff;padding:56px 24px 64px}.w{max-width:960px;margin:0 auto;padding:0 24px}
.logo{max-height:64px;max-width:220px;background:#fff;padding:10px 14px;border-radius:8px;display:block;margin-bottom:40px}.kind{letter-spacing:.12em;text-transform:uppercase;font-size:13px;opacity:.8}h1{font-size:44px;line-height:1.1;margin:8px 0 18px}.rule{width:80px;height:5px;background:${A};margin:0 0 18px}
nav{background:#fff;border-bottom:1px solid #dde5ee;position:sticky;top:0}nav .w{display:flex;gap:18px;overflow-x:auto;padding:12px 24px}nav a{color:${C};text-decoration:none;white-space:nowrap;font-size:15px}
section{background:#fff;margin:24px auto;border-radius:10px;padding:32px 40px;max-width:912px;box-shadow:0 2px 10px #0a254012}h2{color:${C};font-size:28px;margin:0 0 14px}
figure{margin:20px 0;padding:16px;background:#f7fafd;border:1px solid #e3eaf2;border-radius:8px}figcaption{font-weight:700;color:${C};margin-bottom:10px}.bar{display:grid;grid-template-columns:minmax(0,12em) minmax(0,1fr) auto;gap:10px;align-items:center;font-size:15px;margin:6px 0}.bar i{height:14px;border-radius:4px;display:block}
table{width:100%;border-collapse:collapse;font-size:15px}th{background:${C};color:#fff;text-align:left;padding:8px}td{border-bottom:1px solid #e3eaf2;padding:8px;vertical-align:top}footer{text-align:center;color:#6a7f96;font-size:14px;padding:30px}
@media print{nav{display:none}section{box-shadow:none;break-inside:avoid-page}body{background:#fff}}</style></head><body>
<header><div class="w">${logo}<div class="kind">${e(m.kind)}</div><h1>${e(m.title)}</h1><div class="rule"></div><div>${m.customer ? 'Prepared for ' + e(m.customer) + '<br>' : ''}${e(m.company)}${m.company ? ' · ' : ''}${e(today())}</div></div></header>
<nav><div class="w">${m.sections.map((x, i) => `<a href="#s${i + 1}">${e(x.title)}</a>`).join('')}</div></nav>
${m.sections.map((x, i) => `<section id="s${i + 1}"><h2>${e(x.title)}</h2>${body(x.body)}${chart(x.chart)}</section>`).join('')}
${m.team.length ? `<section><h2>Proposed team</h2>${table(['Name', 'Role', 'Why them'], m.team.map((t) => [t.name, t.role, t.why]))}</section>` : ''}
${(m.pricing.strategies || []).length ? `<section><h2>Pricing approach</h2>${table(['Lever', 'How', 'Saves'], m.pricing.strategies.map((x) => [x.lever, x.how, x.saves]))}</section>` : ''}
${m.compliance.length && r.kind !== 'sow' ? `<section><h2>Compliance matrix</h2>${table(['Requirement', 'Answered in', 'Status'], m.compliance.map((c) => [c.req, c.where, c.status]))}</section>` : ''}
<footer>${e(m.company)}</footer></body></html>`);
}

const FORMATS = {
  html: { fn: toHtml, ext: 'html', mime: 'text/html; charset=utf-8' },
  pptx: { fn: toPptx, ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  docx: { fn: toDocx, ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pdf: { fn: toPdf, ext: 'pdf', mime: 'application/pdf' },
  xlsx: { fn: toXlsx, ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
};
module.exports = { FORMATS };
