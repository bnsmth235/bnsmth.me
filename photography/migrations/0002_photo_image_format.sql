ALTER TABLE photos ADD COLUMN image_format TEXT NOT NULL DEFAULT 'webp'
  CHECK (image_format IN ('webp', 'gif'));
