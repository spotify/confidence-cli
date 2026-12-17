import { describe, it, expect } from 'bun:test';
import { isRecord, requireRecord, requireString } from '../../src/utils/guards.js';

describe('response guards', () => {
  it.each([null, [], 'text', 42, undefined].map((value) => ({ value })))(
    'rejects non-record value $value',
    ({ value }) => {
      const sut = requireRecord;
      expect(isRecord(value)).toBe(false);
      expect(() => sut(value, 'Response')).toThrow('Response must be an object');
    },
  );

  it.each(['', '  ', null, [], 42].map((value) => ({ value })))(
    'rejects empty or non-string value $value',
    ({ value }) => {
      const sut = requireString;
      expect(() => sut(value, 'Name')).toThrow('Name must be a non-empty string');
    },
  );
});
