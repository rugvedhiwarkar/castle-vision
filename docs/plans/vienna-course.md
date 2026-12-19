# The Vienna Game: course plan

Agreed with the owner on 2026-11-13, after all earlier course content was deleted. This replaces the "White: Vienna
course" section and the "Move trees" rule of [openings.md](openings.md); its teaching rules and script standard still
apply. Background: [docs/research/legal-opening-move-tree-sourcing.md](../research/legal-opening-move-tree-sourcing.md).

## What the course is

**The Vienna Game**: a full White repertoire after 1.e4, in one course with one review queue.

- **Against 1...e5:** the Vienna, 2.Nc3, and the Vienna Gambit 3.f4 against 2...Nf6. Our replies to 2...Nc6, 2...Bc5
  and the rarer second moves are chosen from the data (below), shown to the owner, then fixed.
- **When Black avoids 1...e5:** the same Nc3 spirit.
  - Sicilian, 1...c5: 2.Nc3 with f4 (Closed and Grand Prix ideas): 3.f4 is fixed against 2...Nc6, 2...d6,
    2...e6, 2...g6 and 2...a6; the data chooses against the rest.
  - French, 1...e6: 2.d4 d5 3.Nc3.
  - Caro-Kann, 1...c6: the Two Knights, 2.Nc3 d5 3.Nf3.
  - Scandinavian, 1...d5: 2.exd5, and 3.Nc3 after 2...Qxd5, chasing the queen with the course's knight.
  - Pirc, Modern, Alekhine, 1...Nc6 and other rare first moves: one simple set-up each, with its main traps, not
    deep theory.
- **No calm branch for now** (3.Bc4 against 2...Nf6 can be added later as an optional branch).

## Where the moves come from

Only from data and the engine. Never from Chessly, Chessable or Chess.com courses, books, videos, other people's
Lichess studies, or the deleted chapters in Git history.

- **Statistics:** the Lichess opening explorer, Lichess games (CC0 database), ratings **1200–2000** (explorer
  buckets 1200, 1400, 1600 and 1800), **rapid and classical** only.
- **Evaluations:** Lichess cloud evaluations, or the app's own Stockfish where Lichess has none.
- **Model games:** complete games from the same Lichess database by players rated 2200+, found through the
  explorer's top games and fetched with Lichess's game export. Only the moves are used; all text is ours.

## Selection rules

The tree tool applies these mechanically; every exception is a deliberate, logged choice by the owner.

1. **Black's replies covered:** up to move 4, every reply played in at least **3%** of games in the position;
   from move 5 on, only replies of **10%** or more. Early on, a rarer reply (at least 0.5%) is covered with a
   short "how to punish it" line when the engine says it loses **1.5 pawns** or more. (Changed on 2026-11-13: 3%
   at every depth grew one line past a thousand positions.)
2. **Our moves:** Stockfish's best move, unless a more practical move (higher score at 1200–2000, or a simpler
   plan) is at most **0.3 pawns** worse; such choices are marked `!?`.
3. **Punishing mistakes:** clear and safe. When the best move wins big, a simpler move that keeps a decisive
   advantage is preferred over the sharpest one.
4. **Depth:** about **10–12 moves**, or earlier once the position is settled: Black has no reply reaching the
   share above, or the position has fewer than **500 games**, too few for the numbers to mean much.
5. **Fixed choices:** 1.e4; 2.Nc3 against 1...e5; 3.f4 against 2...Nf6; the anti-1...e5 systems above.

## Provenance log

Every taught move carries a record of why it is there: position, move, rule that chose it, explorer numbers
(rating band, speeds, games, share, date of the query), evaluation (source, depth), and the tool version. The log
lives next to the chapter's PGN and is committed with it. With the Git history, it shows the course is
independent work. This is the reason the course can be sold later.

## The tree tool

`npm run build:tree -- <chapter>` walks the opening from a chapter's start position, applies the rules above and
writes a bare PGN tree (moves, `!?` marks, no commentary) plus its provenance log.

- **Pure core:** the walk and the rules are pure functions, with explorer and engine clients injected and unit
  tested.
- **Respects Lichess:** responses are cached in `.cache/explorer`, requests are made one at a time, and the
  token comes from `LICHESS_TOKEN` in `.env.local` (a read-only token with no permissions).
- **Same rules everywhere:** `npm run check:course` is updated to the same rules (3% then 10%, 0.3 pawns, 1200–2000,
  rapid and classical), so the checker and the builder never disagree.

## Reviewing trees in the app

A draft chapter (a tree without commentary) can be clicked through on the board, with each move's share of
games, score and evaluation shown beside it. Drafts appear only in local builds, never in the shared or beta
build. The owner reviews each tree there before any text is written.

## Teaching

Fresh text only; nothing from the deleted chapters is reused. Claude drafts each chapter by the teaching rules
and script standard in [openings.md](openings.md), every concrete claim is checked with the engine, and the
owner approves it in the app before the next chapter.

- **Statistics in lessons:** Viktor mentions them briefly in plain words where they help ("at your level,
  Black plays this in four games out of ten").
- **Chapter size:** medium, about 6–10 lines (a 15–20 minute lesson), one main idea each.
- **Voice:** recorded for the whole course at once at the end (`npm run data:voice`); lessons stay silent until
  then.

### Chapters (provisional; the data fixes the final split)

0. **Introduction:** the Vienna's ideas, pawn structures and plans, shown as a **demo**. Pieces of both sides
   move by themselves while Viktor explains; the player watches, pauses, steps back and replays.
1. Vienna Gambit: 3...d5
2. Vienna Gambit accepted: 3...exf4
3. Vienna Gambit: Black's other third moves
4. 2...Nc6
5. 2...Bc5
6. Rare second moves
7. Sicilian: 2.Nc3 and f4
8. French: 3.Nc3
9. Caro-Kann: Two Knights
10. Scandinavian, Pirc and Modern, Alekhine, rare first moves (one short chapter each)
11. **Traps:** the traps Black falls into most at 1200–2000, collected.
12. **Model games:** a few complete games showing the plans, replayed as demos with commentary.
13. **Test:** positions drawn from the whole course.

Every chapter ends with a **summary screen**: key moves, plans and what to avoid.

## New app features this needs

- **Draft tree viewer** with statistics (milestone 1).
- **Demo mode:** the lesson player plays both sides automatically, with pause, step and replay (introduction,
  model games).
- **Summary screen** at the end of each chapter.
- **Test chapter:** positions from across the course, scored, without arrows.

## Milestones

1. **Tree tool and the first tree.** The owner creates the Lichess token. Then: the tree tool, the updated
   checker, the draft viewer, and the tree for 2...Nf6 3.f4 (all of Black's third moves). The owner clicks
   through it in the app. No commentary yet.
2. **The rest of the 1...e5 trees,** including the data-chosen answers to 2...Nc6 and 2...Bc5, reviewed by the
   owner.
3. **Lessons for 1...e5:** introduction (with demo mode), then chapters 1–6, one at a time, each approved.
4. **When Black avoids 1...e5:** trees, review, lessons (chapters 7–10).
5. **Extras:** traps, model games, test chapter, summary screens.
6. **Finish:** `npm run check:course` passes, voice recorded for everything, final review in the app.

## Selling later

The course stays in this private repository for now, built so it can be sold: own lines with a provenance log,
own words, no borrowed names. Before any sale, follow the checklist in the research report: move paid content
to its own repository, loaded at runtime under its own licence, and get a lawyer's review.

## Scripts

The owner's answers to the script interview (2026-11-13). They apply to every chapter, on top of the teaching rules
and script standard in [openings.md](openings.md).

### Tone

- **Length varies with the move:** one or two sentences for routine moves, three or four for the moves that matter
  (a pawn break, a trap, a key decision).
- **Light humour, now and then:** a dry, warm remark every few lines, three or four per chapter at most. The
  teaching stays serious.
- **Idea plus one example:** every move gets its idea; where a threat or a mistake matters, one short concrete line
  proves it ("if I take, queen to h5 check wins my rook").
- **Moves are written in words:** "knight to f3", "pawn takes on e5", "castle". No notation in the text.

### Which lines are taught

- **A core per chapter, the rest kept for later:** each chapter fully scripts its 6–10 most useful lines. The rest
  of the tree stays in `drafts/`, untaught, ready for optional deeper chapters later.
- **Most played, plus traps:** the lines Black plays most at 1200–2000 come first, then one or two short lines where
  a common Black mistake loses quickly.
- **Depth: until the plan is clear,** usually move 7–10. The last bubble of a line gives the plan in words, so the
  player is not left memorising moves past the point where the ideas take over.
- **Black's quick-losing mistakes are taught twice:** as a short line in the chapter where they happen, and again in
  the Traps chapter for revision.

### Chapters of the Vienna Gambit

Five chapters, most common reply first (shares at 1200–2000, rapid and classical):

1. **Gambit accepted: 4...Ng8**: 3...exf4 (42%) 4.e5 Ng8, the main retreat.
2. **Gambit accepted: 4...Qe7 and the knight blunders**: 4...Qe7, and 4...Ng4, 4...Nh5, 4...Nd5, 4...Ne4.
3. **3...d6: Black holds the centre** (21%).
4. **3...Nc6 and the bishop moves** (17%; 3...Bb4, 3...Bc5 and 3...Bd6 together 7%, all losing material).
5. **3...d5: Black strikes back** (11%): the most balanced and hardest reply, last.

### Inside a chapter

- **Opening talk:** two or three bubbles before any move (about 30 seconds spoken): the idea of Black's reply, the
  player's plan, and the one thing to watch out for.
- **Questions:** about one per line, usually the move that cashes in on an idea explained earlier in the line
  (winning the piece after Black's mistake). Everything else is shown with an arrow.
- **Statistics:** at Black's branch points, roughly how often players at 1200–2000 choose each move, in plain words
  ("four games in ten"). Win rates only when striking. A handful of numbers per chapter.
- **Who is better, in plain words, never numbers:** under 0.3 pawns "equal" (or "level"); 0.3–0.8 "a small edge";
  0.8–2 "clearly better"; above 2 "winning" (or what it means: "a piece up").
- **Practical choices (`!?`):** one sentence saying the computer slightly prefers another move and why this one is
  simpler or works better in practice.
- **Tempting mistakes of our own:** a warning in words wherever players at 1200–2000 really fall in, with the reason
  in one line. Never shown as a move to learn.
- **Viktor's own mistakes as Black:** he plays the move with Black's hopeful idea, hints that something is wrong,
  and the player finds the punishment as the line's question; he explains fully afterwards.
- **Untaught Black replies:** at a branch point, one sentence naming a rarer move and the idea to use against it.

### Voice and wording

- **Short sentences:** most under about 15 words, none over 25, one idea each. Easy to follow by ear and in
  subtitles.
- **Sayings,** each used only where it fits and at most once per chapter: "Check every check." "A knight on the rim
  is dim." "Development before dessert." "Every piece needs a job."
- **Opening names:** from the Lichess opening list, where a name helps the player recognise a line later.
- **History:** rare and well known, at most one short remark per chapter, only widely recorded facts. Anything
  doubtful is left out.
- **British spelling,** as in the rest of the app.

### Recording voice (owner's choice, 2026-11-13)

- **Google AI Studio's speech generation (Gemini TTS)** instead of Kokoro, after the owner tested the sample script
  there. The owner has confirmed the output is free to use commercially.
- **Voice:** Bodi (Speaker 1 in AI Studio).
- **Style instruction:** "a calm, encouraging mentor in his 40s, that is teaching chess, in a way that his students
  feel calm and control".
- **Done (2026-11-13):** `npm run data:voice` records with the Gemini API (`GEMINI_API_KEY` in `.env.local`), the
  same voice and style for every bubble (`COACH.voice`). `npm run data:voice -- vienna/gambit-ng8` records one
  chapter, so chapter 1 could be recorded early for the owner to review; the rest is still recorded at the end.
- **Changed (2026-11-14):** the owner heard the tone change from bubble to bubble. After a listening test
  (`npm run voice:samples`) they chose a stored remix of Bodi (`voice_s5rkyy97yjxb`) with the style "calm and
  encouraging", temperature 0.2 and seed 7, and every recording is levelled to one loudness. The whole course is being
  recorded again in that voice, 100 bubbles a day.

### Extras

- **Summary at the end of each chapter:** three to five short points in three groups: key moves, your plan, what to
  avoid. Until the summary screen exists, the text is kept with the chapter (`recap`).
- **Model games:** one chapter per section, after the 1...e5 chapters and after the anti-1...e5 chapters, three to
  five games each, comments only at key moments (about 8–12 bubbles per game).
- **Tests:** a short test after each section (about 15 positions) and a final test of about 30 positions.
- **Introduction demo:** 5–8 minutes: why 2.Nc3 and 3.f4, the main pawn structures, a short tour of Black's answers
  to 1.e4 and how the course meets each, what makes the Vienna good at club level, and how the lessons work.

### Deviations from the drafts

The lessons follow the draft trees, except where a deeper Lichess cloud evaluation (seen by `check:course` after the
tree was built) put the tree's move more than 0.3 pawns behind the best one. Each change is logged here.

- `gambit-nc6`, 3...Bb4 4.fxe5 Bxc3: **5.bxc3** instead of the tree's 5.dxc3 (cloud, depth 27: +2.59 against
  +2.25).
- `gambit-nc6`, 3...Nc6 4.fxe5 Nxe5 5.d4 Ng6 6.e5 Ng8 7.Nf3 Bb4: **8.Bb5** instead of the tree's 8.h4 (cloud,
  depth 41: +1.60 against +1.19).
- Practical picks from fewer than about 100 games, or odd for a club player, are replaced by the engine's move:
  - `caro-kann-other`, 3...Nf6 4.e5 Ne4: **5.Ne2** instead of 5.Nb1 (32 games; +0.53 against +0.31).
  - `caro-kann-dxe4`, 4...Nf6 5.Qe2 Bg4: **6.h3** instead of 6.c3 (82 games; +0.47 against +0.23).
  - `caro-kann-other`, 3...Bg4 4.Be2 dxe4: **5.Nxe4** instead of 5.Ng5 (74 games; +0.32 against +0.14).
  - `french-nf6`, 3...dxe4 4.Nxe4 Nd7: **5.Nf3** instead of 5.g3 (+0.63 against +0.18 in a local search).
  - `french-nf6`, 4.Bg5 h6 5.Bxf6 Qxf6: **6.exd5** instead of 6.a3 (169 games; +0.36 against +0.27).
  - `french-nf6`, 4.Bg5 Bb4 5.e5 h6: **6.Bd2**, the main line, instead of 6.Be3 (+0.61 against +0.51).
  - `d6`, 3.d4 f6: **4.Nf3** instead of 4.Be2 (61 games; +1.72 against +1.47).
  - `pirc`, 3.Nc3 g6 4.f4 Bg4: **5.Be2** instead of 5.Qd3 (252 games; +1.42 against +1.34, and simpler).
  - `pirc`, 3.Nc3 Nbd7 4.f4 e5: **5.Nf3** instead of 5.Be3 (280 games; +0.85 against +0.56).
  - `alekhine`, 2...d5 3.e5 Nfd7: **4.d4**, the engine's move, instead of the pawn offer 4.e6 (+0.30 against +0.20).
  - `alekhine`, 2...e6: **3.d4**, the engine's move, which leads into the French lesson, instead of 3.e5.
  - `nimzowitsch`, 2...Nf6 3.d4 d6: **4.d5**, the engine's move, instead of 4.Nge2 (+0.60 against +0.54).
- `c6`, 3.d4 Qf6: **4.Nf3** instead of the tree's 4.dxe5 (+2.81 against +2.09).
- `c6`, 3.d4 exd4 4.Qxd4 c5: **5.Qe5+** instead of the tree's 5.Qd3 (+3.00 against +2.26).
- The plan's fixed moves (3.f4 in the gambit and against the Sicilian) are marked `!?` in the lessons, so
  `check:course` reads them as deliberate choices rather than engine mistakes.

### Set-ups against the rare defences (owner's OK, 2026-11-14)

Pirc 1...d6 and Modern 1...g6: 2.d4, then 3.Nc3. Alekhine 1...Nf6: 2.Nc3 (2...e5 is the Vienna, so 3.f4). 1...Nc6:
2.Nc3. These trees, and those for 2...d6, 2...Bb4 and 2...c6, stop at eight of our moves (`maxMoves` in
`vienna/trees.ts`).

### Order of writing

The sample chapter is **Gambit accepted: 4...Ng8**. Once the owner approves it, the other gambit chapters follow,
then the Sicilian, Caro-Kann and Scandinavian trees.

### As built: model games and tests (2026-11-19)

The owner asked for the course to be completed and reviewed. Deviations from the plan above, to review:

- **Model games come from players at the course's level**, not from 2200+ players: `npm run data:vienna-games` scans
  the January 2015 Lichess file (CC0) for rated White wins in which White plays the course's moves for as long as the
  course has them, then has Stockfish (depth 12) drop any game where a White move after the book loses more than 1.2
  pawns (filters in `scripts/lib/viennaGames.ts`, counts in `scripts/data/vienna/model-games.provenance.json`).
  Against 1...e5 the course's lines are rare in the data, so that section takes games from 1300 and from four book
  moves; elsewhere 1500–2200 and five book moves. The aim is games a club player can copy, in the course's own lines.
- **Two model-game chapters** (demos, as planned): three games against 1...e5 (two Vienna Gambits and 2...Bb4) and four
  against the other defences (the Grand Prix Attack, the Scandinavian, the French with 6.h4, the Pirc), cited by
  Lichess link, with no names. A fourth 1...e5 candidate was left out: White was worse for most of it.
- **Tests:** after each section (fifteen positions) and a final test (thirty), drawn from the course's own positions
  from the player's fourth move on (`ChapterTest.chapters`, `src/features/openings/repertoireTest.ts`). Only the
  course's move counts, and a missed move that was already learnt goes back into the daily review.
- **The introduction stays interactive** (the player plays White's moves) rather than becoming a demo; it already
  tours every defence. **The summary screen** is the shared one built for the endgame course.
- **Review fixes (2026-11-19):** two wordings (the knight squares after 4.e5, and who Nimzowitsch was). `check:course`
  passes soundness; its coverage list is the rest of the trees, by design.
