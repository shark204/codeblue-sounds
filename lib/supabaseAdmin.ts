import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const ADMIN_EMAILS = new Set(["mohama2468d@gmail.com"]);

let cachedAdmin: SupabaseClient | null = null;

/** Server-only Supabase client using SUPABASE_SERVICE_ROLE_KEY (never exposed to browser). */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  if (!cachedAdmin) {
    cachedAdmin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return cachedAdmin;
}

/** Verifies a Bearer JWT from Authorization header and returns { id, email, isAdmin }. */
export async function verifyBearerUser(authHeader: string | null) {
  const admin = getSupabaseAdmin();
  if (!admin || !authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  const email = (data.user.email || "").toLowerCase();
  return {
    id: data.user.id,
    email,
    isAdmin: ADMIN_EMAILS.has(email),
  };
}
