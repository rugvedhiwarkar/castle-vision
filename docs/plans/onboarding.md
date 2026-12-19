# Onboarding: a first-run welcome

Proposed and agreed with the owner on 2026-11-19, with the answers recorded under "Owner's answers" at the end. Step 1
of the build order is approved.

A new player who opens Castle Vision today lands on Home as "Player", with every level setting tuned for roughly
800–1300: the puzzle rating starts at 1500 with no idea who is playing, Woodpecker defaults to "Developing" (800–1300),
Maia plays at 1200, and the training plan gives tactics half the time because "below 1500, tactics decide most games".
That suits nobody in particular. The Philosophy in CLAUDE.md asks the app to adapt to the player in front of it; this
plan is how it learns who that is, in about two minutes, without an account.

## Decisions this plan makes

1. **No accounts and no sign-in for Castle Vision itself.** The app stays local-first with no backend (decision 2 of
   [analysis-and-coach.md](analysis-and-coach.md)). Progress lives on the device, per profile, and moves between devices
   with backup files. Real accounts with cloud sync would need a server, a database, a privacy policy and their own
   plan; that waits until beta testers say they want it (see "Later: accounts" below).
2. **The beta gate is Cloudflare Access** ([beta-hosting.md](beta-hosting.md)): testers sign in with an emailed code
   before the app loads. That covers "who may use it" for now, and onboarding doesn't need to know about it.
3. **"Connect" means Lichess and Chess.com, for games and rating only.** Lichess already signs in with PKCE (no scopes,
   public data). Chess.com needs only a username. Neither becomes a Castle Vision account.
4. **Everything in the welcome is optional.** Every step has Skip, and "Skip setup" on the first screen gives today's
   defaults.

## What the player sees

A full-page welcome at `/welcome`, without the top bar, one question per screen, with a progress line and Back. The
coach greets them by portrait, text and voice (`COACH.name`, never the name written out). The welcome's lines are
recorded by the daily voice task like the lessons' lines; until a line has its recording, the text shows alone.

1. **Hello.** One line from the coach, what Castle Vision is (courses, puzzles, play, review, all on this device, free,
   no account), and two buttons: _Let's set up_ and _Skip setup_.
2. **Your name.** Name and avatar colour (the profile's existing fields). Defaults to "Player".
3. **Your level.** Plain-language bands, each with a chess-piece icon that climbs in value and a rough rating for those
   who know theirs:
   - Pawn: _New to chess_ (learning how the pieces move)
   - Knight: _Beginner_ (know the rules, about 400–800)
   - Bishop: _Improving_ (about 800–1300)
   - Rook: _Club player_ (about 1300–1800)
   - Queen: _Strong_ (about 1800+)

   Below the bands, three ways to be more exact, any of which overrides the band:
   - **Type my rating** (and where: Lichess, Chess.com, FIDE or other; kept as typed, see "Ratings from different
     sites").
   - **Read it from Lichess or Chess.com:** connect Lichess (existing flow) or type a Chess.com username; the app reads
     the public rapid rating (blitz if no rapid).
   - **Find my level:** a short placement of 6 puzzles, starting from the chosen band and moving up or down with
     each answer (below).

4. **What to work on.** Tick any of Openings, Tactics, Middlegame plans, Endgames, "Not sure, you choose". And a daily
   time from the plan's existing choices (20 to 90 minutes, default 30 here).
5. **Your games (optional).** Import recent games from Lichess or Chess.com with the existing import (count and speed
   preset, analysis in the background). Skipping is fine; the plan and game review just wait for games.
6. **Your first step.** A summary card ("Puzzles start near 950, Maia plays at 900, here is today's plan") and one
   suggested start, chosen from the level and interests: a course that fits, or a first puzzle session. Button to go
   there, or to Home.

## What the answers change

All of it is written once, at the end, through each feature's existing store; nothing reads the welcome's answers
afterwards.

| Answer             | Where it goes                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| Name, colour       | The active profile (`profilesStore`)                                                                  |
| Level (one number) | The profile, as a new `rating` field next to `ratingGoal` (store version 2, migration fills `null`)   |
| Level → puzzles    | Puzzle trainer Glicko seeded at the level with deviation 250 instead of 1500 ± 500                    |
| Level → Woodpecker | The New set page preselects the preset whose range holds the level (Foundation to Advanced)           |
| Level → Play       | Maia's rating and the player's rating default to the level, rounded to Maia's steps                   |
| Level → plan       | `buildPlan` weights depend on the level: tactics-heavy below 1500, more balanced above (pure, tested) |
| Level → courses    | Courses get a `level: { min, max }` field; the Courses page sorts and badges "Suits your level"       |
| Interests, minutes | Plan settings (`planSettingsStore`), the plan favours ticked areas                                    |
| Lichess, Chess.com | The existing Lichess connection and `chessComUsername`                                                |

Courses today state their level only in prose. The new field records what their plans agreed: Opening Principles
400–1200, Middlegame: Foundation 800–1400, Endgame Fundamentals 800–1300, the Vienna Game 1200–2000.

The level stays editable afterwards on the Profile page ("Your level"), with "Find my level again", and the profile's
rating can follow the puzzle rating or game ratings later; that is a separate decision, not in this plan.

## Placement puzzles

- Drawn from the bundled Lichess pool, from popular, unambiguous themes (no mate-in-5s), one per step.
- Pure and tested: `placement.ts` takes the pool, answers so far and an injected `Rng`, and returns the next puzzle and
  the estimate. It uses the trainer's own Glicko update (`ratePuzzleAttempt`) from the band's start with a wide
  deviation, so the estimate and the puzzle trainer's rating agree.
- Six puzzles, the owner's choice. With so few, each step moves further than the trainer's usual update: the next
  puzzle aims at the current estimate, and the steps between bands are wide enough to reach 400 or 2200 in six answers. Hint and Show solution count as misses, as
  everywhere else.
- Placement puzzles are marked played, so the trainer doesn't repeat them at once.

## Ratings from different sites

A Chess.com 1000 and a Lichess 1000 are not the same strength, and conversion tables from the web are rough and of
unclear licence. The first version keeps it simple and honest: the typed or fetched number is used as it is, with the
source recorded. The placement puzzles exist for anyone who wants a measured start. A conversion can come later from
our own data if beta testers need it.

## Who sees the welcome

- **A new device:** opening Home (`/`) redirects to `/welcome` until it is finished or skipped. Deep links (a shared
  puzzle, `/play`) open normally; the welcome never blocks a page the player asked for.
- **A new profile:** "Add profile" runs the same welcome for the new profile, starting at step 2.
- **Players who already use the app** (the owner at localhost:4173, early testers): a one-time check marks the welcome
  done if the profile has any history (puzzle rounds, games, course progress, a Woodpecker set). They get a small Home
  card instead: "Tell us your level so puzzles and Maia fit you", which opens step 3.
- State: a per-profile store `onboarding` (`createPersistentStore`, zod, version 1) holding `done | skipped` and when.

## Code shape

- `src/features/onboarding/`: `model.ts` (the welcome's reducer: steps, answers, Back, Skip), `placement.ts`,
  `apply.ts` (pure: answers in, store updates out, then one function that writes them), `levels.ts` (the bands and
  their mapping to Woodpecker presets, Maia steps and plan weights), `persistence.ts`, and thin step components with CSS
  modules.
- Route `/welcome` in `src/app/router.tsx`, outside the top-bar shell; the Home redirect is a loader check.
- Existing pages change only where they read a default: Woodpecker's New set page, Play's settings fallback, the puzzle
  trainer's first Glicko, `buildPlan`'s weights, the Courses page's sort.
- Tests: the reducer, placement (fixed `Rng`, scripted answers converge), apply (each answer lands in the right store),
  the history check for existing players, the course levels, and the level-dependent plan weights.

## Build order

1. Level model: `levels.ts`, the profile's `rating` field with its migration, `level` on courses, and every consumer
   reading it (trainer seed, Woodpecker preset, Maia default, plan weights, Courses sort). Useful before any screen: a
   level set on the Profile page already changes the app.
2. The welcome flow without placement: steps 1–6, the Home redirect, Skip, the existing-player check and Home card,
   and the welcome's lines added to `npm run data:voice` (they are not lesson lines, so the script learns a second
   source).
3. Placement puzzles.
4. "Read my rating" from Lichess and Chess.com.
5. Check in the app at http://localhost:4173 in a fresh profile and on a phone-width window, `npm run check`, README and
   CLAUDE.md updated.

Each step is committed and pushed on its own.

## Later: accounts

Not part of this plan. If beta testers want their progress on several devices without backup files, a separate plan
would weigh: a small server (for example Cloudflare Workers with D1, alongside the Pages hosting) or a hosted service;
sign-in methods (email code, Google, Lichess as an identity); what is synced and how conflicts are merged; privacy
policy and deletion; cost. Onboarding would then gain one optional step, "Save your progress online", and nothing else
in this plan changes.

## Owner's answers (2026-11-19)

1. **The level bands:** the five names and ranges as proposed, each with an icon (chosen: the pieces from pawn to
   queen).
2. **New to chess:** a course for absolute beginners goes on the roadmap, so the app serves everyone from their first
   game. It gets its own plan ([beginner-course.md](beginner-course.md)); until it exists, this band suggests Coordinates
   and Opening Principles.
3. **The coach's voice:** text and voice both.
4. **Placement length:** 6 puzzles.
5. **Step 1 of the build order is approved.**

## As built

Step 1, the level model (2026-11-19):

- The level lives in `src/features/profiles/level.ts` (not `onboarding/levels.ts`): it is part of a profile, and the
  profile model must not depend on the welcome. A profile stores `level: { band, rating } | null` rather than a bare
  rating, so "New to chess" (rating 400) stays apart from a typed rating of 400, which counts as Beginner. Profiles
  store version 2; backups carry the level too.
- Band icons: pawn, knight, bishop, rook, queen (lucide's chess pieces).
- `setLevel` (`src/features/onboarding/applyLevel.ts`) writes the level, seeds the puzzle rating at it (deviation 250)
  only while no puzzle has been played, and sets Maia's and the player's rating in Play to it (nearest step, 600–2600).
  The welcome will call the same function.
- Woodpecker suggests a preset from each preset's own `suggestedFrom` level (Foundation below 900, Developing from 900,
  Intermediate from 1500, Advanced from 1900), keeping sets mostly below the player, as "Recommended below 1500"
  already said.
- The plan uses the base shares below 1500 and, from 1500, less tactics and more openings and game review
  (`weightsFor` in `plan.ts`).
- Courses carry `level: { min, max }`, shown on each card ("For players about 400–1200"); the courses written for
  the player come first in their category with a "Suits your level" badge.
- The Profile page has "Your level": the five bands and "Or type your rating".

Step 2, the welcome screens (2026-11-20):

- `src/features/onboarding`: the steps as a pure reducer (`model.ts`, which also picks the first step), Home's check
  (`gate.ts`), saving (`finish.ts`), the coach's lines (`script.ts`), the page (`WelcomePage.tsx`, `WelcomeSteps.tsx`)
  and Home's level card (`components/LevelCard.tsx`). The store `onboarding` holds `pending`, `finished`, `skipped` or
  `existing`, and whether the level card was put away.
- Only answers given with Next are saved; Skip leaves the setting as it was. Everything is saved on reaching the last
  screen, so closing the app there loses nothing.
- What to work on is four chips (Openings, Tactics, Middlegame plans, Endgames), all on by default; "Not sure" is
  leaving them all on, as the ToggleChips control never lets the last one go. The daily time starts from the plan's
  current setting rather than 30. The choice is saved in the plan settings (`focus`, store version 2): asking for
  openings or tactics but not both moves 10% of the plan's time towards it, and the first-step suggestion follows the
  order of the areas ticked. Middlegame and endgame sessions in the plan are still to come.
- The first step: Coordinates for _New to chess_; otherwise a course written for the level in the first area ticked,
  puzzles for tactics, or puzzles when no course fits.
- The games step reuses the Your games import panel as it is.
- Home's check counts puzzles, Puzzle Storm runs, Woodpecker sets, opening cards, games played and imported, and
  coordinate rounds. "Add a profile" opens the welcome at the name step (`switchProfile` takes a page to open).
- Voice: the six lines are recorded by `npm run data:voice` as `app/welcome`, first in the queue (two requests at five
  lines a request). The voice switch and "Say it again" are the lessons' own; the first screen speaks only once the
  browser allows sound, after the first click.

Step 3, the level finder (2026-11-20):

- "Not sure? Find my level with 6 puzzles" sits under the bands in the welcome's level step and on the Profile page
  (`components/Placement.tsx`, logic in `placement.ts`). While it runs, the welcome hides Next and Skip and the coach
  says a seventh line (`PLACEMENT_LINE`, recorded with the others). Stop goes back to the bands; at the end the player
  keeps the level found or chooses one.
- Not Glicko, as the plan first said: six answers move a Glicko rating too little. The estimate starts at the chosen
  band (or 1050) and moves 400, 300, 200, 150, 100 and 75 points up after a solve or down after a miss, between 400
  and 2500. From the middle that reaches either end of the pool; from a chosen band, about a thousand points either
  way. The level found then seeds the puzzle rating with deviation 250, which settles the rest.
- Puzzles: from the bundled pool, one or two moves to find (two or four moves in the line), without zugzwang, quiet or
  defensive moves; picked near the estimate with the trainer's own `pickPuzzle`, never twice in a run. No Hint or
  Show solution, and a miss shows the move without replaying the line.
- The placement puzzles are not written into the trainer's history, unlike the plan: written there, they would stop
  the found level from seeding the puzzle rating (seeding happens only with no history) or count them twice. With
  about 32,500 puzzles in the pool, the trainer rarely shows one again.
- The board is capped (at most 460px, and short enough for the window) so the whole puzzle and Next fit on a laptop
  screen.

Step 4, ratings from Lichess and Chess.com (2026-11-20):

- "Or read it from your account" (`components/RatingLookup.tsx`, `onlineRating.ts`) sits between the typed rating and
  "Find my level", in the welcome and on the Profile page. It reads Lichess's public user page and Chess.com's public
  stats: rapid first, then blitz (and classical on Lichess) when rapid was never played, with Lichess's provisional
  mark shown. A username is enough on both sites: connecting Lichess is not needed for public ratings, so the
  connected account only fills in the name.
- Every failure (not a username, no such player, no games at those speeds, closed account, rate limit, no
  connection, an unreadable answer) is a sentence the player can act on.
- A username that worked is remembered for importing games, unless one is already set there.
- A level now records where its number came from (`source`: typed, Lichess, Chess.com or the level puzzles; none for
  a band chosen without a number), shown beside the band ("1612 on Lichess"). Ratings from different sites are used as
  they are, as decided above. The highest level is now 3500, so the strongest online ratings show unchanged.

Step 5, the final check (2026-11-20): the full welcome, Home's redirect and card, the level finder and both lookups
were checked in the app at http://localhost:4173 (a temporary profile, a phone-width window, real lookups of a famous
public account), `npm run check` passes, and the README and CLAUDE.md describe the welcome. Onboarding is complete.
