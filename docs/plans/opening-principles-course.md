# Opening Principles: Foundation: course plan

Status: **agreed with the owner on 2026-11-17**, after an interview the same day. Work follows the order below. Background: [docs/research/sourcing-non-opening-chess-courses.md](../research/sourcing-non-opening-chess-courses.md).
The teaching rules and script standard of [openings.md](openings.md), the script rules of
[vienna-course.md](vienna-course.md) and the machinery built for [endgame-course.md](endgame-course.md) apply, with the
changes below.

## What the course is

**Opening Principles: Foundation**: how to start a game well, for players rated **about 400–1200**. It teaches the
rules every strong player follows in the first dozen moves, why they work, the traps that punish breaking them, and
when a rule may bend. Viktor (`COACH.name`) teaches; the principles come from the masters and classic books, credited,
in his own words.

- **Stand-alone,** in the **Openings** category on the Courses page, next to the Vienna Game (`kind: 'lessons'`, the
  player's side set per chapter: mostly White, Black where the lesson is about defending).
- **About 16 chapters:** an introduction, 13 lessons in three parts, a chapter of master miniatures and a tour of the
  openings, with a test after each part and a final test. Lessons of **8–12 minutes**, then 8–12 exercises and a
  play-out. Roughly 4–5 hours in all.
- **Openings by name, no theory:** positions are named where a name helps the player recognise them later ("this is
  the Italian Game"), but no lines are taught to memorise. The Vienna course is the next step for those who want one.
- **A second course later:** _Opening Principles: Advanced_ (about 1200–1800), with its own plan when its turn comes.
  Its topics are listed at the end of this plan.
- **The strategy course plan** ([strategy-course.md](strategy-course.md)) was replaced on 2026-11-17: its opening part
  by this course and the Advanced one, its middlegame parts by [middlegame-course.md](middlegame-course.md). The
  learning path: this course → Middlegame: Foundation → Opening Principles: Advanced.

## Sources and licences

Ideas, principles, positions and the moves of games are free; a book's wording is not. The course is **built on real
masters' knowledge** (the owner's wish): each principle names who taught it.

- **Credited ideas, own words (the owner's choice, 2026-11-17):** a lesson may say "Emanuel Lasker gave this rule in
  1896" and put the idea in Viktor's words. Sources whose ideas the course draws on include Emanuel Lasker's _Common
  Sense in Chess_ (1896), Capablanca's _Chess Fundamentals_ (1921), Steinitz's _The Modern Chess Instructor_ (1889),
  Mason's _The Principles of Chess_ (1894), Tarrasch, Edward Lasker's _Chess Strategy_ (1915), and newer classics
  such as Chernev's _Logical Chess Move by Move_ (1957).
- **Short quotes only from books free everywhere,** with credit: the author died in 1955 or earlier (public domain in
  India after 60 years, the EU and UK after 70), the edition quoted was first published before 1931 (the US rule), and
  it was written in English or translated by someone who also qualifies. A quote is one or two sentences at most,
  checked word for word against a scan of that edition. That allows Emanuel Lasker (died 1941), Capablanca's **1921**
  edition (not the 1934 revision, protected in the US until the end of 2029), Steinitz and Mason.
- **Never quoted, ideas only:** Edward Lasker (protected in India until 2041), Tarrasch in English (a 1935
  translation), Chernev, Seirawan, Silman, Pandolfini and every other modern book. They may be named as further
  reading.
- **Master games:** the moves only, with players, place and year; every move checked against two independent sources
  and with Stockfish. All comments ours.
- **Lichess data (CC0):** real games from the January 2015 file already on disk
  (`.cache/lichess_db_standard_rated_2015-01.pgn.zst`, no download), and the puzzle dump already on disk. Shown
  without player names, cited by the game's link.
- **Stockfish output:** facts.
- **Never:** text from Chessly, Chess.com, ChessKid, Chessable, Lichess's Learn and Practice pages (AGPL) or other
  users' Lichess studies, Wikipedia or Wikibooks, or any protected book.
- **Sources section:** the course page lists the masters and books whose ideas it uses, the master games (players,
  place, year) and "real games from the Lichess database (CC0)". The README records the same.

## Provenance log

As for the Vienna and the endgames: every generated position set and every chapter carries a small log next to it,
committed with it: the source (game links and the file's checksum, puzzle IDs, "set up by us", or the master game and
the two sources its moves were checked against), the Stockfish version and depth, and the date. With the Git history
it shows the course is independent work.

## Chapters

0. **Introduction** (demo): the three jobs of the opening (centre, development, king safety) and Viktor's checklist.
   Viktor plays both sides of a short game in which one side follows the rules and the other breaks them. About
   5 minutes.

**Part 1: The three big jobs**

1. **The centre:** put a pawn in the centre and aim your pieces at it. _(Sample chapter, written first.)_
2. **Develop:** knights and bishops out, towards the centre ("a knight on the rim is dim").
3. **Castle:** a safe king, when to castle, and leaving the pawns in front of it alone.

Test: the three jobs (10 positions).

**Part 2: Don't waste time**

4. **One move per piece:** what a tempo is, and why moving a piece twice gives the opponent a free move.
5. **The queen stays home:** why an early queen gets chased, and how to chase your opponent's while developing.
6. **Few pawn moves:** the centre pawns are enough; edge pawns waste time; the f-pawn opens the king (Fool's mate).
7. **Connect the rooks: when the opening is over:** rooks to the central files, and the full checklist.

Test: saving time (10 positions).

**Part 3: Danger and traps**

8. **The weak f7 square:** Scholar's mate and its cousins, and how to defend as Black (`side: 'black'`).
9. **Hanging pieces in the opening:** counting attackers and defenders, and the question "is anything loose?".
10. **Classic traps and how to avoid them:** the 6–8 traps players at this level really fall into, chosen by the data
    (below), each from both sides: the victim learns to see it coming, the winner to spot it.
11. **When your opponent breaks the rules:** punishing an early queen or a pawn grab by developing with tempo, and
    what to do against odd openings (1.a4, 1...h5): just follow the principles.
12. **When the rules bend:** free material is worth taking when it is safe; punishing a mistake beats any rule; what a
    gambit is. Points to the Vienna Gambit chapters and the Advanced course.
13. **Real games: how players at your level go wrong:** 5–8 moments from real games (below).

Test: danger and traps (10 positions).

**Finish**

14. **Master miniatures:** 4–6 short famous games, each breaking a principle and punished for it. Guided games: the
    player takes the winner's side, the moves are shown with arrows, and at the key moments Viktor asks "what would
    you play?".
15. **A tour of the openings** (demo): what 1.e4 e5, the Sicilian, the French, the Caro-Kann, 1.d4 and the flank
    openings look like, so players recognise them; how each follows the principles; and where to go next (the Vienna
    course).

Final test: 25 positions from the whole course.

## Viktor's opening rules

The principles are gathered into a **list that grows as the player goes** (the owner's choice): each chapter adds its
rule or two, the course page shows the list with the rules learnt ticked, and the summaries repeat them. A first draft,
worded while writing:

1. Put a pawn in the centre. _(chapter 1)_
2. Aim your pieces at the centre. _(1)_
3. Knights out, then bishops, towards the centre. _(2)_
4. Castle early. _(3)_
5. Move each piece once before you move one twice. _(4)_
6. Keep your queen at home until your knights and bishops are out. _(5)_
7. Move only the pawns you need. _(6)_
8. Leave the f-pawn alone. _(6)_
9. Connect your rooks: then the opening is over. _(7)_
10. Guard f7 (or f2). _(8)_
11. Before every move: what is loose, and what does my opponent threaten? _(9)_
12. When something looks free, ask why. _(10)_
13. Punish rule-breakers by developing with tempo. _(11)_
14. Safe material beats a rule. _(12)_

The checklist from the introduction (is anything loose, what does my opponent threaten, can I develop, can I castle)
is part of the list and closes chapter 7.

## Inside a chapter

1. **Lesson** (8–12 minutes): Viktor's talk stating the rule and who taught it, then 2–3 worked examples, by the
   teaching rules. Viktor plays the opponent and, **about once per lesson, breaks a rule on purpose** (the tempting
   move), hints that something is wrong, and the player finds the punishment as the lesson's question.
2. **A master game:** each lesson ends with one short famous game that shows its rule. Candidates, chosen and checked
   while writing: Morphy's Opera Game (Paris, 1858) for development, Réti v Tartakower (Vienna, 1910) for the king left
   in the centre, Legall's mate (attributed to Legall de Kermeur, Paris, 1750; the attribution is doubtful and the
   lesson says so) for the traps.
3. **Exercises** (8–12 positions, easy to hard): find the principled move (judging below).
4. **Play-out:** play the first 12 moves against Maia (below).
5. **Summary screen** with the headings **The rule / Why / Watch out**: the principle in one line, why it works, and
   the mistake or trap to avoid.

## Judging exercises

In the opening many moves are fine, so an exercise names the principle(s) it is about (develop, castle, centre pawn,
chase the queen, defend f7, take the free piece, …), and Stockfish has the last word (the owner's choice):

- **Right:** the move follows the exercise's principle **and** loses at most **about half a pawn** against the best
  move. Viktor names the rule it follows.
- **Playable:** within half a pawn but not principled (say, h3). Not a miss; Viktor shows the principled move.
- **Miss:** loses more than half a pawn, drops material or walks into a trap. A principled move that loses more is a
  miss too, and Viktor says why the rule did not help here (the idea of chapter 12).
- Exercise positions are judged **offline**: every legal move is scored by Stockfish while building the pool and
  stored with the position, so exercises are instant and work offline. Play-outs judge live with the in-app Stockfish.
- **Hints** (the owner's choice): a Hint button lights up the pieces or squares the principle is about. Any hint counts
  as help and rates the exercise as a miss, as in puzzles.
- Tolerance and grades are a starting point, tuned on the sample chapter.

## Play-out mode

- **From the start** (or the chapter's starting position) **to move 12,** against **Maia at the player's level**.
  Maia's lowest setting is 600, which stands in for lower ratings; the course says so.
- **Viktor stops the game** when the player breaks the chapter's rule (or one learnt earlier) or blunders, explains
  in words, shows the right idea, and the player retries from just before the move.
- **Rule-breaker mode** in the chapters on punishing (5, 11, 12) and in the practice page: now and then the opponent
  picks, among Maia's likely moves, a human-looking one that breaks a principle (early queen, pawn grab, edge pawn)
  and that Stockfish shows can be punished, so the player practises punishing it.
- **Grades** like the endgame play-outs: **Clean** (no stops), **Solved** (reached move 12 after retries), **Missed**
  (gave up). The exact rule is tuned on the sample chapter.

## Positions for exercises and tests

A mix of three sources (the owner's choice), each set with its provenance log, written to
`public/data/opening-principles/`:

- **Real games:** a script in the style of `npm run data:endgame-examples` (`npm run data:opening-examples`) streams
  the January 2015 file, keeps rated blitz, rapid and classical games between two **800–1300** players (Lichess
  ratings, roughly 400–1100 on Chess.com; the 2015 file has few players lower), and finds moves in the first 12 that
  break a principle and are punished within a few moves, checked by Stockfish, where a principled alternative stays
  within half a pawn of the best. The position before the move becomes an exercise. Candidates go to `.cache` for
  choosing by hand.
- **Lichess puzzles** tagged "opening", rated 400–1200 (the relaxed filter of the research report below 1000), for
  traps, hanging pieces and punishing.
- **Positions set up by us,** checked by Stockfish, where the data has too few.
- **The traps of chapter 10 are chosen by the data** (the owner's choice): the same script counts how often players at
  800–1300 fell into the known traps (Legall's mate, the Fried Liver, the Blackburne Shilling, the Englund, the
  Fishing Pole, Noah's Ark, the Elephant trap, Fool's mate and others, each defined by its moves), and the 6–8 most
  common are taught.
- **Real-game examples** for chapter 13 come from the same candidates: 5–8 moments with a single right move, each
  cited by its link only.

## Review

- **Principle cards** (the owner's choice), as in the endgame course: a missed exercise or play-out creates (or
  lapses) a card for its rule ("keep your queen at home"), and each review shows a **fresh position** of that kind
  from the pool, so the player learns the idea, not one position. FSRS schedules them. The endgame concept-card store
  is generalised for this rather than copied.

## Board drawings

All four the owner chose:

- **Centre squares lit up:** the four (and sixteen) centre squares shaded when the lesson talks about the centre, and
  a piece's reach shown as lit squares.
- **Danger marks:** undefended pieces circled in red and attacks shown as red arrows in lessons.
- **Development counter:** a small strip under the board in lessons and play-outs ("pieces out: 3 of 4, castled: no")
  for both sides.
- **Hints on demand** in exercises (above).

## Principles check on games

After a game, the app lists the principles the player broke in the opening, each linking to the lesson that teaches
it (the owner's choice). It works for whoever imports or plays the games (see Philosophy in CLAUDE.md).

- **Where:** a "Principles" panel in the game review summary (`/games/:id`) and after games on the Play page.
- **What it looks for in the first 12 moves** (all the owner's picks): the queen out before the minor pieces without
  a reason; knights or bishops still at home by move 10; the king not castled by move 10–12 with the centre open; a
  piece moved twice before the others are out without gain; three or more edge-pawn moves; a piece left undefended and
  lost; an early f-pawn move that weakened the king.
- **Pure, tested rules,** shared with the exercise judge and the play-out. "Without a reason" and "without gain" use
  the engine where the game has been analysed (the move kept the evaluation), so a good early queen move is not
  flagged.

## Teaching

The openings plan's teaching rules and script standard and the Vienna's script rules (moves in words, light humour,
sayings at most once per chapter, who is better in words, British spelling) apply, with these changes for 400–1200
players:

- **Simpler wording:** most sentences under 12 words; every term (tempo, develop, fianchetto, castle queenside) is
  explained the first time it appears; a small **glossary** on the course page.
- **Rule first:** every chapter opens by stating its rule and who taught it, and closes with the summary.
- **Credits in the lesson:** a rule's source is named in the talk; a master game is introduced with its players, place
  and year.
- **Viktor plays the opponent** and speaks in the first person; his deliberate slips are hinted, then explained after
  the player punishes them.
- **Statistics:** a plain-words fact from real games where striking ("at your level, this trap catches one player in
  five"), no explorer numbers.
- **Every claim is checked** with Stockfish before it goes into a chapter (`npm run check:course`).

## Voice

Viktor's stored voice and style (`COACH.voice`, `npm run data:voice`). **The daily voice task records this course first,
ahead of the Vienna and Endgame lines** (the owner's choice, 2026-11-18, replacing the earlier plan to queue it behind
them and record a part at a time after approval). Its place in `ALL_COURSES` (`courses/index.ts`) sets that order. The
allowance is 100 requests a day. Since 2026-11-18 each request records up to five bubbles (the owner compared them by
ear with `npm run voice:compare`).

## Where it lives in the app

- **Courses page:** the course in the **Openings** category, with its rule list, glossary and sources section.
- **Opening practice page** in the Train menu: pick a rule, do fresh exercises or a play-out against Maia (with the
  rule-breaker mode), outside the course. Review of the principle cards beside it.
- **Game review and Play:** the principles check.

## New app features this needs

1. **Principle rules** (pure, tested): classify a move (develops a minor piece, towards the centre, castles, centre
   pawn, same piece twice, early queen, edge pawn, f-pawn, leaves a piece loose).
2. **Exercise judge:** right, playable or miss from the rules and the stored engine scores; hints.
3. **Exercise chapters' practice:** a chapter names its rule(s), which puts Exercises and Play out buttons on its card
   (as `practice` does for endgames); test chapters drawing from the principle pools.
4. **Play-out against Maia** to move 12, with stop-and-retry, grades and the rule-breaker mode.
5. **Principle cards** in the generalised concept-card store, with fresh positions.
6. **Board drawings:** centre shading, danger marks, the development counter.
7. **Course page extras:** the growing rule list, glossary and sources section.
8. **Principles check** in the game review and after Play games.
9. **Opening practice page.**
10. **Scripts:** `npm run data:opening-examples` (real-game candidates, trap counts), the puzzle filter, and the
    offline scoring of every exercise position.

## Order of work

Each step ends usable, tested and committed.

1. **The owner agrees this plan** (done 2026-11-17).
2. **Rules and data:** the principle rules and the exercise judge (pure, tested); `npm run data:opening-examples` over
   the 2015 file, the puzzle filter and the offline scoring, with provenance logs. The trap counts and the number of
   candidates per rule are shown to the owner.
3. **App support:** exercises in chapters, hints, principle cards and review, play-out against Maia with the
   rule-breaker mode, the board drawings, a first version of the Opening practice page.
4. **Sample chapter: The centre** (lesson, master game, exercises, play-out). The owner reviews it in the app; the
   tolerance, grades and wording rules are adjusted if needed.
5. **Part 1** (chapters 2–3) and its test. The owner approves Part 1, then its voice is queued.
6. **Part 2** (chapters 4–7) and its test; approval; voice.
7. **Part 3** (chapters 8–13, with the traps chosen by the data and the real-game examples) and its test; approval;
   voice.
8. **Principles check** in the game review and after Play games.
9. **Finish:** the introduction (demo), master miniatures, the tour of the openings, the final test, the rule list,
   glossary and sources section on the course page, the README credits, and a final review of everything in the app.

## Data (step 2, 2026-11-17)

`npm run data:opening-examples` over the January 2015 file: 1,497,237 games, of which **47,854** are rated blitz, rapid
or classical between two 800–1300 players.

**Traps fallen into** (games, and per 10,000 games at this level): Scholar's mate and other queen mates on f7 525
(110); the early queen fork 2.Qh5 g6?? 3.Qxe5+ 373 (78); Fried Liver (…Nxd5 and Nxf7) 34 (7.1); Fool's mate 25 (5.2);
Damiano (2…f6, 3.Nxe5 fxe5 4.Qh5+) 23 (4.8); Noah's Ark 19 (4.0); Blackburne Shilling 11 (2.3); Fishing Pole 7 (1.5);
Petrov trap 5 (1.0); Légal's mate 4 (0.8); Englund, Elephant, Caro-Kann smothered mate, Kieninger and Lasker traps 0.
Chapter 10 teaches the eight from the queen fork to Légal's mate; Scholar's and Fool's mates have chapters 8 and 6.

**Candidates per rule** (moves in the first 12 that break it / punished within six plies, or for the positive rules
"nothing" moves where a principled move was possible / Stockfish-checked sample / verified / estimated verified in
all): early queen 95,230 / 12,656 / 300 / 68 / ~2,869; same piece twice 72,080 / 13,788 / 300 / 108 / ~4,964; edge pawn
46,925 / 5,407 / 300 / 80 / ~1,442; f-pawn 29,257 / 3,568 / 300 / 116 / ~1,380; king walk 9,973 / 2,927 / 300 / 26 /
~254; leaves a piece loose 60,185 / 28,950 / 300 / 68 / ~6,562; missed centre pawn – / 233,497 / 300 / 55 / ~42,808;
missed development – / 251,009 / 300 / 69 / ~57,732; missed castling – / 34,008 / 300 / 43 / ~4,874.

`npm run data:opening-puzzles`: 294,444 puzzles tagged "opening", 124,653 rated 400–1200, **51,331** pass the tiered
filter (mostly mates in one, forks and attacks on f2/f7).

## As built (2026-11-17)

The owner asked for the whole course at once, reviewed by Claude at the end, with the owner's review of everything the
next day (instead of approving a part at a time). Changes from the plan, to review:

- **Master games:** lessons end with a master game where one is famous, short and verifiable: Greco (the centre), the
  Opera Game (develop), Réti v Tartakower (castle), the Immortal Game (queen), Teed v Delmar (pawns), Légal (traps),
  Gibaud v Lazard (rules bend, told as probably apocryphal). Chapters 4, 6, 9 also have a real game at the player's
  level from the 2015 file; chapters 7, 8 and 11 have no master game. Chapter 14 has three new miniatures (Fischer v
  Fine, Canal's Peruvian Immortal, E. Lasker v Thomas) rather than four to six.
- **Sides:** chapter 6 (pawns) is played as White, punishing Black's pawn moves; chapters 8 and 12 as Black.
- **Exercise scores** are Stockfish 19 lite at depth 14 for every legal move (depth 16 took about 24 seconds a
  position).
- **Tests** draw from the chapters' exercise sets, so a test may repeat a position seen in a chapter.
- **The principles check on games** (step 8, built 2026-11-19, `src/features/principles/gameCheck.ts`, shown by
  `OpeningCheck` on the game review summary and after Play games): the player's first twelve moves, each rule reported
  once with a link to its lesson. Where the game has been analysed, a break the engine finds harmless (within half a
  pawn) is left out. Two choices to review: an f-pawn move is reported only on the engine's word, because the Vienna
  course teaches f4 gambits; and the centre counts as open for an uncastled king when two or fewer pawns are left on
  the d- and e-files.
- **Review fixes (2026-11-19):** wrong counts (four pawn moves, not five; Black's knight was out too), Stockfish edges
  checked again at depth 18 and reworded where they had drifted (the introduction, the open centre, the walking queen,
  the Fried Liver), chapter numbers replaced by chapter names (the course page numbers the introduction and tests too),
  a remark attributed to Edward Lasker removed, and a real-game comment that wrongly kept White's extra pawn.

## Open questions

- **Tolerance and grades:** half a pawn, and Clean / Solved / Missed for play-outs, are starting points tuned on the
  sample chapter.
- **Below 600:** Maia has no lower setting, and the 2015 games have few players under 800 (Lichess). The course states
  that its examples come from players rated about 800–1300 on Lichess.
- **Master games:** the final list is chosen while writing, each game's moves checked against two sources.
- **Selling or open-sourcing later:** as for the other courses, own words and provenance logs keep both open. Before
  any sale, follow the research report's checklist.

## Later: Opening Principles: Advanced

A second course for about 1200–1800, now planned in
[opening-principles-advanced-course.md](opening-principles-advanced-course.md) (agreed 2026-11-17). The topics first
noted here:

- **Tempo counting and gambits:** counting moves, when a pawn is worth time, accepting and declining gambits.
- **Pawn centres:** classical, hypermodern (controlling the centre from the side), open, closed and fixed centres, and
  their pawn breaks.
- **From opening to plan:** how the pawn structure after the opening tells you the middlegame plan.
- **Rules in conflict:** develop or castle, centre or king safety, and how masters decide.
- **The initiative and a lead in development:** open the position when ahead in development; keep it closed when
  behind.
- **Pawn grabs and poisoned pawns:** when taking a pawn in the opening is good, and when it costs the game.
- **Which trades help:** exchanging pieces in the opening, the bishop pair, giving up a bishop for a knight.
- **Fianchetto and the long diagonals,** good and bad bishops from the pawn structure.
- **Outposts and space:** a strong square for a knight, and what to do in a cramped position.
- **Castling on opposite sides** and pawn storms; when to delay castling or not castle at all.
- **Move orders and transpositions,** and prophylactic moves (a3, h3) when they are justified.
- **Principles by opening family:** open games, semi-open, closed and flank openings.
- **How to choose and learn an opening repertoire** that fits your style.
