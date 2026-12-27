import { PassThrough } from 'node:stream';
import ExcelJS from 'exceljs';

// Writes rows out as they are made, so a big register does not fill the server's memory.
export function newWorkbook() {
  const out = new PassThrough(); const parts = []; out.on('data', (d) => parts.push(d));
  const ended = new Promise((ok, no) => { out.on('end', ok); out.on('error', no); });
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  return { wb, async finish() { await wb.commit(); await ended; return Buffer.concat(parts); } };
}
