
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Keep your existing Supabase project details.
const SUPABASE_URL = "https://uorucgnzdabingtmaosz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ky0PdpKSFHlP7qAsLWPHTw_d2BTmXPj";

export const supabaseConfigured =
  !SUPABASE_URL.startsWith("YOUR_") &&
  !SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_");

// Existing shop and seller client.
export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Separate customer authentication client.
export const customerSupabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storageKey: "tanisha-customer-auth-v1",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false
    }
  }
);
