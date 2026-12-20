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

### Where it lives

- **Cloudflare R2**, one object per account (`saves/<account id>`): R2 holds large files, and D1 rows stop at 2 MB.
- **D1 table `saves`:** account id, revision number, size, when and from which kind of device it was saved.
- **Routes:** `GET /api/save` (the save), `GET /api/save/meta` (revision only, cheap), `PUT /api/save` with the
  revision it was based on (refused with 409 if the cloud moved on, so two devices can never overwrite each other
  blindly), `DELETE /api/save`. Only the account's own session reaches them; the size limit is checked before
  anything is stored.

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

### First sign-in, new devices and shared computers

- **Signing in on a profile with progress, account without a save:** this profile's progress is uploaded.
- **Account with a save, profile new or empty:** the save is downloaded into it.
- **Both have progress:** the player chooses **Combine both** (recommended, the merge above with no common past),
  **Use the saved progress** or **Use this device's**; whichever is replaced is kept as a downloadable backup.
- **A new device:** the welcome page gains "Already have an account? Sign in", which makes a profile and downloads the
  save, skipping the level questions.
- **One account per profile:** signing the same account into a second profile on one device is refused, naming the
  profile it is linked to.
- **Signing out** asks whether to keep this profile's progress on this device or remove it (for shared computers).
- **Deleting the account** deletes the save from R2 and D1 at once; the device keeps its own copy.

### Nudges

- On Home, once a profile has progress worth keeping (the same trigger as `navigator.storage.persist()` in the launch
  plan), a card: "Save your progress and train on any device: Sign in". Dismissed, it stays away for a month.
- The launch plan's Safari note ("install the app or download a backup") adds "or sign in".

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

## Part 4. Privacy and terms

- **The privacy page** adds: what an account holds (sign-in method, the provider's id, a name and a picture), what a
  cloud save holds (training progress and imported games, which include opponents' public usernames) and what it never
  holds (AI keys, the Lichess connection, background images), where it lives (Cloudflare, encrypted at rest), that only
  the player's session can read it, the two-year rule, and the usage counts with the switch.
- **Getting and deleting your data:** "Download my cloud save" and "Delete my account" on the Profile page.
- **Terms:** 13 or older to sign in, as now.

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
