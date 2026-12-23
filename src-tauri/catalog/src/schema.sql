CREATE TABLE recordings (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL,
  hash TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= -1),
  metadata TEXT NOT NULL CHECK(json_valid(metadata))
) STRICT;
CREATE INDEX recordings_path ON recordings(path);

CREATE TABLE analysis (
  id TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 0),
  counters TEXT NOT NULL CHECK(json_valid(counters)),
  PRIMARY KEY(id, hash, version)
) STRICT;

CREATE VIEW catalog AS
SELECT id, path, json_set(metadata, '$.summary.statsByPort', json(coalesce(counters, '{}'))) AS game
FROM recordings LEFT JOIN analysis USING(id, hash, version);

-- User data survives removal or reindexing of a recording.
CREATE TABLE annotations (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL CHECK(json_valid(value)),
  PRIMARY KEY(kind, key)
) STRICT;

-- Only explicit requests issue tickets. A new request supersedes the old one.
CREATE TABLE jobs (
  id TEXT PRIMARY KEY REFERENCES recordings(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version >= 0),
  ticket TEXT NOT NULL UNIQUE
) STRICT;
