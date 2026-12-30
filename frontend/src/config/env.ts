/**
 * Public, non-secret frontend runtime configuration.
 * Never add Gemini API keys, Groq API keys, or Supabase service-role keys to VITE_* variables.
 */
export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8000/api/v1').replace(
    /\/+$/,
    '',
  ),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL?.trim() || '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '',
  get authConfigured(): boolean {
    return Boolean(this.supabaseUrl && this.supabaseAnonKey);
  },
} as const;
