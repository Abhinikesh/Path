import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/config/env';

let cachedClient: SupabaseClient | null | undefined;

/**
 * Centralized browser Supabase client.
 * Uses exclusively public VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
 * Returns null when unconfigured so the app fails honestly without crashing.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient !== undefined) {
    return cachedClient;
  }
  if (!env.authConfigured) {
    cachedClient = null;
    return cachedClient;
  }
  cachedClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  });
  return cachedClient;
}
