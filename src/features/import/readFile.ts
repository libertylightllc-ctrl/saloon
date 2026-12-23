/** From a chosen file to a table with headings. Nothing leaves the device here. */
import { decodeText, parseCsv, utf16 } from './csv';
import { readExcel } from './excel';
import { looksLikeHeading } from './columns';
import { contactRows, parseVcards } from './vcard';

export const MAX_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 5000;

export type FileKind = 'csv' | 'xlsx' | 'vcf';
export type FileProblem = 'file_empty' | 'file_too_big' | 'too_many_rows' | 'old_excel' | 'file_locked' | 'not_a_table' | 'file_damaged' | 'excel_not_ready';
export class ImportFileError extends Error {
  constructor(public readonly problem: FileProblem) {
    super(problem);
  }
}

export interface Table {
  kind: FileKind;
  headings: string[];
  /** Rows under the headings, each as wide as the headings; empty rows are left out. */
  rows: string[][];
  /** The line of each row in the file, as Excel counts them. */
  lines: number[];
}

/** What a file is by its first bytes, never by its name: a CSV renamed to .xlsx is read as a CSV. */
export function fileKind(bytes: Uint8Array): FileKind {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return 'xlsx';
  // The old .xls store. A password-protected .xlsx uses it too, and says so inside in UTF-16.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    const inside = utf16(bytes.subarray(0, 65536));
    throw new ImportFileError(inside.includes('EncryptedPackage') ? 'file_locked' : 'old_excel');
  }
  const start = decodeText(bytes.subarray(0, 400)).trimStart();
  if (/^BEGIN:VCARD/i.test(start)) return 'vcf';
  // An old app's ".xls" that is a web page inside, a PDF, a picture: not a table.
  if (/^(<|%PDF|\{\\rtf)/i.test(start) || bytes.slice(0, 400).filter((b) => b === 0).length > 200) throw new ImportFileError('not_a_table');
  return 'csv';
}

/** Direction marks, control characters and half letters go: the database refuses a whole batch for one of the last two. */
const tidyCell = (cell: string) =>
  [...cell.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')]
    .filter((c) => (c >= ' ' || c === '\n' || c === '\t') && !/^[\ud800-\udfff]$/.test(c))
    .join('')
    .trim();

/** The headings: the best line of the first ten. Titles above them ("Client list, March") and a second line are skipped. */
export function toTable(kind: FileKind, all: readonly (readonly string[])[]): Table {
  const cells = all.map((r) => r.map(tidyCell));
  const known = cells.slice(0, 10).map((r) => r.filter(looksLikeHeading).length);
  const best = Math.max(0, ...known);
  let top = best > 0 ? known.indexOf(best) : cells.findIndex((r) => r.filter(Boolean).length > 1);
  if (top < 0) top = cells.findIndex((r) => r.some(Boolean));
  if (top < 0) throw new ImportFileError('file_empty');
  const width = Math.max(...cells.slice(top).map((r) => r.length));
  const headings = Array.from({ length: width }, (_, i) => cells[top]![i] ?? '');
  const rows: string[][] = [];
  const lines: number[] = [];
  cells.slice(top + 1).forEach((r, i) => {
    if (!r.some(Boolean)) return;
    // The headings again (a second heading line, or one on each printed page).
    if (r.filter(Boolean).length > 1 && r.filter(Boolean).every((c) => looksLikeHeading(c) || headings.includes(c))) return;
    rows.push(headings.map((_, n) => r[n] ?? ''));
    lines.push(top + i + 2);
  });
  if (!rows.length) throw new ImportFileError('file_empty');
  if (rows.length > MAX_ROWS) throw new ImportFileError('too_many_rows');
  // Columns with neither a heading nor a value.
  const keep = headings.map((h, n) => h !== '' || rows.some((r) => r[n] !== ''));
  return { kind, headings: headings.filter((_, n) => keep[n]), rows: rows.map((r) => r.filter((_, n) => keep[n])), lines };
}

export async function readImportFile(bytes: Uint8Array, country?: string | null): Promise<Table> {
  if (bytes.length === 0) throw new ImportFileError('file_empty');
  if (bytes.length > MAX_BYTES) throw new ImportFileError('file_too_big');
  const kind = fileKind(bytes);
  if (kind === 'xlsx') {
    let cells: string[][];
    try {
      cells = await readExcel(bytes);
    } catch (e) {
      throw new ImportFileError((e as Error).message === 'excel_not_ready' ? 'excel_not_ready' : 'file_damaged');
    }
    return toTable(kind, cells);
  }
  const text = decodeText(bytes, country);
  return toTable(kind, kind === 'vcf' ? contactRows(parseVcards(text)) : parseCsv(text));
}
