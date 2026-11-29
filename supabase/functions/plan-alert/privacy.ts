// Privacy requests from the console (still-open brief of 29 Nov 2026, Part 3.2): stored files queued for removal (a
// staff member's documents, when their personal data is deleted on request), and closed salons whose data is due to be
// deleted (asked for 30 days ago, or kept as long as Settings → Data says): their stored files first, then everything
// else in one step in the database. No imports, so the app's tests can check it with a stand-in (privacy.test.ts);
// index.ts gives it the real database and storage.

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

/** Where a salon's files are kept: each under a folder named after the salon. */
export const BUCKETS = ['receipts', 'documents', 'logos'] as const;

export interface DueSalon {
  id: string;
  business_id: string;
  code: string;
}

/** One entry of a folder: a file, or a folder inside it. */
export interface Entry {
  name: string;
  folder: boolean;
}

/** What deleting salons needs from the database and the file storage. */
export interface SalonStore {
  /** The deletions due now, claimed for this run (another run takes them again 30 minutes later if this one fails). */
  due(): Promise<DueSalon[]>;
  /** One page of a folder; an error message when it failed. */
  list(bucket: string, folder: string, offset: number): Promise<Entry[] | string>;
  remove(bucket: string, paths: string[]): Promise<string | null>;
  /** Everything of the salon in the database, in one step; an error message when it failed. */
  purge(deletionId: string): Promise<string | null>;
}

const PAGE = 1000;

/** Every file under a folder, and under the folders inside it. */
async function filesUnder(store: SalonStore, bucket: string, folder: string): Promise<string[]> {
  const files: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = await store.list(bucket, folder, offset);
    if (typeof page === 'string') throw new Error(`${bucket}/${folder}: ${page}`);
    for (const e of page) {
      const path = `${folder}/${e.name}`;
      if (e.folder) files.push(...(await filesUnder(store, bucket, path)));
      else files.push(path);
    }
    if (page.length < PAGE) return files;
  }
}

/** Deletes each salon that is due: its files, then its data. A failure leaves it for a later run. How many went. */
export async function deleteDueSalons(store: SalonStore): Promise<number> {
  let deleted = 0;
  for (const salon of await store.due()) {
    try {
      for (const bucket of BUCKETS) {
        const paths = await filesUnder(store, bucket, salon.business_id);
        for (let i = 0; i < paths.length; i += BATCH) {
          const error = await store.remove(bucket, paths.slice(i, i + BATCH));
          if (error) throw new Error(`${bucket}: ${error}`);
        }
      }
      const error = await store.purge(salon.id);
      if (error) throw new Error(error);
      deleted++;
    } catch (e) {
      console.error(`plan-alert: could not delete the data of salon ${salon.code}: ${(e as Error).message}; tried again later`);
    }
  }
  return deleted;
}
