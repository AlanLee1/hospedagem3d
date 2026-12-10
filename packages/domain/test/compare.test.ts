import { describe, expect, it } from 'vitest';
import { compareAmounts, parseSearchParams, toggleCompared, toSearchParams } from '../src';

const A = '0406ab18-56d3-5996-9c0b-21c0731f20e6';
const B = '0150a7d1-fa3b-5335-a98d-c251af02a533';

describe('comparison', () => {
  it('adds, removes and ignores a 4th room', () => {
    expect(toggleCompared([], A)).toEqual([A]);
    expect(toggleCompared([A, B], A)).toEqual([B]);
    expect(toggleCompared([A, B, 'c'], 'd')).toEqual([A, B, 'c']);
  });

  it('base is the lowest amount; ties and columns without price', () => {
    expect(compareAmounts([300, 100, 100])).toEqual([{ kind: 'more', difference: 200 }, { kind: 'cheapest' }, { kind: 'same' }]);
    expect(compareAmounts([100, 100])).toEqual([{ kind: 'same' }, { kind: 'same' }]);
    expect(compareAmounts([null, 100])).toEqual([null, null]);
  });

  it('compare lives in the URL; junk and repeats are dropped', () => {
    const state = parseSearchParams(new URLSearchParams(`compare=${A},x,${B},${A}`));
    expect(state.compare).toEqual([A, B]);
    expect(toSearchParams(state).get('compare')).toBe(`${A},${B}`);
  });
});
