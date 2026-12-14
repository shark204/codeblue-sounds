-- Code Blue Bank: Complete Removal of Ambassador, Referral & Promo Systems from Supabase
-- Keeps subscriptions, ai_usage_daily, and radiology_physics_reference untouched.

BEGIN;

DROP FUNCTION IF EXISTS public.confirm_due_referrals() CASCADE;
DROP TABLE IF EXISTS public.payout_requests CASCADE;
DROP TABLE IF EXISTS public.referrals CASCADE;
DROP TABLE IF EXISTS public.referral_profiles CASCADE;
DROP TABLE IF EXISTS public.promo_codes CASCADE;

ALTER TABLE IF EXISTS public.subscriptions
  DROP COLUMN IF EXISTS referred_by,
  DROP COLUMN IF EXISTS referral_code,
  DROP COLUMN IF EXISTS promo_code;

COMMIT;

-- Verification: should return 0 rows
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND (table_name ILIKE '%refer%' OR table_name ILIKE '%ambass%' OR table_name ILIKE '%payout%' OR table_name ILIKE '%promo%');
