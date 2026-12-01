import { retryAfterMs } from './retry-after-ms';

describe('retryAfterMs (R2.5, R2.6)', () => {
  it.each([
    ['2', 2000],
    ['1', 1000],
    ['30', 30_000],
    ['1.5', 1500],
    ['0.25', 250],
    [' 3 ', 3000],
  ])('a positive number %p gives that number of seconds', (header, expected) => {
    expect(retryAfterMs(header)).toBe(expected);
  });

  it.each([
    ['a missing header', null],
    ['an empty text', ''],
    ['0', '0'],
    ['a negative number', '-5'],
    ['a word', 'soon'],
    ['a number with a unit', '2s'],
    ['a date', 'Thu, 10 Sep 2026 12:00:02 GMT'],
    ['Infinity', 'Infinity'],
    ['NaN', 'NaN'],
    ['a hexadecimal number', '0x10'],
  ])('%s gives 1 second', (_name, header) => {
    expect(retryAfterMs(header)).toBe(1000);
  });
});
