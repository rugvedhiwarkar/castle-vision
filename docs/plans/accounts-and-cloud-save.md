# Accounts, cloud save and usage counts

Drafted 2026-12-19 at the owner's request and **agreed by the owner the same day**, with the recommended answer to each
of their four decisions (below). It follows the public launch ([public-beta-launch.md](public-beta-launch.md)) and does not delay it: the launch
ships with optional Discord sign-in and Cloudflare Web Analytics, as planned there.

The owner asked for:

1. **progress on every device**: a player signs in on their phone and finds what they did on their computer;
2. **user analytics**: knowing how many people use the app, what they use and whether they come back;
3. **games between players** later. That is already step 2 of Part 6 in
   [community-and-coach.md](community-and-coach.md) (play a friend by link, one Durable Object per game), and comes
   after this plan; the launch plan's "After launch" section says so.

The owner first asked to make sign-in compulsory; the reasons were these three, and none of them needs it (see
"Decisions").

## Decisions this plan makes

- **Sign-in stays optional, and is worth something.** Training keeps working signed out and offline, as today. Signing
  in turns on cloud save, so the app invites players to sign in once they have progress worth keeping, but never
  blocks them. A sign-in wall would turn away players who came to try one lesson, and children under 13, who may not
  sign in at all.
- **This changes one decision of the community plan.** [community-and-coach.md](community-and-coach.md) says nothing a
  player trains with is stored on our server. With cloud save, a signed-in player's progress is, by their choice. When
  this plan is agreed, that line is updated to point here.
- **More ways to sign in: Google and Lichess, beside Discord.** Most players have a Google account, and most chess
  players a Lichess one. One Castle Vision account can have several ways in. Apple is left out (Apple charges $99 a year
  for its developer programme), and so are email links (sending email means a mail service and spam handling).
- **The device stays the source of truth.** The app never waits for the server: it saves locally as now, and copies to
  the cloud in the background when it can. Losing the connection, or the server, loses nothing.
- **Secrets never leave the device.** Players' AI keys (`coach.settings`) and their Lichess connection
  (`lichess.auth`) are left out of cloud saves, and so are background images (large, and a matter of each screen).
- **Usage counts are anonymous totals, not tracking.** No player id, no account, no address is stored with them; the
  app sends counts such as "3 lessons finished today", and the server only adds them up.

## The owner's decisions (2026-12-19)

1. **Sign-in methods:** Google, Lichess and Discord. Each is free.
2. **Usage counts:** on by default, with a switch in Preferences to turn them off. Anonymous totals like these are
   generally allowed without asking first.
3. **Unused saves:** deleted after two years without a sign-in, said on the privacy page. We hold no email, so we
   cannot warn the player first.
4. **Size limit:** 50 MB compressed per player, far more than a year of daily training should need. Step 2 measures
   real profiles and reports back if that turns out wrong.

## Part 1. Accounts with several ways in

Today a player's id is their Discord id (`players.id` in `migrations/0001_players.sql`), and the session cookie carries
it.

- **Database** (migration `0002_accounts.sql`): `accounts` (our own random id, display name, avatar URL, created and
  updated times) and `identities` (provider, the provider's user id, account id, created time; one row per way in,
  unique on provider and user id). The migration copies each `players` row into an account with a Discord identity,
  then drops `players`.
- **Sessions** carry the account id instead of the Discord id. Sessions signed before the migration are refused, so
  the testers sign in once more; the check that keeps deleted accounts signed out (`issuedAt` against `created_at`)
  carries over to `accounts`.
- **Providers** are modules of one shape in `server/` (`discord.ts` as now, `google.ts`, `lichess.ts`): the address to
  send the player to, and who signed in once they come back. The routes become `/api/auth/<provider>/start` and
  `/callback`, sharing the state cookie and the return to `/profile?community=…`.
  - **Google:** OpenID Connect, scopes `openid profile` only (an id, a name and a picture; no email). Needs a Google
    Cloud project and an OAuth client, which the owner sets up with step-by-step help; its secret is a Cloudflare
    secret like Discord's.
  - **Lichess:** OAuth with PKCE run by the server, no scopes, then `GET /api/account` for the id and username. No
    secret and no registration. Lichess has no avatars, so the account card shows the player's initial.
- **Linking:** on the Profile page, "Add another way to sign in" adds an identity to the signed-in account, and one can
  be removed while another remains. Signing in with a way that belongs to no account makes a new one; accounts are
  never matched by name, since we ask for no email.
- **In the app:** one "Sign in" button opens a choice of the three. The Community card becomes an **Account** card.

Done when: a player can sign in with each of the three on the beta, link and unlink them, and the testers' Discord
accounts came through the migration.

**As built (step 1, 2026-12-20).** `migrations/0002_accounts.sql` makes `accounts` and `identities` and moves every
Discord player across (tested on Node's SQLite with the real migrations, `server/testing/sqlite.ts`). The providers are
`server/discord.ts`, `google.ts` and `lichess.ts` behind one contract (`server/oauth.ts`; which are on is
`server/providers.ts`, each once its secrets are set, Lichess always); the routes are `functions/api/auth/[provider]/`
`start` and `callback`, so Discord's callback address is unchanged, plus `POST /api/auth/unlink`. Sessions carry the
account id; older ones no longer parse. The account takes the name and picture of the way the player last signed in.
Google and Lichess use PKCE; the Lichess token is revoked as soon as it has said who signed in. `GET /api/me` also lists
the ways to sign in the server offers, and the app's **Account** card (`src/features/community/AccountCard.tsx`) shows
only those. Choices made while building: no foreign key between the tables (the migration writes identities first; the
server deletes both together), and the sign-in buttons use the app's own style rather than each provider's artwork.
Live on 2026-12-20: migration 0002 applied to the live database, then deployed. Google sign-in is a Google Cloud project
owned by a separate Google account made for Castle Vision (not the owner's personal one), asking only `openid profile`,
with hello@castlevision.app as the developer contact and redirect addresses for castlevision.app, castle-vision.pages.dev
and localhost:4173.

## Part 2. Cloud save

### What travels

Everything a profile saves (the backup format of `src/lib/storage/profileData.ts`: key/value entries and the `games`
and `own-puzzles` record collections) except what is listed under "Secrets never leave the device".

- **Every store says whether it travels.** `createPersistentStore` and record collections gain a required
  `cloud: true | false`, so a store added later must choose, and a test fails if a store whose data holds a key or
  token is marked `true`. Device-only stores today: `coach.settings`, `lichess.auth`, `lichess.pendingLogin`, the blob
  database, and the device's profile list.
- **Format:** the backup's JSON, gzip-compressed in the browser (`CompressionStream`, built in; no package). If step 2
  finds typical saves over about 2 MB compressed, a save is split by collection so each sync sends only what changed.

**As built (step 2, 2026-12-20).** Every store now declares `cloud` (`createPersistentStore`, `createRecordStore`);
the declarations are collected in `src/lib/storage/cloud.ts`, whose `DEVICE_ONLY_KEYS` is the list the sync will read:
`coach.settings`, `lichess.auth`, `lichess.pendingLogin` and `ui.pictureTheme` (the colours read from this device's
background picture, which stays here too). The device's profile list is device-scoped and the blob database is outside
the stores, so neither travels. `cloud.test.ts` finds every module that makes a store by scanning the source, checks the
list against the declarations, and fails if a travelling store's schema has a property named like a key or token; it
also checks that the same rule catches the secrets kept back.

Measured on a real profile (617 imported games, 59 of them analysed, 12 own puzzles, 26 key/value entries), gzip as the
browser's `CompressionStream` makes it:

| Part                                                        | Raw           | Gzip    |
| ----------------------------------------------------------- | ------------- | ------- |
| Key/value entries (everything except games and own puzzles) | about 0.08 MB | 21 KB   |
| A game without analysis                                     |               | 0.42 KB |
| A game with Stockfish analysis                              |               | 2.5 KB  |
| The whole save                                              | 1.86 MB       | 0.42 MB |

So decision 4 holds: 50 MB is about 20,000 analysed games. But the 2 MB threshold above is crossed at about 800 analysed
games, which a player who imports their history reaches, while the entries that change every day are tiny. **The save is
therefore split by collection** (step 3): one object for the key/value entries, which most syncs send alone, and one
for each record collection, sent only when games or own puzzles changed.

### Where it lives

- **Cloudflare R2**, one object per account (`saves/<account id>`): R2 holds large files, and D1 rows stop at 2 MB.
- **D1 table `saves`:** account id, revision number, size, when and from which kind of device it was saved.
- **Routes:** `GET /api/save` (the save), `GET /api/save/meta` (revision only, cheap), `PUT /api/save` with the
  revision it was based on (refused with 409 if the cloud moved on, so two devices can never overwrite each other
  blindly), `DELETE /api/save`. Only the account's own session reaches them; the size limit is checked before
  anything is stored.

**As built (step 3, 2026-12-20).** The server keeps the save in parts, as step 2 decided: `server/saveStore.ts` (D1 and
R2), `server/saves.ts` (the routes), `functions/api/save/`, migration `0003_saves.sql`, tested in `server/saves.test.ts`
against SQLite and an in-memory bucket. Where it differs from the list above:

- **Parts, not one object.** A part is `entries` (the key/value entries) or a record collection's name, at most eight
  per account. `GET /api/save/meta` gives the save's revision and each part's revision, size, time and kind of device;
  `GET /api/save/<part>` gives one part's gzip bytes with its revision as the ETag; `PUT /api/save/<part>` writes one.
  The 50 MB limit counts every part together, and an upload that says it is larger is turned away before it is read.
- **One revision for the whole save.** Every write moves it on, so one cheap question tells a device whether anything
  changed, and which parts to fetch.
- **`If-Match` and 412** instead of a body field and 409: the HTTP standard for "only if it is still this version".
  A missing `If-Match` is 428.
- **Writes never overwrite.** Each write goes to a new object (`saves/<account>/<part>/<revision>-<random>`); one D1
  transaction then moves the revision on only if no other write got there first, and the losing write's object is
  deleted. A write that dies half-way leaves the last good save in place.
- **Emptying the save** (`DELETE /api/save`) keeps the revision counting up rather than starting again, so a device can
  never mistake a new save for the one it last saw. Deleting the account deletes the objects first, then the rows.
- `/api/me` says whether this server has cloud save (`cloudSave`); without the `SAVES` bucket the routes answer 503 and
  signing in still works. `npm run api` emulates the bucket locally.

Going live needs: the R2 bucket `castle-vision-saves`, bound as `SAVES` to the Pages project, and migration 0003 applied
to the remote database, then a deploy. Nothing in the app calls these routes until step 4.

### Syncing

- **When:** after a change, once the app has been quiet for two minutes, and when the tab is hidden. On startup and when
  the tab comes back to the front, the app asks for the cloud's revision; at startup it waits at most three seconds,
  then carries on offline.
- **Changes from another device** found at startup are applied before the stores load. Found later, they show a bar like
  the update bar ("Progress from your other device is ready: Load"), which applies them and reloads the page, so no
  open page ever mixes two versions.
- **Merging, entry by entry** (a pure function in `src/features/cloud`, tested on generated histories). The device keeps
  a fingerprint (SHA-256) of every entry as of its last sync. For each entry:
  - changed only here: this device's version;
  - changed only in the cloud: the cloud's;
  - changed on both: the store's own merge if it has one, otherwise the more recently saved version; the version that
    lost is kept on the device as a backup the player can download from the Profile page for 30 days.
  - Record collections merge record by record (a game is one record), so games imported on two devices all survive.
- **Store merges** for the stores players change every day, so ordinary use on two devices never loses work: memory
  cards (per card, the later review wins), puzzle history (union by attempt), streaks and counters (each kept as a
  per-day record, so they add up). Step 5 takes the list from step 2's store inventory.
- **Offline:** nothing changes for the player; the next sync catches up.

**As built (step 4, 2026-12-20).** Syncing lives in `src/features/cloud`: the merge (`merge.ts`, a pure function
tested on 200 generated two-device histories), the part format (`format.ts`), the routes' client (`api.ts`), this
profile's storage as the sync sees it (`local.ts`), one sync (`sync.ts`, tested with two pretend devices), when it runs
(`controller.ts`), the browser wiring (`cloudSync.ts`), the kept backups (`backups.ts`) and the Account card's Cloud save
section with the Load bar (`CloudSave.tsx`). Stores report their own writes (`src/lib/storage/storageEvents.ts`), so the
sync knows what changed here and when. Checked on the local server with the owner's real profile (617 games): the first
sign-in uploaded all of it, a change from a pretend second device came through the Load bar, a deletion arrived at
startup before the app showed, the first-sign-in choice appeared, and a preference changed in the app was uploaded
when the tab was hidden. Where it differs from the plan:

- **Changes found at startup reload the page once** rather than being applied before the stores load: the stores read
  storage at many moments, and a reload makes certain none keeps an old value. It happens before anything is shown.
- **No deletion markers.** An item missing on one side is deleted there; when both sides changed it, a deletion counts
  as made when that side last synced the item.
- **Two tabs never sync at once** (the browser's Web Locks), and the sync reads its bookkeeping afresh inside the lock.
- **Combine both** at a first sign-in has no common past, so where both sides hold one item differently, this device's
  version wins and the other is kept as a backup.
- **One account per profile** is checked on the device, from the other profiles' sync records; the card names the
  profile already linked.
- **Kept backups** are ordinary backup files in the profile's blob store, listed in the Account card with Download;
  restored, each becomes a profile of its own. They are deleted after 30 days.
- The merge takes a store's own merge (`resolve`) where one exists; step 5 adds them for the daily stores.
- Signing out's keep-or-remove choice came in step 6. Going live needs step 3's setup, then a deploy.

**As built (step 5, 2026-12-20).** A store gives `createPersistentStore` a `merge`, written next to the store with
the building blocks in `src/lib/storage/merges.ts` (`mergeRecords` key by key, `mergeLists` item by item, both
three-way). The list of merging stores is `src/features/cloud/storeMerges.ts`, loaded only when a sync has to merge.
Checked on the local server: an ending played once more on a pretend phone and twice more here, from a synced count of
one, came to four on both sides, with no backup. The merges:

- **Memory cards** (opening cards and the four concept-card stores): card by card, the later review.
- **Play-out results** (endgames, opening principles): each count gains what each side added since the last sync.
- **Puzzle history, blunder-puzzle reviews, Storm runs, Play's finished games, coordinate rounds, Woodpecker sets**:
  everything either device added, in their usual order and limits; a Woodpecker set worked on both keeps the further
  progress.
- **The puzzle rating**: the device that solved the latest puzzle keeps its rating, and the other device's puzzles since
  the last sync are rated on top of it.
- **Seen middlegame positions, deleted games, passed coordinate steps**: the union. **Square records**: square by square.
- **The coach's notes, walkthroughs and answers, game ratings, side lines**: entry by entry.
- **The welcome**: finished on either device is finished.

Where it differs from the plan:

- **No per-day records for counters.** Counts add up exactly from the common past instead, so no store changed shape:
  the sync keeps the text of every merged entry as of the last sync, in the profile's blob store (`cloud-bases`), and
  uses it only while it matches the fingerprint it remembers.
- With no common past (a first sign-in's Combine both), the larger count stands and the later rating, so nothing is
  counted twice.
- A downloaded backup no longer carries the sync's bookkeeping or its blobs, and restoring an older file skips them, so a
  restored profile is never linked to the account (a step 4 slip).

### First sign-in, new devices and shared computers

- **Signing in on a profile with progress, account without a save:** this profile's progress is uploaded.
- **Account with a save, profile new or empty:** the save is downloaded into it.
- **Both have progress** (changed 2026-12-24, see "Joining without a question"): the player chooses **Combine both** (recommended, the merge above with no common past),
  **Use the saved progress** or **Use this device's**; whichever is replaced is kept as a downloadable backup.
- **A new device:** the welcome page gains "Already have an account? Sign in", which makes a profile and downloads the
  save, skipping the level questions.
- **One account per profile:** signing the same account into a second profile on one device is refused, naming the
  profile it is linked to.
- **Signing out** asks whether to keep this profile's progress on this device or remove it (for shared computers).
- **Deleting the account** deletes the save from R2 and D1 at once; the device keeps its own copy.

**Joining without a question (2026-12-24, the owner's request).** The owner signed in on their phone, met the choice
above and found it confusing: it is one account. Now both sides are combined at once (strategy `join` in `merge.ts`):

- Training adds up through the stores' merges. Where a store cannot combine both (name, level, settings, an unfinished
  game), the **account's** version stands and this device's is kept as a backup. Before, a new device's defaults won.
- The puzzle rating with more puzzles behind it stands, the account's on a tie; test results now merge too.
- A bar says "This device's progress was added to your account" until it is closed (`joined` in the sync state).
- The choice is left for one case: this profile was last saved to a **different** account, so the progress may be
  someone else's. "Use this account's" comes first there. It is asked for an account without a save too, which would
  otherwise have taken the last player's progress.
- Accepted: someone who trained on a device without ever signing in has their progress joined to the next account.

### Nudges

- On Home, once a profile has progress worth keeping (the same trigger as `navigator.storage.persist()` in the launch
  plan), a card: "Save your progress and train on any device: Sign in". Dismissed, it stays away for a month.
- The launch plan's Safari note ("install the app or download a backup") adds "or sign in".

**As built (step 6, 2026-12-20).** Checked on the local server: the welcome's sign-in line and its three ways in, a
cancelled sign-in's notice, the Home card with Sign in and "not now", the sign-out choice, and the owner's profile
details reaching the cloud save. The whole new-device path (sign in from the welcome, the save downloaded, Home) needs a
real sign-in, so it is left for the two-browser check in step 8.

- **The welcome's sign-in** (`src/features/onboarding/components/WelcomeSignIn.tsx`) sits on the welcome's first
  screen, the greeting or, for a profile just added, its name. The server now takes `return=welcome` and comes back
  there (a fixed list of two pages, remembered in the sign-in cookie). Back on the welcome, `signInReturn.ts` follows the
  account and the sync: "Bringing your saved progress…" while it links, Home once the save is here, the Account card for
  a choice or refusal, and otherwise the welcome goes on with a notice ("your account has no saved progress yet"). If the
  save cannot be fetched, the player can try again or set up instead. No new profile is made: the welcome's profile is
  the new one, empty, so the first sync downloads the save into it.
- **The profile's details travel.** Name, colour, rating goal and level live in the device's profile list, which never
  travels, so a new device would have greeted the player as "Player" and asked their level again. They are now one entry
  of the save, `profile.details` (`src/features/profiles/details.ts`), kept outside the profile's storage
  (`OutsideEntry` in `local.ts`); the sync checks it even when nothing else changed. A name already used by another
  profile on the device gets a number, as when renaming.
- **Signing out** asks: **Keep it here**, or **Remove it from this device**. Removing first saves everything to the
  account and stops if that fails; where the profile is not saved to an account, the button says it deletes for good.
  The profile then leaves the device with its storage, and the next profile takes over, or a fresh one that goes to the
  welcome.
- **The Home card** "Save your progress" (`SignInCard.tsx`) shows to a signed-out profile with progress (the same trigger
  as asking the browser to keep storage), where accounts are offered; "not now" keeps it away for 30 days. It and the
  level card share `Nudge` (`src/components/ui/Nudge.tsx`). The Safari and iPhone note on the Backup card now offers
  signing in, or says the account keeps a copy.

Done when: progress made on one browser appears on another within a minute of opening it; two browsers used offline and
then reconnected keep both sets of work; secrets are absent from the stored object; deleting the account removes it.

## Part 3. Usage counts

Two layers, both anonymous:

- **Visits** (from the launch): Cloudflare Web Analytics counts visits, pages, countries and devices, with no cookies.
- **What players do** (this plan): the app counts events on the device and sends one batch a day (`POST /api/usage`).
  The server checks each event against a fixed list (zod), adds the counts to a D1 table `usage_daily` (day, event,
  detail, count) and stores nothing else: no account, no device id, no address.
  - **Events:** app opened (installed or in a tab; phone, tablet or computer), welcome finished (with the level band),
    course chapter started and finished (course id), test passed, puzzles solved, Woodpecker set finished, game against
    Maia or Viktor finished, games imported, game review opened, Ask Viktor used, endgame play-out finished, signed in
    (method), cloud save on.
  - **Coming back, without tracking anyone:** the device knows the week it was first used. It sends "a player first
    seen in week W was active this week", so the stats show what share of each week's newcomers return a week, a month
    and three months later.
- **Account numbers** come straight from the database: accounts by sign-in method, saves, and saves updated this week.
- **The owner's Stats page** at `/stats` (charts of the above), with `/api/stats` behind it, both protected by a
  Cloudflare Access policy that admits only the owner's email: Access can guard one path of the otherwise public site.
- **The switch:** Preferences gets "Share anonymous usage counts" (on by default, decision 2). It does not depend on
  signing in.

Done when: a day of use on the beta shows up correctly on the Stats page, turning the switch off stops all usage
requests, and the database holds nothing that identifies a device.

**As built (step 7, 2026-12-20).** `migrations/0004_usage.sql` makes `usage_daily`; `server/usage.ts` holds the event
list, `POST /api/usage` (`functions/api/usage.ts`) adds a batch to it and drops days older than a week. On the device,
`src/features/usage` counts into a device store (`usage`, never in the cloud save) by UTC day and sends finished days
ten seconds after startup and when the tab is hidden, one tab at a time (a Web Lock), forgetting them only once the
server says ok. Checked on the local server: counts made, sent once, forgotten, and shown on the page. Deviations:

- **The page is at `/owner`**, its data at `/api/owner/stats`: `/stats` is already the player's own stats page. It is
  reachable by its address only. The server checks the Cloudflare Access token itself (`server/access.ts`, against
  `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`), so a mistake in the Access policy cannot open it; on `npm run api` the local
  address is let in.
- **Signing in is counted by the server**, where it happens (`finishSignIn`), so a reload never counts it twice. This
  count does not depend on the device's switch; it holds only the day and the way in. **"Cloud save on" is not an
  event:** the account numbers already count saves and saves updated this week.
- **"Test passed" became "test finished"** (by course): the tests have no pass mark, and a score is not worth sending.
- **The switch is per device**, under a new Privacy section in Preferences, because the counts are the device's, whoever
  trains on it. Turning it off also forgets what was waiting to be sent.
- **The endpoint is open**, like any analytics endpoint: anyone could post made-up counts within the fixed list. A rate
  limit can come later if the numbers ever look wrong.

Going live needs, with the owner: the remote migration 0004, an Access application for `/owner` and `/api/owner/*`
that admits only the owner, its team domain and audience as the Pages secrets `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`,
then a deploy.

## Part 4. Privacy and terms

- **The privacy page** adds: what an account holds (sign-in method, the provider's id, a name and a picture), what a
  cloud save holds (training progress and imported games, which include opponents' public usernames) and what it never
  holds (AI keys, the Lichess connection, background images), where it lives (Cloudflare, encrypted at rest), that only
  the player's session can read it, the two-year rule, and the usage counts with the switch.
- **Getting and deleting your data:** "Download my cloud save" and "Delete my account" on the Profile page.
- **Terms:** 13 or older to sign in, as now.

**As built (step 8, 2026-12-21).** The privacy page has new sections on the cloud save (what it holds and never holds,
where it is kept, the two-year rule) and the usage counts (each event, what is kept, the switch), and says how to get
and delete it all. Checked on the local server: the page, its link to the switch, and the download. Two things the
earlier steps had left out:

- **The two-year rule** (`server/retention.ts`): an account with no sign-in and no save for two years is deleted with
  its save. Pages Functions have no schedule, so it runs ten accounts at a time after each sign-in, beside the sign-in
  count; a failure never stops the sign-in.
- **Download my cloud save** (the Cloud save section of the Account card): every part of the save, read from the server,
  as an ordinary backup file (`cloudSaveBackup` in `src/features/cloud/backups.ts`), so it restores as a profile; the
  profile's details come from the save.

**Live (2026-12-21).** The R2 bucket `castle-vision-saves` is bound to the Pages project as `SAVES` (Settings →
Bindings, beside `DB`); migrations 0003 and 0004 are on the remote database. A second Access application, "Castle Vision
owner stats", covers `castlevision.app/owner` and `castlevision.app/api/owner` with one policy, "Owner only", admitting
the project's own Google account by its address (the owner's choice) with a code by email; the rest of the site stays
open. Its team domain and audience tag are the Pages secrets `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`. Deployed and checked
from outside: `/api/me` reports cloud save, `/api/usage` refuses events off the list, the save asks for a sign-in, and
`/owner` sends visitors to Access.

Still to do: the owner opens the Stats page through Access once (which proves the audience tag), then the check on two
browsers and the owner's phone, with the owner's own sign-ins.

## What the owner sets up

- A **Google Cloud project with an OAuth client** (free; step-by-step help when we get there). Google may ask to check
  the app's name and logo before showing them on its sign-in screen, which can take a few days.
- **R2 switched on** in the Cloudflare dashboard (free up to 10 GB and a million writes a month; Cloudflare asks for a
  payment method first, which Workers Paid already needs).
- The **Access policy for `/stats`**, done together.

## What it costs

At a thousand players training daily, about 5 GB of saves and 300,000 writes a month: inside R2's and D1's free
allowances. **Nothing beyond the launch's $5 a month** until well past that.

## Build order

Each step is committed on its own, and deployed with the owner's go-ahead.

1. Accounts: migration, providers, Google and Lichess sign-in, linking (the owner sets up Google first).
2. Store inventory: `cloud: true | false` on every store, the secrets test, and measured save sizes (checks decision 4
   and decides whether saves are split).
3. The save on the server: R2, the `saves` table, the routes, their tests.
4. Syncing in the app: the merge, when it runs, startup and the Load bar, first sign-in choices, the kept backups.
5. Store merges for the daily stores.
6. The welcome's sign-in, the nudges, sign-out on shared computers.
7. Usage counts and the Stats page.
8. Privacy and terms, then a check on two browsers and the owner's phone: sign in on each, train on both, offline and
   back.

## Done when

Parts 1 to 4 are done as each says; a player can start on a computer, carry on on a phone and lose nothing; the owner
can open the Stats page and see how many people trained this week and how many came back; and this plan, the privacy
page, the README and CLAUDE.md describe what was built.

## Open questions for later

- Sign in with Apple, if many players ask for it ($99 a year).
- Encrypting saves so even the server cannot read them (the player would then need a recovery phrase).
- Live sync between two devices open at the same moment, instead of the Load bar.
- Sharing progress with a coach or a parent.
