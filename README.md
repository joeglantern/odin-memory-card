# Memory Card

The Odin Project's Memory Card project, built with React and Vite.

Nine Pokémon are dealt into the pockets of a collector's binder page. Pick each one once: every pick shuffles the page, and picking a card twice ends the round. The best score is kept in this browser.

Cards come from [PokéAPI](https://pokeapi.co/), which needs no key.

## What it handles

- A slow API: the empty pockets say so after four seconds, and the deal gives up after ten.
- An API that is down, or sends back odd data: unusable answers are replaced with other Pokémon, and if that fails the page says what went wrong and offers Try again.
- Pictures from anywhere but the PokéAPI picture host are refused, and a picture that will not load shows the Pokémon's first letter.
- Keyboard play: focus stays on the pocket you pressed after the shuffle.
- Reduced motion turns the card movement off.

## Run it

```
npm ci --ignore-scripts
npm run dev      # local server
npm test         # Vitest and React Testing Library
npm run build    # production files in dist/
```
