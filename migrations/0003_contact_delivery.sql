-- A missing receipt never releases the claim. Store no address or message.
CREATE TABLE contact_delivery (
  submission_id TEXT PRIMARY KEY NOT NULL,
  fingerprint TEXT NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0 CHECK (accepted IN (0, 1))
) WITHOUT ROWID;
