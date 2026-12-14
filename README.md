# GridMoth

A personal nonogram app for iPhone. It's a web app: open it in Safari, add it
to the Home Screen, and it works offline. No frameworks and nothing to install.

## Run it on this Mac

    python3 workshop/server.py 8750

- The app: http://localhost:8750/ (arrow keys move, F fills, X crosses, Z undoes)
- The puzzle workshop: http://localhost:8750/workshop/

## Check it

    ./tests/run.sh        puzzle engine, game rules and every puzzle (1 second)
    ./tests/browser.sh    plays the real app in WebKit and offline (1 minute)

## Make puzzles

1. Get the source pictures once: `./workshop/get-art.sh`
2. In the workshop, pick good pictures at 15×15 or 20×20. Picks are saved in
   `workshop/decisions.json`.
3. Draw anything that's missing in `workshop/drawn/<category>.txt`. The format
   is described in `workshop/drawn.js`.
4. Press Build puzzles.json, then run `./tests/run.sh`.

Building ranks each category and size from easy to hard by simulating how a
person would solve it.

## Publish

    python3 workshop/release.py

This stamps `sw.js` with a new version so phones pick up the change. Then push.

## What's where

| | |
|---|---|
| `js/engine.js` | Clues, line logic, solving, difficulty, hints. No page code. |
| `js/game.js` | One puzzle in play: cursor, painting runs, undo. No page code. |
| `js/board.js` | Draws the grid and its animations |
| `js/controls.js` | D-pad, Fill and X, keyboard |
| `js/screens.js` | Home, levels, play, settings |
| `js/store.js` | Saved progress and settings |
| `css/app.css` | Layout, animations and the six color themes |
| `data/puzzles.json` | Every puzzle, built by the workshop |
