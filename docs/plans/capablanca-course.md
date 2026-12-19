# Chess Fundamentals: course plan

Status: **drafted on 2026-11-22** from two interviews with the owner (the first is recorded in
[community-and-coach.md](community-and-coach.md), Part 4), awaiting the owner's read-through before any lesson is
written. The rules, sources and machinery of [middlegame-course.md](middlegame-course.md),
[endgame-course.md](endgame-course.md) and [opening-principles-advanced-course.md](opening-principles-advanced-course.md)
apply unless this plan says otherwise.

## What the course is

**Chess Fundamentals**: José Raúl Capablanca's book of 1921, taught in the app, for players rated **about
1000–1600**.

- **The first course in Classic books** (`category: 'books'`), the Courses page's section for courses built on
  public-domain chess books. It is listed there already, as an outline (`src/features/openings/courses/fundamentals`).
- **The whole book, in its order** (the owner's choice): Part I's six chapters, then Part II's fourteen illustrative
  games. The book's own sections set the lessons; nothing is added that the book doesn't teach, apart from the
  exercises, tests and the facts Stockfish adds.
- **His words, with Viktor beside them** (the owner's choice): key passages are quoted from the book, credited, and
  read by a second character, **the reader** (below). Viktor (`COACH.name`) explains each one in today's language.
  This is the first course that quotes its source at length; the other courses use the masters' ideas in their own
  words.
- **Modern notation only** (the owner's choice): the book prints descriptive notation (P-K4). Every move, on the board
  and inside quotes, is shown in algebraic notation (e4). A quote whose moves were converted says so in a note.
- **About 12–14 hours:** an introduction, 23 lessons in six parts, fourteen games, a test after each part and a final
  test.

## The book and its text

What we know so far (read from Internet Archive scans on 2026-11-22; Project Gutenberg was down that day):

- **Contents:** Part I has six chapters in 33 numbered sections; Part II has 14 illustrative games, from Marshall v
  Capablanca (match, 1909) to Marshall v Capablanca (New York, 1918). The section titles are listed under
  [Chapters](#chapters).
- **Two scans checked:** `chessfundamental00capa` and `cu31924014756724` (a Cornell copy). Both print "Copyright,
  1921, by Harcourt, Brace and Company" **and** Capablanca's preface of **1 September 1934**, which says the book "was
  first published thirteen years ago". So neither is a clean first printing: each is a later printing with the 1934
  preface, and possibly with revised text.
- **Copyright:** Capablanca died in 1942, so all his writing is in the public domain wherever copyright lasts 70 years
  or less after the author's death (India, the UK, the EU and most of the world). In the **United States**, the 1921
  text is public domain, but anything first printed in 1934 (the preface, and any revised passages) may still be
  protected until the end of 2029. **Rule: the course quotes only words that appear in the 1921 text**, never the
  1934 preface, and never a passage the 1934 printing changed.
- **Establishing the 1921 text** is step 2 of the work: the Project Gutenberg text (ebook 33870, a few hundred KB) is
  downloaded with the owner's go-ahead and compared, passage by passage, against a scan of a true 1921 printing
  (HathiTrust or another library copy without the 1934 preface). Passages that differ are left out or paraphrased.
  The result is kept in `.cache/books/capablanca-1921.txt` (git-ignored) and is never shipped.
- **Positions and games are facts**, free to use in any case: every diagram and game is taken from the book, set up in
  modern notation, and checked with Stockfish (and the tablebase for endings). The games' moves are checked against a
  second source as well, as in the other courses.

## Sources and licences

- **Quotes:** from the 1921 text only, word for word, credited with the section ("Capablanca, _Chess Fundamentals_,
  §13"). Lessons quote where his words teach best: a few passages per lesson, each a sentence or a short paragraph,
  never the whole section. The lesson checker refuses any quote not found in the 1921 file (see "New app features").
- **Explanations, exercises, summaries:** our own words, checked with Stockfish and the tablebase.
- **Fresh positions** for exercises and tests: the Lichess puzzle pool (CC0) and real games at 1000–1600 from the
  January 2015 file already on disk, as in the other courses.
- **Never:** the 1934 preface or 1934 changes, other editions' annotations, other authors' books about Capablanca,
  Chess.com, Chessable or Lichess studies.
- **Credits** on the course page's Sources list and in the README: "Built on José Raúl Capablanca, _Chess
  Fundamentals_ (1921), public domain. Quotes are from the 1921 text."

## Provenance log

As for the other courses, per chapter: each quote with its section and its place in the 1921 file, each book position
with its diagram number, each game with its two sources, puzzle and game ids, and the Stockfish version and depth.

## The reader: Elias

An **invented character, Elias** (the owner's choice of name, 2026-11-22), who reads the authors' words in every
Classic books course. He hosts the Classic books shelf; Viktor stays the coach.

- **Who he is:** a charismatic, scholarly man of about 70 who keeps a shelf of classic chess books and loves sharing
  the old masters' words. Lively and expressive, with a dry, gentle wit; older than Viktor and clearly different from
  him. Not an imitation of Capablanca or of any real person or existing character.
- **What he does:** reads quotes aloud, introduces each book and its author, and nothing else. He never explains or
  judges a move; Viktor does that. This keeps the two voices easy to tell apart.
- **Portrait:** the owner's painting (2026-11-22): Elias in a green leather armchair in a lamplit library, silver hair
  and beard, round glasses, brown tweed waistcoat and green knitted tie, an old book under his hand and a chessboard
  behind him. The original is kept in `.cache/portraits/elias-original.webp`; the app has a 320 px head-and-shoulders
  crop like Viktor's, `src/features/coach/elias.webp` (2026-11-23).
- **Voice:** chosen by ear with `npm run voice:elias` (`scripts/elias-voice-samples.ts`), which reads the owner's
  separate key `GEMINI_API_KEY_ELIAS_VOICE` and records six lines in five stored remixes of Gemini voices (Sadaltager,
  Rasalgethi, Charon, Algenib, Sadachbia) made from the owner's description, without the "theatrical warmth" the owner
  took out. The description is in the script. The key turned out to share the daily limit of 100 requests with
  Viktor's recordings (the same Google project), so the samples are recorded after a reset; the daily voice task
  ran `voice:elias` before `data:voice` (the owner's choice) until his voice was chosen. Round one (2026-11-22): the
  owner chose **Sadaltager, "but a bit less dramatic"**. Round two set three calmer versions beside it: the same
  voice with a calmer style, the voice itself remixed to be less dramatic, and a fresh Sadaltager remix from an
  understated description, all at Viktor's low temperature. **Chosen (2026-11-23): version C, the voice itself made
  less dramatic** (`voice_8tq3ap6quzbg`, a remix of the Sadaltager remix), now `READER.voice` in
  `src/features/coach/persona.ts`; the daily task no longer runs `voice:elias`.
- **In code:** `READER` beside `COACH` in `src/features/coach/persona.ts` (name, character, voice settings; added
  2026-11-23), always used by name through the constant. His portrait component comes with the quote bubble (step 3).
- **On screen:** a quote appears as its own bubble with Elias's portrait, set like a page of the book, with the
  source line under it ("Chess Fundamentals, §13, 1921").

## Chapters

Lesson titles are working titles in our own words; the book's section numbers follow each. Which sections share a
lesson is settled while writing, once the 1921 text is read in full.

0. **Introduction** (demo): who Capablanca was, the book and why it is still read, the reader and Viktor, and how the
   course works.

**Part 1: First principles** (Chapter I)

1. **The simple mates** (§1). Linked to Endgame Fundamentals for practice.
2. **Promoting a pawn, and pawn endings** (§2–3).
3. **Winning positions in the middlegame** (§4).
4. **What the pieces are worth** (§5).
5. **The opening: development, the centre and traps** (§6–8).

Test: first principles.

**Part 2: Endgame principles** (Chapter II)

6. **A cardinal principle, and a classical ending** (§9–10).
7. **Passed pawns: making one, and which pawn queens first** (§11–12).
8. **The opposition** (§13).
9. **Knight and bishop: what each is worth, and the mate with both** (§14–15).
10. **Queen against rook** (§16).

Test: endgame principles.

**Part 3: Planning a win in the middlegame** (Chapter III)

11. **Attacking without the knights** (§17).
12. **Attacking with the knights** (§18).
13. **Winning by an indirect attack** (§19).

Test: planning a win.

**Part 4: General theory** (Chapter IV)

14. **The initiative, and attacking en masse** (§20–21).
15. **The force of a threatened attack** (§22).
16. **Giving up the initiative, and cutting pieces off** (§23–24).
17. **A game, move by move** (§25): his commented game, with guess his move.

Test: general theory.

**Part 5: Endgame strategy** (Chapter V)

18. **The sudden attack from the other side, and the danger of a safe position** (§26–27).
19. **Rook endings: one rook, then two** (§28–29).
20. **Rook and bishop against rook and knight** (§30).

Test: endgame strategy.

**Part 6: Openings and middlegames** (Chapter VI)

21. **What pawns decide** (§31).
22. **From a Ruy Lopez: the backward pawn and the pawn on e5** (§32).
23. **Holes** (§33).

Test: openings and middlegames.

**Part 7: Capablanca's games** (Part II), one chapter per game, all with **guess his move** (the owner's choice):

24. Marshall v Capablanca, match, 1909 (Queen's Gambit Declined).
25. Rubinstein v Capablanca, San Sebastián, 1911 (Queen's Gambit Declined).
26. Janowski v Capablanca, Havana, 1913 (Irregular Defence).
27. Capablanca v Snosko-Borovsky, St Petersburg, 1913 (French Defence).
28. Lasker v Capablanca, St Petersburg, 1914 (Ruy Lopez).
29. Chajes v Capablanca, New York (Rice Memorial), 1916 (French Defence).
30. Capablanca v Burn, San Sebastián, 1911 (Ruy Lopez).
31. Mieses v Capablanca, Berlin, 1913 (Centre Game).
32. Capablanca v Teichmann, Berlin, 1913 (Queen's Gambit Declined).
33. Capablanca v Marshall, St Petersburg, 1914 (Petroff Defence).
34. Capablanca v Janowski, St Petersburg, 1914 (Ruy Lopez).
35. Capablanca v Chajes, New York, 1918 (French Defence).
36. Morrison v Capablanca, New York, 1918 (Ruy Lopez).
37. Marshall v Capablanca, New York, 1918 (Queen's Gambit Declined).

Final test: 30 positions from the whole course.

The course stays in the Classic books section and keeps its id, `chess-fundamentals`; the outline's seven chapters
give way to this list when the sample chapter is built.

**Overlap with the other courses.** The simple mates, the opposition, the bishop and knight mate, queen against rook
and rook endings are also in Endgame Fundamentals; the opening chapter overlaps Opening Principles: Foundation. This
course teaches them through Capablanca's own examples and words, links to the other course for drills, and its
practice reuses the same tablebase play-outs. The hardest endings (the bishop and knight mate, queen against rook) are
marked **stretch** for players at the low end of the range.

## Inside a chapter

1. **Lesson** (10–20 minutes): the book's positions in its order. The reader reads Capablanca's words at the key
   moments; Viktor explains them, asks the player to find the move, and adds what Stockfish shows where it matters
   (including the rare places where the engine disagrees with the book, said plainly and respectfully).
2. **Exercises:** 6–10 positions of the same kind, from the book and from fresh positions, judged within half a pawn
   in the middlegame and by the tablebase in endings, as the earlier courses do.
3. **Play-out** where it fits: endings against perfect defence (the existing play-out), middlegame positions against
   Maia at the player's level.
4. **Summary screen**, with headings for this course: **Capablanca's rule / Why / Watch out**.

**Games chapters:** the reader introduces the game; at 6–10 key moments the player guesses Capablanca's move (full
points for his move, some for a move Stockfish rates nearly as good, as in Opening Principles: Advanced). Each
moment's answer brings his own note on it, where the book has one, read by the reader, then Viktor's explanation. The
score shows at the end; a low score lapses the chapter's card.

## Capablanca's rules

The course page lists **Capablanca's rules**, growing as chapters are learnt (`CourseExtras`), like the other
courses' rule lists: one short rule per lesson, in his words where a short sentence of the 1921 text says it, in
ours otherwise (marked as ours). Each rule is a concept card in the daily review, showing a fresh position of that
kind.

## Voice

Viktor's lines and the reader's quotes are recorded by `npm run data:voice`, each in its own voice. The course is
queued last in the daily task, a part at a time after the owner approves it. Two voices share the 100 requests a day,
so the course takes longer to record than the earlier ones; the queue order stays the owner's choice.

## New app features this needs

1. **The reader:** a second persona, their portrait, and a quote bubble in the lesson player.
2. **Quotes in lesson PGN:** a comment marker for a quote and its section (for example `[%quote 13]`), parsed in
   `lesson.ts` and tested.
3. **The quote check:** `scripts/lib/checkLesson.ts` finds every quote in `.cache/books/capablanca-1921.txt`, word
   for word apart from the converted notation, and fails the lesson otherwise. A course-specific checker,
   `node scripts/check-fundamentals-lesson.ts <chapter>`, runs it with the usual Stockfish and tablebase checks.
4. **Descriptive to algebraic:** a pure, tested converter (`src/lib/chess/descriptive.ts`) that reads P-K4, KtxP,
   Q-KB3 and the like against the position, for setting up the book's games and converting moves inside quotes.
5. **Two voices in `data:voice`:** each line carries its speaker; the script records each speaker's lines with that
   speaker's voice settings and keeps both in the daily queue.
6. **Reused as they are:** guess the move (`[%guess]`/`[%near]`), chapter tests, play-outs, concept cards, chapter
   summaries.

## Order of work

Each step ends usable, tested and committed.

1. **The owner agrees this plan.** Elias's name, portrait and voice are chosen (2026-11-22 and 23).
2. **The text:** download the Project Gutenberg text (the owner's go-ahead first), establish the 1921 text against a
   true 1921 printing, convert the book's positions and games to modern notation with the converter, check them with
   Stockfish, the tablebase and a second source, and write the provenance logs.
3. **App support:** the reader, the quote bubble and marker, the quote check, two voices in `data:voice`.
4. **Sample: lesson 1 (The simple mates) and game 24 (Marshall v Capablanca, 1909),** so both kinds of chapter can be
   tried. The owner reviews them in the app; the quote length, the reader's role and the guess scoring are adjusted.
5. **Parts 1 to 6**, one part at a time with its test; the owner approves each before its voice is queued.
6. **Part 7**, the games, in two batches of seven.
7. **Finish:** the introduction, the final test, Capablanca's rules on the course page, the sources and README
   credits, and a final review in the app.

## Open questions

- **The 1921 text:** which library scan is a true first printing, and whether the 1934 printing changed any passage
  we want to quote (step 2).
- **Quote length:** "a sentence or a short paragraph" is a starting point, tuned on the sample.
- **Stretch chapters:** whether the hardest endings stay in the main path or become optional for players under 1200.
