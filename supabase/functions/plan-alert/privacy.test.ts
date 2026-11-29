/** Files queued for removal on a privacy request (still-open brief, Part 3.2): removed bucket by bucket, a failure
 *  stays queued. */
import { removeQueuedFiles, type FileStore, type QueuedFile } from './privacy';

function store(files: QueuedFile[], failing: string[] = []) {
  const removed: string[] = [];
  const done: string[] = [];
  const s: FileStore = {
    queued: async (limit) => files.slice(0, limit),
    remove: async (bucket, paths) => {
      if (failing.includes(bucket)) return 'storage is down';
      removed.push(...paths.map((p) => `${bucket}:${p}`));
      return null;
    },
    done: async (ids) => void done.push(...ids),
  };
  return { s, removed, done };
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => undefined));
afterEach(() => jest.restoreAllMocks());

it('removes each queued file from its bucket and marks it done', async () => {
  const { s, removed, done } = store([
    { id: '1', bucket: 'documents', path: 'b1/compliance/visa.jpg' },
    { id: '2', bucket: 'receipts', path: 'b1/expenses/r.jpg' },
    { id: '3', bucket: 'documents', path: 'b1/compliance/card.jpg' },
  ]);
  expect(await removeQueuedFiles(s)).toBe(3);
  expect(removed).toEqual(['documents:b1/compliance/visa.jpg', 'documents:b1/compliance/card.jpg', 'receipts:b1/expenses/r.jpg']);
  expect(done.sort()).toEqual(['1', '2', '3']);
});

it('leaves the files of a bucket that failed for the next run', async () => {
  const { s, done } = store(
    [
      { id: '1', bucket: 'documents', path: 'a' },
      { id: '2', bucket: 'receipts', path: 'b' },
    ],
    ['documents'],
  );
  expect(await removeQueuedFiles(s)).toBe(1);
  expect(done).toEqual(['2']);
});

it('removes 1,000 at a time', async () => {
  const files = Array.from({ length: 2500 }, (_, i) => ({ id: String(i), bucket: 'documents', path: `p${i}` }));
  const calls: number[] = [];
  const { s } = store(files);
  const remove = s.remove;
  s.remove = async (bucket, paths) => {
    calls.push(paths.length);
    return remove(bucket, paths);
  };
  expect(await removeQueuedFiles(s)).toBe(2500);
  expect(calls).toEqual([1000, 1000, 500]);
});
