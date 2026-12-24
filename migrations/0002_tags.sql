-- Every tag, with every level above it, such as "cs", "cs/databases". A tag stays here when no
-- card uses it. The rules for new names are in the API, so any older tag can be stored.
CREATE TABLE tags (
  path TEXT PRIMARY KEY CHECK (path <> '')
) STRICT;

-- Takes one level at a time from each card's paths.
WITH RECURSIVE levels (path, rest) AS (
  SELECT '', value || '/' FROM cards, json_each(cards.tags)
  UNION
  SELECT
    iif(path = '', '', path || '/') || substr(rest, 1, instr(rest, '/') - 1),
    substr(rest, instr(rest, '/') + 1)
  FROM levels WHERE rest <> ''
)
INSERT INTO tags (path) SELECT DISTINCT path FROM levels WHERE path <> '';
