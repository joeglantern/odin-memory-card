export function shuffle(list, random = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const newRound = () => ({ picked: [], result: 'playing', twice: null });

// One pick. Picking a card twice ends the round; picking all of them wins it.
export function pick(round, id, total) {
  if (round.result !== 'playing') return round;
  if (round.picked.includes(id)) return { ...round, result: 'lost', twice: id };
  const picked = [...round.picked, id];
  return { ...round, picked, result: picked.length === total ? 'won' : 'playing' };
}

const KEY = 'memory-card-best';

export function loadBest(storage) {
  try {
    const value = Number(storage?.getItem(KEY));
    return Number.isInteger(value) && value >= 0 && value <= 999 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveBest(storage, best) {
  try {
    storage?.setItem(KEY, String(best));
    return true;
  } catch {
    return false;
  }
}
