/**
 * The only place that knows how an Excel file is read. The approved library (read-excel-file, MIT) is NOT installed yet:
 * it needs the owner's OK to download. Once it is, one line hands it over at start-up:
 *   setExcelReader(async (bytes) => (await import('read-excel-file/universal')).readSheet(new Blob([bytes])))
 * Everything around it (which file it is, too big, tidy cells) is here and tested already.
 */
export type ExcelCell = string | number | boolean | Date | null | undefined;
export type ExcelReader = (bytes: Uint8Array) => Promise<readonly (readonly ExcelCell[])[]>;

let reader: ExcelReader | null = null;
export const setExcelReader = (next: ExcelReader | null) => {
  reader = next;
};
export const excelReady = () => reader !== null;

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
  // A phone kept as a number is still whole in the file (971501390010), however Excel shows it.
  if (typeof cell === 'number') return Number.isInteger(cell) && Math.abs(cell) < 1e15 ? cell.toFixed(0) : String(cell);
  if (typeof cell === 'boolean') return cell ? 'yes' : 'no';
  return /^#(REF|N\/A|VALUE|DIV\/0|NAME|NULL|NUM)[!?]?$/i.test(cell.trim()) ? '' : cell;
}

export async function readExcel(bytes: Uint8Array): Promise<string[][]> {
  if (!reader) throw new Error('excel_not_ready');
  try {
    return (await reader(bytes)).map((r) => r.map(excelText));
  } catch {
    throw new Error('file_damaged');
  }
}
