# Middlegame: Foundation: course plan

Status: **agreed with the owner on 2026-11-17**, after an interview the same day. It **replaces the strategy course plan** ([strategy-course.md](strategy-course.md), the owner's choice,
2026-11-17). Background: [docs/research/sourcing-non-opening-chess-courses.md](../research/sourcing-non-opening-chess-courses.md),
sections "Tactics", "Attacking" and "Defending". The teaching rules of [openings.md](openings.md), the script rules of
[vienna-course.md](vienna-course.md), and the machinery of [endgame-course.md](endgame-course.md) and
[opening-principles-course.md](opening-principles-course.md) apply, with the changes below.

## What the course is

**Middlegame: Foundation**: how to think, calculate and play the middle of the game, for players rated **about
800–1400**. Viktor (`COACH.name`) teaches; the ideas come from the masters and classic books, credited, in his own
words.

- **A family by level** (the owner's choice), like the openings: _Middlegame: Foundation_ now, _Middlegame: Advanced_
  (about 1400–2000) later with its own plan. The learning path through the app:
  Opening Principles: Foundation (400–1200) → **Middlegame: Foundation (800–1400)** → Opening Principles: Advanced
  (1200–1800) → Middlegame: Advanced (1400–2000). Endgame Fundamentals (800–1300) sits beside them.
- **One course in five parts:** How to think, Tactics, Plans, Attack, Defence, in that order. 25 lessons, an
  introduction, a real-games chapter and a test after each part, and a final test. About 8–9 hours in all.
- **Where:** a new **Middlegame** category on the Courses page, which takes the place of the unused Strategy category.
- **Built after Opening Principles: Foundation** (the owner's choice): it reuses that course's idea + engine judge,
  play-outs against Maia and review cards, so nothing is built twice.

## What happens to the strategy plan

The strategy plan (after Edward Lasker's _Chess Strategy_, 2026-11-12) was written when the app was aimed at the
owner's own level, and its content was deleted on 2026-11-13. Its parts now live elsewhere:

- Foundations and middlegame plans (its Parts 1 and 4): this course.
- The opening (its Part 2): Opening Principles: Foundation and Advanced.
- Endgame principles (its Part 3): Endgame Fundamentals.
- Master games (its Part 5): a master game in every lesson of these courses.

Edward Lasker's ideas stay a credited source (never his wording; protected in India until 2041). The strategy plan is
marked as replaced and kept for its history.

## Sources and licences

The same rules as Opening Principles: Foundation (the owner's choice):

- **Credited ideas, own words:** each idea names who taught it. Sources include Emanuel Lasker's _Common Sense in
  Chess_ (1896), Capablanca's _Chess Fundamentals_ (1921), Steinitz, Edward Lasker's _Chess Strategy_ (1915),
  Nimzowitsch's _My System_, Vuković's _The Art of Attack in Chess_, Renaud and Kahn's _The Art of the Checkmate_,
  Heisman's thinking habits ("checks, captures, threats", "hope chess") and the Steps Method's teaching order.
- **Short quotes only from books free everywhere:** the author died in 1955 or earlier, the edition was first
  published before 1931, and it is in English or translated by someone who also qualifies; one or two sentences,
  checked against a scan of that edition. That allows Emanuel Lasker, Capablanca's **1921** edition, Steinitz and
  Mason. Nimzowitsch in English (a 1929 translation whose translator's dates are unchecked), Vuković, Renaud and Kahn,
  Heisman, the Steps Method and every modern book are ideas only, named as further reading.
- **Master games:** the moves only, with players, place and year, checked against two sources and with Stockfish.
- **Lichess data (CC0):** the puzzle dump and the January 2015 game file, both already on disk (no download). Names of
  mating patterns follow Lichess's CC0 theme names. Real games are shown without player names, cited by link.
- **Never:** text or exercises from any protected book, Chessly, Chess.com, ChessKid, Chessable, Lichess's Learn and
  Practice pages, other users' studies, Wikipedia or Wikibooks.
- **Sources section** on the course page and in the README.

## Provenance log

As for the other courses: every puzzle set, generated position set and chapter carries a small log (puzzle IDs and the
dump's date and filter, game links and the file's checksum, "set up by us", or the master game and its two sources;
the Stockfish version and depth; the date).

## Chapters

0. **Introduction** (demo): what changes after the opening, and how the course works. Viktor plays both sides of a
   short famous game with a tactic, a plan and an attack in it.

**Part 1: How to think**

1. **Checks, captures, threats:** the scan to make before every move, for both sides. _(Sample chapter, written
   first.)_
2. **Candidate moves:** finding two or three moves worth a look, and comparing them.
3. **Calculating to the end:** following a line until the position is quiet, counting the material, and checking the
   answer before playing it.
4. **How to solve puzzles:** the method of chapters 1–3 applied to puzzles, and a tour of the app's puzzle tools: the
   rating, hints, themes, Storm and Woodpecker, and how to use them well.

Real games: moments where the scan would have found the move. Test: how to think (10 positions).

**Part 2: Tactics (spot it)**

Each tactic is taught as **spotting it when it is there**; creating it with a preparing move is left to the Advanced
course (the Steps Method's order, the owner's choice).

5. **Forks and double attacks:** by the knight, the queen and every other piece.
6. **Pins.**
7. **Skewers.**
8. **Discovered attacks and double check.**
9. **Removing the defender and overloaded pieces.**
10. **Deflection and decoy.**
11. **Trapped pieces.**
12. **The in-between move.**

Real games. Test: tactics (10 positions).

**Part 3: Plans**

13. **Active pieces:** good and bad pieces, and improving your worst piece.
14. **Outposts and weak squares:** a strong square for a knight, and holes in the pawns.
15. **Weak pawns:** isolated, doubled and backward pawns, and how to attack them.
16. **Open files and the seventh rank:** rooks on open files, doubling rooks, the rook on the seventh.
17. **Making a plan:** a simple routine (find the weakness, find the best squares, improve, then break), which pieces
    to trade, and pawn breaks.

Real games. Test: plans (10 positions).

**Part 4: Attack**

18. **Mating patterns:** back rank, smothered, Anastasia, Arabian, Boden, hook, epaulette, double bishop.
19. **The king in the centre:** opening lines against a king that hasn't castled.
20. **Attacking the castled king:** counting attackers against defenders, the weak h7, g7 and f7 squares, bringing
    pieces over, the queen-and-bishop battery.
21. **Sacrifices:** the Greek gift (bishop takes h7 with check) and when it works, and simple sacrifices that open the
    king.

Real games. Test: attack (10 positions).

**Part 5: Defence**

22. **The blunder check:** "what does their last move want?", and checking your own move before you play it.
23. **Stopping tactics:** defending against forks, pins and mate threats, and giving the king air ("luft").
24. **Defending an attack:** trading the attacker, chasing invaders away, counter-attacking instead of waiting.
25. **Saving lost positions:** perpetual check, stalemate tricks, and not giving up.

Real games. Test: defence (10 positions).

Final test: 25 positions from the whole course.

## Viktor's middlegame rules

A **growing rule list**, as in the openings course (the owner's choice): each chapter adds its rule, the course page
shows the list with the rules learnt ticked, and the summaries repeat them. Worded while writing; a first draft:

1. Checks, captures, threats: every move, for both sides. _(1)_
2. Find two candidates before you choose. _(2)_
3. Calculate until the position is quiet, then count. _(3)_
4. Check your answer before you play it. _(3–4)_
5. Look for two targets with one move. _(5)_
6. A pinned piece is a weak defender: attack it again. _(6)_
7. Two pieces on one line: look for the skewer or the pin. _(6–7)_
8. When a piece moves, look at what is behind it. _(8)_
9. Count the defenders: take one away and see what falls. _(9–10)_
10. A piece without squares can be trapped. _(11)_
11. Before you recapture, look for a stronger move. _(12)_
12. Improve your worst piece. _(13)_
13. Knights love outposts. _(14)_
14. Attack weak pawns; don't make your own. _(15)_
15. Rooks belong on open files. _(16)_
16. Weakness, best squares, improve, then break. _(17)_
17. Count attackers and defenders around the king. _(20)_
18. A sacrifice must open the king or win something back. _(21)_
19. What does their last move want? _(22)_
20. Give your king air before the back rank bites. _(23)_
21. Trade the attacker, not the defender. _(24)_
22. A lost position is not a lost game: look for checks and stalemate. _(25)_

## Inside a chapter

1. **Lesson** (8–12 minutes): Viktor's talk stating the rule and who taught it, then 2–3 worked examples. Viktor plays
   the opponent and, about once per lesson, makes the tempting mistake the chapter teaches the player to punish.
2. **A master game** at the end of every lesson, showing its idea (chosen and checked while writing; for example
   Morphy, Anderssen, Steinitz, Lasker, Capablanca, Rubinstein).
3. **Practice:**
   - **Tactics and mating patterns:** 15–25 Lichess puzzles of that motif at 800–1400, easy to hard.
   - **How to think, plans and defence:** 8–12 "find the move" exercises judged by idea + engine (below).
   - **Play-out** in the plans, attack and defence chapters (below).
4. **Practise more** (the owner's choice): tactics chapters end with a button that opens the themed puzzles at the
   player's level; after the tactics and attack parts the player can start a **Woodpecker set** from that part's
   motifs.
5. **Summary screen** with the headings **The rule / Why / Watch out**.

Each part's **real-games chapter** shows 5–8 moments from games between two 800–1400 players where the part's idea was
missed, each with a single right move.

## Judging

- **Puzzles** are judged as in the puzzle trainer (the solution line; any help rates it a miss).
- **Find the move** (thinking, plans, defence): the **idea + engine** judge built for Opening Principles: Foundation
  (the owner's choice). An exercise names its idea (rook to the open file, attack the weak pawn, improve the worst
  piece, stop the threat, …). **Right:** fits the idea and loses at most about half a pawn against the best move.
  **Playable:** within half a pawn but another idea; Viktor shows the intended one. **Miss:** loses more.
- **Defence exercises from flipped puzzles:** a Lichess puzzle's first move is the opponent's blunder, so the position
  before it, shown to the side about to blunder, becomes "find the safe move". Any move Stockfish rates safe counts.
  This gives defence practice at every level.
- Exercise positions are scored offline by Stockfish while building the sets, as in the openings course.

## Play-out mode

- In the **plans, attack and defence** chapters (the owner's choice): start from a lesson's position and play 10–15
  moves against **Maia at the player's level**: carry out the plan, break through to the king, or survive the attack.
- **Stockfish judges.** Viktor stops the game at a mistake (the advantage thrown away, or in defence the position
  collapsing), explains it, and the player retries from just before it.
- **Grades:** Clean, Solved, Missed, as in the openings course; thresholds tuned on the first play-out chapter.

## Positions and puzzles

- **Lichess puzzles** per motif and band, from the dump on disk: strict filter from 1000 up, the relaxed filter at
  800–999 (as the research report suggests), ordered by rating then play count. Optionally a Maia filter keeps puzzles
  players at the band are likely to miss.
- **Exercises** for thinking, plans and defence: Lichess game positions (2015 file), flipped puzzles, and positions set
  up by us, each checked by Stockfish.
- **Real-game moments:** an extension of the Opening Principles real-game script to the middlegame, over the 2015 file,
  for games between two 800–1400 players.

## Review

- **Motif cards** (the owner's choice): a miss creates or lapses a card for its motif or rule ("forks", "the back
  rank", "trade the attacker"); each review shows a **fresh puzzle or position** of that kind, **mixed with other
  motifs and without the motif's name** (the name gives the answer away). FSRS schedules them, in the same card store
  as the openings and endgames.

## Teaching

As in Opening Principles: Foundation, adjusted for 800–1400: sentences mostly under 15 words; every term explained the
first time; a glossary; the rule first, with its source; credits for every master game; a plain-words fact from real
games where striking; every claim checked with Stockfish.

## Voice

Viktor's voice, recorded **a part at a time** after the owner approves that part, queued behind the Opening Principles,
Vienna and Endgame lines in the daily voice task (100 recordings a day). The task records every chapter on main, in the
order of `ALL_COURSES` (`courses/index.ts`), so a part joins the queue when it is approved and merged. The whole course joined on 2026-11-18.

## Where it lives in the app

- **Courses page:** the Middlegame category, with the rule list, glossary and sources section.
- **Puzzles pages:** themed practice and Woodpecker sets started from the course.
- The motif cards review beside the openings' and endgames' reviews.

## New app features this needs

Most are built for Opening Principles: Foundation first and reused here.

1. **Course puzzle sets:** per motif and band, with the tiered filters (an extension of `scripts/build-puzzle-pool.ts`).
2. **Flipped-puzzle defence exercises.**
3. **Puzzle practice inside a chapter,** the "practise more" button, and Woodpecker sets started from a course part.
4. **Motif cards** with fresh, unlabelled, mixed positions.
5. **Idea tags** for the idea + engine judge (open file, weak pawn, worst piece, stop the threat, …).
6. **Play-outs from a given position** to a set number of moves (the openings play-out starts from move 1).
7. **The Middlegame category** in place of Strategy, and the rule list, glossary and sources on the course page.

## Order of work

Each step ends usable, tested and committed. It begins **after Opening Principles: Foundation is built**.

1. **The owner agrees this plan** (done 2026-11-17). The strategy plan is marked as replaced.
2. **Data:** course puzzle sets per motif and band, flipped defence exercises, real-game moments, offline scoring,
   provenance logs. Counts per motif shown to the owner.
3. **App support:** puzzle practice in chapters, practise-more and Woodpecker links, motif cards, idea tags,
   play-outs from a position, the Middlegame category.
4. **Sample chapter: Checks, captures, threats.** The owner reviews it in the app; wording and judging rules adjusted.
5. **Part 1** (chapters 2–4), its real games and test; the owner approves; voice queued.
6. **Part 2** (chapters 5–12), real games, test; approval; voice.
7. **Part 3** (chapters 13–17), with the plan play-outs; approval; voice.
8. **Part 4** (chapters 18–21); approval; voice.
9. **Part 5** (chapters 22–25); approval; voice.
10. **Finish:** the introduction, the final test, the rule list, glossary and sources on the course page, the README
    credits, and a final review in the app.

## As built: steps 2 to 4 (2026-11-18)

**The owner approved the sample chapter's style on 2026-11-18.** The other chapters follow it. Its voice waits for the
approval of the whole of Part 1.

- **Puzzle sets** (`npm run data:middlegame-puzzles`): 23 motifs, up to 20 puzzles per motif and hundred-point band
  (120 per motif; the double bishop mate has 85). A chapter uses an even spread of 20; the rest are for reviews. Endgame
  puzzles and lines of more than three player moves are left out. The full counts are in
  `public/data/middlegame/puzzles.provenance.json`. The Maia filter was not needed.
- **Real-game moments** (`npm run data:middlegame-moments`): 117,436 games between two 800–1400 players, 16,000 sampled
  positions, 275 moments: how to think 137, tactics 77, plans 74, attack 20, defence 73 (a moment can serve two parts).
  They wait in `.cache/middlegame-moments.json` for the real-games chapters.
- **Exercises** (`npm run data:middlegame-exercises`): 160 flipped-puzzle defence exercises (40 each: fork, pin, mate,
  material), the sample chapter's 11, and 30 fresh positions for its review card.
- **Sample chapter:** four worked lines: checks (set up by us), captures and threats (real games at the level, with the
  coach playing the move actually played), and Steinitz v von Bardeleben from move 20. Nine exercises ask for a forcing
  move, two for an answer to a threat. `node scripts/check-middlegame-lesson.ts scan` checks every move at depth 18.
- **App:** chapter practice at `/courses/<id>/practice/<chapter>`, the motif review at `/courses/<id>/motif-review`,
  play-outs from a position at `/position-playout`, and the Woodpecker form filled in from a course part. Woodpecker
  buttons appear once all of a part's chapters are written. Rules join the course page's list as their chapters are
  written.

## As built: Part 1 (approved by the owner on 2026-11-18)

- **Lessons:** Candidate moves (played as Black, ending with Bernstein v Capablanca, 1914), Calculating to the end (the
  Evergreen Game, 1852) and How to solve puzzles (played as Black, with a tour of the puzzle tools, ending with Levitsky
  v Marshall, 1912). Each master game's moves match two sources, listed in `scripts/data/middlegame-lessons.json`.
- **Practice:** 10 exercises each for candidates and calculation, where the move played in the real game is the
  tempting mistake. How to solve puzzles uses 20 mate-in-two puzzles instead of "find the move" exercises, because
  solving puzzles is its subject.
- **Real games:** six moments, all with White to move, since a lesson chapter keeps one side.
- **Test:** ten fresh positions from reserve sets the chapters don't use (`scan-review`, `candidates-review`,
  `calculate-review`), with no clue about the idea.
- **More real-game moments:** a second, independent sample (`MOMENTS_RUN=2 SAMPLE=48000`) found 810 more, in
  `.cache/middlegame-moments-2.json`, for the later parts: how to think 414, tactics 222, plans 222, attack 69,
  defence 204.

## As built: the rest of the course (approved and merged by the owner on 2026-11-18)

The owner asked for the rest of the course in one go, for review as a whole. Part 1 was approved first. Changes from the
plan, to review:

- **Master games:** nine of the course's 25 lessons end with one, and the introduction is a tenth game. A master game went in only where its moves could be
  confirmed in two independent sources, so the other lessons end with a real game at the player's level or a further
  worked position. Adams v Torre is told as very probably composed (Edward Winter's research).
- **Tactics and mating lessons** teach through Lichess puzzles: the coach makes the mistake, and the player finds the
  punishment. Mating patterns practises three puzzles of each of the eight patterns, 24 in all.
- **Set-up positions:** the Greek gift, the perpetual check and the stalemate example, each checked with Stockfish.
- **Play-outs:** ten moves against Maia from a lesson or test position. The stop threshold is still the openings' 1.5
  pawns; it has not been tuned on a real play-through.
- **Tests:** drawn from reserve sets (real-game moments, flipped puzzles), so tactics and attack tests are "find the
  move" positions rather than puzzles. The defence sets are also used by the chapters, so a test can repeat a position.
- **Attack real-games chapter:** four moments rather than five.
- **Rule cards:** the mating-pattern and king-in-the-centre lessons add no rule, as in the plan's list.

## Review (2026-11-19)

A second full read. Fixed: Boden's rook was on the d-file but not an open one; two historical details that could not be
confirmed (who invented Adams v Torre, and the length of Lasker v Capablanca); and two questions on non-best moves in
Paulsen v Morphy, now shown rather than asked, as the course's rule says.

## Open questions

- **Puzzle filters below 1000:** the relaxed filter is a starting point; the counts per motif decide.
- **Play-out thresholds** (what counts as throwing the advantage away, how long a defence must hold): tuned on the
  first play-out chapter.
- **Course length:** 25 lessons and 5 real-games chapters; if it feels too long once Part 1 is written, the owner may
  ask to split it into two volumes.

## Later: Middlegame: Advanced

About 1400–2000, now planned in [middlegame-advanced-course.md](middlegame-advanced-course.md) (agreed 2026-11-17).
The topics first noted here:

- **Create the tactic:** the preparing move behind every motif of Part 2, combinations of several motifs, mate in
  three to five, and calculation training on longer lines.
- **Advanced tactics:** X-ray, interference, clearance, attraction, desperado, quiet moves, zugzwang in the middlegame.
- **Pawn structures:** the isolated queen's pawn, hanging pawns, Carlsbad, the Maróczy bind, French and King's Indian
  chains, and the plan each calls for; the minority attack.
- **Attacking:** opposite-side castling and **pawn storms**, pawn levers against the king, exchange sacrifices,
  attacking with opposite-coloured bishops, weak colour complexes, and "more attackers than defenders" in practice.
- **Prophylaxis and deep defence:** stopping the opponent's plan, only-move defence, defending against pawn storms,
  fortresses, practical defence and swindles.
- **Positional play:** positional sacrifices, bishop against knight, the bishop pair, space and cramped positions,
  piece coordination, transforming one advantage into another.
- **Into the endgame:** when to trade into an ending, and which ending (linking Endgame Fundamentals).
- **Practical play:** time management, decisions under pressure, and playing for a win or a draw.
