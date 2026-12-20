import { batchLoader } from './batch';

describe('one request for the customers on a screen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('asks once for the rows asking together, per branch, and answers each row', async () => {
    const calls: [string, string[]][] = [];
    const load = batchLoader<number>(async (scope, ids) => {
      calls.push([scope, ids]);
      return new Map(ids.filter((id) => id !== 'none').map((id) => [id, id.length]));
    });
    const answers = Promise.all([
      load('b1', 'aa'),
      load('b1', 'bbb'),
      load('b1', 'aa'),
      load('b1', 'none'),
      load('b2', 'c'),
    ]);
    jest.runAllTimers();
    await expect(answers).resolves.toEqual([2, 3, 2, null, 1]);
    expect(calls).toEqual([
      ['b1', ['aa', 'bbb', 'none']],
      ['b2', ['c']],
    ]);
  });

  it('splits a long list into parts and passes a failure to the rows that asked', async () => {
    const sizes: number[] = [];
    const load = batchLoader<string>(
      async (_scope, ids) => {
        sizes.push(ids.length);
        if (ids.includes('bad')) throw new Error('offline');
        return new Map(ids.map((id) => [id, id]));
      },
      { max: 2 },
    );
    const ok = Promise.all([load('b', 'x'), load('b', 'y')]);
    const bad = load('b', 'bad');
    jest.runAllTimers();
    await expect(ok).resolves.toEqual(['x', 'y']);
    await expect(bad).rejects.toThrow('offline');
    expect(sizes).toEqual([2, 1]);
  });
});
