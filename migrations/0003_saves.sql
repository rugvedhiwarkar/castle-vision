-- Cloud saves (docs/plans/accounts-and-cloud-save.md, Part 2). The save itself lives in R2, split into parts (the
-- key/value entries, and each record collection); these rows say which object holds each part. `revision` counts every
-- write to the account's save, so a device that asks for it learns cheaply whether anything changed, and a write based
-- on an older revision is refused. `last_write` names the write that set the revision, so a write can tell whether it
-- won a race. No foreign keys, as in 0002: the server deletes these rows with the account.
CREATE TABLE saves (
  account_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  last_write TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE save_parts (
  account_id TEXT NOT NULL,
  part TEXT NOT NULL,
  -- The account's revision when this part was last written.
  revision INTEGER NOT NULL,
  -- The R2 object holding it; each write makes a new one, so an unfinished write never overwrites the last good one.
  object_key TEXT NOT NULL,
  size INTEGER NOT NULL,
  saved_at INTEGER NOT NULL,
  -- What kind of device wrote it ('phone', 'tablet' or 'computer'), for the player's own list; NULL if not said.
  device TEXT,
  PRIMARY KEY (account_id, part)
);
