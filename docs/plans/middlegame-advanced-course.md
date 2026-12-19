# Middlegame: Advanced: course plan

Status: **agreed with the owner on 2026-11-17**, after an interview the same day. It follows [middlegame-course.md](middlegame-course.md) (Foundation) and
[opening-principles-advanced-course.md](opening-principles-advanced-course.md), whose rules, sources and machinery
apply unless this plan says otherwise.

## What the course is

**Middlegame: Advanced**: calculation, pawn structures, attack, positional play, defence and practical decisions, for
players rated **about 1400–2000**. Viktor (`COACH.name`) teaches; the ideas come from the masters, credited, in his
own words.

- **Last on the learning path:** Opening Principles: Foundation (400–1200) → Middlegame: Foundation (800–1400) →
  Opening Principles: Advanced (1200–1800) → **this course**.
- **In the Middlegame category,** next to Foundation (`kind: 'lessons'`, side per chapter).
- **One course, six parts, 28 lessons** (the owner's choice): an introduction, a test after each part (10 positions)
  and a final test (25). About 10 hours.
- **Built last,** after Opening Principles: Advanced, reusing its guess-the-master's-move scoring and per-course
  tolerance.

## Sharing with Opening Principles: Advanced

**Chosen there, played here:** that course shows how an opening creates a structure and its first plan; Part 2 of this
course plays each structure in depth (the isolated queen's pawn, hanging pawns, the minority attack, the Maróczy bind,
pawn chains), and Part 3 plays pawn storms and opposite-side attacks in full. Each chapter links to its counterpart.

## Sources and licences

The same rules as the other courses:

- **Credited ideas, own words.** Sources include Steinitz, Emanuel Lasker, Capablanca, Rubinstein, Nimzowitsch
  (prophylaxis, the pawn chain, overprotection, blockade), Réti, Vuković (the attack), and modern books as further
  reading.
- **Short quotes only from books free everywhere** (author died in 1955 or earlier, edition first published before
  1931, English or a qualifying translation); everything else is ideas only.
- **Master games from any era, moves only** (the owner's choice): classics from Steinitz to Alekhine and modern
  grandmaster games alike, since a game's moves are free whatever its date. Players, place and year credited; moves
  checked against two sources and with Stockfish. **Never** an annotator's or a book's comments.
- **Lichess data (CC0):** puzzles at 1400–2000 from the dump on disk; real games between two 1400–2000 players from the
  January 2015 file on disk; structure facts from the **Lichess opening explorer** (its masters database and the
  1400–2000 band), cached in `.cache/explorer` as for the Vienna. **No download.**
- **Never:** text from protected books, Chessly, Chess.com, ChessKid, Chessable, Lichess's Learn and Practice pages,
  other users' studies, Wikipedia or Wikibooks.
- **Sources section** on the course page and in the README.

## Provenance log

As for the other courses: per chapter and per position set (puzzle IDs and filter, master games and their two
sources, game links and the file's checksum, explorer queries and their date, the Stockfish version and depth).

## Chapters

0. **Introduction** (demo): what changes above 1400, where games are won and lost, and how the course works.

**Part 1: Calculation and combinations**

1. **Creating the tactic:** the preparing move behind every motif of Middlegame: Foundation.
2. **Combining motifs:** combinations built from two or three tactics.
3. **X-ray, interference, clearance.**
4. **Attraction, desperado, quiet moves and zugzwang.**
5. **Long lines:** mate in three to five, and seeing the board in your head.

Test: calculation.

**Part 2: Pawn structures**

6. **The isolated queen's pawn:** playing with it and against it. _(Sample chapter, written first.)_
7. **Hanging pawns.**
8. **Carlsbad and the minority attack.**
9. **The Maróczy bind and the Sicilian structures.**
10. **Pawn chains:** the French and the King's Indian, attacking the base of the chain.

Test: structures.

**Part 3: Attack**

11. **Opposite-side castling and pawn storms.**
12. **Pawn levers against the king.**
13. **The exchange sacrifice.**
14. **Colour complexes and opposite-coloured bishops** in the attack.
15. **When to attack:** more attackers than defenders, and the right moment.

Test: attack.

**Part 4: Positional play**

16. **Bishop against knight, and the bishop pair.**
17. **Space and cramped positions.**
18. **Coordination:** pieces that work together.
19. **Positional sacrifices.**
20. **Transforming one advantage into another.**

Test: positional play.

**Part 5: Prophylaxis and defence**

21. **Prophylaxis:** what does my opponent want, and how do I stop it before it starts?
22. **Only-move defence.**
23. **Defending against pawn storms.**
24. **Fortresses, practical defence and swindles.**

Test: defence.

**Part 6: Practical play**

25. **Into the endgame:** when to trade into an ending, and which one (links Endgame Fundamentals).
26. **Using your clock:** taught from principles and examples set up by us, without clock statistics (the owner's
    choice; the 2015 file has no clock times and no newer file is downloaded).
27. **Playing for a win, playing for a draw.**
28. **Decisions under pressure.**

Test: practical play. Final test: 25 positions from the whole course.

## Viktor's middlegame rules, continued

The Foundation list (rules 1–22) **continues from rule 23** (the owner's choice). Summaries keep **The rule / Why /
Watch out**. A first draft, worded while writing:

23. No tactic yet? Look for the move that creates one. _(1)_
24. Calculate until nothing is left hanging and no check remains. _(5)_
25. With the isolated pawn, attack; against it, blockade and trade. _(6)_
26. In the Carlsbad, the minority attack makes the weakness. _(8)_
27. Attack a pawn chain at its base. _(10)_
28. Castled on opposite sides? Speed beats material. _(11)_
29. Open lines against the king with your pawns. _(12)_
30. A rook for a strong minor piece is often a good trade. _(13)_
31. Attack only with more pieces than they can defend with. _(15)_
32. Open the position for the bishops; close it for the knights. _(16)_
33. The side with less space wants trades. _(17)_
34. Advantages change form: cash in when the time comes. _(20)_
35. Ask what your opponent wants before you ask what you want. _(21)_
36. When defending, look for counter-play first. _(24)_
37. Trade into the ending you know is won. _(25)_
38. Save your time for the moments that decide the game. _(26)_

## Inside a chapter

1. **Lesson** (10–15 minutes): the rule and who taught it, worked examples, and Viktor's deliberate slip for the player
   to punish.
2. **A master game** with **guess the master's move** (partial credit, as in Opening Principles: Advanced), and **one
   real game** between two 1400–2000 players where the idea was missed (the owner's choice), cited by its link.
3. **Practice** (all the owner's picks):
   - **"Create it" puzzles** (Part 1, and attack chapters): Lichess puzzles at 1400–2000 of the chapter's motif,
     including those whose first move is quiet, 15–25 per chapter, with motif cards.
   - **Exercises** judged by idea + engine within about **a quarter of a pawn** (the owner's choice).
   - **Calculation drills** (Part 1, and once per later part): see below.
   - **Play-outs from structures** (Parts 2–5): a structure's typical position played 15–20 moves against Maia at the
     player's level, carrying out its plan; Stockfish judges, Viktor stops at a mistake, the player retries.
4. **Summary screen.**

## Calculation drills

**Frozen board, then a question** (the owner's choice): the board stays still while a line of two to six moves is
shown in words (and read by Viktor once the voice is recorded); then the player answers by clicking a square or picking
a choice: "where is the knight now?", "is it mate?", "who is ahead in material?", "which piece is undefended?". Lines
grow longer as the player succeeds and shorter after misses. Positions and lines come from the course's puzzles and
master games, checked by Stockfish.

## Review

The motif and rule cards of Middlegame: Foundation, extended to this course: each review a fresh puzzle or position of
that kind, mixed and unlabelled.

## Voice

Recorded a part at a time after the owner approves it, queued behind the other courses' lines in the daily voice task.

## New app features this needs

Most come from the three earlier courses. New here:

1. **Calculation drills:** the frozen board, lines shown in words, questions answered by a square or a choice, and
   length that adapts to the player.
2. **"Create it" puzzle sets** at 1400–2000 (motif tags plus quiet first moves).
3. **Structure play-outs** of 15–20 moves (the play-out from a position, with a longer limit and structure-specific
   ideas for the judge).
4. **Structure facts** from the explorer's masters database, cached.

## Order of work

Each step ends usable, tested and committed. It begins **after Opening Principles: Advanced is built**.

1. **The owner agrees this plan** (done 2026-11-17).
2. **Data:** puzzle sets per motif at 1400–2000, structure positions from master games and explorer facts, real-game
   moments at 1400–2000 from the 2015 file, exercises scored offline, provenance logs.
3. **App support:** calculation drills, "create it" sets, structure play-outs.
4. **Sample chapter: The isolated queen's pawn.** The owner reviews it in the app; wording, tolerance and play-out
   rules adjusted.
5. **Part 2** (chapters 7–10) and its test; approval; voice queued.
6. **Part 1** (chapters 1–5) and its test; approval; voice.
7. **Parts 3, 4, 5 and 6** in order, each with its test, approval and voice.
8. **Finish:** the introduction, the final test, the rule list continued on the course page, glossary and sources, the
   README credits, and a final review in the app.

## Open questions

- **Quarter-pawn tolerance:** where a position is already clearly won or lost, a quarter of a pawn says little; the
  sample chapter decides whether to judge such positions by winning chances instead.
- **Calculation drill length:** where lines start and how fast they grow, tuned on Part 1.
- **Clock facts:** if real clock statistics are ever wanted for chapter 26, a newer monthly Lichess file would be
  needed; that download needs the owner's go-ahead first.
