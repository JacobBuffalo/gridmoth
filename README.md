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
2. Every puzzle is a text picture in `workshop/puzzles/<category>.txt`. The format
   is described in `workshop/format.js`. Draw new ones there, or copy converted
   pictures from the workshop page and paste them in.
3. Run `./workshop/build.sh`. It builds `data/puzzles.json` and checks every puzzle.

Building ranks each category and size from easy to hard by simulating how a
person would solve it.

## Publish

    python3 workshop/release.py

This stamps `sw.js` with a new version so phones pick up the change. Then push.

## What's where

| | |
|---|---|
| `js/engine.js` | Clues, line logic, solving, difficulty. No page code. |
| `js/game.js` | One puzzle in play: cursor, painting runs, undo. No page code. |
| `js/board.js` | Draws the grid and its animations |
| `js/controls.js` | D-pad, Fill and X, keyboard |
| `js/screens.js` | Home, levels, play, settings |
| `js/store.js` | Saved progress and settings |
| `css/app.css` | Layout, animations and the six color themes |
| `data/puzzles.json` | Every puzzle, built by the workshop |
