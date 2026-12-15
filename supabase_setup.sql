-- Run this once in Supabase Dashboard -> SQL Editor to enable cross-device accounts & tokens

CREATE TABLE IF NOT EXISTS public.clipify_accounts (
  username TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  tokens NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ads_watched INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.clipify_promo_codes (
  code TEXT PRIMARY KEY,
  reward_tokens NUMERIC(12, 2) NOT NULL DEFAULT 1.0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  max_uses INTEGER NOT NULL DEFAULT 100000,
  uses INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.clipify_promo_redemptions (
  username TEXT NOT NULL REFERENCES public.clipify_accounts(username) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES public.clipify_promo_codes(code) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (username, code)
);

ALTER TABLE public.clipify_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipify_promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clipify_promo_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "clipify_accounts_anon_all" ON public.clipify_accounts;
CREATE POLICY "clipify_accounts_anon_all" ON public.clipify_accounts
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "clipify_promo_codes_anon_select" ON public.clipify_promo_codes;
CREATE POLICY "clipify_promo_codes_anon_select" ON public.clipify_promo_codes
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "clipify_promo_codes_anon_update" ON public.clipify_promo_codes;
CREATE POLICY "clipify_promo_codes_anon_update" ON public.clipify_promo_codes
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "clipify_promo_redemptions_anon_all" ON public.clipify_promo_redemptions;
CREATE POLICY "clipify_promo_redemptions_anon_all" ON public.clipify_promo_redemptions
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- Example starter promo code (edit or add more in Supabase Table Editor)
INSERT INTO public.clipify_promo_codes (code, reward_tokens, active, max_uses)
VALUES ('CLIPIFY10', 10.0, true, 100000)
ON CONFLICT (code) DO NOTHING;
