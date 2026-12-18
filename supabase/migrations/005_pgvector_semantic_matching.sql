-- BriefReady Migration 005 (Round 3 Improvement 1: pgvector Semantic Scope Shield & Checklist Matching)
-- Enables pgvector extension, stores 256-dim normalized embeddings for locked/confirmed brief items,
-- and adds a service_role-only RPC for cosine similarity matching.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.brief_item_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  item_id uuid NULL REFERENCES public.items(id) ON DELETE CASCADE,
  version_number integer NOT NULL DEFAULT 1,
  content_text text NOT NULL,
  embedding vector(256) NOT NULL,
  embedding_source text NOT NULL DEFAULT 'concept_v1'
    CHECK (embedding_source IN ('concept_v1', 'gemini_embedding_001')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_brief_item_embeddings_brief_ver
  ON public.brief_item_embeddings(brief_id, version_number);

ALTER TABLE public.brief_item_embeddings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brief_item_embeddings_own_brief" ON public.brief_item_embeddings;
CREATE POLICY "brief_item_embeddings_own_brief" ON public.brief_item_embeddings
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.brief_item_embeddings TO service_role;
GRANT SELECT ON public.brief_item_embeddings TO authenticated;

CREATE OR REPLACE FUNCTION public.match_signed_brief_items(
  p_brief_id uuid,
  p_version_number integer,
  p_query_embedding vector(256),
  p_match_threshold float DEFAULT 0.52,
  p_match_count int DEFAULT 5
)
RETURNS TABLE(
  id uuid,
  item_id uuid,
  content_text text,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id,
    e.item_id,
    e.content_text,
    (1 - (e.embedding <=> p_query_embedding))::float AS similarity
  FROM public.brief_item_embeddings e
  WHERE e.brief_id = p_brief_id
    AND e.version_number = p_version_number
    AND (1 - (e.embedding <=> p_query_embedding)) >= p_match_threshold
  ORDER BY e.embedding <=> p_query_embedding
  LIMIT p_match_count;
$$;

REVOKE ALL ON FUNCTION public.match_signed_brief_items(uuid, integer, vector, float, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_signed_brief_items(uuid, integer, vector, float, int) TO service_role;
