import { StrictMode } from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { API } from '../lib/pokemon';

const art = (id) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/${id}.png`;
const NAMES = ['bulbasaur', 'ivysaur', 'venusaur', 'charmander', 'charmeleon', 'charizard', 'squirtle', 'wartortle', 'blastoise', 'caterpie', 'metapod', 'butterfree'];
const answer = (id) => ({ id, name: NAMES[(id - 1) % NAMES.length] + (id > 12 ? `-${id}` : ''), sprites: { front_default: art(id) } });
const ok = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const api = () => vi.fn((url) => ok(answer(Number(url.slice(API.length)))));
// Ids 1..9 in order, then a fixed shuffle pattern.
const steady = () => {
  let n = 0;
  return () => ((n++ % 151) + 0.5) / 151;
};
const memory = (start = {}) => {
  const data = { ...start };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
};

const instant = () => Promise.resolve();

async function setup({ fetchImpl = api(), storage = memory(), strict = false } = {}) {
  const user = userEvent.setup();
  const random = steady();
  const ui = <App fetchImpl={fetchImpl} storage={storage} random={random} preload={instant} />;
  render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  return { user, fetchImpl, storage };
}
const cards = () => within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('button');
const scoreOf = (label) => screen.getByText(label).parentElement.querySelector('dd').textContent;

describe('Memory Card', () => {
  it('shows empty pockets while dealing, then nine named cards', async () => {
    const waiting = [];
    const release = () => waiting.forEach((r) => r());
    const fetchImpl = vi.fn((url) => new Promise((r) => { waiting.push(r); }).then(() => ok(answer(Number(url.slice(API.length))))));
    await setup({ fetchImpl });
    expect(screen.getByText('Fetching 9 cards from the Pokémon API.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Cards' })).not.toBeInTheDocument();
    await act(async () => release());
    await waitFor(() => expect(cards()).toHaveLength(9));
    expect(cards()[0]).toHaveAccessibleName(/^[A-Z][a-z]+( \d+)? #\d{3}$/);
  });

  it('deals once in StrictMode and drops the first, cancelled deal', async () => {
    const fetchImpl = api();
    await setup({ fetchImpl, strict: true });
    await waitFor(() => expect(cards()).toHaveLength(9));
    const names = cards().map((c) => c.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(9);
  });

  it('scores each new pick and reshuffles the page', async () => {
    const { user } = await setup();
    await waitFor(() => expect(cards()).toHaveLength(9));
    const before = cards().map((c) => c.getAttribute('aria-label')).join();
    await user.click(cards()[0]);
    expect(scoreOf('Score')).toBe('1');
    expect(cards().map((c) => c.getAttribute('aria-label')).join()).not.toBe(before);
    expect(screen.getByRole('status')).toHaveTextContent('Score 1 of 9.');
  });

  it('ends the round on a repeat, marks the card and keeps the best', async () => {
    const storage = memory();
    const { user } = await setup({ storage });
    await waitFor(() => expect(cards()).toHaveLength(9));
    const first = cards()[0].getAttribute('aria-label');
    await user.click(cards()[0]);
    const second = cards().find((c) => c.getAttribute('aria-label') !== first);
    await user.click(second);
    await user.click(screen.getByRole('button', { name: first }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(`You picked ${first.replace(/ #\d+$/, '')} twice. That round scored 2.`);
    expect(screen.getByRole('button', { name: first }).closest('li')).toHaveClass('twice');
    expect(scoreOf('Best')).toBe('2');
    expect(storage.data['memory-card-best']).toBe('2');
    expect(screen.getByRole('button', { name: 'Deal again' })).toHaveFocus();
    // Cards are dead until a new deal.
    await user.click(cards()[3]);
    expect(scoreOf('Score')).toBe('2');
  });

  it('wins after nine different picks, by keyboard alone', async () => {
    const { user } = await setup();
    await waitFor(() => expect(cards()).toHaveLength(9));
    const seen = new Set();
    for (let i = 0; i < 9; i += 1) {
      const fresh = cards().findIndex((c) => !seen.has(c.getAttribute('aria-label')));
      // Focus stays on the pocket that was pressed, so Tab moves on from there.
      cards()[fresh].focus();
      seen.add(cards()[fresh].getAttribute('aria-label'));
      await user.keyboard('{Enter}');
      if (i < 8) expect(cards()[fresh]).toHaveFocus();
    }
    expect(screen.getByRole('alert')).toHaveTextContent('All 9, none twice. That is a new best.');
    expect(scoreOf('Best')).toBe('9');
  });

  it('leaves focus alone after a mouse pick', async () => {
    const { user } = await setup();
    await waitFor(() => expect(cards()).toHaveLength(9));
    const name = cards()[0].getAttribute('aria-label');
    await user.click(cards()[0]);
    expect(document.activeElement.getAttribute('aria-label')).toBe(name);
  });

  it('does not let a lower round lower the best', async () => {
    const { user } = await setup({ storage: memory({ 'memory-card-best': '7' }) });
    await waitFor(() => expect(cards()).toHaveLength(9));
    const first = cards()[0].getAttribute('aria-label');
    await user.click(cards()[0]);
    await user.click(screen.getByRole('button', { name: first }));
    expect(scoreOf('Best')).toBe('7');
    expect(screen.getByRole('alert')).not.toHaveTextContent('new best');
  });

  it('deals fresh cards and a zero score on Deal again', async () => {
    const fetchImpl = api();
    const { user } = await setup({ fetchImpl });
    await waitFor(() => expect(cards()).toHaveLength(9));
    const first = cards()[0].getAttribute('aria-label');
    await user.click(cards()[0]);
    await user.click(screen.getByRole('button', { name: first }));
    await user.click(screen.getByRole('button', { name: 'Deal again' }));
    await waitFor(() => expect(cards()).toHaveLength(9));
    expect(scoreOf('Score')).toBe('0');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchImpl).toHaveBeenCalledTimes(18);
  });

  it('says when the API is down and recovers on Try again', async () => {
    let down = true;
    const fetchImpl = vi.fn((url) => (down ? Promise.reject(new TypeError('Failed to fetch')) : ok(answer(Number(url.slice(API.length))))));
    const { user } = await setup({ fetchImpl });
    expect(await screen.findByRole('alert')).toHaveTextContent('The Pokémon API did not answer. Check your connection, then try again.');
    down = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(cards()).toHaveLength(9));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says when the API sends junk', async () => {
    await setup({ fetchImpl: vi.fn(() => ok({ id: 'x', name: null })) });
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be used');
  });

  it('tells the player when the API is slow, then gives up', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchImpl = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    render(<App fetchImpl={fetchImpl} storage={memory()} random={steady()} preload={instant} />);
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.getByText('Still fetching. The Pokémon API is slow right now.')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(screen.getByRole('alert')).toHaveTextContent('The Pokémon API is taking too long.');
    vi.useRealTimers();
  });

  it('shows a letter when a picture will not load', async () => {
    await setup();
    await waitFor(() => expect(cards()).toHaveLength(9));
    const img = cards()[0].querySelector('img');
    await act(async () => img.dispatchEvent(new Event('error')));
    expect(cards()[0].querySelector('img')).toBeNull();
    expect(cards()[0].querySelector('.no-art').textContent).toMatch(/^[A-Z]$/);
  });

  it('keeps working when storage is blocked', async () => {
    const blocked = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const { user } = await setup({ storage: blocked });
    await waitFor(() => expect(cards()).toHaveLength(9));
    await user.click(cards()[0]);
    expect(scoreOf('Score')).toBe('1');
    expect(scoreOf('Best')).toBe('1');
  });

  it('waits for the pictures before dealing', async () => {
    let done;
    const preload = vi.fn(() => new Promise((r) => { done = r; }));
    render(<App fetchImpl={api()} storage={memory()} random={steady()} preload={preload} />);
    await waitFor(() => expect(preload).toHaveBeenCalledTimes(1));
    expect(preload.mock.calls[0][0]).toHaveLength(9);
    expect(screen.queryByRole('list', { name: 'Cards' })).not.toBeInTheDocument();
    await act(async () => done());
    expect(cards()).toHaveLength(9);
  });

  it('turns motion off for people who ask for less', () => {
    const css = readFileSync('src/styles/app.css', 'utf8');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/animation: none/);
    expect(reduced).toMatch(/transition: none/);
    expect(reduced).toMatch(/transform: none/);
  });
});
