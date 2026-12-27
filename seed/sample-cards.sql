-- Sample cards for local databases. Reviewed times are relative to when this runs.
WITH samples (id, front, back, priority, tags, state, strength, reviewed_days_ago, created_days_ago) AS (VALUES
  ('sample-01', 'What does a covering index let a query skip?', 'Reading the table itself. The index already holds every column the query needs.', 'high', '["cs/databases/indexing"]', 'active', 2, 3, 30),
  ('sample-02', 'Why does bread go stale faster in the fridge?', 'Cold speeds up starch recrystallizing, which makes the crumb firm.', 'low', '["cooking"]', 'active', 1, 6, 28),
  ('sample-03', 'What is the sunk cost fallacy?', 'Continuing something because of what you already spent, not because of what it will bring.', 'medium', '["psychology/biases"]', 'active', 4, 12, 26),
  ('sample-04', 'What does idempotent mean for an API call?', 'Making the same call many times has the same effect as making it once.', 'high', '["cs/apis"]', 'active', 0, 1, 25),
  ('sample-05', 'Which treaty ended the Thirty Years’ War?', 'The Peace of Westphalia, in 1648.', 'low', '["history/europe"]', 'active', 3, 20, 24),
  ('sample-06', 'What does the p-value measure?', 'How likely a result at least this extreme would be if the null hypothesis were true.', 'medium', '["statistics"]', 'active', 1, 4, 20),
  ('sample-07', 'How does compound interest grow?', 'Exponentially, because each period earns interest on the interest before it.', 'medium', '["finance"]', 'active', 5, 40, 60),
  ('sample-08', 'How does MVCC let readers and writers work at the same time?', 'Each transaction sees a snapshot of the database from the moment it started, so readers and writers rarely block each other.

Updating a row writes a new version and keeps the old one. Every version records which transaction created it and which one replaced it.

A read picks the newest version that was committed before its snapshot.

Old versions pile up, so a background job removes the ones that no running transaction can still see. In Postgres that job is called vacuum.

A long transaction holds back that cleanup, which is why tables can bloat while one stays open.', 'high', '["cs/databases/transactions"]', 'active', 0, 2, 18),
  ('sample-09', 'What is the difference between latency and throughput?', 'Latency is how long one request takes. Throughput is how many finish in a given time.', 'high', '["cs"]', 'active', 0, NULL, 3),
  ('sample-10', 'Why salt pasta water?', 'The pasta absorbs it while cooking, so it is seasoned all the way through.', 'medium', '["cooking"]', 'active', 0, NULL, 2),
  ('sample-11', 'What is the capital of Australia?', 'Canberra.', 'low', '[]', 'active', 0, NULL, 1),
  ('sample-12', 'What year did the Berlin Wall fall?', '1989.', 'medium', '["history/europe"]', 'archived', 5, 50, 90),
  -- The first three drafts were saved together.
  ('sample-draft-1', 'What does a write-ahead log protect against?', 'Losing committed changes in a crash. Each change is written to the log before the table itself.', 'medium', '["cs/databases"]', 'draft', 0, NULL, 1),
  ('sample-draft-2', 'What are the four ACID properties?', 'Atomicity, consistency, isolation and durability.', 'high', '["cs/databases"]', 'draft', 0, NULL, 1),
  ('sample-draft-3', 'Why does onion make your eyes water?', 'Cutting it releases a gas that turns into a mild acid in your eyes.', 'low', '[]', 'draft', 0, NULL, 1),
  ('sample-draft-4', 'What happens when you open a web page?', 'The browser looks up the address of the server with DNS.

It opens a TCP connection to that address, and a TLS handshake agrees on keys so that nobody in between can read the traffic.

It sends an HTTP request. The server, or a cache in front of it, answers with HTML.

The browser parses the HTML into a tree and requests the stylesheets, scripts and images it finds on the way.

Styles and the tree together give the layout, which is painted to the screen. Scripts can change the tree later, which starts parts of this again.', 'medium', '["cs"]', 'draft', 0, NULL, 4)
)
INSERT INTO cards (id, front, back, priority, tags, state, strength, last_reviewed_at, created_at, updated_at)
SELECT id, front, back, priority, tags, state, strength,
  (unixepoch() - reviewed_days_ago * 86400) * 1000,
  (unixepoch() - created_days_ago * 86400) * 1000,
  (unixepoch() - created_days_ago * 86400) * 1000
FROM samples;

-- The tags on those cards with their parents, and one that no card uses.
INSERT INTO tags (path) VALUES
  ('cooking'),
  ('cs'),
  ('cs/apis'),
  ('cs/databases'),
  ('cs/databases/indexing'),
  ('cs/databases/transactions'),
  ('finance'),
  ('history'),
  ('history/europe'),
  ('philosophy'),
  ('psychology'),
  ('psychology/biases'),
  ('statistics');
