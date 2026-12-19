# Endgame Fundamentals: course plan

Agreed with the owner on 2026-11-14 (roadmap 7, "Endgames played against tablebase defence"). Background:
[docs/research/sourcing-non-opening-chess-courses.md](../research/sourcing-non-opening-chess-courses.md), sections
"Endgames" and "Endgame course". The teaching rules and script standard of [openings.md](openings.md) and the script
rules of [vienna-course.md](vienna-course.md) apply, with the changes below.

## What the course is

**Endgame Fundamentals**: the endings every club player must know, for players rated **800–1300**. About 15 chapters
in three parts (mates, king and pawn, rook endings), each a lesson by Viktor (`COACH.name`) followed by drills and
positions the player plays out against perfect defence. Missed positions come back in the daily review as fresh
positions of the same kind.

A second course (minor pieces, triangulation, Vancura, queen against pawn on the seventh with its exceptions, more
rook endings) can follow later with its own plan.

## Sources and licences

Positions and theory are facts; selections, prose and modern compositions are not.

- **Standard theory positions** (the box, opposition, key squares, square of the pawn, rook pawn draw, Philidor,
  Lucena, cutting off the king, rook behind the passed pawn): set up by us, checked with the tablebase.
- **Public-domain studies:** only by composers who died in 1955 or earlier, credited with name and year in the lesson
  (Réti 1921, Saavedra 1895, Troitzky). **No modern composed studies** without the composer's written permission. No
  exports from HHdbVI or any other studies database.
- **Lichess data (CC0):** endgame puzzles (pawn, rook and queen endgame tags) rated 800–1300 from the puzzle dump the
  app already uses, and endings reached in real games by 800–1300 players. Shown without player names.
- **Famous master games:** the moves only; all text ours.
- **Syzygy tablebases** (freely redistributable) and **Stockfish** output: facts, not covered by the engines' licences.
- **Never:** text from books (including the public-domain classics), book selections or their order, Lichess Learn or
  Practice text (AGPL), other users' Lichess studies, Chess.com, Chessable or ChessKid material, Wikipedia or
  Wikibooks text. Books may tell us which topics exist, nothing more.
- **All text is ours.** Claude drafts from tablebase- and engine-verified facts; the owner reviews every chapter in the
  app before the next one.

## Provenance log

Like the Vienna's: every generated position set and every chapter carries a small log next to it, committed with it.
It records the source (generator settings, puzzle IDs, game IDs, or "standard theory"), the tablebase files and their
checksums, the Stockfish version and depth where used, and the date. With the Git history it shows the course is
independent work, so it can be sold later.

## Chapters

0. **Introduction** (demo): the king becomes a fighter. Why endgames matter, what changes when the queens come off,
   and how the course works (lesson, drills, play-out, review). About 5 minutes.

**Part 1: Mates**

1. **The ladder:** two rooks, and queen and rook, against a lone king.
2. **Queen mate:** the shrinking box. _(Sample chapter, written first.)_
3. **Rook mate:** the box and the waiting move.
4. **Stalemate traps and what can't mate:** stalemate as a danger and as a rescue; which material can and can't mate.

Test after Part 1.

**Part 2: King and pawn**

5. **The square of the pawn** and pawn races.
6. **The opposition.**
7. **Key squares.**
8. **The rook pawn draw.**
9. **More pawns:** the outside passed pawn and breakthroughs, with the Réti study (1921).
10. **Queen against a pawn** (pawn not yet on the seventh rank).

Test after Part 2.

**Part 3: Rook endings**

11. **Rook against a pawn:** cutting off the king.
12. **Philidor:** the drawing defence.
13. **Lucena:** building a bridge.
14. **Rook ending rules:** the active rook, the rook behind the passed pawn, the rook on the seventh.

Test after Part 3.

15. **Final test:** 25–30 mixed positions from the whole course.

## Inside a chapter

1. **Lesson** (about 10–15 minutes): Viktor's talk, then 2–4 worked positions, by the teaching rules. Worked
   examples may include old public-domain studies, real games at 800–1300 ("this is how players at your level go
   wrong"), and famous master games.
2. **Drills** (8–15 positions, easy to hard): find the move. **Any move that keeps the win (or the draw) counts**,
   unless it is much slower than the best (a check that goes round in circles); Viktor then says a quicker move
   existed. A move that spoils the result is a miss.
3. **Play-outs** (2–3 positions): the player plays the position to the end against perfect defence (below).
4. **Summary screen:** three to five short points in three groups: **key position** (what to recognise), **method**
   (the steps, e.g. "cut the king off, bring your king, build the bridge"), **traps** (e.g. stalemate).

## Play-out mode

- **The defender plays perfectly, with the longest resistance:** the tablebase move that keeps the result and delays
  it longest. If the player can beat that, they can beat anyone.
- **Mistakes stop the game at once:** when a move throws away the win (or the draw), the board stops, Viktor says in
  words what went wrong ("that lets the king back to the corner; it's only a draw now"), shows the right idea, and the
  player retries from just before the mistake. It counts as a miss.
- **Grades:**
  - **Missed:** the result was spoiled, or the 50-move rule was reached.
  - **Solved:** won (or the draw held).
  - **Clean:** won close to the fastest way: within the shortest number of moves plus some slack (about 50%, or 5
    moves, whichever is larger; tuned during the sample chapter).
  - **Defence exercises** (Philidor, rook pawn draw): solved when the draw is held for a set number of moves.
- **Endings too big for the tablebase** (more pawns, chapters 9 and 14): Stockfish at full strength defends and
  judges. A move is a miss when it drops the evaluation from "winning" to "equal" (or, defending, from "equal" to
  "losing"). Once few enough pieces are left, the tablebase takes over.

## Tablebase

- **Download (done 2026-11-14, the owner's go-ahead):** the full Syzygy 3–5-piece set, **939 MiB**, in `.cache/syzygy`
  (git-ignored), fetched and checked against pinned SHA-256 sums by `npm run data:tablebase`. Scripts use it to
  generate and check positions.
- **In the app:** the course's endings and every table their captures and promotions reach (46 tables, about 105 MB),
  copied to `public/tablebase/` and kept offline by the service worker once used. Underpromotions are followed into endings of up to four pieces and into pawnless ones
  (rook, bishop or knight from a Lucena, about 12 MB, added 2026-11-15 after a Lucena drill took ten seconds waiting on
  Lichess); the five-piece endings with pawns left would add some 250 MB for moves nobody plays. The reader skips such an
  underpromotion when promoting to a queen on the same square already wins, and otherwise leaves the position to
  Lichess. When a file is missing, the app asks the **Lichess tablebase API** instead: one request at a time, a
  minute's pause after a "too many requests" answer, and every answer cached for good.
- **The reader (decided 2026-11-14): our own TypeScript port** of the Syzygy probing rules (`src/lib/chess/syzygy`),
  following Fathom (MIT) and Stockfish's `tbprobe.cpp`, so no Emscripten download. It searches on a small board of its
  own (chess.js was some forty times slower) and is tested against answers recorded from Lichess. Some distances to
  zeroing are stored in whole moves, so they can be one ply off; win, draw and loss are exact.
- **Distance to mate:** Syzygy tables know win, draw or loss and the distance to the next pawn move or capture, not
  the distance to mate. "Mate in twelve" and the Clean grade need mate distances: for the 3-piece endings (queen,
  rook and pawn against a lone king) the app works them out itself with a small solver (pure, tested); for larger
  endings they come from the Lichess API when online. Without them, Viktor says "this is a win" and the Clean grade
  measures progress by the Syzygy distance.
- **Beta hosting:** the table files go to R2 next to the Maia model, not into the build.

## Positions for drills and play-outs

- **Generated from the tables:** a script places the pieces of an ending at random and keeps legal positions with the
  wanted result and difficulty ("queen mate in 8–12 moves"), then writes a small JSON per ending and difficulty into
  `public/data/endgames/` with its provenance log. Fresh positions without end.
- **Lichess endgame puzzles** rated 800–1300, from the puzzle dump already on disk.
- **Real games at 800–1300:** first from the games behind the puzzle dump; if that isn't enough, from a Lichess game
  file (a download to ask about first, with its size).

## Review

- **Concept cards:** a miss creates (or lapses) a card for the idea ("queen mate", "opposition", "Philidor"). Each
  review draws a **fresh position** of that kind, so the player learns the method, not one position. FSRS schedules
  them, as for openings.
- **Key theory positions** (Lucena, Philidor, the Réti study) are also cards of their own.

## Teaching

The openings plan's teaching rules and script standard apply, and the Vienna's script rules (tone, short sentences,
moves in words, light humour, sayings at most once per chapter, British spelling, about one question per line),
with these changes:

- **Who is better, in words:** "this is a win", "only a draw now", and where it helps, the distance: "mate in twelve
  moves", "it takes about twenty moves". Positions judged by Stockfish use the Vienna's words (equal, a small edge,
  clearly better, winning).
- **Viktor plays the defending side** in lessons and speaks in the first person ("I keep my king in the centre as long
  as I can"), as he plays Black in the Vienna.
- **The method before the moves:** every chapter's talk states the method in a few steps before the first position;
  the lines then show each step.
- **Sayings for endgames,** used only where they fit: "The king is a fighting piece." "Rooks belong behind passed
  pawns." "Watch out for stalemate." "Check every check."
- **Credits:** a public-domain study is introduced with its composer and year.
- **Statistics:** no explorer numbers. Where striking, a plain-words fact from real games ("at your level, this is
  drawn more often than it is won").
- **Every claim is checked** with the tablebase (or Stockfish for larger endings) before it goes into a chapter.

## Voice

Viktor's stored voice and style (`COACH.voice`, `npm run data:voice`), recorded **a part at a time**, once the owner
has approved that part: Part 1 first, then Part 2, then Part 3, within the 100 recordings a day.

## Where it lives in the app

- **Courses page:** a new **Endgames** category with this course (a lesson course, `kind: 'lessons'`, with the
  player's side set per chapter).
- **Endgame practice page** (`/endgames`, its own sidebar entry): pick an ending (queen mate, opposition, Lucena, …)
  and play out fresh positions at any time, outside the course.

## New app features this needs

1. **Tablebase reader and client:** the browser reader, the Lichess fallback with its cache, the 3-piece mate solver.
2. **Play-out mode:** perfect defence, stop-at-the-mistake with Viktor's explanation and retry, grades; Stockfish for
   larger endings.
3. **Endgame drills:** find the move, any move that keeps the result, with the "quicker move existed" remark.
4. **Course format:** the Endgames category, and per chapter its drills and play-outs (generated set and difficulty,
   or fixed positions).
5. **Concept cards** for review (a fresh position each time).
6. **Summary screen** with headings per course (key position, method, traps here).
7. **Test chapters:** positions from a part or the whole course, scored, without arrows.
8. **Demo mode** (the introduction): pieces move by themselves while Viktor explains, with pause, step and replay.
   Shared with the Vienna, which needs it too.
9. **Endgame practice page.**

## Order of work

Each step ends usable, tested and committed.

1. **The owner agrees this plan.**
2. **Tablebase** (done 2026-11-14): the 939 MiB download, the reader, the Lichess fallback and the 3-piece solver,
   tested against Lichess answers.
3. **Play-out mode, drills and concept cards** (done 2026-11-14), shown on a first version of the Endgame practice
   page (`/endgames`, brought forward from step 8 so they can be tried): queen mate, rook mate, the ladder and king and
   pawn from random positions, Lucena and Philidor from fixed textbook positions.
   - **Play-outs:** promotion endings (king and pawn, Lucena) end once the pawn has promoted with the win kept, since the
     course does not teach queen against rook. Par for the Clean grade is the number of moves the tablebase's own best
     play needs.
   - **Drills:** ten positions a session. Random endings use positions nearer the goal than play-outs; Lucena and
     Philidor use the key moments (at most half the legal moves work) of perfect lines from their textbook positions.
     In mates, a move up to 2 plies slower than the fastest counts as best, up to 8 plies slower as right with Viktor
     naming the quicker move, and anything slower as a miss; elsewhere any move that keeps the result counts.
   - **Concept cards:** one per ending, scheduled by FSRS like the opening cards. A drill session with a miss, or a
     missed play-out, creates or lapses the card; success outside the review leaves its schedule alone. The review
     (`/endgames/review`) draws a fresh drill position per due card: a miss grades it Again, a slower win Hard, the
     right move Good.
   - **Courses:** `endgames` is a course category, and a chapter's `practice` names its ending, which puts Drills and
     Play out buttons on the chapter's card. The category appears on the Courses page once the first endgame course
     exists (step 4).
4. **Sample chapter: Queen mate.** Written 2026-11-15, waiting for the owner's review in the app. The course
   (`src/features/openings/courses/endgames`) lists every chapter of the plan; only Queen mate has a lesson so far: two
   worked positions (the knight's-move method from a queen in the corner, mate in eight; and a back-rank mate, mate in
   seven), with a stalemate warning in each and questions on the moves the method makes findable. A test checks every
   lesson move against the tablebase: the player's moves at full speed, Viktor's the longest defence, one answer to
   each "find the mate". No offline position generator was needed: the play-outs and drills already place 3-piece
   positions at random in the browser, with exact mate distances from the solver, so the generator waits for the
   endings where that is too slow, if any.
5. **Part 1** (chapters 1, 3, 4), the summary screen and the test chapter feature, the Part 1 test. The owner approves
   Part 1, then its voice is recorded. Written and approved by the owner on 2026-11-15. Voice: 189 lines, recorded by the daily voice task
   after the Vienna course's remaining lines (the owner's choice, 2026-11-15), about two weeks out:
   - **The ladder:** two rooks (seven moves, a rook moved to the far side whenever my king comes close) and queen and
     rook (five moves).
   - **Rook mate:** the full mate from the middle of the board (mate in fourteen, every move the tablebase's fastest:
     a box that shrinks whenever the king guards the rook, and a waiting move when the kings face each other) and the
     waiting move on the back rank.
   - **Stalemate traps and what can't mate:** what can't mate in the talk, then three positions where the natural move
     stalemates: two pawn promotions that must go round, and one where only a rook promotion wins. Its practice is a
     new ending, Stalemate traps: queen positions that always hide a stalemating move.
   - **The summary screen** shows each chapter's recap when its lesson ends, under the course's own headings (Key
     position, Method, Traps here). **Test chapters** mix drill positions from the endings they name, keep the best
     score and lapse the cards of the endings missed; Test: the mates sets twelve. The lesson board now asks which
     piece to promote to, so a rook promotion can be a question.
6. **Part 2** (chapters 5–10), with the Stockfish defender for larger endings and the Réti study; Part 2 test; voice.
   Written and approved by the owner on 2026-11-15; its voice is queued behind the Vienna lines, like Part 1's:
   - **The square of the pawn, the opposition, the rook pawn draw:** you defend as Black with the lone king (chapter
     `side: 'black'`); **key squares, queen against a pawn:** you play the stronger side.
   - **More pawns:** the outside passed pawn (tablebase), the three-against-three breakthrough (8 pieces, checked with
     Stockfish while writing: 1.b6 is the only win, then c6 or a6), and the Réti study, credited (Richard Réti, 1921;
     public domain).
   - **Practice endings,** all within the tablebase: the square, the opposition and the rook pawn as defence
     exercises, key squares, two pawns against one, and queen against a pawn (a new goal: win the pawn). The
     generator now makes defence positions (Black to move, a draw to hold), keeps only critical moments (at most one
     or two moves keep the result), and restricts pawn files and ranks. Test: king and pawn sets twelve.
   - **The Stockfish defender moves to Part 3:** no Part 2 practice needs more than five pieces; the breakthrough is a
     lesson only. The lesson check skips positions beyond the tables and judges drawn ones by keeping the draw.
7. **Part 3** (chapters 11–14), with the 5-piece tables; Part 3 test; voice. Written and approved by the owner on
   2026-11-15; its voice is queued like the other parts':
   - **Rook against a pawn:** the rook attacks the pawn and cuts the king off along the rank in one move (the cut along
     the file only draws), then the king walks over. A new practice ending, Rook against a pawn (win the pawn).
   - **Philidor** (you defend as Black) and **Lucena**: textbook positions. In Lucena, Viktor plays the textbook checks
     rather than his very longest defence (about four plies shorter), so the bridge appears; the play-outs defend
     perfectly.
   - **Rook ending rules:** rooks behind passed pawns, shown by the same position with the rooks swapped (a win and a
     draw, checked with Lichess's seven-piece tablebase), and the rook on the seventh rank against a passive rook
     (checked with Stockfish: it wins nothing by force, but a careless pawn move loses a pawn). Practice is a new Rook
     behind the passed pawn ending, drilled from its three starting positions (a line would need dozens of Lichess
     requests).
   - **The Stockfish defender** (from step 6): where neither the tables nor Lichess answer (more than seven pieces, or
     offline), the player's Stockfish build scores every legal move at depth 14; two pawns or more counts as a win, and
     the defence follows the engine's own first choice. Such play-outs have no par, so Solved is the best grade.
   - Test: rook endings sets twelve.
8. **Finish:** demo mode and the introduction, the final test, the Endgame practice page, examples from real games,
   and a final review in the app. (Examples from the player's own games were dropped on 2026-11-15: the app is for
   every chess player, not built around one person's games.)
   - **Final test:** twenty-eight positions mixed from every ending of the course.
   - **Demo mode:** a chapter marked `demo` has Viktor play both sides while he explains; it plays by itself from the
     start, pauses and steps back like any lesson, asks no questions and teaches no cards. The lesson check holds a
     demo's moves to keeping the result, since one side is losing on purpose.
   - **Introduction:** a race between the kings with one pawn each on the queenside (Black's king still on g8, White's
     on e3): White wins even with Black to move, and 4.Kb6 is the only winning move on the way. Then the same race
     with White's king on e1, a draw (both checked with the local tables), and how the course works. Approved by the
     owner (2026-11-15).
   - **Real games at 800–1300:** five examples from January 2015 games between two 800–1300 players, each where the
     game went wrong and with a single right move, appended to its chapter (the game's link in its `Site` tag, no
     names): stalemate (mate in one missed for a stalemate), key squares (the opposition, then a key square), more
     pawns (the outside passed pawn outside the king's square), rook against a pawn (bring the king, don't check) and
     Philidor (checks from behind). Lucena and queen against a pawn have none: their candidates were hanging pieces
     or had several right moves, and a lesson accepts only its own move.
   - **Final review (2026-11-16):** every lesson, play-out, drill set and test opened in the app. Fixed: queen against
     a pawn drills took about 45 seconds with the page frozen and could fail outright (nearly every queen move keeps
     the win, so "at most three good moves" matched one random position in 750); they now come from the critical
     moments of perfect lines (up to five lines are tried for one), searches let the page repaint between positions,
     and the cheap "king far enough from the pawn" check runs before the tables are asked. The "win the pawn" endings
     (queen and rook against a pawn) have no par any more: it counted to a later mate, or to nothing, and the tables
     cannot time a capture (they count to the next capture or pawn move, which the defender's pawn moves reset), so
     their best grade is Solved. The
     course description now counts the introduction and the tests.

## Review (2026-11-19)

A second full read, with the tablebase where a claim needed it. Fixed: "my only move" where the king had two (key
squares), the Réti study's second comment (taking the c-pawn takes two king moves), a forward reference to the next
chapter, and a rook said to watch f1 through its own pawn. Every lesson move still passes `endgames.test.ts`.

## Open questions

- **Clean grade slack:** 50% or 5 moves is a starting point; tuned on the sample chapter.
- **Real games (answered 2026-11-15):** the games behind the puzzle dump don't serve: of 1,507 games behind endgame
  puzzles rated 800–1300, none had both players under 1400 (Lichess makes puzzles from stronger players' games). The
  owner approved one monthly game file instead, January 2015 (286 MB, about 1.5 million games), scanned by
  `npm run data:endgame-examples`.
- **Selling later:** as for the Vienna, the course stays in this private repository, built so it can be sold (own
  positions with a provenance log, own words). Before any sale, follow the research report's checklist.
