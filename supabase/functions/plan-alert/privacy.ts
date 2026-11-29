// Privacy requests from the console (still-open brief of 29 Nov 2026, Part 3.2): stored files queued for removal (a
// staff member's documents, when their personal data is deleted on request). No imports, so the app's tests can check
// it with a stand-in (privacy.test.ts); index.ts gives it the real storage.

export interface QueuedFile {
  id: string;
  bucket: string;
  path: string;
}

/** What this needs from the database and the file storage. */
export interface FileStore {
  /** Files waiting to be removed, oldest first. */
  queued(limit: number): Promise<QueuedFile[]>;
  /** Remove files from one bucket; an error message when it failed. */
  remove(bucket: string, paths: string[]): Promise<string | null>;
  /** Mark files as removed. */
  done(ids: string[]): Promise<void>;
}

/** The storage removes at most this many files a call. */
const BATCH = 1000;

/** Removes the queued files, bucket by bucket; those that fail stay queued for the next run. How many were removed. */
export async function removeQueuedFiles(store: FileStore, limit = 5000): Promise<number> {
  const files = await store.queued(limit);
  const byBucket = new Map<string, QueuedFile[]>();
  for (const f of files) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f]);
  let removed = 0;
  for (const [bucket, list] of byBucket) {
    for (let i = 0; i < list.length; i += BATCH) {
      const batch = list.slice(i, i + BATCH);
      const error = await store.remove(bucket, batch.map((f) => f.path));
      if (error) {
        console.error(`plan-alert: could not remove ${batch.length} file(s) from ${bucket}: ${error}; tried again next run`);
        continue;
      }
      await store.done(batch.map((f) => f.id));
      removed += batch.length;
    }
  }
  return removed;
}
