-- The best results of the games on the explore page. The name has three letters. No address, no code of the visitor.
CREATE TABLE scores (
  id INTEGER PRIMARY KEY,
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  value INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX scores_best ON scores (game, value);
