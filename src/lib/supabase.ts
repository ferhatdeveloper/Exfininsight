/**
 * Supabase removed — use postgrest-client + auth-client.
 * This stub prevents import crashes in legacy files.
 */

console.warn('[EXFIN] supabase.ts is deprecated. Use @/lib/postgrest-client and @/lib/auth-client');

export const supabase = {
  auth: {
    async signInWithPassword() {
      return { data: { session: null, user: null }, error: { message: 'Supabase removed — use authClient.login' } };
    },
    async signOut() {
      return { error: null };
    },
    async getSession() {
      return { data: { session: null }, error: null };
    },
  },
  from() {
    throw new Error('Supabase removed — use postgrest');
  },
};

export default supabase;
