-- One Castle Vision account with several ways in (docs/plans/accounts-and-cloud-save.md, Part 1). An account has our
-- own random id; each way in (Discord, Google, Lichess) is an identity pointing at it. Every Discord player becomes an
-- account with a Discord identity. No foreign key: identities are written before their accounts here, and the server
-- deletes both together.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  -- From the way the player last signed in; Lichess has no pictures, so the app shows the name's initial.
  avatar_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE identities (
  provider TEXT NOT NULL CHECK (provider IN ('discord', 'google', 'lichess')),
  user_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  -- The name this way in goes by, shown in the account's list of ways to sign in.
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, user_id)
);

CREATE INDEX identities_by_account ON identities (account_id);

INSERT INTO identities (provider, user_id, account_id, name, created_at)
SELECT 'discord', id, lower(hex(randomblob(16))), name, created_at FROM players;

INSERT INTO accounts (id, name, avatar_url, created_at, updated_at)
SELECT identities.account_id, players.name, players.avatar_url, players.created_at, players.updated_at
FROM identities JOIN players ON identities.provider = 'discord' AND identities.user_id = players.id;

DROP TABLE players;
