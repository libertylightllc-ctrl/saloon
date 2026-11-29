/** Files queued for removal on a privacy request (still-open brief, Part 3.2): removed bucket by bucket, a failure
 *  stays queued. */
import { deleteDueSalons, removeQueuedFiles, type Entry, type FileStore, type QueuedFile, type SalonStore } from './privacy';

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

describe('a closed salon whose data is due to be deleted (Part 3.2)', () => {
  // A salon's files: two receipts (one in a folder inside a folder), a logo; another salon's file is not touched.
  const tree: Record<string, Record<string, Entry[]>> = {
    receipts: { s1: [{ name: 'expenses', folder: true }, { name: 'a.jpg', folder: false }], 's1/expenses': [{ name: 'b.jpg', folder: false }] },
    documents: {},
    logos: { s1: [{ name: 'logo.png', folder: false }], s2: [{ name: 'other.png', folder: false }] },
  };
  function salons(opts: { failList?: boolean; failPurge?: boolean } = {}) {
    const removed: string[] = [];
    const purged: string[] = [];
    const s: SalonStore = {
      due: async () => [{ id: 'd1', business_id: 's1', code: 'palm' }],
      list: async (bucket, folder) => (opts.failList ? 'storage is down' : (tree[bucket]?.[folder] ?? [])),
      remove: async (bucket, paths) => void removed.push(...paths.map((p) => `${bucket}:${p}`)) ?? null,
      purge: async (id) => (opts.failPurge ? 'database is busy' : (purged.push(id), null)),
    };
    return { s, removed, purged };
  }

  it('removes every file of the salon, then deletes its data', async () => {
    const { s, removed, purged } = salons();
    expect(await deleteDueSalons(s)).toBe(1);
    expect(removed).toEqual(['receipts:s1/expenses/b.jpg', 'receipts:s1/a.jpg', 'logos:s1/logo.png']);
    expect(purged).toEqual(['d1']);
  });

  it('keeps the data when its files could not be read, for a later run', async () => {
    const { s, purged } = salons({ failList: true });
    expect(await deleteDueSalons(s)).toBe(0);
    expect(purged).toEqual([]);
  });

  it('a failed delete is counted as not done', async () => {
    const { s } = salons({ failPurge: true });
    expect(await deleteDueSalons(s)).toBe(0);
  });
});
