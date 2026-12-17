import { describe, expect, it, vi } from 'vitest';
import { API, DealError, HAND, dealCards, displayName, pickIds, toCard } from './pokemon';

const art = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
export const answer = (id, extra = {}) => ({
  id,
  name: `mon-${id}`,
  sprites: { front_default: null, other: { 'official-artwork': { front_default: art(id) } } },
  ...extra,
});
const ok = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const idOf = (url) => Number(url.slice(API.length));
// A steady sequence so the ids picked are known.
const counter = () => {
  let n = 0;
  return () => ((n++ % 151) + 0.5) / 151;
};

describe('displayName', () => {
  it('turns API names into readable ones', () => {
    expect(displayName('pikachu')).toBe('Pikachu');
    expect(displayName('mr-mime')).toBe('Mr Mime');
    expect(displayName('nidoran--f')).toBe('Nidoran F');
  });
});

describe('toCard', () => {
  it('reads the official artwork first', () => {
    expect(toCard(answer(25))).toEqual({ id: 25, name: 'Mon 25', image: art(25) });
  });

  it('falls back to the small sprite', () => {
    const data = answer(4, { sprites: { front_default: art(4), other: {} } });
    expect(toCard(data).image).toBe(art(4));
  });

  it.each([
    ['nothing', null],
    ['a string', 'pikachu'],
    ['no id', { ...answer(1), id: undefined }],
    ['an id as text', { ...answer(1), id: '1' }],
    ['no name', { ...answer(1), name: '' }],
    ['markup in the name', { ...answer(1), name: '<img src=x onerror=alert(1)>' }],
    ['no pictures', { ...answer(1), sprites: null }],
    ['a picture from another host', answer(1, { sprites: { front_default: 'https://evil.example/x.png' } })],
    ['a script link as picture', answer(1, { sprites: { front_default: 'javascript:alert(1)' } })],
  ])('refuses %s', (_, data) => {
    expect(toCard(data)).toBeNull();
  });
});

describe('pickIds', () => {
  it('gives distinct ids in range and skips the ones asked', () => {
    const ids = pickIds(9, Math.random, [1, 2, 3]);
    expect(new Set(ids).size).toBe(9);
    ids.forEach((id) => {
      expect(id).toBeGreaterThanOrEqual(4);
      expect(id).toBeLessThanOrEqual(151);
    });
  });

  it('stops instead of looping forever when it runs out', () => {
    const skip = Array.from({ length: 149 }, (_, i) => i + 1);
    expect(pickIds(9, Math.random, skip).sort()).toEqual([150, 151]);
  });
});

describe('dealCards', () => {
  it('deals nine cards', async () => {
    const fetchImpl = vi.fn((url) => ok(answer(idOf(url))));
    const cards = await dealCards({ fetchImpl, random: counter() });
    expect(cards).toHaveLength(HAND);
    expect(fetchImpl).toHaveBeenCalledTimes(HAND);
  });

  it('replaces broken answers with other Pokémon', async () => {
    let calls = 0;
    const fetchImpl = vi.fn((url) => {
      calls += 1;
      if (calls === 2) return Promise.resolve({ ok: false, status: 500 });
      if (calls === 3) return ok({ junk: true });
      if (calls === 4) return Promise.reject(new TypeError('network'));
      return ok(answer(idOf(url)));
    });
    const cards = await dealCards({ fetchImpl, random: counter() });
    expect(cards).toHaveLength(HAND);
    expect(fetchImpl).toHaveBeenCalledTimes(HAND + 3);
  });

  it('does not deal the same Pokémon twice when the API repeats itself', async () => {
    const fetchImpl = vi.fn(() => ok(answer(7)));
    await expect(dealCards({ fetchImpl, random: counter() })).rejects.toThrow('short');
  });

  it('says the API is unreachable when every call fails', async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
    const error = await dealCards({ fetchImpl, random: counter() }).catch((e) => e);
    expect(error).toBeInstanceOf(DealError);
    expect(error.message).toBe('unreachable');
  });

  it('gives up when the API is too slow', async () => {
    vi.useFakeTimers();
    const fetchImpl = (url, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    const deal = dealCards({ fetchImpl, random: counter(), timeout: 5000 }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await deal).message).toBe('timeout');
    vi.useRealTimers();
  });

  it('stops when the caller cancels', async () => {
    const stop = new AbortController();
    const fetchImpl = (url, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    const deal = dealCards({ fetchImpl, random: counter(), signal: stop.signal }).catch((e) => e);
    stop.abort(new Error('left'));
    expect((await deal).message).toBe('left');
  });
});

describe('preloadImages', () => {
  it('does not wait forever for a picture that never loads', async () => {
    vi.useFakeTimers();
    const { preloadImages } = await import('./pokemon');
    let finished = false;
    preloadImages(['https://raw.githubusercontent.com/never.png'], 5000).then(() => { finished = true; });
    await vi.advanceTimersByTimeAsync(4999);
    expect(finished).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(finished).toBe(true);
    vi.useRealTimers();
  });
});
