// Supabase Project Configuration
// This file is auto-generated and provides Supabase connection info

export const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID || 'znkjr76kzx4hao4cfxi6cwpneckekaxefoikkeup4txwfbcncmeq';
export const publicAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpua2pyNzZreng0aGFvNGNmeGk2Y3dwbmVja2VrYXhlZm9pa2tldXA0dHh3ZmJjbmNtZXEiLCJyb2xlIjoiYW5vbiIsImlhdCI6MTY0MjQ5MDAwMCwiZXhwIjoxOTU4MDY2MDAwfQ.demo_key';

// Supabase service configuration
export const supabaseUrl = `https://${projectId}.supabase.co`;
export const supabaseServiceKey = import.meta.env.VITE_SUPABASE_SERVICE_KEY;

// API endpoints
export const MAKE_SERVER_BASE_URL = `${supabaseUrl}/functions/v1/make-server-16fff41c`;

/**
 * Get authorization header for API requests
 */
export function getAuthHeader() {
  return {
    'Authorization': `Bearer ${publicAnonKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Get API endpoint URL
 */
export function getApiUrl(path: string) {
  return `${MAKE_SERVER_BASE_URL}${path}`;
}
