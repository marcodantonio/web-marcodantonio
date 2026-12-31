-- Every site keeps visits in the same table. A row that breaks a rule stops the migration, and the old table stays.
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
);
INSERT INTO visit_events (at, visitor, visit, kind, name, place, seconds, page, language, theme, device, country, source)
SELECT at, visitor, visit, kind, name, place, seconds, page, language, theme, device, country, source FROM events;
DROP TABLE events;
CREATE INDEX idx_visit_events_at ON visit_events(at);
CREATE INDEX idx_visit_events_visitor ON visit_events(visitor);
