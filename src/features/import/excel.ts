/**
 * The only place that knows how an Excel file is read: read-excel-file (MIT). It is a file of its own that the browser
 * fetches the first time someone picks an Excel file, so the app opens no slower. It works on the person's own device.
 */
export type ExcelCell = string | number | boolean | Date | null | undefined;
export type ExcelReader = (bytes: Uint8Array) => Promise<readonly (readonly ExcelCell[])[]>;

/** One thread: at most 5 MB is read, and a second program in the background would be one more thing to fail. */
const library: ExcelReader = async (bytes) => {
  const { readSheet } = await import('read-excel-file/universal-single-thread');
  return readSheet(bytes);
};
let reader = library;
/** For the tests only. */
export const setExcelReader = (next: ExcelReader | null) => {
  reader = next ?? library;
};

const two = (n: number) => String(n).padStart(2, '0');

/** A cell as the text the rest of the import reads. A formula arrives as its result; an error such as #REF! as nothing. */
export function excelText(cell: ExcelCell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return '';
    const day = `${cell.getUTCFullYear()}-${two(cell.getUTCMonth() + 1)}-${two(cell.getUTCDate())}`;
    const time = `${two(cell.getUTCHours())}:${two(cell.getUTCMinutes())}`;
    return time === '00:00' ? day : `${day} ${time}`;
  }
  if (typeof cell === 'number') {
    // A list saved once as CSV and opened again has lost the last digits of its phones for good: 971000000000. Written
    // back as 9.71E+11, so that it is asked about like the same number in a CSV.
    if (cell >= 1e10 && cell % 1e6 === 0) return cell.toExponential().toUpperCase();
    // Any other phone kept as a number is still whole in the file (971501390010), however Excel shows it.
    return Number.isInteger(cell) && Math.abs(cell) < 1e15 ? cell.toFixed(0) : String(cell);
  }
  if (typeof cell === 'boolean') return cell ? 'yes' : 'no';
  return /^#(REF|N\/A|VALUE|DIV\/0|NAME|NULL|NUM)[!?]?$/i.test(cell.trim()) ? '' : cell;
}

export async function readExcel(bytes: Uint8Array): Promise<string[][]> {
  let rows: readonly (readonly ExcelCell[])[];
  try {
    rows = await reader(bytes);
  } catch (e) {
    // The reader itself could not be fetched (no connection, or a new version of the app came out meanwhile).
    const missing = /loading (module|chunk)|dynamically imported|failed to fetch|cannot find module|network/i.test(String((e as Error)?.message));
    throw new Error(missing ? 'excel_not_ready' : 'file_damaged');
  }
  return rows.map((r) => r.map(excelText));
}
