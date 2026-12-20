/**
 * One request for the customers on a screen: each row asks for its own customer (a queue row, a search result, a
 * calendar visit), and the asks made within a few milliseconds go to the database together, at most `max` ids at a
 * time. Each customer is then cached on its own (TanStack Query), so a row that scrolls in asks only for itself.
 */
export type FetchMany<V> = (scope: string, ids: string[]) => Promise<Map<string, V>>;

interface Waiting<V> {
  resolve: (value: V | null) => void;
  reject: (error: unknown) => void;
}

export function batchLoader<V>(
  fetchMany: FetchMany<V>,
  { wait = 8, max = 200 }: { wait?: number; max?: number } = {},
) {
  const queues = new Map<string, Map<string, Waiting<V>[]>>();

  async function flush(scope: string) {
    const queue = queues.get(scope);
    queues.delete(scope);
    if (!queue) return;
    const ids = [...queue.keys()];
    for (let i = 0; i < ids.length; i += max) {
      const part = ids.slice(i, i + max);
      try {
        const found = await fetchMany(scope, part);
        for (const id of part)
          for (const w of queue.get(id) ?? []) w.resolve(found.get(id) ?? null);
      } catch (error) {
        for (const id of part) for (const w of queue.get(id) ?? []) w.reject(error);
      }
    }
  }

  /** The value for one id in a scope (a branch), null when there is none. */
  return function load(scope: string, id: string): Promise<V | null> {
    return new Promise((resolve, reject) => {
      let queue = queues.get(scope);
      if (!queue) {
        queue = new Map();
        queues.set(scope, queue);
        setTimeout(() => void flush(scope), wait);
      }
      queue.set(id, [...(queue.get(id) ?? []), { resolve, reject }]);
    });
  };
}
