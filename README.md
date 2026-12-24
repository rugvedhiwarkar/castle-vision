# Castle Vision

A chess training platform covering coordinates, puzzles (as on Lichess: rated puzzles, themes, Puzzle
Storm, a dashboard and blunder review), the Woodpecker method with daily schedules, practice games against
the human-like Maia engine, openings and endgames. It's made for everyone who loves chess, from beginners to
advanced players.
It's a local-first web app, installable as a PWA: training needs no account and keeps everything in the browser.
Signing in (Discord, Google or Lichess) is optional and saves a profile's progress to the cloud, so it carries on on
another device ([plan](docs/plans/accounts-and-cloud-save.md)); the community grows from there
([plan](docs/plans/community-and-coach.md)).

## Getting started

Requires Node.js 22 or later.

```bash
npm install
npm run data:lichess   # one-time: Lichess board and piece artwork (~5 MB)
npm run data:maia      # one-time: the Maia-3 network (~44 MB) for the Play page
npm run data:stockfish # one-time: the Stockfish engine (~1.9 MB); add -- --full for full strength (~99 MB)
npm run data:tablebase # one-time: Syzygy endgame tables, 3–5 pieces (~939 MB, ~105 MB of it served)
npm run serve
```

The app runs at http://localhost:4173 and rebuilds itself whenever the code changes.

## Scripts

| Command                             | Purpose                                            |
| ----------------------------------- | -------------------------------------------------- |
| `npm run serve`                     | The app at localhost:4173, rebuilt on every change |
| `npm run api`                       | The community server locally, on port 8788 (below) |
| `npm run deploy:beta`               | Build and upload the beta (the owner's go-ahead)   |
| `npm run dev`                       | Vite's development server with hot reload          |
| `npm run build`                     | Type-check and produce a production build          |
| `npm run build:beta`                | The build shared with beta testers (see below)     |
| `npm run check`                     | Typecheck, lint, format check and tests (CI gate)  |
| `npm test`                          | Unit tests (Vitest)                                |
| `npm run test:watch`                | Tests in watch mode                                |
| `npm run format`                    | Format with Prettier                               |
| `npm run data:puzzles`              | Rebuild the bundled puzzle pool (see below)        |
| `npm run data:maia`                 | Fetch and verify the Maia-3 model (see below)      |
| `npm run data:stockfish`            | Fetch and verify Stockfish (see below)             |
| `npm run data:tablebase`            | Fetch and verify the endgame tablebases (below)    |
| `npm run data:lichess`              | Fetch Lichess boards and piece sets (see below)    |
| `npm run data:themes`               | Rebuild the colour themes from Monkeytype          |
| `npm run previews:art`              | Pictures shown when a page is shared               |
| `npm run data:daily-puzzles`        | Choose the Daily Puzzles, from the bundled pool    |
| `npm run data:puzzle-themes`        | Rebuild the puzzle theme catalogue from Lichess    |
| `npm run data:openings`             | Rebuild the opening-name lookup (see below)        |
| `npm run check:course -- id`        | Audit a course against Lichess (see below)         |
| `npm run data:opening-examples`     | Real games and trap counts for Opening Principles  |
| `npm run data:opening-puzzles`      | Lichess "opening" puzzles rated 400–1200           |
| `npm run data:opening-exercises`    | Score the opening exercises with Stockfish         |
| `npm run data:middlegame-puzzles`   | Puzzle sets per motif for Middlegame: Foundation   |
| `npm run data:middlegame-moments`   | Real-game moments for Middlegame: Foundation       |
| `npm run data:middlegame-exercises` | Score the middlegame exercises with Stockfish      |
| `npm run data:advanced-moments`     | Real-game moments for Opening Principles: Advanced |
| `npm run data:advanced-facts`       | Explorer statistics at 1200–1800 for the lessons   |
| `npm run data:vienna-games`         | Model games for the Vienna Game course             |
| `npm run data:voice`                | Record the coach's voice for every lesson line     |
| `npm run voice:samples`             | Render candidate coach voices for listening        |
| `npm run voice:elias`               | Render candidate voices for Elias, the book reader |
| `npm run data:book -- file`         | Extract an old book's diagrams and games (below)   |

## Architecture

```
src/
  app/            Router, top bar layout with dropdown menus (tabs on phones), route error handling
  components/     Shared UI: chessboard (chessground binding), promotion picker, buttons, controls
  features/       One folder per training area
    coordinates/  model.ts (pure reducer) · stats.ts · persistence.ts · hook · components/
    tactics/      puzzle.ts (puzzle engine) · puzzlePool.ts · themeFilter.ts (Lichess themes) ·
                  themeIcons.ts · themeQuery.ts (themes in the URL) ·
                  trainer/ (Glicko-2 rating, puzzle selection) · pages/ (trainer, theme menu) ·
                  storm/ (Puzzle Storm) · dashboard/ (stats, rating chart) · mistakes/ (blunder puzzles)
    woodpecker/   model.ts (cycles) · schedule.ts (daily goals, streaks) · pages/
    basics/       First Moves practice: five exercise kinds (exercises.ts, judged by the rules), the run
                  (run.ts, a pure reducer), the sets per chapter, tests, review and the first game
    openings/     courses/ (annotated PGN chapters) · repertoire.ts (lines and cards) ·
                  srs.ts (FSRS-7 scheduling) · lesson.ts · drill.ts · progress.ts · openingNames.ts ·
                  explorer/ (Lichess explorer page, repertoire marks) · pages/
    lichess/      Connecting a Lichess account (OAuth with PKCE)
    analysis/     Stockfish: engine/ (UCI parsing, builds, main-thread client for the Stockfish.js worker) ·
                  tree.ts (moves and variations) · evaluation.ts · the analysis board, its page and dialog
    games/        Your games: import from Chess.com (chesscom.ts), PGN (pgnImport.ts) and Maia ·
                  review.ts (judgements, Lichess accuracy) · classification.ts (move marks, brilliant to
                  blunder) · analyser.ts (background analysis) ·
                  puzzles/ (puzzles from your mistakes: candidates, Stockfish check, theme tags) · pages
    profiles/     Profiles on this device (model, level, switching, backup and restore) and the profile page
    onboarding/   The first-run welcome, applying a level, the 6-puzzle level finder, ratings read from Lichess and Chess.com
    stats/        Pure summaries of every training area and the stats page
    home/         The welcome page: greeting, today's tasks, streak, the week's movers
    plan/         Insights from your games, the daily training plan and its page
    coach/        The coach, Viktor (persona, portrait) and his commentary: verified facts, templates, the move check, the Claude client
    play/         Games against Maia: game.ts (rules, PGN) · maiaPlay.ts (move choice) · stats.ts ·
                  engine/ (Maia-3 encoding, Web Worker running ONNX Runtime, main-thread client)
    preferences/  Preferences page with live preview board
  hooks/          Reusable React hooks (countdown, hotkeys, persistent state, …)
  preferences/    App-wide player preferences: model, validated store, appearance (CSS variables)
  lib/            Framework-free domain code: chess primitives (chess.js façade, PGN reader), RNG,
                  storage (localStorage and IndexedDB record stores), Lichess API clients (OAuth, opening explorer)
  styles/         Design tokens and global styles
  sw/             The service worker (sw.ts) and its caching rules (strategy.ts)
scripts/          Data build scripts (run with Node's built-in TypeScript support)
public/data/      Generated datasets served to the app
public/models/    Maia-3 network (fetched, not committed)
public/pieces/    Piece sets (attributions in public/pieces/LICENSES.md)
```

Principles:

- **Pure domain logic.** Each training area is a reducer plus pure functions. Randomness (`Rng`) and time are injected, so behaviour is deterministic and unit-tested.
- **Validated persistence.** Every stored value goes through `createPersistentStore`, which namespaces and versions it, validates it with zod, supports migrations, and syncs across tabs. Corrupt or outdated data falls back safely instead of crashing the app. Larger collections (games, puzzles from games) use `createRecordStore` over IndexedDB with the same guarantees.
- **Profiles.** Each profile's data lives under its own storage namespace (`castle-vision` for the first profile, `castle-vision@<id>` for others: key/value entries, IndexedDB databases and the blob database). The profile list is device-wide. Switching profile reloads the page, so no store ever mixes two profiles' data. A backup is one JSON file of a profile's raw stored data; restoring it always creates a new profile.
- **Thin UI.** Components render state and forward intent. Feature hooks orchestrate the pieces.
- **Strict TypeScript** (`strict`, `noUncheckedIndexedAccess`), oxlint with warnings denied, and Prettier formatting.

## Puzzle data

`public/data/puzzles.v2.json` is a curated sample of 32,552 puzzles from the
[Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). `scripts/build-puzzle-pool.ts`
streams the full dump and keeps puzzles with a stable rating (deviation ≤ 90), high popularity (≥ 85),
at least 1,000 plays and at most 16 plies. It draws 600 puzzles per 100-point band from 400 to 2599, then
tops up every theme to 12 puzzles per band where the database has them, so rare motifs can be trained at
any level. Puzzles already in the pool are always kept, so saved Woodpecker sets never lose a puzzle.

```bash
curl -L -o .cache/lichess_db_puzzle.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
npm run data:puzzles
```

A test replays every bundled puzzle, so a bad dataset fails `npm run check`. Theme names, descriptions and
categories come from lila's CC0 translations (`npm run data:puzzle-themes`).

## Opening courses

Courses live in `src/features/openings/courses/`, one annotated PGN file per chapter: comments carry
the teaching text and `[%cal]`/`[%csl]` the arrows, so chapters open in any chess program. Every course
is compiled in the test suite, which rejects illegal moves and chapters that give the player two
different moves in one position. Lines are written for the project and checked against Lichess's cloud
evaluations. A chapter marked `demo` is watched rather than played: the coach plays both sides while he explains,
with pause, step back and replay, and it teaches no cards. Moves are scheduled with FSRS-7 through
[ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT).

`npm run check:course -- vienna` audits a course against Lichess: every move the player learns is
compared with Lichess cloud evaluations (moves marked `!?` are deliberate choices), and wherever the
opponent moves, every reply played in at least 1% of rated games between 1000 and 1799 must be prepared.
The coverage half needs a Lichess token with no permissions, created at
<https://lichess.org/account/oauth/token> and saved as `LICHESS_TOKEN=...` in `.env.local` (git-ignored).

The opening explorer page reads the [Lichess opening explorer](https://lichess.org/api#tag/Opening-Explorer),
which requires a Lichess login: players connect their own account through Lichess OAuth with PKCE, granting
no permissions beyond reading public data. The token stays in the browser, and answers are kept in Cache
Storage so explored positions also work offline.

Lessons are narrated by the coach, Viktor, an original character (`src/features/coach/persona.ts`). His voice is Gemini
text-to-speech (a stored remix of the voice Bodi with a short style, a low temperature and a fixed seed, chosen by the
owner by ear because its tone stays the same from bubble to bubble; Google lets the generated audio be used
commercially), recorded ahead of time on the developer's machine with `GEMINI_API_KEY` in `.env.local`:
`npm run data:voice` turns every line the lessons can show into speakable text (chess notation as words), has it
spoken, compresses it with [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders) (MIT) and writes it
to `public/audio/coach/` (git-ignored, like the Maia model). Only changed lines are recorded again, and
`npm run data:voice -- vienna/gambit-ng8` records a single chapter (or `-- vienna` a course) while keeping every other
recording. Requests go one at a time and every recording is levelled to one loudness; when the daily quota runs out
the run stops and the same command finishes it later. Each request speaks up to five bubbles (`together` in
`COACH.voice`), cut apart at the pauses; every clip is transcribed and compared with its text (moves written in
notation are read as spoken, and no word of a neighbouring bubble may be left at either end). Because of that check, an
unclear cut is kept rather than the whole group spoken again, and only the clips that fail are spoken again.
Recordings travel as JSON and play through the Web Audio API, so download managers cannot intercept them. Without
recordings, lessons are simply silent. `npm run voice:samples` is a listening test: six lesson bubbles in several
voice versions, including Kokoro-82M ([kokoro-js](https://github.com/hexgrad/kokoro), Apache-2.0), the voice used
before.

Opening names come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0):
`npm run data:openings` replays every named line from a pinned commit and writes
`public/data/opening-names.v1.json`, keyed by position so transpositions are named too.

## First Moves

A lesson course for people who have never played, or only know some of the rules, for the levels New to chess and
Beginner (about 400–600; `src/features/openings/courses/basics/`, category Getting started,
[plan](docs/plans/beginner-course.md)): the board, each piece, what pieces are worth, check, checkmate, stalemate,
the other draws, castling, promotion, en passant, looking before you move, mate in one, reading moves, and a first
game. Every rule is from the FIDE Laws of Chess in the project's own words, and every position was made for the
lessons. Lessons need real positions, so the kings stand in the corners while the pieces are introduced.

The practice (`src/features/basics/`) has five kinds of exercise: **reach the target** and **capture them all** (a lone
piece on a board without kings, scored by the fewest moves, found by a breadth-first search), **tap the squares**,
**yes or no** and **find the move**. Boards without kings use a small move generator (`src/lib/chess/pieceMoves.ts`,
tested against chess.js), since chess.js refuses them. Answers that the rules decide (check, mate, stalemate, castling,
en passant, not enough material) are checked against chess.js in the tests. Missed rules become concept cards
(`basics.cards`), reviewed with fresh exercises at `/courses/first-moves/basics-review`. The last lesson starts a
game against the coach with Maia's **Gentle** style at 600 (`src/features/play/maiaPlay.ts`): it looks further down
Maia's list of human moves and flattens the odds, so it picks the weaker ones more often. Gentle is offered on the
Play page too. The welcome suggests the course to New to chess and Beginner players.

## Opening Principles: Foundation

A lesson course for players rated about 400–1200 (`src/features/openings/courses/principles/`,
[plan](docs/plans/opening-principles-course.md)): the centre, development, castling, saving time, the weak f7 square,
loose pieces, the traps players at that level really fall into, punishing rule-breakers and when the rules bend, with
master miniatures and a tour of the openings. The principles are credited to the masters who taught them (Emanuel
Lasker's _Common Sense in Chess_, 1896, and others); every word is the project's own. Master games are moves only, each
checked against two sources: Greco v NN (c. 1620), Légal v Saint Brie (c. 1750), Anderssen v Kieseritzky (1851), Morphy
v Duke Karl and Count Isouard (1858), Teed v Delmar (1896), Réti v Tartakower (1910), E. Lasker v Thomas (1912), Gibaud
v Lazard (1924, probably apocryphal, as the lesson says), Canal v NN (1934) and Fischer v Fine (1963).

The opening rules are pure functions (`src/features/principles/rules.ts`: develops, towards the centre, castles,
centre pawn, same piece twice, early queen, edge pawn, f-pawn, king walk, leaves a piece loose, connects the rooks).
Exercises name their rules and are judged against Stockfish scores of every legal move, stored with the position:
**right** follows the rule within half a pawn of the best, **playable** is within half a pawn but not the rule's move,
anything worse is a **miss**, and a hint makes it a miss. Play-outs are the first twelve moves against Maia at the
player's level (Maia's lowest setting, 600, stands in below that); Viktor stops the game when a move breaks a rule in
force and costs more than half a pawn, or loses more than a pawn and a half, and the player retries. In rule-breaker
mode Maia now and then picks a human-looking move that breaks a rule and that Stockfish shows can be punished. Missed
rules become concept cards (the store shared with the endgames), reviewed with fresh positions at
`/opening-practice/review`. After a game, the principles check (`src/features/principles/gameCheck.ts`) lists the rules
the player broke in the first twelve moves, each linked to its lesson, on the game review summary and after Play games;
where the game is analysed, a break the engine finds harmless is left out.

`npm run data:opening-examples` streams the January 2015 Lichess games already used for the endgames (rated blitz,
rapid and classical, both players 800–1300: 47,854 games), counts the known traps (chapter 10 teaches the most common),
finds rule-breaking moves that were punished within a few moves, and has Stockfish check a sample of each; candidates
and the trap moments go to `.cache/`. `npm run data:opening-puzzles` keeps the Lichess puzzles (CC0) tagged "opening"
and rated 400–1200 under the research report's tiered quality filter. Positions chosen by hand go in
`scripts/data/opening-principles/<set>.json`; `npm run data:opening-exercises` scores every legal move with Stockfish
and writes `public/data/opening-principles/exercises.v1.json`, with a provenance log per set beside it. Real games are
cited by their Lichess link only.

## Middlegame: Foundation

A lesson course for players rated about 800–1400 (`src/features/openings/courses/middlegame/`,
[plan](docs/plans/middlegame-course.md)) in five parts: how to think, tactics, plans, attack and defence. All its chapters are written and approved. The ideas are credited to those who taught
them (the scan of checks, captures and threats after Dan Heisman, candidate moves and calculation after Alexander
Kotov); every word is the project's own. Master games are moves only, each checked against two sources: Schulder v Boden (c. 1853), Anderssen v Dufresne (1852), Paulsen v Morphy (1857), Zukertort v Blackburne (1883), Steinitz v von Bardeleben (1895), Levitsky v Marshall (1912), Bernstein v Capablanca (1914), Lasker v Capablanca (1914), Adams v Torre (1920, very probably composed, as the lesson says) and Torre v Lasker (1925).

`npm run data:middlegame-puzzles` keeps, per motif, Lichess puzzles (CC0) rated 800–1399 under the tiered quality filter
(no endgames, at most three moves of the player's), easy to hard, with the counts per motif in
`public/data/middlegame/puzzles.provenance.json`. `npm run data:middlegame-moments` searches the January 2015 games
between two 800–1400 players for positions where one move stood out and the player missed it, sorted by part of the
course. `npm run data:middlegame-exercises` turns decisive puzzles around (the position before the blunder becomes
"find a safe move"), scores every legal move of each exercise with Stockfish, and writes
`public/data/middlegame/exercises.v1.json` with a provenance log per set; hand-chosen sets are in
`scripts/data/middlegame/`. `node scripts/check-middlegame-lesson.ts <chapter>` checks a lesson's moves with Stockfish.

An exercise names an idea (`src/features/middlegame/ideas.ts`: forcing move, safe move, stop the threat, open file, weak
pawn, outpost, worst piece, …): **right** carries it out within half a pawn of the best, **playable** is within half a
pawn but another idea, anything worse is a **miss**. Misses become motif cards, reviewed with fresh positions, mixed and
unnamed.

## Opening Principles: Advanced

A lesson course for players rated about 1200–1800 (`src/features/openings/courses/principles-advanced/`,
[plan](docs/plans/opening-principles-advanced-course.md)): what happens when the opening rules argue, in four parts:
time and material, the centre and the pawns, decisions, and from opening to plan. Its rules continue Foundation's list
from 15 to 30 in the same catalogue and review cards. The ideas are credited to those who taught them (Steinitz, Emanuel
Lasker, Capablanca's _Chess Fundamentals_ of 1921, Tarrasch, Nimzowitsch and Réti, Vuković); every word is the
project's own. Master games are moves only, each checked against two sources: Rotlewi v Rubinstein (1907), Nimzowitsch
v Tarrasch (1914), Fischer v Spassky (1972, game 6), Karpov v Korchnoi (1974, game 2) and Karpov v Kasparov (1985,
game 16); the sources are listed in `scripts/data/opening-principles-advanced/lessons.json`.

Lessons can ask the player to **guess the master's move** (`[%guess …]` in the PGN, with `[%near …]` listing the moves
Stockfish rates nearly as good: full points, half, or none, and the game goes on with the master's move) and a
**structure quiz** (`[%quiz Question|*Right|Wrong|Wrong]` with `[%why …]`). Exercises are judged within a third of a
pawn (`TOLERANCE_BY_COURSE` in `src/features/principles/catalogue.ts`), and play-outs start from a named opening and go
to move 15 (`src/features/principles/openingStart.ts`). `npm run data:advanced-moments` searches the January 2015 games
between two 1200–1800 players for opening moves that gave away at least a pawn;
`node scripts/choose-advanced-exercises.ts` picks each chapter's ten exercises (and six more for tests and review) from
them; `npm run data:opening-exercises` scores them with the Foundation's. `npm run data:advanced-facts` reads the
Lichess explorer at 1200–1800, rapid and classical, for the lessons' plain-words statistics.
`node scripts/check-advanced-lesson.ts <chapter>` checks a lesson with Stockfish, its guesses' near moves included.

## Strategy course (removed)

A course on the ideas of Edward Lasker's _Chess Strategy_ (1915,
[Project Gutenberg #5614](https://gutenberg.org/ebooks/5614)) was started and then removed; Middlegame: Foundation and
the other course plans took its place. Its book tool stays for future courses built on old books:

`npm run data:book -- .cache/books/lasker-chess-strategy.txt` reads the book's text diagrams and its games
in English descriptive notation ("Kt-KB3") into positions and standard moves, for writing lessons. Output
stays in `.cache`; misprints are fixed in `scripts/books/<book>.corrections.json`. Where Lichess has no
cloud evaluation, `check:course` checks moves with the app's own Stockfish run in Node.

## Boards, pieces and themes

The 2D boards and piece sets offered on Lichess are available, except the Wood 4 board, which the project's
own Castle wood replaced, and the 17 piece sets for non-commercial use only (CC BY-NC-SA). `npm run data:lichess` downloads them
from a pinned commit of [lila](https://github.com/lichess-org/lila). Sets whose licence does not allow
redistribution (personal-use or unlicensed) are downloaded for local use but git-ignored, so the
repository stays publishable; see [public/pieces/LICENSES.md](public/pieces/LICENSES.md).

A "Wood 3D" board and piece set comes from Screaming Brain Studios' CC0
[2D Chess Pack](https://opengameart.org/content/2d-chess-pack), prepared by `scripts/build-wood-set.py`
(Python with Pillow and NumPy). The "Castle" pieces and wooden boards are the project's own, made by
`scripts/build-castle-set.py`. Move, capture, check and game-end sounds are Kenney's CC0
[Impact Sounds](https://kenney.nl/assets/impact-sounds) (`assets/sounds`), packed into one file by
`npm run data:sounds` so download managers don't intercept them.

The logo, a flat ivory rook on dark green, was designed with an AI image model (Gemini) for the project owner and
traced into vector shapes. `python -P scripts/build-app-icons.py` (Pillow) holds the drawing and makes the logo
(`public/favicon.svg`) and the installed app's icons from it.

The built-in background, a Milky Way picture supplied by the project owner as free to share, is
`public/backgrounds/default.jpg`: a 3840 × 2160 copy of a 19200 × 10800 original, made with
`scripts/build-default-background.ps1` (Windows' built-in imaging, nothing to install). New visitors
start with the Mist gradient instead, in the logo's green theme with the Castle wood board and Castle pieces; all can be changed in
Preferences.

The coach's portrait, `src/features/coach/viktor-vale.webp`, is an AI-generated image of an invented person,
supplied by the project owner for the app; it is a 320 × 320 crop of a 1254 × 1254 original.

The 24 profile pictures in `src/features/profiles/avatars` are AI-generated images of invented characters, made for the
app with Google's Gemini image model on the project owner's account (December 2026) and cropped to 192 × 192.

The colour themes are [Monkeytype](https://github.com/monkeytypegame/monkeytype)'s (GPL-3.0), built
into `src/preferences/appThemes.json` by `npm run data:themes`.

## Maia

The Play page uses [Maia-3](https://www.maiachess.com) by the CSSLab at the University of Toronto, a
neural network trained to predict the moves humans of a given rating play (GPL-3.0). It runs entirely in
the browser: a Web Worker executes it with [ONNX Runtime Web](https://onnxruntime.ai) (MIT), and the model
is downloaded once, checked against its SHA-256 digest and stored in Cache Storage.

`npm run data:maia` downloads the model from a pinned upstream commit into `public/models/` and verifies it.
The file is too large for git, so it is ignored there. With the model present, `npm test` also runs the real
network on a few positions.

## Stockfish

Positions are analysed by [Stockfish](https://stockfishchess.org) 19 compiled to WebAssembly by
[Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0). It runs in a Web Worker in the browser:
`src/features/analysis/engine/` speaks UCI to it, runs one search at a time, cancels searches cleanly and reports
every score from White's point of view.

Two single-threaded builds are offered: **lite** (~1.9 MB, a smaller network that is still far stronger than any
human), used by default, and **full** strength (~99 MB), downloaded only when chosen. Multi-threaded builds would need
a cross-origin-isolated page, which breaks the Lichess sign-in. `npm run data:stockfish` downloads the lite build from
a pinned release into `public/engines/` and verifies its SHA-256 digests; `npm run data:stockfish -- --full` adds the
full build. The files are git-ignored, like the Maia model.

The **analysis board** (`/analysis`, and as a full-screen panel over puzzles, Woodpecker, Storm results, Maia games,
the explorer and lessons) shows an evaluation bar, up to five engine lines and the best move as an arrow, with
variations. While a panel is open, the page behind it ignores its hotkeys and puzzle trainers hold their
auto-advance.

**Endgames** (`/endgames`) are drilled and played out against perfect defence: the basic mates, stalemate traps, king
and pawn endings (some as defence exercises with the lone king), queen against a pawn, and two pawns against one, from
random positions with the wanted result, difficulty and traps, and Lucena and Philidor from textbook positions. Viktor defends with the
tablebase's longest resistance, and the moment a move throws the result away (stalemate, a hanging piece, the
fifty-move rule, or just a lost win) he stops the game, says what went wrong, shows a better move and lets the player
try again. A finished play-out is Missed after any mistake, Clean when it took no more than par (the moves perfect play
needs) plus half again, at least five, and Solved otherwise. Endings without a par (holding a draw, winning a pawn,
and those Stockfish judges) are Solved at best. **Drills** ask for one move in ten positions: any move that
keeps the result counts, though in mates a much slower one is a miss and a slightly slower one earns a word about the
quicker move. A missed drill session or play-out puts the ending on a **concept card** (FSRS, as for openings); the
review at `/endgames/review` tests each due card with a fresh position, so the method is learnt rather than one
position ([plan](docs/plans/endgame-course.md)).

The course's real-game examples come from `npm run data:endgame-examples`, which streams a Lichess monthly game
database ([database.lichess.org](https://database.lichess.org), CC0; January 2015, 286 MB, downloaded by hand into
`.cache/` and checked against its published SHA-256), keeps rated blitz, rapid and classical games between two
800–1300 players that reached one of the course's endings, and lists the first move in that ending that threw the
result away, judged by the local tables. Lessons cite a chosen game by its Lichess link, never by its players. (The
games behind the puzzle dump are no help here: Lichess makes puzzles from stronger players' games.)

**Endgame tablebases** answer positions of up to five pieces perfectly, for the endgame course
([plan](docs/plans/endgame-course.md)). `npm run data:tablebase` downloads the
[Syzygy](https://github.com/syzygy1/tb) 3–5-piece tables (290 files, 939 MB) from Lichess's mirror into `.cache/syzygy`,
checks each against the SHA-256 list pinned in `scripts/data/syzygy-3-4-5.sha256`, and copies the 46 tables the course
reaches (its endings and what their captures and promotions lead to, ~105 MB) to `public/tablebase/`. Both are
git-ignored. The app reads them with its own TypeScript reader (`src/lib/chess/syzygy`, following the format as
implemented in [Fathom](https://github.com/jdart1/Fathom) and Stockfish's `tbprobe.cpp`), which searches captures, en
passant and the side to move a table leaves out, and runs on a small board of its own because chess.js is too slow for
the hundreds of moves a probe tries. Distances to mate, which Syzygy does not store, come from a small solver for the
three-piece endings (`src/lib/chess/endgame/threePiece.ts`). Where neither answers (more than seven pieces, or offline), the player's Stockfish build scores every legal move and two pawns or more counts as a win. Anything the local tables cannot answer goes first to the
[Lichess tablebase](https://lichess.org/api#tag/Tablebase) one request at a time, pausing a minute after "too many
requests", with answers cached for good (`src/features/endgames/tablebase`). The tests compare all three with answers
recorded from Lichess (`node scripts/build-tablebase-fixtures.ts` records them again).

**Your games** (`/games`) imports games from Chess.com's
[published-data API](https://www.chess.com/news/view/published-data-api) or Lichess's
[game export](https://lichess.org/api#tag/Games/operation/apiGamesUser) (neither needs a sign-in), PGN from any other
site, and finished games against Maia. The import chooses how many of the newest games to take (25 to all), which
speeds, rated games only, and whether to skip games against bots and computers (Lichess marks both; Chess.com's archive
never contains computer games). Games are analysed straight away or imported for later and queued by hand. Games live in IndexedDB. While the app is open, Stockfish analyses them in the background
at one second per position, newest first, saving after each position and pausing while an analysis board is in use.
Each move is judged by the winning chances it gives away and accuracy follows
[Lichess's formula](https://lichess.org/page/accuracy), so the numbers match what players know.

The **game review** gives every move of both sides a mark, drawn on the board and in the move list and counted per
side next to each side's accuracy. Inaccuracy, mistake and blunder are Lichess's judgements; a **miss** is a mistake
or blunder straight after the opponent's error that hands their gift back. Moves that lose almost nothing are
**best** (Stockfish's choice or as good), **excellent** (under 2% of winning chances) or **good**. Stockfish's move is
**great** when the second-best move (kept from a two-line analysis) is clearly worse, and a near-best move is
**brilliant** when it leaves material en prise without being lost or already winning anyway. **Book** moves follow named
opening positions from the first move, and a move is **forced** when it is the only legal one. Games analysed before
the second-best move was kept can be analysed again from the games list or the review.

Once a game is analysed, its mistakes become **puzzles**. Each of your mistakes and blunders, and each slip right
after your opponent blundered, is a candidate. Stockfish (two lines, 1.5 s a position) keeps it only when the best move
is clearly better than the second best, as Lichess requires of its puzzles, and extends it while your next move is
also the only good one. Puzzles are tagged with Lichess themes by simple detectors (fork, hanging piece, mate in N,
back-rank mate, promotion, length, phase). They appear under **From your games** in blunder puzzles, and a Woodpecker
set can be built from **your mistakes**: every puzzle you have missed plus every puzzle from your games.

## Welcome page

The start page (`/`) greets the player and lists **Today**: each Woodpecker set's daily goal, due opening reviews,
waiting blunder puzzles and, until there are some, importing games. Each task ticks itself once done. It also shows
the **streak** (days in a row with any training), up to three numbers that **moved this week** (puzzle rating, game
accuracy, puzzles solved, opening moves learnt, each against the week before), the latest analysed game and quick
links.

## Training plan and the AI coach

**Training plan** (`/plan`) reads the analysed games for where points go (winning chances lost per move in the
opening, middlegame and endgame), the tactics missed most (from the puzzles made from your games), mistakes made in time
trouble and how often winning positions are converted. A pure scheduler splits the daily time budget (20 to 90 minutes,
45 by default) between Woodpecker or themed puzzles, Puzzle Storm (when the clock is costing points), openings, blunder
puzzles and reviewing a game, and says why each session is there. It schedules only training the app has.

**Viktor**, the coach, writes a daily report on the plan page and walks the player through each analysed game: an
introduction, then up to eight key moments (the player's brilliant and great moves, errors and misses, and the
opponent's blunders with the reply that punishes them), each shown on the board with its mark and arrows, then a closing
word. The rule is that Stockfish and the app decide what is true and the AI only explains it: the AI receives a compact
set of verified facts (scores from the player's side, marks, the moments with Stockfish's lines, phase, clock) and the
instruction to mention nothing else; the game review comes back as JSON in a fixed shape, one entry per moment. Every move in its text is then checked against the facts (piece moves, captures, checks, promotions and castling;
bare squares are left alone); a draft that invents a move is rewritten once and otherwise rejected. Without an API key,
or when a draft is rejected, rule-written template commentary is shown instead.

The player brings their own key, for **Gemini** or **Claude** (Preferences → ai coach, and an optional step of the
welcome), kept in this browser for the profile and sent only to that provider. A step-by-step guide shows how to get
each key, with a Test key button. Gemini comes first because Google gives a free allowance on its Flash models: the app
calls `gemini-3.8-flash` through Google's REST API directly, streaming where text shows as it comes, with no SDK.
Claude goes through the official [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript)
(Apache-2.0): Claude Opus 5.5 by default (with Anthropic's automatic fallback if a request is declined), Claude Haiku
5.5 the cheap choice. Both write under the same rules (`CoachWriter` in `src/features/coach/writer.ts`; prompts and
checks in `commentary.ts`). Commentary is kept, so a game is never paid for twice.

**In the game review** the player can also try their own moves from any position (a side line, judged with the review's
own marks once Stockfish has searched it, kept with the game) and **ask Viktor** about the position on the board: four
quick questions, or any question typed when a key is set. Every answer is written from facts gathered first (Stockfish's
top three lines, the review's verdict on the last move, a threat search, Stockfish's reply to any move the question
names) and checked like the rest; without a key the quick questions are answered by rule from the same facts.

## Beta build

`npm run build:beta` builds the app for others into `dist-beta/`, with the settings in `.env.beta`:

- piece sets licensed for personal use only (`restricted` in `src/preferences/catalog.ts`) and the voice samples are
  left out, and the piece picker no longer offers those sets;
- Maia-3 is downloaded from its pinned upstream copy (`VITE_MAIA_URL`), since static hosts cap files at 25 MiB; the
  app checks its SHA-256 digest whatever the source;
- the account menu (top right) shows **Send feedback** once `VITE_FEEDBACK_URL` names a form.

The build fails if any file is over 25 MiB (Cloudflare Pages' limit); see `vite.shared.ts`. Everything else, Lichess
sign-in included, works on any address: training needs no server and keeps each visitor's data in their own browser.
The community server under `/api` deploys with the build (see Community).

## First-run welcome

A new profile opening the start page goes to the **welcome** (`/welcome`, no account): the coach asks for a name, a
level, what to work on and how long a day, offers to import games, then suggests where to begin. Every step can be
skipped. The level is one of five bands (New to chess to Strong, pawn to queen), a typed rating, the public rapid or
blitz rating read from a Lichess or Chess.com username, or the result of six puzzles that home in on the player
("Find my level"). It sets where the puzzle rating starts, Maia's strength, Woodpecker's suggested preset, the
training plan's balance and which courses are marked "Suits your level". Profiles that already have history skip the
welcome and see a card asking for their level; everything is changeable later on the Profile page.
([plan](docs/plans/onboarding.md))

## Profiles and stats

Several people can share one device: **Profile** (the avatar menu at the top right) switches between profiles,
adds new ones and deletes old ones with all their data. Each profile has a name, an avatar colour, a level, an optional
rating goal and the Chess.com username its games come from. **Download a backup** saves a profile to one file;
**Restore from a backup** adds it on any device as a new profile, never overwriting anything. The file leaves out AI
keys and the Lichess connection, so it is safe to pass on; set those up again after restoring.

**Your stats** (`/stats`) brings every area together: Chess.com ratings by speed against the goal, game results,
accuracy and its trend, blunders and mistakes per game, results by speed and by opening, the puzzle rating and its
30-day change, Woodpecker progress, opening moves learnt and due, and the record against Maia.

## Accounts, cloud save and usage counts

Everything here is optional and follows [docs/plans/accounts-and-cloud-save.md](docs/plans/accounts-and-cloud-save.md).
The server is Cloudflare Pages Functions under `functions/api`, on the app's own address, with the logic in `server/`
(tested against SQLite and an in-memory bucket) and D1 tables made by `migrations/`.

- **Accounts** (`server/auth.ts`, `server/accounts.ts`): sign in with Discord, Google or Lichess, and link several to
  one account. Each shares only an id, a name and a picture; each profile has its own signed, HTTP-only session cookie.
- **Cloud save** (`server/saves.ts`, `server/saveStore.ts`, `src/features/cloud`): a signed-in profile's progress is
  kept in R2 in parts and synced, with each store's own merge for work done on two devices. AI keys, the Lichess
  connection and device settings never travel (`src/lib/storage/cloud.ts` and its test). Players can download what the
  save holds, as a backup file, and delete the account with it; an account unused for two years is deleted with its save
  (`server/retention.ts`).
- **Usage counts** (`server/usage.ts`, `src/features/usage`): anonymous daily totals of what players do, with a switch
  in Preferences. The owner's Stats page (`/owner`) reads them behind Cloudflare Access (`server/access.ts`).

`/privacy` says what is kept. Until the database and secrets are set, every route answers 503 and the app shows
accounts as unavailable. Locally,
`npm run api` brings the local database up to date (`npm run api:db`, through `wrangler.local.jsonc`) and runs it with
Wrangler on port 8788 (secrets in a git-ignored `.dev.vars`) and `npm run serve` passes `/api`
to it. Playing friends, correspondence games, an open lobby, sharing, leaderboards and clubs come next.

## Roadmap

1. ~~Coordinate trainer~~ (find, hear, name, multiple-choice, move-notation and board-free drills, a beginner path, timed and survival rounds, personal bests, a map of
   weak squares and rounds that target them)
2. ~~Tactics with Woodpecker cycles~~ (fixed sets, 7 cycles, halving time targets, solution playback)
3. ~~Puzzles with a Glicko-2 rating~~ (random or themed, difficulty and colour, Puzzle Storm, dashboard,
   blunder puzzles)
4. ~~Woodpecker schedules~~ (daily goals on chosen weekdays, streaks, projected finish)
5. ~~Practice games against Maia~~ (600–2600, takebacks, draw offers, history, PGN)
6. Opening repertoire with spaced repetition (FSRS)
7. Endgames played against tablebase defence ([plan](docs/plans/endgame-course.md))
8. Stockfish analysis everywhere, game import (Lichess, Chess.com, PGN) and analysis, puzzles and Woodpecker sets
   from your own mistakes, profiles and backup, a welcome page, a personalised training plan with AI-written
   commentary, PWA install ([plan](docs/plans/analysis-and-coach.md))
9. Community and coach ([plan](docs/plans/community-and-coach.md)): ~~free moves on the game review~~, ~~Gemini or
   Claude for the coach, with a key guide~~, ~~Ask Viktor~~, a Capablanca _Chess Fundamentals_ course in Classic books,
   ~~sign-in with Discord, Google or Lichess, cloud save and usage counts~~, then playing friends, correspondence, an open lobby, sharing, leaderboards and clubs

## Licence

[GPL-3.0-or-later](LICENSE). The board is [chessground](https://github.com/lichess-org/chessground) (GPL-3.0);
the Maia-3 network is by the [CSSLab](https://github.com/CSSLab) (GPL-3.0); Stockfish is by the Stockfish developers and
Stockfish.js by Nathan Rugg (both GPL-3.0). The Syzygy endgame tables are by Ronald de Man and may be freely
redistributed; the tablebase reader follows Fathom (MIT) and Stockfish's `tbprobe.cpp` (GPL-3.0).
Piece sets are by their respective authors under GPL-compatible licences; see
[public/pieces/LICENSES.md](public/pieces/LICENSES.md).
The logos linking to other sites (`src/app/socialLogos.ts`) come from
[Simple Icons](https://github.com/simple-icons/simple-icons) (CC0) and are their owners' trademarks.
