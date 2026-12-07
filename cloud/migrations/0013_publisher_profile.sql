-- A fuller publisher profile: a short bio and up to three links (stream, guide, video channel).
ALTER TABLE publishers ADD COLUMN bio TEXT NOT NULL DEFAULT '';
ALTER TABLE publishers ADD COLUMN links TEXT NOT NULL DEFAULT '[]'; -- JSON array of https URLs
