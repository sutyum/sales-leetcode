import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
                        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || ''

// Create client only if credentials are available
let supabase: SupabaseClient<Database> | null = null

if (supabaseUrl && supabaseAnonKey) {
  supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)
}

export { supabase }

// Re-export types for convenience
export type { Database }
export type Tables = Database['public']['Tables']
export type ScenarioRow = Tables['scenarios']['Row']
export type UserProfileRow = Tables['user_profiles']['Row']
export type SessionRow = Tables['sessions']['Row']
export type ScoreRow = Tables['scores']['Row']
export type MessageRow = Tables['messages']['Row']
