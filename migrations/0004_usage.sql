-- Anonymous usage counts (docs/plans/accounts-and-cloud-save.md, Part 3): what players do, added up per day. Nothing
-- here names a player, an account, a device or an address; devices send their own counts once a day and the server
-- only adds them. `detail` narrows an event (which course, which way to sign in) and is '' where there is none. A
-- `returning` row counts devices first used in the week `detail` (its Monday) that were used again that day's week.
CREATE TABLE usage_daily (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  detail TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (day, event, detail)
);
