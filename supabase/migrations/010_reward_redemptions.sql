-- Track redeemed free battery change offers (4 points = 1 free battery change)
CREATE TABLE IF NOT EXISTS public.reward_redemptions (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id  UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  shop_id      UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  points_used  INTEGER NOT NULL DEFAULT 4 CHECK (points_used > 0),
  redeemed_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reward_redemptions_customer ON public.reward_redemptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_reward_redemptions_shop ON public.reward_redemptions(shop_id);

ALTER TABLE public.reward_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "redemptions_customer_select" ON public.reward_redemptions;
CREATE POLICY "redemptions_customer_select" ON public.reward_redemptions
  FOR SELECT USING (customer_id = get_customer_id(shop_id));

DROP POLICY IF EXISTS "redemptions_admin_select" ON public.reward_redemptions;
CREATE POLICY "redemptions_admin_select" ON public.reward_redemptions
  FOR SELECT USING (is_shop_admin(shop_id));

DROP POLICY IF EXISTS "redemptions_admin_insert" ON public.reward_redemptions;
CREATE POLICY "redemptions_admin_insert" ON public.reward_redemptions
  FOR INSERT WITH CHECK (is_shop_admin(shop_id));
