import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { CLASSES, ENTRY_TYPES, FIELDS, HEADINGS, SCHOOL, formatCnic, headingKey, parseClass, photoFileName } from '../public/js/shared.js';
import { newWorkbook } from './workbook.js';
import { readFileRow } from './files.js';
import { refuse } from './errors.js';

export const MASTER = 'Admission Register';
const WIDTHS = { gr: 11, name: 26, nameLocal: 22, father: 26, address: 30, remarks: 32, leavingReason: 26, prevSchool: 26, bform: 18, cnic: 18, contact: 16, guardianContact: 16, entryType: 18 };
const COLUMNS = [
  { header: 'Serial number', width: 9, get: (s) => s.serial },
  ...FIELDS.map((f) => ({
    header: f.label, width: WIDTHS[f.key] || 14, date: f.type === 'date', key: f.key,
    get: (s) => {
      const v = s[f.key];
      if (!v) return null;
      if (f.type === 'date') return new Date(`${v}T00:00:00Z`);
      if (f.type === 'cnic') return formatCnic(v);
      if (f.type === 'entry') return ENTRY_TYPES[v];
      return v;
    },
  })),
  { header: 'Photograph file', width: 28, get: (s) => (s.photoId ? photoFileName(s) : null) },
  { header: 'B-Form or birth certificate', width: 16, get: (s) => (s.docId ? 'On file' : null) },
];

const PAGE = {
  views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }],
  pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 3, fitToHeight: 0 },
  headerFooter: { oddFooter: `${SCHOOL.short}, SEMIS ${SCHOOL.semis}&RPage &P of &N` },
};
async function fill(wb, name, students) {
  const ws = wb.addWorksheet(name, PAGE);
  ws.columns = COLUMNS.map((c) => ({ header: c.header, width: c.width, style: c.date ? { numFmt: 'dd-mm-yyyy', alignment: { horizontal: 'left' } } : c.header === 'Serial number' ? { alignment: { horizontal: 'left' } } : { numFmt: '@' } }));
  Object.assign(ws.pageSetup, { printTitlesRow: '1:1', printTitlesColumn: 'A:C' });
  const head = ws.getRow(1); head.height = 32;
  head.eachCell((cell) => { cell.numFmt = 'General'; cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5D5E' } }; cell.alignment = { vertical: 'middle', wrapText: true }; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
  head.commit();
  // Rows are written out as they are made, so a big register does not fill the server's memory.
  let n = 0; for (const s of students) { ws.addRow(COLUMNS.map((c) => c.get(s))).commit(); if (++n % 200 === 0) await new Promise((r) => setImmediate(r)); }
  await ws.commit?.();
}

export async function registerWorkbook(students) {
  const { wb, finish } = newWorkbook(); wb.creator = SCHOOL.short;
  const list = [...students].sort((a, b) => a.serial - b.serial);
  await fill(wb, MASTER, list);
  for (const c of CLASSES) {
    const rows = list.filter((s) => s.currentClass === c).sort((a, b) => (b.status === 'Studying') - (a.status === 'Studying') || a.serial - b.serial);
    if (rows.length) await fill(wb, c, rows);
  }
  return finish();
}

export async function photoZip(students) {
  const zip = new JSZip(); let n = 0;
  for (const s of students) {
    if (!s.photoId) continue;
    const f = await readFileRow(s.photoId); if (!f) continue;
    zip.file(photoFileName(s).replace(/\.jpg$/, f.mime === 'image/png' ? '.png' : f.mime === 'image/webp' ? '.webp' : '.jpg'), f.data); n++;
  }
  if (!n) refuse(404, 'No photographs are stored yet.');
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'STORE' }));
}

/* ---------- reading a file ---------- */
const cellText = (cell) => {
  let v = cell?.value;
  if (v == null) return '';
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) v = v.result ?? ''; else if (v.richText) v = v.richText.map((t) => t.text).join(''); else if ('text' in v) v = v.text?.richText ? v.text.richText.map((t) => t.text).join('') : v.text; else if (v.error) v = '';
  }
  if (v instanceof Date) return Number.isNaN(+v) ? '' : new Date(Math.round(+v / 1000) * 1000).toISOString().slice(0, 10);
  if (typeof v === 'number') return Number.isInteger(v) ? v.toLocaleString('en-US', { useGrouping: false }) : String(v);
  return String(v).trim();
};
const serialToDate = (t) => (/^\d{4,5}$/.test(t) && +t > 3000 && +t < 73050 ? new Date(Date.UTC(1899, 11, 30) + +t * 864e5).toISOString().slice(0, 10) : t);
const DATE_KEYS = new Set(FIELDS.filter((f) => f.type === 'date').map((f) => f.key));

function readSheet(ws) {
  let best = null;
  for (let r = 1; r <= Math.min(20, ws.rowCount); r++) {
    const cols = new Map();
    ws.getRow(r).eachCell((cell, c) => { const key = HEADINGS.get(headingKey(cellText(cell))); if (key && ![...cols.values()].includes(key)) cols.set(c, key); });
    const keys = [...cols.values()];
    if (['gr', 'name', 'father'].every((k) => keys.includes(k)) && (!best || cols.size > best.cols.size)) best = { r, cols };
  }
  if (!best) return null;
  const hasClass = [...best.cols.values()].some((k) => k === 'currentClass' || k === 'admittedClass');
  const rows = [];
  for (let r = best.r + 1; r <= ws.rowCount; r++) {
    const line = ws.getRow(r); const values = {};
    for (const [c, key] of best.cols) { const t = cellText(line.getCell(c)); values[key] = DATE_KEYS.has(key) ? serialToDate(t) : t; }
    if (!Object.values(values).some((v) => v !== '')) continue;
    if (!hasClass && parseClass(ws.name)) values.currentClass = ws.name; // one sheet per class, named after the class
    rows.push({ row: r, sheet: ws.name, values });
  }
  return rows;
}

export async function readRegisterFile(buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buffer); } catch { refuse(400, 'This file cannot be opened. Save it in Excel as “Excel Workbook (.xlsx)” and choose it again.'); }
  const master = wb.worksheets.find((w) => headingKey(w.name) === headingKey(MASTER));
  const sheets = master ? [master] : wb.worksheets;
  const found = sheets.map(readSheet).filter(Boolean);
  if (!found.length) refuse(400, 'No heading row was found. The file needs columns named G.R. number, Student name and Father’s name.');
  const rows = found.flat();
  if (!rows.length) refuse(400, 'The headings are there, but no student rows are under them.');
  if (rows.length > 10000) refuse(400, 'This file has more than 10,000 rows. Split it into smaller files.');
  // With several sheets the same row number repeats, so every row also gets its own running number.
  return found.length > 1 ? rows.map((r, i) => ({ ...r, row: i + 1, place: `${r.sheet}, row ${r.row}` })) : rows;
}
