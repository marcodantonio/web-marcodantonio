-- The best results of the games on the explore page. The name has three letters. No address, no code of the visitor.
CREATE TABLE scores (
  id INTEGER PRIMARY KEY,
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  value INTEGER NOT NULL,
  at INTEGER NOT NULL
) STRICT;

CREATE INDEX scores_best ON scores (game, value);

-- A missing receipt never releases the claim. Store no address or message.
CREATE TABLE contact_delivery (
  submission_id TEXT PRIMARY KEY NOT NULL,
  fingerprint TEXT NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0 CHECK (accepted IN (0, 1))
) WITHOUT ROWID, STRICT;

-- Every site keeps visits in the same table.
CREATE TABLE visit_events (
  at INTEGER NOT NULL,
  visitor TEXT NOT NULL,
  visit TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('open', 'view', 'click')),
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  seconds INTEGER NOT NULL CHECK (seconds BETWEEN 0 AND 86400),
  page TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('it', 'en')),
  theme TEXT NOT NULL CHECK (theme IN ('light', 'dark')),
  device TEXT NOT NULL CHECK (device IN ('desktop', 'phone', 'tablet')),
  country TEXT NOT NULL,
  source TEXT NOT NULL
) STRICT;

CREATE INDEX idx_visit_events_at ON visit_events(at);

CREATE INDEX idx_visit_events_visitor ON visit_events(visitor);
