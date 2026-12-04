import { describe, expect, it } from 'vitest';
import { dataKindOf, scoreOf } from './fixture-summary.js';

describe('fixture-summary', () => {
  it('rotula la procedencia', () => {
    expect(dataKindOf(true)).toBe('synthetic');
    expect(dataKindOf(false)).toBe('observed');
  });

  it('no inventa marcadores parciales', () => {
    expect(scoreOf({ homeGoals: 2, awayGoals: 1 })).toEqual({ home: 2, away: 1 });
    expect(scoreOf({ homeGoals: 2, awayGoals: null })).toBeNull();
    expect(scoreOf({ homeGoals: null, awayGoals: null })).toBeNull();
  });
});
