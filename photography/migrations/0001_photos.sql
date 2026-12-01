CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  image_key TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  details TEXT NOT NULL,
  medium TEXT NOT NULL CHECK (medium IN ('film', 'digital', 'iphone')),
  position INTEGER,
  published INTEGER NOT NULL CHECK (published IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS photos_by_visibility ON photos (published, (position IS NULL), position, created_at DESC, id);
CREATE INDEX IF NOT EXISTS photos_by_medium ON photos (published, medium, (position IS NULL), position, created_at DESC, id);
