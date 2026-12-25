# cards

One folder per card (widget): `src/cards/<id>/`. A card's whole code lives in its folder: definition (`card.tsx`), parts, words (`words/en.json`, `words/ar.json`), tests, README.
Deleting the folder removes the card completely; the app finds card folders by itself (FT-C1, FT-C2).
Cards run only in the browser, never import another card, and reach outside data only through the app's data clients in `src/platform/` (FT-C4).

The full contract, and how to add a card: `contracts/card.md` at the repo root. The contract check in `src/platform/cards/` fails a folder that breaks it.
