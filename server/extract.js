// Turn uploaded files into plain text Claude can read.
const path = require('path');

async function extractText(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const buf = file.buffer;
  if (ext === '.pdf') {
    const pdf = require('pdf-parse');
    const r = await pdf(buf);
    return r.text || '';
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const r = await mammoth.extractRawText({ buffer: buf });
    return r.value || '';
  }
  if (['.txt', '.md', '.csv', '.json', '.html', '.htm', '.xml', ''].includes(ext)) return buf.toString('utf8');
  const err = new Error('Unsupported file type. Use PDF, Word (.docx), text, Markdown or CSV.');
  err.status = 415;
  throw err;
}

module.exports = { extractText };
