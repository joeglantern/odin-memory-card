import { useEffect, useRef, useState } from 'react';
import { DealError, HAND, dealCards, preloadImages } from '../lib/pokemon';
import { loadBest, newRound, pick, saveBest, shuffle } from '../lib/game';
import Card from './Card';

const PROBLEMS = {
  unreachable: ['The Pokémon API did not answer.', 'Check your connection, then try again.'],
  timeout: ['The Pokémon API is taking too long.', 'Try again in a moment.'],
  short: ['The Pokémon API sent back cards that could not be used.', 'Try again for a fresh deal.'],
};
const SLOW_AFTER = 4000;

export default function App({ fetchImpl, storage = globalThis.localStorage, random = Math.random, preload = preloadImages }) {
  const [deal, setDeal] = useState({ status: 'loading', cards: [], problem: null });
  const [slow, setSlow] = useState(false);
  const [dealNo, setDealNo] = useState(0);
  const [round, setRound] = useState(newRound);
  const [best, setBest] = useState(() => loadBest(storage));
  const [newBest, setNewBest] = useState(false);
  const buttons = useRef([]);
  const focusSlot = useRef(null);

  useEffect(() => {
    const stop = new AbortController();
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER);
    dealCards({ fetchImpl: fetchImpl ?? globalThis.fetch.bind(globalThis), random, signal: stop.signal })
      .then(async (cards) => {
        await preload(cards.map((c) => c.image));
        if (!stop.signal.aborted) setDeal({ status: 'ready', cards: shuffle(cards, random), problem: null });
      })
      .catch((error) => {
        if (stop.signal.aborted) return;
        const problem = error instanceof DealError && PROBLEMS[error.message] ? error.message : 'unreachable';
        setDeal({ status: 'error', cards: [], problem });
      })
      .finally(() => clearTimeout(slowTimer));
    return () => {
      stop.abort(new Error('left'));
      clearTimeout(slowTimer);
    };
  }, [dealNo, fetchImpl, random, preload]);

  // After a reshuffle, keyboard focus stays on the same pocket.
  useEffect(() => {
    if (focusSlot.current !== null) {
      buttons.current[focusSlot.current]?.focus();
      focusSlot.current = null;
    }
  });

  function dealAgain() {
    setDeal({ status: 'loading', cards: [], problem: null });
    setSlow(false);
    setRound(newRound());
    setNewBest(false);
    setDealNo((n) => n + 1);
  }

  // A keyboard pick keeps focus on the same pocket; a click leaves no ring behind.
  function handlePick(id, slot, byKeyboard) {
    const next = pick(round, id, deal.cards.length);
    setRound(next);
    const score = next.picked.length;
    if (score > best) {
      setBest(score);
      setNewBest(true);
      saveBest(storage, score);
    }
    if (next.result === 'playing') {
      setDeal((d) => ({ ...d, cards: shuffle(d.cards, random) }));
      if (byKeyboard) focusSlot.current = slot;
    }
  }

  const score = round.picked.length;
  const over = round.result !== 'playing';
  const twiceName = deal.cards.find((c) => c.id === round.twice)?.name;

  return (
    <main className="game">
      <div className="top">
        <div>
          <h1>Pick each one once</h1>
          <p className="lede">Every pick shuffles the page. Pick a card twice and the round ends.</p>
        </div>
        <dl className="score">
          <div>
            <dt>Score</dt>
            <dd>{score}</dd>
          </div>
          <div>
            <dt>Best</dt>
            <dd>{best}</dd>
          </div>
        </dl>
      </div>

      <p className="visually-hidden" role="status">
        {deal.status === 'ready' && !over ? `Score ${score} of ${HAND}.` : ''}
      </p>

      {deal.status === 'error' && (
        <div className="note bad" role="alert">
          <p>
            <b>{PROBLEMS[deal.problem][0]}</b> {PROBLEMS[deal.problem][1]}
          </p>
          <button type="button" className="primary" onClick={dealAgain}>
            Try again
          </button>
        </div>
      )}

      {over && (
        <div className={`note${round.result === 'lost' ? ' bad' : ''}`} role="alert">
          {round.result === 'lost' ? (
            <p>
              You picked <b>{twiceName}</b> twice. That round scored {score}.{newBest && ' A new best.'}
            </p>
          ) : (
            <p>
              <b>All {HAND}, none twice.</b>
              {newBest && ' That is a new best.'}
            </p>
          )}
          <button type="button" className="primary" onClick={dealAgain} autoFocus>
            Deal again
          </button>
        </div>
      )}

      <div className="binder" aria-busy={deal.status === 'loading'}>
        <div className="spine" aria-hidden="true">
          <span className="hole" />
          <span className="hole" />
          <span className="hole" />
        </div>
        {deal.status === 'ready' ? (
          <ul className="page" aria-label="Cards">
            {deal.cards.map((card, slot) => (
              <Card
                key={card.id}
                card={card}
                twice={card.id === round.twice}
                over={over}
                onPick={(id, byKeyboard) => handlePick(id, slot, byKeyboard)}
                buttonRef={(el) => {
                  buttons.current[slot] = el;
                }}
              />
            ))}
          </ul>
        ) : (
          <ul className="page" aria-hidden="true">
            {Array.from({ length: HAND }, (_, i) => (
              <li className="pocket" key={i}>
                <span className="empty" />
              </li>
            ))}
          </ul>
        )}
      </div>

      {deal.status === 'loading' && (
        <p className="status">
          {slow ? 'Still fetching. The Pokémon API is slow right now.' : `Fetching ${HAND} cards from the Pokémon API.`}
        </p>
      )}
    </main>
  );
}
