'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { getScenarios, getRandomScenario, ScenarioConfig } from '@/lib/scenarios'

// Create non-typed Supabase client for this page
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
                        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || ''
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

interface UserProfile {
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

interface SessionHistory {
  scenarioId: string
  outcome: 'WIN' | 'KO'
  score: number
}

export default function LobbyPage() {
  const router = useRouter()
  const [scenarios, setScenarios] = useState<ScenarioConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [history, setHistory] = useState<SessionHistory[]>([])
  const [showAllScenarios, setShowAllScenarios] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)

    // Load scenarios from database
    const scenarioData = await getScenarios()
    setScenarios(scenarioData)

    // Try to load user profile and session history from Supabase
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser()

      if (user) {
        // Fetch user profile
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', user.id)
          .single()

        if (profile) {
          setUserProfile(profile)
        }

        // Fetch session history
        const { data: sessions } = await supabase
          .from('session_history')
          .select('*')
          .eq('user_id', user.id)

        if (sessions) {
          setHistory(sessions.map(s => ({
            scenarioId: s.scenario_id || '',
            outcome: s.outcome as 'WIN' | 'KO',
            score: s.score || 0
          })))
        }
      }
    }

    // Fallback to localStorage for unauthenticated users
    if (!userProfile) {
      const savedStats = localStorage.getItem('dojo_stats')
      const savedHistory = localStorage.getItem('dojo_history')

      if (savedStats) {
        const stats = JSON.parse(savedStats)
        setUserProfile({
          id: 'local',
          display_name: null,
          rank: stats.rank || 'E',
          streak_count: stats.streak || 0,
          total_wins: stats.totalWins || 0,
          total_losses: stats.totalLosses || 0,
          last_practice_date: null,
          created_at: null,
          updated_at: null,
        })
      }
      if (savedHistory) {
        setHistory(JSON.parse(savedHistory))
      }
    }

    setLoading(false)
  }

  const handleQuickStart = async () => {
    const scenario = await getRandomScenario()
    if (scenario) {
      router.push(`/battle/${scenario.id}`)
    }
  }

  const handleSelectScenario = (scenarioId: string) => {
    router.push(`/battle/${scenarioId}`)
  }

  const getScenarioHistory = (scenarioId: string): SessionHistory | null => {
    return history.find(h => h.scenarioId === scenarioId) || null
  }

  const getRankColor = (rank: string) => {
    const colors: Record<string, string> = {
      'E': 'text-gray-400',
      'D': 'text-green-500',
      'C': 'text-blue-400',
      'B': 'text-purple-400',
      'A': 'text-yellow-400',
      'S': 'text-red-500',
    }
    return colors[rank] || 'text-gray-400'
  }

  const stats = userProfile || {
    streak_count: 0,
    rank: 'E' as const,
    total_wins: 0,
    total_losses: 0,
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-dojo-bg flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin text-4xl mb-4">🥊</div>
          <p className="text-gray-400">Loading scenarios...</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-dojo-bg p-4 pb-32">
      {/* Header */}
      <div className="max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">
            Sales<span className="text-dojo-orange">Dojo</span>
          </h1>
          <div className="flex items-center gap-4">
            {stats.streak_count > 0 && (
              <div className="flex items-center gap-1">
                <span className="text-xl">🔥</span>
                <span className="text-dojo-orange font-bold">{stats.streak_count} Day Streak</span>
              </div>
            )}
            <div className={`font-bold ${getRankColor(stats.rank)}`}>
              Class {stats.rank}
              <span className="text-xs text-gray-500 block">
                {stats.rank === 'E' ? 'Rookie' :
                 stats.rank === 'D' ? 'Opener' :
                 stats.rank === 'C' ? 'Closer' :
                 stats.rank === 'B' ? 'Hunter' :
                 stats.rank === 'A' ? 'Elite' : 'Legend'}
              </span>
            </div>
          </div>
        </div>

        {/* Win/Loss Stats */}
        <div className="flex gap-4 mb-6">
          <div className="bg-dojo-card px-4 py-2 rounded-lg flex-1 text-center">
            <span className="text-dojo-green font-bold text-lg">{stats.total_wins}</span>
            <span className="text-gray-400 text-sm ml-1">Wins</span>
          </div>
          <div className="bg-dojo-card px-4 py-2 rounded-lg flex-1 text-center">
            <span className="text-dojo-red font-bold text-lg">{stats.total_losses}</span>
            <span className="text-gray-400 text-sm ml-1">K.O.s</span>
          </div>
        </div>

        {/* Scenarios */}
        {scenarios.length === 0 ? (
          <div className="bg-dojo-card rounded-xl p-6 text-center mb-6">
            <p className="text-gray-400 mb-2">No scenarios found in database.</p>
            <p className="text-sm text-gray-500">Run the SQL scripts in /supabase to set up the database.</p>
          </div>
        ) : (
          <div className="space-y-3 mb-6">
            {(showAllScenarios ? scenarios : scenarios.slice(0, 3)).map((scenario) => {
              const sessionHistory = getScenarioHistory(scenario.id)

              return (
                <button
                  key={scenario.id}
                  onClick={() => handleSelectScenario(scenario.id)}
                  className="w-full bg-dojo-card hover:bg-dojo-cardHover rounded-xl p-4 text-left transition border border-transparent hover:border-dojo-orange/30"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xl">{scenario.icon}</span>
                        <h3 className="font-bold text-white">{scenario.title}</h3>
                      </div>
                      <p className="text-gray-400 text-sm mb-2">{scenario.subtitle}</p>
                      <div className="flex items-center gap-1">
                        <span className="text-gray-500 text-xs">Difficulty:</span>
                        {[...Array(5)].map((_, i) => (
                          <span
                            key={i}
                            className={`text-sm ${i < scenario.difficulty ? 'text-white' : 'text-gray-600'}`}
                          >
                            🥊
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className="ml-4">
                      {sessionHistory ? (
                        sessionHistory.outcome === 'WIN' ? (
                          <div className="text-center">
                            <div className="bg-dojo-green/20 border border-dojo-green text-dojo-green px-3 py-1 rounded text-sm font-bold">
                              WIN
                            </div>
                            <span className="text-xs text-gray-400 mt-1 block">
                              {sessionHistory.score}/10
                            </span>
                            <span className="text-dojo-orange text-xs mt-1 cursor-pointer">REVIEW</span>
                          </div>
                        ) : (
                          <div className="text-center">
                            <div className="bg-dojo-red/20 border border-dojo-red text-dojo-red px-3 py-1 rounded text-sm font-bold">
                              K.O.
                            </div>
                            <span className="text-dojo-orange text-xs mt-1 cursor-pointer">RETRY</span>
                          </div>
                        )
                      ) : (
                        <div className="text-gray-500 text-sm">
                          NEW
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* More Scenarios Link */}
        {scenarios.length > 3 && (
          <button
            onClick={() => setShowAllScenarios(!showAllScenarios)}
            className="w-full text-center text-gray-400 text-sm py-2 hover:text-white transition"
          >
            {showAllScenarios ? 'Show less ↑' : `View all ${scenarios.length} scenarios →`}
          </button>
        )}
      </div>

      {/* Fixed Bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-dojo-bg via-dojo-bg to-transparent">
        <div className="max-w-lg mx-auto">
          <button
            onClick={handleQuickStart}
            disabled={scenarios.length === 0}
            className="w-full py-4 bg-dojo-orange hover:bg-dojo-orangeHover disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-bold text-lg rounded-xl transition shadow-lg shadow-dojo-orange/20"
          >
            ENTER THE RING
            <span className="block text-sm font-normal opacity-80">(Quick Start)</span>
          </button>
        </div>
      </div>
    </main>
  )
}
