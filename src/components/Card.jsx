import { useState } from 'react';

export default function Card({ card, twice, over, onPick, buttonRef }) {
  const [broken, setBroken] = useState(false);
  const number = `#${String(card.id).padStart(3, '0')}`;
  return (
    <li className={`pocket${twice ? ' twice' : ''}`}>
      <button
        type="button"
        className="card"
        ref={buttonRef}
        aria-disabled={over || undefined}
        aria-label={`${card.name} ${number}`}
        onClick={(e) => !over && onPick(card.id, e.detail === 0)}
      >
        <span className="art">
          {broken ? (
            <span className="no-art" aria-hidden="true">{card.name[0]}</span>
          ) : (
            <img src={card.image} alt="" width="475" height="475" onError={() => setBroken(true)} />
          )}
        </span>
        <span className="strip" aria-hidden="true">
          <b>{card.name}</b>
          <span>{number}</span>
        </span>
      </button>
    </li>
  );
}
