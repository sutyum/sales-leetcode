import { supabase, ScenarioRow } from './supabase'

export interface ScenarioConfig {
  id: string
  title: string
  subtitle: string
  description: string
  persona_type: 'gynae' | 'lab_director' | 'procurement' | 'pathologist' | 'coo'
  difficulty: 1 | 2 | 3 | 4 | 5
  icon: string
  systemPrompt: string
}

// Convert database row to ScenarioConfig
function rowToScenario(row: ScenarioRow): ScenarioConfig {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    persona_type: row.persona_type,
    difficulty: row.difficulty as 1 | 2 | 3 | 4 | 5,
    icon: row.icon,
    systemPrompt: row.system_prompt,
  }
}

// Fetch all scenarios from database
export async function getScenarios(): Promise<ScenarioConfig[]> {
  if (!supabase) {
    console.error('Supabase client not initialized')
    return []
  }

  const { data, error } = await supabase
    .from('scenarios')
    .select('*')
    .order('difficulty', { ascending: true })

  if (error) {
    console.error('Error fetching scenarios:', error)
    return []
  }

  return data.map(rowToScenario)
}

// Fetch a single scenario by ID
export async function getScenarioById(id: string): Promise<ScenarioConfig | null> {
  if (!supabase) {
    console.error('Supabase client not initialized')
    return null
  }

  const { data, error } = await supabase
    .from('scenarios')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    console.error('Error fetching scenario:', error)
    return null
  }

  return rowToScenario(data)
}

// Fetch a random scenario
export async function getRandomScenario(): Promise<ScenarioConfig | null> {
  const scenarios = await getScenarios()
  if (scenarios.length === 0) return null
  return scenarios[Math.floor(Math.random() * scenarios.length)]
}
