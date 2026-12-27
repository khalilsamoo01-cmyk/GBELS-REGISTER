import ExcelJS from 'exceljs';
import { Buffer } from 'buffer';
export function newWorkbook() { const wb = new ExcelJS.Workbook(); return { wb, finish: async () => Buffer.from(await wb.xlsx.writeBuffer()) }; }
