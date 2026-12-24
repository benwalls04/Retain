CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  front TEXT NOT NULL CHECK (trim(front) <> ''),
  back TEXT NOT NULL CHECK (trim(back) <> ''),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  -- JSON list of full tag paths, such as ["cs/databases/indexing"]
  tags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  -- 'draft' is for V2. The V1 API refuses it.
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'archived', 'draft')),
  strength INTEGER NOT NULL DEFAULT 0 CHECK (strength >= 0),
  -- Times are milliseconds since 1970. No last_reviewed_at means the card is new.
  last_reviewed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE days (
  -- The user's local day, which starts at 4 AM, such as 2026-12-23
  date TEXT PRIMARY KEY CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  goal INTEGER NOT NULL CHECK (goal > 0)
) STRICT;

CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  daily_goal INTEGER NOT NULL DEFAULT 20 CHECK (daily_goal > 0)
) STRICT;

INSERT INTO settings (id) VALUES (1);
