-- ============================================================================
-- KANHAI VILLAGE VANSHAVALI — COMPLETE SUPABASE (POSTGRESQL) SCHEMA
-- GitHub file: supabase_schema.sql
-- Note: Jab bhi Supabase setup karo, is poore code ko SQL Editor mein paste
-- karke ek baar "Run" kar dena.
-- ============================================================================

-- 1. Fuzzy Search Extension (Spelling mistake-proof search ke liye)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 2. Main Village Members Table (100% synced with index.html & api/admin.js)
CREATE TABLE IF NOT EXISTS public.members (
  id          TEXT PRIMARY KEY,                  -- e.g. 'K001'
  full_name   TEXT NOT NULL,                     -- Full Name in English
  hindi_name  TEXT DEFAULT '',                   -- Full Name in Hindi (Devanagari)
  father_id   TEXT REFERENCES public.members(id) ON DELETE SET NULL,
  generation  INTEGER NOT NULL DEFAULT 1,
  thok        TEXT NOT NULL DEFAULT 'Root (Lohad)',
  thok_hi     TEXT DEFAULT 'मूल पूर्वज (लोहड़)',
  status      TEXT NOT NULL DEFAULT 'Living' CHECK (status IN ('Living', 'Late')),
  details_en  TEXT DEFAULT '',                   -- Notes / Heritage (English)
  details_hi  TEXT DEFAULT '',                   -- Notes / Heritage (Hindi)
  bio         TEXT DEFAULT '',                   -- Optional Bio
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Community Suggestions Table (Gaon ke logon ke naye naam / sudhaar requests)
CREATE TABLE IF NOT EXISTS public.suggestions (
  id               BIGSERIAL PRIMARY KEY,
  type             TEXT DEFAULT 'new' CHECK (type IN ('new', 'edit')),
  target_member_id TEXT,
  full_name        TEXT NOT NULL,
  father_name      TEXT,
  thok             TEXT,
  details          TEXT,
  submitted_by     TEXT NOT NULL,
  contact_note     TEXT,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- 4. High-Speed Indexes (Zero-Lag Tree & Search for 10,000+ Villagers)
CREATE INDEX IF NOT EXISTS idx_members_father_id ON public.members(father_id);
CREATE INDEX IF NOT EXISTS idx_members_thok ON public.members(thok);
CREATE INDEX IF NOT EXISTS idx_members_generation ON public.members(generation);
CREATE INDEX IF NOT EXISTS idx_members_name_trgm ON public.members USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON public.suggestions(status);

-- 5. Auto-update `updated_at` Timestamp Trigger
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_members_updated ON public.members;
CREATE TRIGGER trg_members_updated
BEFORE UPDATE ON public.members
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 6. Recursive CTE Function: Milliseconds mein poori Lineage nikaalne ke liye
CREATE OR REPLACE FUNCTION public.get_ancestor_lineage(target_member_id TEXT)
RETURNS TABLE (
  id TEXT,
  full_name TEXT,
  hindi_name TEXT,
  father_id TEXT,
  generation INTEGER,
  depth INTEGER
) AS $$
WITH RECURSIVE lineage AS (
  SELECT m.id, m.full_name, m.hindi_name, m.father_id, m.generation, 0 AS depth
  FROM public.members m
  WHERE m.id = target_member_id
  UNION ALL
  SELECT p.id, p.full_name, p.hindi_name, p.father_id, p.generation, l.depth + 1
  FROM public.members p
  INNER JOIN lineage l ON p.id = l.father_id
)
SELECT * FROM lineage ORDER BY depth ASC;
$$ LANGUAGE SQL STABLE;

-- 7. Security: Row Level Security ON (Direct public tampering blocked; sirf Vercel API access karegi)
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;
