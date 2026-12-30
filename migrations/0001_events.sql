-- What visitors saw and clicked, only after consent. No address, no name, no typed text.
CREATE TABLE events (
  at INTEGER NOT NULL,
  visitor TEXT NOT NULL,
  visit TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  place TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  page TEXT NOT NULL,
  language TEXT NOT NULL,
  theme TEXT NOT NULL,
  device TEXT NOT NULL,
  country TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX events_at ON events (at);
CREATE INDEX events_visitor ON events (visitor);
