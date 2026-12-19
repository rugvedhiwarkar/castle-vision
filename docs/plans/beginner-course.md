# First Moves: a course for absolute beginners: course plan

Status: **built 2026-11-20.** Proposed 2026-11-19; the owner answered its questions on 2026-11-20 and asked for all
the steps in one go, without the checks between parts (see the end). Deviations are listed under "As built". It answers
the owner's decision in [onboarding.md](onboarding.md) (question 2): the app is for absolute beginners to advanced
players, so someone who has never played needs a place to start. The teaching rules and script standard of
[openings.md](openings.md) and the machinery of the other lesson courses apply, with the changes below.

## What the course is

**First Moves** (the owner's choice): how to play chess, from an empty board to a first full
game, for people who have **never played or only know some of the rules**. Viktor (`COACH.name`) teaches, warm and
patient. Adults and children should both feel at home, so the tone is plain and friendly, never childish.

- **Level `{ min: 400, max: 600 }`:** it suits the onboarding bands _New to chess_ (400) and _Beginner_ (600), who
  may still be unsure of castling, en passant or stalemate. It is the suggested first step for _New to chess_.
- **A new course category, Getting started** (`basics`), listed first on the Courses page.
- **23 chapters in three parts**, each lesson **5–8 minutes**, shorter than the other courses, with lots of
  moving pieces and few long explanations. A short test after each part and a final test. Roughly 3 hours in all.
- **The learning path after it:** Opening Principles: Foundation (400–1200), then Middlegame: Foundation and Endgame
  Fundamentals. The last chapter says so and links there.

## Chapters

**Part 1: The board and the pieces**

1. **Welcome** (demo): what chess is, how a game is won (checkmate, said simply), and how the course works.
2. **The board:** squares, light and dark, files, ranks and diagonals, square names (a1 to h8), and setting up ("light
   square on the right", "the queen on her own colour"). Links to the Coordinates trainer.
3. **The rook:** straight lines, can't jump, captures by landing.
4. **The bishop:** diagonals, and why a bishop stays on one colour.
5. **The queen:** rook and bishop together.
6. **The king:** one step any way; never into danger (the idea of check comes in Part 2).
7. **The knight:** the L-shape, the only piece that jumps, always changes colour.
8. **The pawn:** forward one, two on its first move, captures diagonally, can't move back.
9. **Captures and what pieces are worth:** 1, 3, 3, 5, 9, and the king beyond price; good and bad trades.
10. **Test: the pieces.**

**Part 2: The rules that win and draw games**

11. **Check:** what it is, and the three ways out (move the king, block, capture the checker).
12. **Checkmate:** check with no way out; first mates on an almost empty board, and the back-rank mate.
13. **Stalemate:** no legal move and not in check is a draw; why it matters when you are winning.
14. **Other draws:** repetition, not enough pieces to mate, the fifty-move rule, agreement.
15. **Castling:** how, and when it is not allowed (king or rook moved, in check, through or into check).
16. **Promotion:** a pawn that reaches the end becomes a queen (or another piece).
17. **En passant:** the one capture that surprises everyone.
18. **Test: the rules.**

**Part 3: Your first games**

19. **Look before you move:** checks, captures and threats; don't leave pieces where they can be taken for free.
20. **Mate in one:** spotting the finishing move, with easy puzzles from the Lichess pool (CC0).
21. **Reading moves:** e4, Nf3, O-O, x and + so the player can follow the other courses, game review and the
    analysis board.
22. **Your first game:** how a game starts (centre, develop, castle: a preview of Opening Principles), playing it,
    resigning and offering a draw, clocks and good manners; then a real game against a gentle opponent (see "New app
    features"), with Viktor's commentary.
23. **Final test,** and where to go next.

## Inside a chapter

- **Lesson:** Viktor explains in short bubbles while pieces move on the board; the player moves pieces often, at least
  every few bubbles. Drawings (arrows, highlighted squares) show where pieces can go.
- **Practice** (Part 1 and 2), built for this course:
  - **Reach the target:** move a lone piece to a marked square in the fewest moves ("the rook to h8 in two moves").
  - **Capture them all:** clear a board of pawns with one piece, in as few moves as possible.
  - **Tap the squares:** tap every square a piece can reach or attack, then see the answer.
  - **Yes or no:** "Is this checkmate?", "Can White castle here?", "Is this stalemate?", with the reason after
    every answer.
  - **Find the move:** get out of check, give mate in one, promote, take en passant.
- **Review:** the questions return through the existing FSRS cards (`src/features/cards`), so the rules stay fresh
  without extra work.
- **Tests:** a mix of the chapter questions, scored, as the other courses' tests are.

## Sources and licences

- **The rules** come from the FIDE Laws of Chess. Rules are facts; every explanation is written fresh in Viktor's words,
  never copied from FIDE's text or any book.
- **Not copied:** the look, levels, stars or wording of other apps' beginner lessons (the Lichess "Learn" section is
  AGPL code and its own design; Chess.com and ChessKid are proprietary). The exercise kinds above are ordinary teaching
  ideas, built from our own components and theme.
- **Puzzles:** the bundled Lichess puzzle pool (CC0). **Example games:** short public-domain games or ones built for
  the lesson, with their source recorded.

## Voice

Every lesson line is recorded with the daily voice task (`npm run data:voice`), **first in the queue**, ahead of the
courses already waiting (the owner's choice: new players meet it first). Until a line has its recording, its text shows alone.

## New app features this needs

1. **Boards without kings.** chess.js refuses positions without both kings, and Part 1 needs a lone rook or knight.
   A small, pure move generator for such boards in `src/lib/chess` (pieces' moves and captures only, no check), tested
   against chess.js on positions that do have kings.
2. **The practice kinds above** as a new exercise module (pure judges, thin screens), reusing the shared exercise run in
   `src/features/exercises` and the lesson board.
3. **The `basics` category** in `CourseCategory` and the catalogue, listed first.
4. **A gentle first opponent.** Maia's lowest setting is 600, still too strong for someone on their first day. Proposal:
   a "Gentle" Maia that sometimes plays a weaker move people at the lowest level also play, so beginners win some
   games; its rules are pure and tested. The owner chose to build it.
5. **Onboarding link:** the welcome's last step suggests this course to _New to chess_ players (onboarding step 2).

## Order of work

1. Owner answers the questions (done 2026-11-20) and says to start.
2. App features 1–3 (boards without kings, practice kinds, category), with tests.
3. Part 1 written, then checked by the owner in the app.
4. Part 2, then the owner's check.
5. Part 3 and the gentle opponent, then the owner's check.
6. Final review, voice queued, README and CLAUDE.md updated.

## Owner's answers (2026-11-20)

1. **Name:** _First Moves_.
2. **Category name:** _Getting started_ (id `basics`).
3. **The gentle opponent:** build it, rather than starting beginners against Maia 600.
4. **Voice order:** record this course first, ahead of the lines already waiting.

## As built (2026-11-20)

The owner asked for every step at once, without the checks between parts, and for a report at the end. All 23
chapters are written and live; the owner reviews the whole course in the app. Differences from the plan:

- **Kings in the lessons.** The lesson player runs on chess.js, which needs both kings, so the Part 1 lessons keep a
  king in each corner (the rook lesson says why) and the coach moves his king between the player's moves. Boards
  without kings are used where they matter most: the practice exercises, through `src/lib/chess/pieceMoves.ts`.
- **Practice kinds** as planned (`src/features/basics`). The fewest moves of a route are found by search, never
  written down, and every yes-or-no answer the rules decide is checked against chess.js in the tests. The king's
  moves on boards without kings still avoid attacked squares, so "never into danger" can be practised.
- **Mate in one** uses six positions made for the course instead of the Lichess pool: the pool's mate-in-one puzzles
  start around 800, above this course's players.
- **The gentle opponent** is a third Maia style, Gentle (`chooseMove` in `src/features/play/maiaPlay.ts`): it considers
  moves down to 2% of the favourite's probability and weighs them by the square root, so weaker human moves come up
  more often. "Play your first game" starts the coach at 600 in this style, with the player as White, and never
  replaces a game in progress. Gentle is also a choice on the Play page.
- **Review:** a concept card per chapter set (`basics.cards`); misses in practice and tests lapse it, and the course
  page offers "Review N rules". Lesson questions also return in the daily review, like every lesson course.
- **Tests:** ten exercises after Part 1, twelve after Part 2, fifteen in the final test.
- **Chapter summaries** with the headings Remember, Why it matters, Watch out.
- **Chapter cards hide notation.** This course's cards show no opening names or move lists, which its players can't
  read yet; chapter 21 teaches them.
- **Lessons everywhere:** a waiting question no longer tints its own answer's squares when the coach names them (in
  this course the questions name the square to find).
- **Onboarding:** the welcome's last step suggests First Moves to New to chess and Beginner players (rating 600 or
  less), instead of the Coordinates trainer.
- **Voice:** first in the daily queue, after the welcome's lines. About 300 lines, roughly one day of the limit.
