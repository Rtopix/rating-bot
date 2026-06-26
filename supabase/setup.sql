CREATE TABLE IF NOT EXISTS ratings (
  user_id BIGINT PRIMARY KEY,
  rating INTEGER NOT NULL DEFAULT 100
);

ALTER TABLE ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can do everything" ON ratings
  FOR ALL
  USING (true)
  WITH CHECK (true);
