import { createClient } from '@supabase/supabase-js';
import { projectId, publicAnonKey } from '/utils/supabase/info';

// Supabase client singleton
export const supabase = createClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey
);

// Database types
export interface DatabaseConnection {
  id: string;
  user_id: string;
  name: string;
  type: 'MSSQL' | 'PostgreSQL' | 'API';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string; // Encrypted
  api_url?: string;
  api_key?: string; // Encrypted
  created_at: string;
  updated_at: string;
}

export interface Dashboard {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  category?: string;
  data_source?: string;
  charts?: any;
  layouts?: any;
  is_favorite: boolean;
  is_template: boolean;
  thumbnail?: string;
  created_at: string;
  updated_at: string;
}

export interface SavedQuery {
  id: string;
  user_id: string;
  name: string;
  query_text: string;
  database_id?: string;
  created_at: string;
}

export interface ApiConfig {
  id: string;
  user_id: string;
  name: string;
  base_url: string;
  api_key?: string; // Encrypted
  headers?: any;
  created_at: string;
}
