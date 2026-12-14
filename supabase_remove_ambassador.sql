-- Code Blue Bank: Complete Removal of Ambassador & Referral System from Supabase
-- Run once in Supabase Dashboard -> SQL Editor

BEGIN;

-- 1. Drop Ambassador/Referral RPC functions & triggers
DROP FUNCTION IF EXISTS public.confirm_due_referrals() CASCADE;

-- 2. Drop Ambassador/Referral tables (including policies, indexes, constraints)
DROP TABLE IF EXISTS public.payout_requests CASCADE;
DROP TABLE IF EXISTS public.referrals CASCADE;
DROP TABLE IF EXISTS public.referral_profiles CASCADE;

-- 3. Drop any optional referral columns on subscriptions if they exist
ALTER TABLE IF EXISTS public.subscriptions
  DROP COLUMN IF EXISTS referred_by,
  DROP COLUMN IF EXISTS referral_code;

COMMIT;

-- 4. Verification: both queries below should return 0 rows
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND (table_name ILIKE '%refer%' OR table_name ILIKE '%ambass%' OR table_name ILIKE '%payout%');

SELECT routine_name
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND (routine_name ILIKE '%refer%' OR routine_name ILIKE '%ambass%' OR routine_name ILIKE '%payout%');
