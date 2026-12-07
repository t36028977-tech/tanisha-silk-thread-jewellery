
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Your existing Supabase project details.
// Keep your publishable key here.
// NEVER use your service_role key or secret key in frontend code.

const SUPABASE_URL = "https://uorucgnzdabingtmaosz.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ky0PdpKSFHlP7qAsLWPHTw_d2BTmXPj";

// Check whether Supabase is configured.
export const supabaseConfigured =
  !SUPABASE_URL.startsWith("YOUR_") &&
  !SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_");

// EXISTING SUPABASE CLIENT FOR SELLER AND SHOP FUNCTIONS.
// This preserves the existing seller authentication session.
export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// SEPARATE SUPABASE CLIENT FOR CUSTOMERS.
// A different storage key keeps customer login separate
// from the existing seller login.
export const customerSupabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storageKey: "tanisha-customer-auth-v1",
      persistSession: true,
      autoRefreshToken: true,

      // Customers will verify their email and then sign in manually.
      // This avoids the customer client automatically processing
      // the email redirect as a separate login session.
      detectSessionInUrl: false
    }
  }
);
