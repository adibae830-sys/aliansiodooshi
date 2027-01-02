// ============================================================================
// SERVER-ONLY XLSX PARSER USING EXCELJS
// NEVER import this module from any frontend / browser component!
// ============================================================================

import ExcelJS from 'exceljs';
import { IMPORT_MAX_FILE_BYTES, IMPORT_MAX_TOTAL_ROWS, normalizeHeaderKey } from './normalize';

function formatExcelDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractExcelCellValue(rawVal: ExcelJS.CellValue): string {
  if (rawVal === null || rawVal === undefined) return '';
  if (rawVal instanceof Date) return formatExcelDate(rawVal);
  if (typeof rawVal === 'string') return rawVal.trim();
  if (typeof rawVal === 'number') return Number.isFinite(rawVal) ? String(rawVal) : '';
  if (typeof rawVal === 'boolean') return rawVal ? 'true' : 'false';
  if (typeof rawVal === 'object') {
    // Preserve formula prefix so downstream validator explicitly rejects formula injection
    if ('formula' in rawVal && typeof rawVal.formula === 'string') {
      return `=${rawVal.formula}`;
    }
    if ('richText' in rawVal && Array.isArray(rawVal.richText)) {
      return rawVal.richText.map((part) => part.text || '').join('').trim();
    }
    if ('text' in rawVal && typeof rawVal.text === 'string') {
      return rawVal.text.trim();
    }
    if ('result' in rawVal && rawVal.result !== undefined) {
      return extractExcelCellValue(rawVal.result as ExcelJS.CellValue);
    }
  }
  return '';
}

export async function parseXlsxBufferServer(buffer: Buffer): Promise<{
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  if (buffer.length > IMPORT_MAX_FILE_BYTES) {
    throw new Error('Ukuran berkas XLSX melebihi batas maksimal 5 MB.');
  }

  const workbook = new ExcelJS.Workbook();
  // Cast via ArrayBuffer to satisfy strict TS buffer typings on ExcelJS
  const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  await workbook.xlsx.load(ab);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('Berkas XLSX tidak memiliki lembar kerja (sheet).');
  }

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  const colIndices: number[] = [];
  const seenNormalizedHeaders = new Set<string>();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const h = extractExcelCellValue(cell.value);
    if (!h) return;
    // Duplicate headers (e.g. Odoo "id","id"): keep FIRST occurrence, ignore subsequent duplicates.
    const norm = normalizeHeaderKey(h);
    if (!norm || seenNormalizedHeaders.has(norm)) return;
    seenNormalizedHeaders.add(norm);
    headers.push(h);
    colIndices.push(colNumber);
  });

  if (headers.length === 0) {
    return { headers: [], rows: [] };
  }

  const rows: Array<Record<string, string>> = [];
  const maxRow = sheet.rowCount;
  if (maxRow - 1 > IMPORT_MAX_TOTAL_ROWS) {
    throw new Error(
      `Jumlah baris melebihi batas maksimal ${IMPORT_MAX_TOTAL_ROWS.toLocaleString('id-ID')} baris per batch.`
    );
  }

  for (let r = 2; r <= maxRow; r++) {
    const row = sheet.getRow(r);
    const rec: Record<string, string> = {};
    let hasValue = false;
    for (let i = 0; i < headers.length; i++) {
      const val = extractExcelCellValue(row.getCell(colIndices[i]).value);
      rec[headers[i]] = val;
      if (val !== '') hasValue = true;
    }
    if (hasValue) rows.push(rec);
  }

  return { headers, rows };
}
