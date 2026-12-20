import { checkWhole, isWrong } from './wholeNumber';

describe('checkWhole', () => {
  it('takes whole numbers in range', () => {
    expect(checkWhole('8', 0, 100)).toEqual({ kind: 'ok', value: 8 });
    expect(checkWhole(' 12 ', 1, 60)).toEqual({ kind: 'ok', value: 12 });
    expect(checkWhole('٣', 1, 60)).toEqual({ kind: 'ok', value: 3 });
    expect(checkWhole('0', 0, 10)).toEqual({ kind: 'ok', value: 0 });
  });

  it('reads an empty field as empty, not wrong', () => {
    expect(checkWhole('', 1, 60)).toEqual({ kind: 'empty' });
    expect(checkWhole('   ', 1, 60)).toEqual({ kind: 'empty' });
    expect(isWrong(checkWhole('', 1, 60))).toBe(false);
  });

  it('refuses a decimal with the nearest whole number as the example (0.8 is not 8)', () => {
    expect(checkWhole('0.8', 0, 1000)).toEqual({ kind: 'notWhole', example: 1 });
    expect(checkWhole('1.5', 0, 1000)).toEqual({ kind: 'notWhole', example: 2 });
    expect(checkWhole('2,4', 0, 1000)).toEqual({ kind: 'notWhole', example: 2 });
    expect(isWrong(checkWhole('0.8', 0, 1000))).toBe(true);
  });

  it('keeps the example inside the range, and gives 10 for text that is not a number', () => {
    expect(checkWhole('0.2', 2, 36)).toEqual({ kind: 'notWhole', example: 2 });
    expect(checkWhole('-3', 1, 60)).toEqual({ kind: 'notWhole', example: 1 });
    expect(checkWhole('abc', 1, 60)).toEqual({ kind: 'notWhole', example: 10 });
    expect(checkWhole('abc', 1, 5)).toEqual({ kind: 'notWhole', example: 5 });
  });

  it('says the range for a whole number outside it', () => {
    expect(checkWhole('61', 1, 60)).toEqual({ kind: 'range', min: 1, max: 60 });
    expect(checkWhole('1', 2, 36)).toEqual({ kind: 'range', min: 2, max: 36 });
    expect(checkWhole('99999999999999999999', 0, 100)).toEqual({ kind: 'range', min: 0, max: 100 });
  });
});
