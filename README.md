# GridMoth

A personal nonogram app for iPhone. It's a web app: open it in Safari, add it
to the Home Screen, and it works offline. No frameworks and nothing to install.

## Run it on this Mac

    python3 workshop/server.py 8750

- The app: http://localhost:8750/ (arrow keys move, F fills, X crosses, Z undoes)
- The puzzle workshop: http://localhost:8750/workshop/

## Check it

    ./tests/run.sh        puzzle engine, difficulty, game rules and every puzzle (2 seconds)
    ./tests/browser.sh    plays every puzzle in WebKit, and a sample offline (2 minutes)

## Make puzzles

1. Get the source pictures once: `./workshop/get-art.sh`
2. Every puzzle is a text picture in `workshop/puzzles/<category>.txt`. The format
   is described in `workshop/format.js`. Draw new ones there, or copy converted
   pictures from the workshop page and paste them in.
3. Run `./workshop/build.sh`. It builds `data/puzzles.json` and checks every puzzle.

The first seven categories are finished, and their levels follow the order in their
files. Monsters and magic is the hard one, and building ranks it.

## What makes a puzzle hard

`workshop/difficulty.js` plays a puzzle the way a practiced person does. It makes
the moves that need no thought, and when those run out everywhere, it's stuck. Then
it goes back over the unfinished lines, working out which number each run could be,
and adds up how much it has to look at before a line gives something. That total is
the puzzle's effort.

| Tier | Levels | Stuck | Effort at 15×15 | Effort at 20×20 |
|---|---|---|---|---|
| Expert | 1 to 15 | 2 to 5 times | 350 to 780 | 540 to 1,250 |
| Master | 16 to 29 | 6 to 8 times | 820 to 1,080 | 1,320 to 1,850 |
| Legend | 30 to 43 | 9 times or more | 1,120 to 1,400 | 1,950 to 2,700 |

Nearly every puzzle in the other categories never gets you stuck at all. To make the
hard ones easier or harder, change `TIERS` in that file.

Some pictures suit this and some fight it. Pick ones with ragged or branching edges
and lots of small parts, that fill the board and aren't mirror images. Avoid long
straight sides and big plain shapes. Good ones end up with 3 or more numbers on most
lines, nearly all of them 3 or smaller, and about 45% of the squares filled.

Draw the picture in color, add it to `workshop/puzzles/magic.txt`, then let this
choose which squares to fill for a level from 1 to 43. It takes a few seconds:

    ./workshop/redraw.sh magic/kraken 33

## Publish

    python3 workshop/release.py

This stamps `sw.js` with a new version so phones pick up the change. Then push.

## What's where

| | |
|---|---|
| `js/engine.js` | Clues, line logic, solving. No page code. |
| `js/game.js` | One puzzle in play: cursor, painting runs, undo. No page code. |
| `js/board.js` | Draws the grid and its animations |
| `js/controls.js` | D-pad, Fill and X, keyboard |
| `js/screens.js` | Home, levels, play, settings |
| `js/store.js` | Saved progress and settings |
| `css/app.css` | Layout, animations and the six color themes |
| `data/puzzles.json` | Every puzzle, built by the workshop |
| `workshop/difficulty.js` | Plays a puzzle like a person, to see how hard it is |
| `workshop/redraw.js` | Chooses which squares of a picture to fill for a level |
