-- Clipify AI v7.0.0 Cloud Schema Migration
-- Run once in Supabase Dashboard -> SQL Editor (leaves legacy tables intact).
-- Enables cross-device roles, VIP 24h pinning, shared Promote Clips feed,
-- 7-day auto-expiry, 15-video external-like claim cap, and 1-hour usage cooldowns.

ALTER TABLE public.clipify_accounts
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'normal'
  CHECK (role IN ('normal', 'bug_hunter', 'vip', 'admin'));

UPDATE public.clipify_accounts
  SET role = 'admin'
  WHERE LOWER(username) = 'sherlock.fy';

CREATE TABLE IF NOT EXISTS public.clipify_promoted_clips (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  url TEXT NOT NULL,
  platform TEXT NOT NULL,
  title TEXT NOT NULL,
  thumbnail TEXT NOT NULL DEFAULT '',
  is_vip BOOLEAN NOT NULL DEFAULT FALSE,
  vip_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days')
);

CREATE INDEX IF NOT EXISTS idx_promoted_clips_active
  ON public.clipify_promoted_clips (expires_at DESC, vip_until DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.clipify_promoted_claims (
  id BIGSERIAL PRIMARY KEY,
  clip_id BIGINT NOT NULL REFERENCES public.clipify_promoted_clips(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  external_url TEXT NOT NULL,
  reward_coins NUMERIC(10, 2) NOT NULL DEFAULT 0.20,
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('opened', 'claimed', 'expired')),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (clip_id, username)
);

CREATE INDEX IF NOT EXISTS idx_promoted_claims_user
  ON public.clipify_promoted_claims (username, claimed_at DESC);

CREATE TABLE IF NOT EXISTS public.clipify_usage_events (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  feature TEXT NOT NULL CHECK (feature IN ('ai_video', 'animated_story')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_events_window
  ON public.clipify_usage_events (username, feature, created_at DESC);

CREATE TABLE IF NOT EXISTS public.clipify_admin_audit (
  id BIGSERIAL PRIMARY KEY,
  admin_username TEXT NOT NULL,
  target_username TEXT NOT NULL,
  new_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.clipify_promoted_clips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipify_promoted_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipify_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipify_admin_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "promoted_clips_read_all" ON public.clipify_promoted_clips;
CREATE POLICY "promoted_clips_read_all" ON public.clipify_promoted_clips
  FOR SELECT TO anon, authenticated USING (expires_at > NOW());

DROP POLICY IF EXISTS "promoted_clips_insert_all" ON public.clipify_promoted_clips;
CREATE POLICY "promoted_clips_insert_all" ON public.clipify_promoted_clips
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "promoted_claims_rw" ON public.clipify_promoted_claims;
CREATE POLICY "promoted_claims_rw" ON public.clipify_promoted_claims
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "usage_events_rw" ON public.clipify_usage_events;
CREATE POLICY "usage_events_rw" ON public.clipify_usage_events
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "admin_audit_rw" ON public.clipify_admin_audit;
CREATE POLICY "admin_audit_rw" ON public.clipify_admin_audit
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
