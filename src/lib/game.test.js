import { describe, expect, it } from 'vitest';
import { loadBest, newRound, pick, saveBest, shuffle } from './game';

describe('shuffle', () => {
  it('keeps every card and leaves the original alone', () => {
    const list = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const out = shuffle(list);
    expect([...out].sort()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('really moves cards around', () => {
    const list = Array.from({ length: 9 }, (_, i) => i);
    const orders = new Set(Array.from({ length: 50 }, () => shuffle(list).join()));
    expect(orders.size).toBeGreaterThan(40);
  });
});

describe('pick', () => {
  it('counts new picks, ends on a repeat and wins at the last card', () => {
    let round = newRound();
    round = pick(round, 1, 3);
    round = pick(round, 2, 3);
    expect(round).toMatchObject({ picked: [1, 2], result: 'playing' });
    expect(pick(round, 1, 3)).toMatchObject({ result: 'lost', twice: 1, picked: [1, 2] });
    expect(pick(round, 3, 3)).toMatchObject({ result: 'won', picked: [1, 2, 3] });
  });

  it('ignores picks after the round is over', () => {
    const lost = pick(pick(newRound(), 1, 3), 1, 3);
    expect(pick(lost, 2, 3)).toBe(lost);
  });
});

describe('best score storage', () => {
  const memory = () => {
    const data = {};
    return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
  };

  it('saves and reads back', () => {
    const s = memory();
    expect(loadBest(s)).toBe(0);
    saveBest(s, 7);
    expect(loadBest(s)).toBe(7);
  });

  it.each(['abc', '-3', '2.5', '100000'])('treats a stored "%s" as no best yet', (value) => {
    expect(loadBest({ getItem: () => value })).toBe(0);
  });

  it('survives a browser that blocks storage', () => {
    const blocked = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(loadBest(blocked)).toBe(0);
    expect(saveBest(blocked, 3)).toBe(false);
  });
});
