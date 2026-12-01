import { BadRequestException } from '@nestjs/common';
import { parseListSnapshotsQuery } from './list-snapshots-query.dto';

describe('parseListSnapshotsQuery (R8.6, R8.7)', () => {
  it('gives the default limit of 50 and no before', () => {
    expect(parseListSnapshotsQuery({})).toEqual({ limit: 50, before: null });
  });

  it.each([
    ['1', 1],
    ['50', 50],
    ['200', 200],
  ])('accepts limit %p', (limit, expected) => {
    expect(parseListSnapshotsQuery({ limit }).limit).toBe(expected);
  });

  it.each([
    ['0', '0'],
    ['201', '201'],
    ['a negative number', '-1'],
    ['a decimal number', '1.5'],
    ['a word', 'ten'],
    ['an empty text', ''],
    ['a number with a space', ' 5'],
    ['an exponent', '1e2'],
    ['a very large number', '99999999999999999999'],
    ['two values', ['5', '6']],
    ['an object', { min: '5' }],
  ])('refuses limit: %s', (_name, limit) => {
    expect(() => parseListSnapshotsQuery({ limit })).toThrow(BadRequestException);
  });

  it.each([
    ['UTC with Z', '2026-09-10T12:00:00Z', '2026-09-10T12:00:00.000Z'],
    ['milliseconds', '2026-09-10T12:00:00.123Z', '2026-09-10T12:00:00.123Z'],
    ['an offset', '2026-09-10T14:00:00+02:00', '2026-09-10T12:00:00.000Z'],
    ['a negative offset', '2026-09-10T07:00:00.500-05:00', '2026-09-10T12:00:00.500Z'],
  ])('accepts before with %s', (_name, before, expected) => {
    expect(parseListSnapshotsQuery({ before }).before).toEqual(new Date(expected));
  });

  it.each([
    ['a word', 'yesterday'],
    ['an empty text', ''],
    ['a date with no time', '2026-09-10'],
    ['a time with no zone', '2026-09-10T12:00:00'],
    ['a month that does not exist', '2026-13-10T12:00:00Z'],
    ['a day that does not exist', '2026-02-30T12:00:00Z'],
    ['an hour that does not exist', '2026-09-10T25:00:00Z'],
    ['a number of milliseconds', '1789041600000'],
    ['a space in place of T', '2026-09-10 12:00:00Z'],
    ['two values', ['2026-09-10T12:00:00Z', '2026-09-11T12:00:00Z']],
  ])('refuses before: %s', (_name, before) => {
    expect(() => parseListSnapshotsQuery({ before })).toThrow(BadRequestException);
  });

  it('ignores other parameters', () => {
    expect(parseListSnapshotsQuery({ limit: '5', page: '2' })).toEqual({ limit: 5, before: null });
  });
});
