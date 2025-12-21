-- SalesDojo Database Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- SCENARIOS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS scenarios (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  description TEXT NOT NULL,
  persona_type TEXT NOT NULL CHECK (persona_type IN ('gynae', 'lab_director', 'procurement', 'pathologist', 'coo')),
  difficulty INTEGER NOT NULL CHECK (difficulty >= 1 AND difficulty <= 5),
  icon TEXT NOT NULL,
  system_prompt TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- USER PROFILES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  rank TEXT NOT NULL DEFAULT 'E' CHECK (rank IN ('E', 'D', 'C', 'B', 'A', 'S')),
  streak_count INTEGER NOT NULL DEFAULT 0,
  total_wins INTEGER NOT NULL DEFAULT 0,
  total_losses INTEGER NOT NULL DEFAULT 0,
  last_practice_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SESSIONS TABLE (Practice Sessions)
-- ============================================
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  scenario_id TEXT REFERENCES scenarios(id) ON DELETE SET NULL,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  ended_at TIMESTAMP WITH TIME ZONE,
  outcome TEXT CHECK (outcome IN ('WIN', 'KO', 'ABANDONED')),
  transcript TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SCORES TABLE (Debrief Scores)
-- ============================================
CREATE TABLE IF NOT EXISTS scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  discovery_quality INTEGER CHECK (discovery_quality >= 0 AND discovery_quality <= 10),
  credibility INTEGER CHECK (credibility >= 0 AND credibility <= 10),
  call_control INTEGER CHECK (call_control >= 0 AND call_control <= 10),
  objection_handling INTEGER CHECK (objection_handling >= 0 AND objection_handling <= 10),
  next_step_clarity INTEGER CHECK (next_step_clarity >= 0 AND next_step_clarity <= 10),
  total INTEGER CHECK (total >= 0 AND total <= 50),
  things_done_well JSONB DEFAULT '[]'::jsonb,
  corrections JSONB DEFAULT '[]'::jsonb,
  suggested_questions JSONB DEFAULT '[]'::jsonb,
  redo_script TEXT,
  suggested_next_step TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- MESSAGES TABLE (Conversation Log)
-- ============================================
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'ai', 'coach')),
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SESSION HISTORY VIEW (for lobby display)
-- ============================================
CREATE OR REPLACE VIEW session_history AS
SELECT
  s.id,
  s.user_id,
  s.scenario_id,
  s.outcome,
  sc.total as score,
  s.started_at,
  s.ended_at
FROM sessions s
LEFT JOIN scores sc ON sc.session_id = s.id
WHERE s.outcome IS NOT NULL;

-- ============================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Scenarios: Public read access
CREATE POLICY "Scenarios are publicly readable" ON scenarios
  FOR SELECT USING (true);

-- User Profiles: Users can only access their own profile
CREATE POLICY "Users can view own profile" ON user_profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON user_profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON user_profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Sessions: Users can only access their own sessions
CREATE POLICY "Users can view own sessions" ON sessions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own sessions" ON sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own sessions" ON sessions
  FOR UPDATE USING (auth.uid() = user_id);

-- Scores: Users can access scores for their sessions
CREATE POLICY "Users can view own scores" ON scores
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM sessions
      WHERE sessions.id = scores.session_id
      AND sessions.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own scores" ON scores
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM sessions
      WHERE sessions.id = scores.session_id
      AND sessions.user_id = auth.uid()
    )
  );

-- Messages: Users can access messages for their sessions
CREATE POLICY "Users can view own messages" ON messages
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM sessions
      WHERE sessions.id = messages.session_id
      AND sessions.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own messages" ON messages
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM sessions
      WHERE sessions.id = messages.session_id
      AND sessions.user_id = auth.uid()
    )
  );

-- ============================================
-- FUNCTIONS
-- ============================================

-- Function to create user profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to auto-create profile on user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to update streak on practice
CREATE OR REPLACE FUNCTION public.update_streak(p_user_id UUID)
RETURNS void AS $$
DECLARE
  v_last_practice DATE;
  v_today DATE := CURRENT_DATE;
BEGIN
  SELECT last_practice_date INTO v_last_practice
  FROM user_profiles WHERE id = p_user_id;

  IF v_last_practice IS NULL OR v_last_practice < v_today - INTERVAL '1 day' THEN
    -- Reset streak if more than 1 day gap
    UPDATE user_profiles
    SET streak_count = 1, last_practice_date = v_today, updated_at = NOW()
    WHERE id = p_user_id;
  ELSIF v_last_practice = v_today - INTERVAL '1 day' THEN
    -- Increment streak if consecutive day
    UPDATE user_profiles
    SET streak_count = streak_count + 1, last_practice_date = v_today, updated_at = NOW()
    WHERE id = p_user_id;
  END IF;
  -- If same day, do nothing
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to record session outcome
CREATE OR REPLACE FUNCTION public.record_outcome(
  p_session_id UUID,
  p_outcome TEXT
)
RETURNS void AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- Get user_id from session
  SELECT user_id INTO v_user_id FROM sessions WHERE id = p_session_id;

  -- Update session
  UPDATE sessions SET outcome = p_outcome, ended_at = NOW() WHERE id = p_session_id;

  -- Update user stats
  IF p_outcome = 'WIN' THEN
    UPDATE user_profiles SET total_wins = total_wins + 1, updated_at = NOW() WHERE id = v_user_id;
  ELSIF p_outcome = 'KO' THEN
    UPDATE user_profiles SET total_losses = total_losses + 1, updated_at = NOW() WHERE id = v_user_id;
  END IF;

  -- Update streak
  PERFORM update_streak(v_user_id);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_scenario_id ON sessions(scenario_id);
CREATE INDEX IF NOT EXISTS idx_messages_session_id ON messages(session_id);
CREATE INDEX IF NOT EXISTS idx_scores_session_id ON scores(session_id);
