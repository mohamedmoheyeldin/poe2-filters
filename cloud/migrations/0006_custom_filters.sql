-- Custom filters made in the website editor: a NeverSink base + the player's changes (a
-- "recipe", see src/filter/recipe.ts). Synced like NeverSink filters under the selection key
-- 'custom:<id>'; re-applied to every new NeverSink release.
CREATE TABLE custom_filters (
  account_uuid TEXT NOT NULL REFERENCES users(account_uuid) ON DELETE CASCADE,
  id           TEXT NOT NULL,           -- random, from the browser ([A-Za-z0-9_-], up to 40)
  name         TEXT NOT NULL,           -- name on the PoE account (printable ASCII, 1-64)
  recipe_json  TEXT NOT NULL,
  recipe_hash  TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (account_uuid, id)
);
