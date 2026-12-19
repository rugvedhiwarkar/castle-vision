# Plan: community, Ask Viktor, free moves on the review, and the Capablanca course

Drafted on 2026-11-22 from an interview with the owner; their answers are recorded at the end. Parts 1 to 3 are built
(2026-11-25), Part 5 is live on the beta (2026-12-04), Part 4 has its own plan awaiting the owner, and Part 6 is not
started.

The owner asked for five things:

1. chess community options;
2. moving pieces freely on the game review with Viktor (and on the analysis board);
3. a course on Capablanca's open-source book;
4. signing in with Discord;
5. asking Viktor questions on the game review.

## Decisions this plan makes

- **The app stays local-first and works without an account.** Training, courses, puzzles, play against Maia and the
  game review all keep working offline, signed out, as today. Signing in with Discord is optional and unlocks only the
  community. This keeps the "no accounts" welcome from [onboarding.md](onboarding.md) true for everyone who never signs
  in.
- **Castle Vision gets its first server, for the community only**, on Cloudflare (the account the beta already uses):
  Workers for the API, D1 (Cloudflare's SQL database) for players, posts, clubs and correspondence games, and Durable
  Objects for live games (one object per game, holding the WebSocket connections). Nothing a player trains with is
  stored there; their progress stays on their device. (Changed 2026-12-19: a signed-in player's progress is saved there
  by their choice, for cloud save; see [accounts-and-cloud-save.md](accounts-and-cloud-save.md).)
- **Players bring their own AI key**, Gemini or Claude, for everything Viktor writes. Gemini is suggested first because
  Google gives a free allowance. The owner pays for no AI answers. A guide shows how to get a key, in the welcome and in
  Preferences.
- **Viktor still never invents chess.** Ask Viktor answers only from Stockfish facts gathered for the question, and the
  existing move check (`src/features/coach/moveCheck.ts`) rejects any move not in those facts, for both providers.
- **Capablanca's 1921 text may be quoted**: _Chess Fundamentals_ (1921) is public domain everywhere (published before
  1929 in the US; Capablanca died in 1942, so the term has run out in India, the UK and the EU). Text first printed in
  **1934** (his new preface, and any revised passages) may still be protected in the US until the end of 2029, so it
  is not quoted (details in [capablanca-course.md](capablanca-course.md)). This course quotes his words, credited, which the other courses do not.
- **Build order: quick wins first** (the owner's choice): free moves on the review, AI providers and the key guide, Ask
  Viktor, the Capablanca course, then the server and Discord sign-in, then the community features one at a time.

## Part 1. Free moves on the game review

Today the review board (`src/features/games/GameReviewPage.tsx`) is movable only during Retry; the analysis board
(`src/features/analysis/components/AnalysisBoard.tsx`) is already movable.

- On any move of the review, the player can drag a piece to try their own line from that position. The review keeps
  its place in the game; the tried line shows as a side line in the move list, under the game move it branches from.
- Stockfish scores the side line as it grows (the live analysis the analysis board uses, `useLiveAnalysis.ts`), and the
  eval bar follows it.
- Viktor gives a one-line remark on each tried move from the move marks (`classification.ts`) and templates, with no
  AI needed. With a key, the remark can be reworded by the AI under the same move check.
- **Back to the game** (button and the Escape key) returns to the game move. Arrow keys walk the side line while one is
  open. Retry stays as it is: Retry is "find the better move here"; free moves are "what if".
- Side lines are kept per game in the review's stored state, so they are there when the game is reopened (through
  `createPersistentStore`, versioned).
- The analysis panel opened over the review gets the same position, so "Open on the analysis board" carries the side
  line across.
- **Check first:** whether pieces really move on the analysis board and its panel in the running app. If something is
  broken there, it is fixed in this part.

Done when: a player can branch from any review move, see the score and Viktor's remark, return to the game, and find
their side lines on reopening; tested in the reducer and checked on screen.

**As built (2026-11-25).** Free moves work in the step-through of the review: from any position, the player drags a
piece of the side to move and a side line begins (`src/features/games/sideLines.ts`, tested). Deviations and
judgement calls:

- **One line per game position**, as in an analysis board without branches: playing the line's own next move steps
  along it, any other move replaces what followed. Lines are capped at 40 moves; the newest 100 games keep theirs, in
  `games.sideLines` (`sideLinesStore`), and deleting a game forgets them.
- **Judging:** each tried move gets the review's own mark (`classifyMove`, never book or miss) once Stockfish has
  searched the position after it to depth 14, from its view of the position before (the game's analysis for the
  first move, a finished live search for later ones, searched first when missing). Viktor's line is the review's
  rule-written comment (`commentFor` in `reviewSteps.ts`); with a key, Ask Viktor's quick questions (Part 3) answer about a tried move in the AI's words, so no
  automatic rewording is made (it would cost a request for every move tried).
- **Live analysis now shares one cache** of finished searches across pages (`useFinishedAnalyses`), and reads a
  cached result during render instead of setting state in an effect.
- **Added:** "Delete this line" in the coach's bubble, and the game move a shown line branches from is outlined
  rather than highlighted in the move list.
- **Checked on screen:** a line played with real clicks, judged (Nc3 "good, d4 was best"), kept across a reload,
  stepped with ← and Escape, opened on the analysis board, and deleted. The analysis board itself takes moves too.

## Part 2. AI providers and the key guide

- A provider layer in `src/features/coach`: one interface (`write(task, facts) → text or JSON`) with two
  implementations, Claude (the current `claude.ts`) and Gemini (Google's Gemini API, called from the browser with the
  player's key). Every existing Viktor text (the game walkthrough, live commentary, the slip explanation, the week
  report) and Ask Viktor go through it, so Gemini works everywhere Claude does.
- Structured answers (the walkthrough) use each provider's JSON-schema output, then the same zod check as today.
- The stored coach settings move from `{ apiKey, model }` to `{ provider, keys: { gemini, claude }, model }`, with a
  migration that keeps a player's existing Claude key and model.
- Gemini needs either Google's SDK package (`@google/genai`) or plain `fetch` calls. **Plain `fetch` is proposed**, to
  avoid a new dependency; if the SDK is wanted, the owner is asked first as usual.
- **The key guide**, one component used in two places:
  - in the welcome (`src/features/onboarding`): an optional, skippable step after the level, "Let Viktor write to
    you", which explains what a key unlocks;
  - in Preferences, in the Coach section (`CoachSettings.tsx`), always available.
    It shows, step by step with screenshots: Gemini first (Google AI Studio, create a key, its free allowance), then
    Claude (the Anthropic Console, pay as you go, rough cost per game review). It says plainly that the key stays on this
    device and is sent only to that provider, that Google may use free-tier requests to improve its products, and how to
    delete the key. A **Test key** button makes one tiny request and says whether it works.
- Without a key everything still works; Viktor's template texts are used, as today.

Done when: a player can add either key from the welcome or Preferences, test it, and get every Viktor text from either
provider; the migration is tested.

**As built (2026-11-25).** The coach's writing goes through one small contract, `CoachWriter`
(`src/features/coach/writer.ts`): the prompts, the JSON check and the invented-move check live in `commentary.ts`
(moved from `claude.ts`), and each provider only sends a request and explains its own errors: `claudeWriter.ts`
(the Anthropic SDK, as before: streamed, medium effort, the refusal fallback on Opus) and `geminiWriter.ts` (plain
`fetch` to `generateContent` with `gemini-3.8-flash`, JSON through `responseMimeType` and `responseJsonSchema`; no
new package). Judgement calls:

- **Settings v2** (`coach.settings`): the chosen provider, a key for each and the Claude model; version 1's Claude key
  migrates with Claude still chosen. When the chosen provider has no key, the other one's is used (`writerChoice`).
- **The key guide** (`KeyGuide.tsx`) is the Coach section of Preferences and a new, skippable welcome step, `coach`,
  just before the last screen (`Later` moves on). Gemini comes first, as "free to start"; the guide says plainly that
  Google's free tier may use what is sent, and that keys stay in the browser. **Test key** sends one tiny request.
- **Gemini streams nothing**: its whole answer arrives at once, so a written report appears in one go.
- The coach's instructions now say he writes **for players of every level** (it said "rated under 1500"; see the
  Philosophy in CLAUDE.md). The play setting keeps its stored name, `claudeCommentary`, and now means any AI.
- **Not checked with a real key:** I don't type keys into the app, so Test key and real answers are for the owner to
  try. Layout, switching, the welcome step and the Play option were checked on screen; requests, answers and errors
  are covered by tests.

## Part 3. Ask Viktor on the game review

- Under the review board, a chat panel about the position on screen: a text box for any question, and quick buttons
  such as **Why was this bad?**, **What was the plan here?**, **What should I have played?** and **What is the threat?**
- Each question gathers its facts first: the position, the move played and its mark, Stockfish's top three lines with
  scores, the facts the review already has for that move (`slipFacts.ts`, `positionalFacts.ts`, `whyItMatters.ts`), and,
  if the question names a move ("what about Nf5?"), a Stockfish search of that move too. The answer is written only
  from those facts and passes the move check; a rejected answer is retried once, then replaced by an honest "I can't
  answer that one reliably".
- Questions that are not about chess on this board get a short, friendly refusal, so Viktor stays a chess coach.
- The conversation is kept per game on the device, so it is there when the game is reopened. Questions also work on a
  side line from Part 1.
- Without a key, the quick buttons still answer from templates where the facts allow; the text box asks the player to
  add a key and links to the guide.

Done when: typed and quick questions get grounded answers with either provider, invented moves are caught (tests with
canned provider replies), and it is checked on screen.

**As built (2026-11-25).** "Ask Viktor" sits under the coach's bubble in the review's step-through
(`src/features/games/components/AskViktor.tsx`), for whatever is on the board: a game position or one of the
player's own lines. The facts are gathered first (`src/features/games/askViktor.ts`, tested): Stockfish's top three
lines at depth 16, the review's verdict on the move that led here and what was better, a threat search (the side
that just moved, as if it could move again) when the question is about threats, and up to three legal moves the
question names, each with Stockfish's reply. The AI answers as JSON (`writeAnswer` in `commentary.ts`): whether the
question was about chess at all, and the answer, which must keep to the facts' moves; one rewrite, then an honest "I
can't answer that one reliably". Judgement calls:

- **Without a key** the four quick questions are answered by rule from the same facts (`templateAnswer`); the text
  box is replaced by a pointer to the key guide.
- **Follow-ups:** the last three questions about the same position go with a new one.
- **Kept:** `coach.answers`, by game, each answer with its position (FEN), the newest 40 per game and 50 games;
  deleting a game forgets its questions.
- **Checked on screen** without a key, at 1536×695: all four quick questions answered from Stockfish in about nine
  seconds (b5 "a small slip, Na6 was best"; the threat bxc4), kept across a reload, and the page does not scroll.
  Typed questions and AI answers are covered by tests only, for want of a key.

## Part 4. The Capablanca course

**This part has its own detailed plan, [capablanca-course.md](capablanca-course.md) (drafted 2026-11-22), to be agreed
with the owner before any lesson is written**, as every course has had. What the interview settled:

- **Source:** Capablanca, _Chess Fundamentals_ (1921). Project Gutenberg has a copy; before using it, the edition is
  checked against a scan of the 1921 printing. Downloading it (a text file of a few hundred KB) needs the owner's
  go-ahead first. It is kept in `.cache/books/` for writing, like Lasker's book was.
- **Scope:** the whole book, in its order: first principles (simple mates, pawn promotion, the value of pieces),
  endings, planning and the middlegame, the openings, and his illustrative games.
- **Level:** players about 1000–1600.
- **Where it lives (2026-11-22, the owner's request):** a new course category, **Classic books** (`books` in
  `src/features/courses/catalogue.ts`), with its own section and filter button on the Courses page, beside Openings,
  Middlegame and Endgames. Later courses on other public-domain books go there too. The course is listed now as
  `chess-fundamentals` (`src/features/openings/courses/fundamentals`), its chapters "Coming soon": one per chapter of
  the book plus one for his games, titled in our own words. Shared builds hide it until a chapter is written.
- **The book's outline**, read from the Internet Archive scan `chessfundamental00capa` (Gutenberg was down): Part I has
  six chapters (First principles; Further principles in end-game play; Planning a win in middle-game play; General
  theory; End-game strategy; Further openings and middle-games) in 33 numbered sections, and Part II has 14
  illustrative games, 1909–1918. **That scan is a later printing with the 1934 preface**, so it is not quoted as it
  stands. Before any lesson is written, the text is checked against a true 1921 printing, and every quote comes only
  from it.
- **Voice:** key passages quoted from Capablanca, credited, with Viktor explaining them in today's language. The book's
  descriptive notation (P-K4) is converted to algebraic (e4) on the board and in the text.
- **Format:** like the other courses: lesson chapters, exercises, a test after each part and a final test, demo
  chapters for the illustrative games, every move checked (Stockfish, and the tablebase for the endings), voice
  recorded by `npm run data:voice` and queued in the daily task.
- **Overlap:** where a chapter repeats something Endgame Fundamentals or the Opening Principles courses already teach,
  the detailed plan says how this course differs (his examples, his words) and links to the other course.

## Part 5. The server and Discord sign-in

- **What the owner sets up** (with step-by-step help when we get there): a Discord application in the Discord Developer
  Portal (its client ID and secret), and a Discord server for the community.
- **Sign-in:** "Sign in with Discord" in the profile menu. Discord's OAuth flow runs through our Worker, which keeps the
  client secret, so the secret never reaches the browser. We ask Discord only for `identify` (name and avatar), no
  email and no server list. The Worker issues its own session (a signed, HTTP-only cookie).
- **One Discord account per Castle Vision profile**; signing out leaves the device's training data untouched.
- **What is stored:** Discord user ID, display name and avatar, and what the player posts or plays in the community.
  Nothing else. A privacy page says this, and **Delete my community account** removes all of it.
- **Age:** Discord's own minimum age (13) applies; the privacy page says so.
- **Code:** the Worker lives in this repository (`server/`), strict TypeScript, its rules as pure, tested functions
  like the app's, deployed with Wrangler by `npm run deploy:server`. Secrets stay in Cloudflare, never in Git, so it
  can be open-sourced with the rest.
- **The beta:** while the beta is invite-only behind Cloudflare Access, the community is only the testers. Opening it
  to the public is a separate decision, needing the owner's go-ahead.

Done when: a player can sign in and out with Discord on the beta, their name and avatar show, and deleting the account
removes it from the database.

**As built (2026-11-25); set up and live on the beta since 2026-12-04**, when the owner signed in and out with Discord
on https://castle-vision.pages.dev.

- **Cloudflare Pages Functions instead of a separate Worker**: `functions/api/*` runs on the app's own address, so the
  beta's invite-only gate covers it, cookies need no cross-site setup, and `npm run deploy:beta` deploys it with the
  app. Live games (Part 6) can add a Worker with Durable Objects beside it. The logic is in `server/` (tested with an
  in-memory database and a fake Discord), free of Cloudflare's types; `tsconfig.server.json` checks it.
- **Routes:** `GET /api/auth/discord/start?profile=…` (to Discord, scope `identify`, a state in a 10-minute cookie),
  `GET /api/auth/discord/callback` (back to `/profile?community=signed-in|cancelled|expired|failed`), `GET` and
  `DELETE /api/me`, `POST /api/auth/sign-out`; any other `/api` path is a JSON 404. Until the database and every
  secret are set, every route answers 503 and the app shows the community as unavailable.
- **Sessions:** a signed, HTTP-only cookie per Castle Vision profile (`cv_session_<profile id>`, 30 days, HMAC with
  `SESSION_SECRET`); the app names the asking profile in an `X-Castle-Profile` header. Discord's token is used once.
- **Database:** D1, one table, `players` (`migrations/0001_players.sql`): Discord id, display name, avatar URL, first
  and last sign-in. Deleting a community account deletes the row.
- **In the app:** a Community card on the Profile page (`src/features/community`), a privacy page at `/privacy`, and the
  service worker leaves `/api` to the network. Locally, `npm run serve` passes `/api` to `npm run api` (Wrangler's
  local Pages server on port 8788, secrets in a git-ignored `.dev.vars`).
- **Checked:** a real sign-in and sign-out on the beta (the owner, 2026-12-04), and the local server (2026-12-04): a
  signed session read a test player from its database.
- **The local database:** `npm run api` first runs `npm run api:db`, which applies `migrations/` to the local copy in
  `.wrangler/state` through `wrangler.local.jsonc` (named so that Pages deploys never read it as the project's
  configuration), then serves on the same copy. A new migration asks once in the terminal before it is applied.
- **The live database's migration record:** its `players` table was made with `d1 execute`, so on 2026-12-04
  `0001_players.sql` was recorded as applied in its `d1_migrations` table by hand. New migrations go live with
  `npx --yes wrangler@4.162.0 d1 migrations apply DB --remote --config wrangler.local.jsonc` (the owner's go-ahead).

**Setting it up (done; kept for a new machine or a new Cloudflare project):**

1. **Done (2026-12-03):** the Discord application **Castle Vision** in the Discord Developer Portal, with the redirects
   `https://castle-vision.pages.dev/api/auth/discord/callback` and `http://localhost:4173/api/auth/discord/callback`
   under OAuth2, and `https://castlevision.app/api/auth/discord/callback` since 2026-12-18. Its client ID and secret are in the git-ignored `.dev.vars` for local use. Discord shows a secret only
   once; **Reset Secret** makes a new one, and only the newest works.
2. **Done (2026-11-26):** the D1 database `castle-vision` (id `59bf0a28-9d62-45ef-9c5f-b66529dd67cd`, region APAC)
   was created and given its `players` table from `migrations/0001_players.sql`.
3. **Done (2026-12-03):** in the Cloudflare dashboard, Workers & Pages → castle-vision → Settings (Production) →
   Bindings: the D1 database `castle-vision` as `DB`. The edit panel can't rename a binding, so a wrong name means
   deleting it and adding it again.
4. **Done (2026-12-03):** the three secrets, piped in so nobody types them: `DISCORD_CLIENT_ID` and
   `DISCORD_CLIENT_SECRET` from `.dev.vars`, and a separate random 32-byte `SESSION_SECRET` for the beta, each with
   `npx --yes wrangler@4.162.0 pages secret put <NAME> --project-name castle-vision`.
5. **Done (2026-12-03):** deployed with `npm run deploy:beta`. Bindings and secrets take effect only on the next deploy.

## Part 6. The community features

Each is a step of its own, built and checked before the next. The **Discord server link** needs no server of ours and
can ship as soon as the Discord server exists.

1. **Discord server link:** a Community page (top bar) with "Join our Discord" and the server's live widget.
2. **Play a friend by link:** create a live game (time control, colour), get a link, the friend opens it and you play.
   One Durable Object per game is the referee: it checks every move with chess.js, runs the clocks and stores the
   finished game. Finished games land in Your games for the game review, like imported ones.
3. **Correspondence:** the same games without clocks, days per move, with a list of "your move" games on the
   Community page. (Notifications in the installed app come later.)
4. **Open lobby:** post a seek anyone signed in can accept. Casual games only at first; ratings (Glicko-2) and
   fair-play rules (reports, a review queue for the owner) are a later step with their own decision.
5. **Share and discuss:** post a game, puzzle or position with a comment; others reply. Only signed-in players post.
   A word filter, a report button, and a moderator page where the owner hides posts and blocks players.
6. **Leaderboards:** weekly boards for puzzle streaks and Puzzle Storm. Scores come from the player's device, so they
   can be faked; boards are for fun and say so, and the owner can remove a score.
7. **Clubs:** create or join a club, a club page with members and its own feed.
8. **Club matches:** one club challenges another; members are paired on boards and play live or correspondence games.

Done when (each step): it works between two signed-in browsers on the beta, the server rules are unit-tested, and the
owner has tried it.

## Open questions for later

- When the community opens beyond the invited testers, and whether Cloudflare Access then comes off the whole app or
  only the community.
- Rated games and fair play for the open lobby.
- Whether the Community page should also show Lichess teams or tournaments.
- Push notifications for correspondence moves and challenges.
- Who else may moderate, once there are more players than the owner can watch.

## Owner's answers (2026-11-22)

- **Community:** all four: Discord server link, playing each other, sharing and discussing, leaderboards and clubs.
- **Discord sign-in:** optional, for the community only; the app works without it.
- **Server:** Cloudflare.
- **Whose AI key:** the player's own, "but the player should know how to get the key"; add Gemini as an option;
  a guide in the onboarding and in the Preferences menu.
- **Moving pieces:** explore freely on the review; the analysis board stays as it is.
- **Capablanca:** the whole book, for players about 1000–1600; his words quoted, with Viktor explaining.
- **Ask Viktor:** a text box and quick buttons.
- **Playing each other:** invite by link, open lobby, correspondence and club matches.
- **Moderation:** report button, word filter, the owner moderates; only signed-in players post.
- **Order:** quick wins first.
- **AI provider in the guide:** Gemini first.
