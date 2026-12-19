# Opening Principles: Advanced: course plan

Status: **agreed with the owner on 2026-11-17**, after an interview the same day. **Built in full on 2026-11-21** (see
"As built" at the end), awaiting the owner's review. It follows [opening-principles-course.md](opening-principles-course.md) (Foundation) and
[middlegame-course.md](middlegame-course.md), whose rules, sources and machinery apply unless this plan says otherwise.

## What the course is

**Opening Principles: Advanced**: what happens when the opening rules argue with each other, and how the opening
decides the middlegame, for players rated **about 1200–1800**. Viktor (`COACH.name`) teaches; the ideas come from the
masters, credited, in his own words.

- **Third on the learning path:** Opening Principles: Foundation (400–1200) → Middlegame: Foundation (800–1400) →
  **this course** → Middlegame: Advanced (1400–2000).
- **In the Openings category,** next to Foundation and the Vienna Game (`kind: 'lessons'`, side per chapter).
- **Four parts, 17 lessons:** time and material, the centre and the pawns, decisions, and from opening to plan; an
  introduction, a test after each part (10 positions) and a final test (25). About 5–6 hours.
- **Principles through real openings** (the owner's choice): each idea is shown in two or three named openings, with a
  handful of plain-words facts from Lichess games at this level. Still no lines to memorise; the Vienna course is
  linked where it fits.
- **Built after Middlegame: Foundation** (the owner's choice), reusing its play-outs from a position and idea tags.

## Sharing with Middlegame: Advanced

**Choose it here, play it there** (the owner's choice): this course teaches how opening choices create a pawn structure
and the first plan it calls for, and where to castle; Middlegame: Advanced teaches playing those structures deeply (the
minority attack, play with the isolated queen's pawn, pawn storms in full). Each course links to the other at those
chapters.

## Sources and licences

The same rules as Foundation:

- **Credited ideas, own words.** Sources include Steinitz (the accumulation of small advantages), Emanuel Lasker,
  Capablanca's _Chess Fundamentals_ (1921), Tarrasch, Nimzowitsch and Réti (the hypermodern school), and newer books
  as further reading.
- **Short quotes only from books free everywhere** (author died in 1955 or earlier, edition first published before
  1931, English or a qualifying translation): Steinitz, Emanuel Lasker, Capablanca's 1921 edition, Mason. Tarrasch,
  Nimzowitsch and Réti in English are ideas only (their English editions are later translations or of unchecked
  status).
- **Master games:** moves only, with players, place and year, checked against two sources and with Stockfish.
- **Lichess data (CC0):** real games between two 1200–1800 players from the January 2015 file on disk; opening
  statistics from the **Lichess opening explorer** at 1200–1800, rapid and classical, as for the Vienna (the owner's
  choice): `LICHESS_TOKEN` in `.env.local`, every answer cached in `.cache/explorer`, no new download.
- **Never:** text from protected books, Chessly, Chess.com, ChessKid, Chessable, Lichess's Learn and Practice pages,
  other users' studies, Wikipedia or Wikibooks.
- **Sources section** on the course page and in the README.

## Provenance log

As for the other courses: per chapter and per position set (master games and their two sources, game links and the
file's checksum, explorer queries and their date, the Stockfish version and depth).

## Chapters

0. **Introduction** (demo): when the rules start to argue. A short game where following one rule blindly costs the
   game, and how the course works.

**Part 1: Time and material**

1. **Counting tempi:** counting moves in the opening, what a tempo is worth, and losing one on purpose. _(Sample
   chapter, written first.)_
2. **A lead in development:** open the position when ahead, keep it closed when behind.
3. **Gambits:** when a pawn is worth the time, and how to accept, decline or give the pawn back.
4. **Pawn grabs and poisoned pawns:** when taking a pawn in the opening is good, and when it costs the game.

Test: time and material.

**Part 2: The centre and the pawns**

5. **Pawn centres:** the classical centre and the hypermodern way of attacking it from the side.
6. **Open, closed and fixed centres,** and the pawn breaks each one calls for.
7. **The fianchetto and the long diagonals.**
8. **Good and bad bishops, outposts and space.**

Test: the centre and the pawns.

**Part 3: Decisions**

9. **Which trades help:** the bishop pair, bishop for knight, and trades for the cramped side.
10. **Rules in conflict:** develop or castle, centre or king safety, and how masters decide (by calculating).
11. **Where to castle:** delaying castling, castling on opposite sides, and the first steps of a pawn storm (played in
    full in Middlegame: Advanced).
12. **Move orders and transpositions,** and the waiting moves (a3, h3) that are worth a tempo.

Test: decisions.

**Part 4: From opening to plan**

13. **The structure tells you the plan:** reading the pawns after the opening.
14. **Open games** (1.e4 e5).
15. **Semi-open games** (the Sicilian, French, Caro-Kann and others).
16. **Closed and flank openings** (1.d4, 1.c4, 1.Nf3).
17. **Choosing and learning your repertoire:** openings that fit your style, and how to study them with the app.

Test: from opening to plan. Final test: 25 positions from the whole course.

## Viktor's opening rules, continued

The Foundation list (rules 1–14) **continues from rule 15** (the owner's choice), so the two courses build one list.
Summaries keep **The rule / Why / Watch out**. A first draft, worded while writing:

15. Count the tempi: a pawn is worth about three moves. _(1)_
16. Ahead in development? Open the position. _(2)_
17. Behind in development? Keep it closed. _(2)_
18. Take a gambit pawn only if you can finish developing. _(3)_
19. Before you grab a pawn, count the moves it costs. _(4)_
20. You may control the centre from afar, but you must attack it later. _(5)_
21. When the centre is closed, play where your pawns point. _(6)_
22. Keep the pawns in front of a fianchettoed bishop. _(7)_
23. Put your pawns on the other colour from your bishop. _(8)_
24. The cramped side wants trades. _(9)_
25. In an open position, keep the bishop pair. _(9)_
26. When two rules argue, calculate. _(10)_
27. Castle on opposite sides only if your attack is faster. _(11)_
28. Choose the move order that leaves your opponent the fewest good set-ups. _(12)_
29. Read the pawns: they tell you the plan. _(13)_
30. Play openings whose plans you understand. _(17)_

## Inside a chapter

1. **Lesson** (10–15 minutes): the rule and who taught it, then the idea in two or three named openings, with a few
   plain-words facts from the explorer ("at your level, White wins this six games in ten").
2. **A master game** with **guess the master's move** at the key moments (below), and **one real game** at 1200–1800
   where the idea was missed (the owner's choice), cited by its link only.
3. **Exercises:** 8–12 positions judged by idea + engine within about **a third of a pawn** (the owner's choice;
   stricter than Foundation's half pawn).
4. **Structure quiz** (Parts 2 and 4): a position after the opening; pick the right plan from three written choices,
   then play a move that carries it out.
5. **Play-out from an opening:** play the first 15 moves of a chosen opening against Maia at the player's level,
   judged on the chapter's idea; Viktor stops at a mistake and the player retries.
6. **Summary screen.**

## Guess the master's move

At the key moments of a master game the player predicts the next move (the owner's choice): the master's move scores
full points, a move Stockfish rates nearly as good scores some, a mistake none. Viktor explains the master's idea
either way, and the game goes on with the master's move. The score is shown at the end of the game; a low score lapses
the chapter's card.

## Review

The principle cards of Foundation, extended to this course's rules, each review a fresh position of that kind.

## Voice

Recorded a part at a time after the owner approves it, queued behind the other courses' lines in the daily voice task.

## New app features this needs

Most come from Foundation and Middlegame: Foundation. New here:

1. **Guess the master's move:** scoring with partial credit, inside the lesson player.
2. **Structure quiz:** a written multiple-choice question followed by a move, in the lesson player.
3. **Play-outs from a named opening** to move 15, judged on the chapter's idea.
4. **Judge tolerance per course** (a third of a pawn here, half a pawn in Foundation).
5. **Plain-words statistics** drawn from the cached explorer answers while writing.

## Order of work

Each step ends usable, tested and committed. It begins **after Middlegame: Foundation is built**.

1. **The owner agrees this plan** (done 2026-11-17).
2. **Data:** master games chosen and checked, real-game moments at 1200–1800 from the 2015 file, explorer statistics,
   exercise positions scored offline, provenance logs.
3. **App support:** guess the master's move, the structure quiz, play-outs from an opening, per-course tolerance.
4. **Sample chapter: Counting tempi.** The owner reviews it in the app; scoring and wording adjusted.
5. **Part 1** (chapters 2–4) and its test; approval; voice queued.
6. **Part 2** (chapters 5–8); approval; voice.
7. **Part 3** (chapters 9–12); approval; voice.
8. **Part 4** (chapters 13–17); approval; voice.
9. **Finish:** the introduction, the final test, the rule list continued on the course page, glossary and sources, the
   README credits, and a final review in the app.

## Open questions

- **Tolerance:** a third of a pawn is a starting point, tuned on the sample chapter.
- **Guess-the-move points:** how near "nearly as good" is, tuned on the sample chapter.
- **Explorer facts:** a handful per chapter; the 1200–1800 band may be split if the facts differ much across it.

## As built (2026-11-21)

The owner asked for the whole course in one go, without approval stops (2026-11-21). Every judgement call below was
made without the owner and is open to review.

**Machinery** (reused and generalised, nothing copied):

- **Rules 15 to 30** join the Foundation catalogue (`src/features/principles/catalogue.ts`), so the two courses build
  one list, one practice page and one set of review cards. The course page numbers the list from 15 (`firstRule`).
- **Tolerance per course:** each rule knows its course, and `TOLERANCE_BY_COURSE` gives Foundation 50 centipawns and
  Advanced 33. Advanced rules break on nothing, not even a piece left loose: at this level a move that leaves a piece en
  prise is often the right tactic, and with 33 centipawns the engine decides. A few rules still name the moves that carry
  them out (a pawn break for "open it when ahead" and "play where the pawns point", a capture for "the cramped side
  wants trades", a developing, castling or centre move for "count the tempi"); the rest accept any move within the
  tolerance. A new move fact, `pawn-break`, tags a pawn that takes a pawn or steps up to attack one.
- **Guess the master's move** is a lesson beat (`[%guess …]` with `[%near …]`): the master's move scores 10, a near
  move 5, anything else 0, and the game goes on with the master's move. **Near** (the plan's open question): within a
  third of a pawn of the master's move, or, when both win by more than three pawns, keeping four fifths of the
  advantage (`scripts/lib/checkLesson.ts`, which also checks every `[%near]` list against Stockfish). In quiet positions
  that makes the near list long (up to 27 moves in the Carlsbad), so a sensible plan move earns half marks. Under half
  the guess points lapses the chapter's card. Guesses are also used for "play a move that carries out the plan" after a
  quiz, so the verdicts say "the move" rather than "the master's move".
- **Structure quiz** is a lesson beat (`[%quiz Question|*Right|Wrong|Wrong]` with `[%why …]`): 10, 5 or 2 points as
  for questions; a wrong pick is marked and the player tries again.
- **Play-outs from a named opening** to move 15: a chapter's `principles.opening`, played from the Play out buttons and
  the Opening practice page (`src/features/principles/openingStart.ts`). The game stops at a move losing more than a
  pawn (`OPENING_START_STOP_CP`, stricter than the Foundation's pawn and a half), and only the Advanced rules are in
  force, which are all judged by the engine, so the Foundation's rules of thumb (no early queen, no edge pawns) don't
  stop a waiting move like h3. There is no rule-breaker mode for the Advanced rules.
- **The lesson checker** of Middlegame: Foundation became `scripts/lib/checkLesson.ts`, shared by
  `check-middlegame-lesson.ts` and the new `check-advanced-lesson.ts`. Master games are exempt from the tolerance, and a
  player's move marked `?` or `?!` (a side line showing what goes wrong) must lose more than it. The lessons were
  checked at depth 16 (`CHECK_DEPTH=16`), not 18, to keep the runs short; every chapter checks out.

**Data:**

- `npm run data:advanced-moments` (1 hour): 1,497,237 games, 648,020 between two 1200–1800 players at blitz, rapid or
  classical; 36,000 opening positions sampled (moves 3 to 15); **4,006 moments** where the move played gave away at
  least a pawn, 2,899 of them precise (one or two good moves). Counts in
  `public/data/opening-principles/advanced-moments.provenance.json`.
- `node scripts/choose-advanced-exercises.ts` picks, per chapter, the moments whose best move carries out its idea
  (rules in the script), at most two per opening, ten for the chapter and six more for tests and review
  (`adv-<chapter>-review`). **272 exercises** in all, scored with the Foundation's at depth 13 into the same pool; every
  one has a right answer within a third of a pawn. Every exercise is a real game; none is set up by us.
- `npm run data:advanced-facts`: 36 named positions from the Lichess explorer at 1200–1800, rapid and classical, cached
  on 2026-11-21 (`public/data/opening-principles/advanced-explorer.provenance.json`). The band was not split.

**Master games** (deviation): only five of the seventeen lessons end with a master game, because a game went in only
where two independent sources could be reached and agreed: Rotlewi v Rubinstein (Counting tempi; Edward Lasker's
_Chess Strategy_ of 1915 on disk, and Wikipedia), Nimzowitsch v Tarrasch (Pawn centres; the same book, and GameKnot),
Karpov v Korchnoi 1974 game 2 (The fianchetto; the Lichess masters database, and GameKnot), Karpov v Kasparov 1985
game 16 (Good and bad bishops; the Lichess masters database, and Wikipedia) and Fischer v Spassky 1972 game 6 (Closed
and flank openings; the Lichess masters database, and Wikipedia's match article). chessgames.com and 365chess refuse
automated reading, so other candidates (Salwe v Marshall, Spielmann v Prokes, Ed. Lasker v Englund, Marshall v
Capablanca, Rubinstein v Capablanca, Byrne v Fischer) were left out. Sources per chapter:
`scripts/data/opening-principles-advanced/lessons.json`.

**Real games in the lessons:** nine lessons end with a moment from a real game at 1200–1800 where the idea was missed
(Counting tempi, Gambits, Pawn grabs, Pawn centres, Open, closed and fixed centres, Rules in conflict, Where to castle,
Semi-open games, Closed and flank openings), cited by link; the introduction is built on one more (6BrnKP49, where
"develop the knight" lost a piece and the queen move held). Lessons with a master game and no real game, or with
neither (A lead in development, Which trades help, Move orders, The structure, Open games, Your repertoire), rely on
their exercises, which are all real games.

**Chapters and sides:** as planned, with sides chosen per chapter: Black for Counting tempi, Gambits, Pawn centres, Good
and bad bishops, Which trades help and Semi-open games; White for the rest. Structure quizzes are in all of Part 2
except the fianchetto (Pawn centres, centre types, bishops) and in Part 4 (structure, open, semi-open, closed games and
the repertoire). Chapters 14 to 16 teach no rule of their own (as the plan's list says) and practise "Read the pawns".
Each chapter's tempting mistake by the coach appears where it fits (tempi, pawn grabs), not in every lesson.

**Judgement calls in the text:** quotes were avoided entirely (no quoted sentence from any book); ideas are credited by
name. The Scandinavian's 1...d5 and the Evans declined 4...Bb6 are marked `!?` because Stockfish prefers other moves
by 45 and 44 centipawns, and the lessons say so; the French ...b6 and ...Ba6 plan is shown, not asked, because it costs
half a pawn, and the lesson says that too.

**Voice:** not recorded here. The course is last in `ALL_COURSES`, so the daily voice task records it after every other
course's lines.

**Checked on screen** (2026-11-21, http://localhost:4173): the course page (rules numbered 15 to 30, glossary,
sources), a lesson with a structure quiz (a wrong pick, then the right one), a chapter's exercises with a hint, the
play-out from the Scandinavian to move 15 with Maia's reply, the final test and the introduction demo. **Not checked on
screen:** a guess-the-master's-move beat and its score at the end of a lesson (unit-tested in `lesson.test.ts`), a
play-out being stopped at a mistake, and a finished test's score; the browser pane's size changed while scripted board
clicks were running, which made longer lessons impractical to drive.
