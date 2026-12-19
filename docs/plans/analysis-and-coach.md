# Stockfish, game analysis and the AI coach: plan

Status: **agreed** (2026-11-11); see the decisions at the end.

This covers the owner's request of 2026-11-11: Stockfish everywhere, a game-analysis page with imports, Woodpecker
sets from your own mistakes, user profiles and stats, a welcome page, a personalised training plan, and AI-written
commentary. It is roadmap 8, which merged the former items 8 (dashboard, backup, PWA) and 9 (Stockfish analysis,
blunder puzzles from games).

## The one rule that shapes everything

**Stockfish and our own code decide what is true; the AI only explains it.** Language models are unreliable at
chess: they invent moves, misread positions and miscount material. So the AI is never asked "what went wrong in this
game?". It is given a list of verified facts (engine evaluations, the moves that lost points, the missed tactic and its
theme, the clock, where the game left your repertoire) and asked to turn them into friendly, clear writing. Every
move it mentions must appear in the facts, and the app checks that before showing the text.

This keeps the commentary correct, and it means the AI model can be swapped (cloud, local or none) without touching
the analysis.

## Parts, in build order

Each part ends in something usable, is committed on its own, and passes `npm run check`.

### 1. Stockfish in the browser

- Stockfish (GPL-3.0) compiled to WebAssembly, run in a Web Worker like Maia. A `data:stockfish` script fetches a
  pinned release and checks its SHA-256 digests, like `data:maia`. The browser keeps the files in its HTTP cache; the
  PWA (part 8) makes them available offline.
- An engine client with a UCI protocol layer that can be tested on its own: `analyse(fen, { depth | movetime,
multiPv })` returning evaluations and principal variations, with cancellation when the position changes.
- Single-threaded first. Multi-threading needs cross-origin isolation (COOP/COEP headers), which can break the
  Lichess sign-in and third-party images, so it is a later, measured upgrade.

### 2. "Analyse with Stockfish" everywhere

One shared **analysis board**: evaluation bar, the top three engine lines, best-move arrow, free move entry, and
"back to the puzzle" or "back to the lesson". It opens from:

- puzzles, Puzzle Storm (after the run), blunder puzzles and Woodpecker (after each puzzle is solved or failed, so the
  engine never gives the answer away);
- the opening explorer and lessons (any position);
- finished games against Maia.

### 3. Game import and analysis (new "Games" section)

- **Import** by username: Lichess (public games API) and Chess.com (public data API); both are free, need no login and
  work from the browser. Every other site (Chess24 archives, ChessBase, Chesstempo, OTB score sheets typed in) through
  **PGN paste or file upload**, which every chess site can export. Pasting a Lichess or Chess.com game link imports that
  game. Your own games against Maia are included automatically.
- **Analysis** of each game in the background, a few games at a time: evaluation graph, accuracy per side,
  inaccuracies, mistakes and blunders (using Lichess's published win-percentage method, so numbers feel familiar),
  the best move at each mistake, and the moment you left your prepared opening.
- Stored in IndexedDB through a validated, versioned store (games are too large for localStorage).
- Agreed 2026-11-11, widened the same day at the owner's request: the import chooses the site (Chess.com or Lichess),
  how many of the newest games (25 to all), which speeds (bullet off by default), rated only, skipping bots and
  computers, and whether to analyse now or later; later fetches add only new games. Stockfish thinks **1 second per move** (about 1.5 minutes per
  game with the lite build). Analysis runs only while the app is open and resumes where it stopped.

### 4. Puzzles from your own games, and Woodpecker sets from mistakes

- A **missed-tactic finder**: a position where the opponent blundered and you didn't punish it, or where you blundered
  into a tactic, becomes a puzzle when the winning line is clear (the best move is much better than the second best).
  Themes are tagged with simple detectors (fork, pin, hanging piece, back rank, mate in N, …).
- These join **blunder puzzles** (the "From your games" placeholder is filled in).
- **Woodpecker from mistakes:** a new set type built from your missed puzzles and your own-game puzzles. This needs the
  Woodpecker model to accept puzzles that are not in the bundled pool. The "missed puzzles" half can ship before
  Stockfish, since that data already exists.

### 5. Profiles and stats

- **Profiles on this device**: name, avatar, rating goal, linked Lichess and Chess.com usernames, and every store kept
  per profile, so two people can share a computer. Switching profile is a menu at the bottom of the sidebar.
- **Backup**: export everything to one file and import it on another device. This is how you move between
  computers until (unless) cloud accounts exist.
- **Stats page**: puzzle rating history, Woodpecker cycles, opening recall, game accuracy over time, results by
  opening and by time control.

### 6. Welcome page

The new home page: greeting, today's plan with tick-boxes, streak, the three numbers that moved this week, the latest
analysed game, and quick links. It replaces the current landing page and becomes the PWA start screen.

### 7. Insights and the training plan (new "Training plan" section)

- **Meta analysis**, all pure functions over analysed games and training history: where you lose points (opening,
  middlegame, endgame), tactics you miss most by theme, time trouble (from clock times in the PGN), how often you convert
  winning positions, where you leave your repertoire, and how training results have moved.
- **Weekly plan**: a pure scheduler that turns those weaknesses and a daily time budget you choose into sessions,
  for example "20 min Woodpecker (forks set), 10 min openings (5 Caro-Kann lines due), 10 min endgames". It only
  schedules training that exists; endgames appear once roadmap 7 is built.
- **Coach commentary**: a short written review per game and a weekly report explaining the plan, written by the AI from
  the facts above, in the coach's voice and personality. Without an AI configured, the same facts are shown as
  plain template sentences, so nothing depends on it.

### 8. PWA install

Offline caching of the app shell and data, installable on desktop and phone.

## The AI: options for this laptop

This computer: Intel Core i5-1334U, Intel Iris Xe graphics (built into the processor, no separate graphics card),
16 GB memory, 37 GB free disk.

| Option                                                         | Quality        | Speed here                                | Cost                                                      | Privacy and offline                           |
| -------------------------------------------------------------- | -------------- | ----------------------------------------- | --------------------------------------------------------- | --------------------------------------------- |
| **A. Claude API, your own key**                                | Best           | A few seconds                             | Opus 5.5: ~5 cents per game review; Haiku 5.5: ~0.2 cents | Sends game facts to Anthropic; needs internet |
| **B. Open-source model via Ollama** (Qwen, Gemma, Llama, 3–8B) | Fair to good   | 1–3 minutes per review (no graphics card) | Free; ~2–5 GB download + installing Ollama                | Fully private, works offline                  |
| **C. Open-source model inside the browser** (WebLLM)           | Fair           | Slow on Iris Xe, may fail                 | Free; 2–4 GB download per browser                         | Fully private, offline                        |
| **D. No AI**                                                   | Templates only | Instant                                   | Free                                                      | Private                                       |

Because the AI only rewrites verified facts, a small model does much better here than it would at real chess analysis,
which makes B viable. Whatever is chosen, it sits behind one `CoachWriter` interface with D always available as the
fallback, so other options can be added later without changing the rest.

For the open-source release, A means every user brings their own key (it stays in their browser, like the Lichess
token); B suits people with a graphics card.

## Decisions (agreed 2026-11-11)

1. **AI:** option A first (Claude API with the user's own key, Claude Opus 5.5 by default, Claude Haiku 5.5 selectable
   in Preferences as the cheap choice), with D as the fallback. Option B (Ollama) follows as a second `CoachWriter`.
2. **Accounts:** profiles on this device plus backup files. No server; cloud accounts would need their own plan.
3. **Stockfish:** both builds. Lite (~1.9 MB) by default; full strength (~99 MB) downloaded only when chosen in
   Preferences.
4. **Order:** this work starts now and the Vienna course content pauses until it is done.
