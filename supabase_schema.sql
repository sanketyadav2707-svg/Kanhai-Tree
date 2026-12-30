-- Fuzzy search ke liye extension
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Main Village Members Table
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  hindi_name TEXT,
  nickname TEXT,
  gender TEXT DEFAULT 'M' CHECK (gender IN ('M', 'F', 'O')),
  father_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  mother_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  spouse_name TEXT,
  generation INT DEFAULT 1,
  thok TEXT DEFAULT 'Main',
  status TEXT DEFAULT 'Living' CHECK (status IN ('Living', 'Late')),
  birth_year INT,
  death_year INT,
  profession TEXT,
  location TEXT DEFAULT 'Kanhai, Gurugram',
  bio TEXT,
  photo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Community Suggestions Table (Gaon ke logon ki requests)
CREATE TABLE IF NOT EXISTS suggestions (
  id BIGSERIAL PRIMARY KEY,
  type TEXT DEFAULT 'new' CHECK (type IN ('new', 'edit')),
  target_member_id TEXT,
  full_name TEXT NOT NULL,
  father_name TEXT,
  thok TEXT,
  details TEXT,
  submitted_by TEXT NOT NULL,
  contact_note TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fast Tree Traversal & Search Indexes
CREATE INDEX IF NOT EXISTS idx_members_father ON members(father_id);
CREATE INDEX IF NOT EXISTS idx_members_thok ON members(thok);
CREATE INDEX IF NOT EXISTS idx_members_generation ON members(generation);
CREATE INDEX IF NOT EXISTS idx_members_name_trgm ON members USING GIN (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON suggestions(status);

-- Auto-update timestamp trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_members_updated ON members;
CREATE TRIGGER trg_members_updated
BEFORE UPDATE ON members
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Security: Row Level Security ON (Direct public tampering blocked; sirf Vercel API access karegi)
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE suggestions ENABLE ROW LEVEL SECURITY;
