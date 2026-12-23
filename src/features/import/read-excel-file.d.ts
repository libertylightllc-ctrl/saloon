/** The one function used of read-excel-file, so the types also check on a computer where it isn't installed yet. */
declare module 'read-excel-file/universal-single-thread' {
  export function readSheet(input: ArrayBuffer | ArrayBufferView | Blob, sheet?: number | string): Promise<(string | number | boolean | Date | null)[][]>;
}
