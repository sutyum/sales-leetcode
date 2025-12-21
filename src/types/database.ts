export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      scenarios: {
        Row: {
          id: string
          title: string
          subtitle: string
          description: string
          persona_type: 'gynae' | 'lab_director' | 'procurement' | 'pathologist' | 'coo'
          difficulty: number
          icon: string
          system_prompt: string
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id: string
          title: string
          subtitle: string
          description: string
          persona_type: 'gynae' | 'lab_director' | 'procurement' | 'pathologist' | 'coo'
          difficulty: number
          icon: string
          system_prompt: string
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          title?: string
          subtitle?: string
          description?: string
          persona_type?: 'gynae' | 'lab_director' | 'procurement' | 'pathologist' | 'coo'
          difficulty?: number
          icon?: string
          system_prompt?: string
          created_at?: string | null
          updated_at?: string | null
        }
      }
      user_profiles: {
        Row: {
          id: string
          display_name: string | null
          rank: 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
          streak_count: number
          total_wins: number
          total_losses: number
          last_practice_date: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id: string
          display_name?: string | null
          rank?: 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
          streak_count?: number
          total_wins?: number
          total_losses?: number
          last_practice_date?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          display_name?: string | null
          rank?: 'E' | 'D' | 'C' | 'B' | 'A' | 'S'
          streak_count?: number
          total_wins?: number
          total_losses?: number
          last_practice_date?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
      }
      sessions: {
        Row: {
          id: string
          user_id: string | null
          scenario_id: string | null
          started_at: string | null
          ended_at: string | null
          outcome: 'WIN' | 'KO' | 'ABANDONED' | null
          transcript: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          scenario_id?: string | null
          started_at?: string | null
          ended_at?: string | null
          outcome?: 'WIN' | 'KO' | 'ABANDONED' | null
          transcript?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          scenario_id?: string | null
          started_at?: string | null
          ended_at?: string | null
          outcome?: 'WIN' | 'KO' | 'ABANDONED' | null
          transcript?: string | null
          created_at?: string | null
        }
      }
      scores: {
        Row: {
          id: string
          session_id: string | null
          discovery_quality: number | null
          credibility: number | null
          call_control: number | null
          objection_handling: number | null
          next_step_clarity: number | null
          total: number | null
          things_done_well: Json | null
          corrections: Json | null
          suggested_questions: Json | null
          redo_script: string | null
          suggested_next_step: string | null
          created_at: string | null
        }
        Insert: {
          id?: string
          session_id?: string | null
          discovery_quality?: number | null
          credibility?: number | null
          call_control?: number | null
          objection_handling?: number | null
          next_step_clarity?: number | null
          total?: number | null
          things_done_well?: Json | null
          corrections?: Json | null
          suggested_questions?: Json | null
          redo_script?: string | null
          suggested_next_step?: string | null
          created_at?: string | null
        }
        Update: {
          id?: string
          session_id?: string | null
          discovery_quality?: number | null
          credibility?: number | null
          call_control?: number | null
          objection_handling?: number | null
          next_step_clarity?: number | null
          total?: number | null
          things_done_well?: Json | null
          corrections?: Json | null
          suggested_questions?: Json | null
          redo_script?: string | null
          suggested_next_step?: string | null
          created_at?: string | null
        }
      }
      messages: {
        Row: {
          id: string
          session_id: string | null
          role: 'user' | 'ai' | 'coach'
          content: string
          created_at: string | null
        }
        Insert: {
          id?: string
          session_id?: string | null
          role: 'user' | 'ai' | 'coach'
          content: string
          created_at?: string | null
        }
        Update: {
          id?: string
          session_id?: string | null
          role?: 'user' | 'ai' | 'coach'
          content?: string
          created_at?: string | null
        }
      }
    }
    Views: {
      session_history: {
        Row: {
          id: string | null
          user_id: string | null
          scenario_id: string | null
          outcome: 'WIN' | 'KO' | 'ABANDONED' | null
          score: number | null
          started_at: string | null
          ended_at: string | null
        }
      }
    }
    Functions: {
      update_streak: {
        Args: { p_user_id: string }
        Returns: void
      }
      record_outcome: {
        Args: { p_session_id: string; p_outcome: string }
        Returns: void
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}
