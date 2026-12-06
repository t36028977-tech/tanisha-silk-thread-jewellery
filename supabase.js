
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Enter your Supabase project URL and publishable key here.
// Never use your database password or service_role secret key.

const SUPABASE_URL = "https://uorucgnzdabingtmaosz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ky0PdpKSFHlP7qAsLWPHTw_d2BTmXPj";

export const supabaseConfigured =
  !SUPABASE_URL.startsWith("YOUR_") &&
  !SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_");

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
