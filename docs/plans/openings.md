# Openings (roadmap 6): plan

Status: **agreed** (2026-11-09); the teaching rules below were added after the owner reviewed the first chapter.

## Goal

Teach a complete, ready-made repertoire to an 800–1300 player and keep it in memory with spaced repetition:

- **White:** 1.e4 with the Vienna (2.Nc3), sharp gambit lines included, and a prepared answer to every reasonable Black
  reply.
- **Black:** the Caro-Kann against 1.e4 and the Slav against 1.d4, with simple ...c6/...d5 setups against everything else.

"Complete" has a measurable meaning: at every Black (or White) turn inside a course, every reply played in at least
**1% of Lichess games rated 1000–1600** is prepared. The coverage script checks this against the opening explorer.

## Navigation

"Openings" becomes a sidebar section with a hover flyout, like Puzzles:

| Page         | Purpose                                                        |
| ------------ | -------------------------------------------------------------- |
| Courses      | The course library: Vienna (White), Caro-Kann and Slav (Black) |
| Daily review | Everything due today across all courses                        |
| Explorer     | The Lichess opening database for any position                  |

Inside a course:

| Tab      | Purpose                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| Overview | Chapters (one per main line), the plans behind each, progress bars                                           |
| Lesson   | Guided teaching: coach speech bubbles, "your move" steps, hints, undo and forward, a step counter and points |
| Drill    | Spaced-repetition practice on learnt positions (FSRS), graded automatically                                  |
| Quiz     | Multiple-choice questions on plans, move reasons, traps and line names                                       |
| Traps    | Tricks to win with and tricks to avoid                                                                       |
| Play     | Maia plays the other side at your rating; leaving the book turns it into a normal practice game              |

## The coach: "Openings with [name]"

The lesson experience is modelled on the idea in the owner's example recording (a coach portrait, speech bubbles, a
_Next_ button, hint, undo and forward controls, a step counter and points). **Only the idea is borrowed:** the character,
artwork, writing and layout are all our own, in line with the rule against copying Chess.com assets.

- The owner chooses between **"Openings with [name]"** (portrait, voice and personality) and a **plain mode** (the same
  lessons as text only).
- **Voice:** an AI voice reads every speech bubble, with subtitles shown at the same time. Play, pause, replay, speed
  and mute controls.
  - Proposed engine: **Kokoro-82M** (Apache-2.0, GPL-compatible), via the `kokoro-js` npm package (Apache-2.0).
  - Proposed approach: generate the audio once on the owner's PC with a script (`npm run data:voice`), compress it, and
    ship small audio files with the app. Playback is then instant and works offline and on phones. The model (about
    88 MB) is only needed when generating, never by app users.
  - Fallback with no download: the browser's built-in voices (good "Natural" voices on Windows/Edge, weaker
    elsewhere).
- **Decided:** the coach is **Viktor** (2026-11-13, first named Viktor Vale and shortened the same day; before that Prof. Murdoch, a blind master), a warm club
  coach in his fifties, defined in `src/features/coach/persona.ts`. His portrait is a realistic painted image
  supplied by the owner. Voice: Kokoro `am_eric` at its natural speed and pitch, chosen by ear for Viktor
  (`npm run voice:samples`); sped-up or deepened versions sounded less natural. Prof. Murdoch's was `am_michael` at
  speed 1.2.

## Course content

All explanations, quiz questions and traps are hand-written for this project. Chess moves are facts, not
copyrighted. Explanations favour ideas and plans over deep memorisation; main lines go about 8–12 moves deep.

**Move trees come only from Lichess statistics and the engine** (decided 2026-11-13, replacing the 2026-11-11
decision to start from the owner's study files, whose terms forbid sharing or selling). The rules and the tree
tool are in [vienna-course.md](vienna-course.md).

### Teaching rules (agreed after reviewing chapter 1)

A lesson is a lecture by the coach, not a quiz:

1. **Every chapter opens with a short talk** (a few bubbles, before any move): what the opening is about, the pawn
   structure, the plans for both sides, and what to look out for.
2. **Every move has its idea explained, ours and the opponent's.** For the opponent's moves: what the move wants,
   what it attacks or opens, and if it is inaccurate or a blunder, why, and how we punish it.
3. **New moves are explained and shown before the player plays them.** The coach explains the idea, an arrow shows
   the move, and the player plays it on the board. A player is never asked to guess a move nobody has taught.
4. **Questions only where the player can work them out**, from an idea explained earlier in the lesson ("Black's
   knight has run out of squares: find the move that wins it"). In the PGN a player move becomes a question with
   `[%ask question]` in its comment; every other player move is shown.
5. **Side branches explain mistakes and traps**, both the opponent's and tempting moves of our own, in words
   ("6.Nxe4? looks natural, but…"); wrong moves of our own are never learnt as moves.
6. **Finding moves unaided belongs to Drill and Daily review**, after a move has been taught.
7. **The coach plays the opponent.** The coach takes the other side himself and speaks in the first person
   ("I play d5: I'm hitting back in the centre"), addressing the player as "you" ("bring your knight to f3"). The
   lesson adds no notation labels to his lines, so every comment names its move in words.

### Script standard (agreed after reviewing the first rewrite)

Every explanation must give the player the _logic_ of the move, not just a description of it. For each move,
answer as many of these as apply, with concrete moves:

- **What does it do?** What it attacks, defends, opens or prepares.
- **Why this move, and why now?** Name the natural alternative and show concretely why it is worse ("knight takes
  e4? d takes e4, and Black's pawn takes f3 away from our knight").
- **What does it threaten?** If the opponent ignores it, what happens? Count attackers and defenders aloud when a
  piece or pawn is under attack.
- **For the opponent's moves:** what Black wants, what we must now deal with, and whether it is a mistake and how
  we punish it.
- **Where are we going?** End each line with the plan for the next moves.

Every concrete claim (a threat, a refutation, "this wins a pawn") is checked against Lichess cloud evaluations
before it goes into a chapter.

Writing conventions: comments are spoken aloud, so they are full sentences in the coach's voice, a few per bubble.
Separate comments (`{…} {…}`) become separate bubbles. A comment on our move is said _before_ the player plays it
(with the arrow); a comment on the opponent's move is said _after_ it.

Board drawings (2026-11-13): the board shows what the coach names by itself: the squares and pieces he names are
tinted, a move he describes gets an arrow, and a check he describes a red line to the king. Key moments get
hand-drawn `[%cal]` arrows and `[%csl]` squares in the comment they belong to (drawing commands are stripped from the
spoken text, so adding them never needs a new recording). Each comment's drawings go with its own bubble and replace
the automatic ones there; a question's drawings wait until it is answered. Draw them wherever the words describe
squares a piece can go to, what attacks what, a pin, a fork or a trap: the knight's escape squares and who covers
them, the pin line, the forked pieces. Colours: **G**reen is reserved for the move to play (the lesson draws it),
**B**lue for the player's moves and plans, **Y**ellow (orange on the board) for the coach's moves, **R**ed for
attacks, pins and checks.

### White: the Vienna Game

Replaced on 2026-11-13 by [vienna-course.md](vienna-course.md): a full White repertoire after 1.e4 in one course.

### Black: Caro-Kann and King's Indian

Changed on 2026-11-11, when the owner handed over their study files: the King's Indian replaces the Slav as
Black's answer to 1.d4.

1. Caro-Kann, following the owner's study file: Advance (4.c3, 4.c4, 4.Nf3, 5.Bb5, 5.Nf3, 5.f4), the Classical
   main lines, Exchange and Panov, 4...Nf6 lines, 3...Bg4 and 3...e6 set-ups, and the rare second moves
   (pseudo-Panov, 2.d3, 2.Nc3 and 3.Qf3, 2.b3, 2.Bc4, 2.f4).
2. King's Indian against 1.d4 Nf6 2.c4 g6 3.Nc3, following the owner's study file (the Classical with 7.O-O,
   7.d5 and 7.dxe5, and the other set-ups).
3. Simple set-ups against 1.c4, 1.Nf3 and rare first moves.

### White, optional: the Dark Vienna

A calmer White repertoire from the owner's study file, offered as its own course: 2...Nf6 3.d4 and 2...Nc6
3.g3.

## Training model

- A **card** is one position where it is your turn, together with your prepared move. Transpositions are merged by
  position (the first four FEN fields).
- **New positions per day:** 10 by default (a setting).
- **FSRS** via `ts-fsrs` (MIT). Grading is automatic: wrong gives _Again_, a hint gives _Hard_, correct gives _Good_,
  and correct and fast gives _Easy_.
- A **weak spots** list shows the positions with the most lapses.
- Saving uses `createPersistentStore` (zod, versioned, with migrations). Measure the stored size early and move to
  IndexedDB if it approaches the localStorage limit.

## Data and services

- **Lichess opening names** (`lichess-org/chess-openings`, CC0): approved for download.
- **`ts-fsrs`** npm package: approved for install.
- **Lichess explorer:** the API now requires a logged-in token (an anonymous request returned 401).
  - In the app: a **Connect Lichess** button (OAuth with PKCE, no permissions requested). The token stays in the
    browser. Responses are cached, so explored positions work offline.
  - For writing and checking the courses: the owner creates a personal token with **no permissions ticked** and puts
    it in `.env.local` (already git-ignored). Scripts read it from there, and it never appears in chat or the
    repository.
- **Kokoro voice model and `kokoro-js`:** ask before downloading, at the voice step.

## Order of work

Each step ends usable, tested and committed.

1. **Foundation:** the Openings section and flyout, the zod course format, the course library and Overview, opening
   names, the FSRS card store. Vienna chapter 1 as the first real content.
2. **Lesson player** in plain (text) mode.
3. **Drill and daily review.**
4. **Explorer** with Connect Lichess, and the coverage-check script.
5. **The coach:** character, voice generation, "Openings with [name]" mode. Needs the name, the look and approval for
   the Kokoro download first.
6. **Remaining content:** the full Vienna and its anti-1...e5 sections, then Caro-Kann and Slav, with quizzes and traps.
7. **Play against Maia** from a course, weak spots, PGN export.
