export const HAND = 9;
export const LAST_ID = 151;
export const API = 'https://pokeapi.co/api/v2/pokemon/';
const PICTURE_HOST = 'https://raw.githubusercontent.com/';

// "mr-mime" becomes "Mr Mime".
export function displayName(raw) {
  return raw
    .split('-')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

// Turns one API answer into a card, or null when the answer is not usable.
export function toCard(data) {
  if (!data || typeof data !== 'object') return null;
  const { id, name, sprites } = data;
  if (!Number.isInteger(id) || id < 1) return null;
  if (typeof name !== 'string' || !/^[a-z0-9-]{1,40}$/.test(name)) return null;
  const art = sprites?.other?.['official-artwork']?.front_default;
  const image = [art, sprites?.front_default].find(
    (url) => typeof url === 'string' && url.startsWith(PICTURE_HOST),
  );
  if (!image) return null;
  return { id, name: displayName(name), image };
}

// Distinct ids from 1 to LAST_ID, none of them in `skip`.
export function pickIds(count, random = Math.random, skip = []) {
  const taken = new Set(skip);
  const ids = [];
  while (ids.length < count && taken.size < LAST_ID) {
    const id = 1 + Math.floor(random() * LAST_ID);
    if (!taken.has(id)) {
      taken.add(id);
      ids.push(id);
    }
  }
  return ids;
}

async function fetchCard(id, fetchImpl, signal) {
  const response = await fetchImpl(`${API}${id}`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return toCard(await response.json());
}

export class DealError extends Error {}

// Fetches HAND usable cards. Bad answers are replaced with other ids, up to
// three rounds; the whole deal gives up after `timeout` ms.
export async function dealCards({ fetchImpl = fetch, random = Math.random, signal, timeout = 10000 } = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(new DealError('timeout')), timeout);
  const onAbort = () => stop.abort(signal.reason);
  signal?.addEventListener('abort', onAbort);
  try {
    const cards = [];
    const tried = [];
    for (let round = 0; round < 3 && cards.length < HAND; round += 1) {
      const ids = pickIds(HAND - cards.length, random, tried);
      tried.push(...ids);
      const results = await Promise.allSettled(ids.map((id) => fetchCard(id, fetchImpl, stop.signal)));
      if (stop.signal.aborted) throw stop.signal.reason;
      for (const result of results) {
        const card = result.status === 'fulfilled' ? result.value : null;
        if (card && !cards.some((c) => c.id === card.id)) cards.push(card);
      }
      if (results.every((r) => r.status === 'rejected')) throw new DealError('unreachable');
    }
    if (cards.length < HAND) throw new DealError('short');
    return cards;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// Waits until the pictures are ready to show, or `timeout` ms, whichever is first.
// A picture that fails is left to the card's own fallback.
export function preloadImages(urls, timeout = 5000) {
  const each = urls.map(
    (url) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = resolve;
        img.onerror = resolve;
        img.src = url;
      }),
  );
  return Promise.race([Promise.all(each), new Promise((resolve) => setTimeout(resolve, timeout))]);
}
