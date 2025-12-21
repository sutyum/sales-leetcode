'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { getScenarioById, ScenarioConfig } from '@/lib/scenarios'

// Create non-typed Supabase client for this page
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
                        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || ''
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

interface DebreifData {
  scenarioId: string
  outcome: 'WIN' | 'KO' | 'ABANDONED'
  messages: { role: string; content: string }[]
  reason?: string
  commitment?: string
}

interface Score {
  discovery_quality: number
  credibility: number
  call_control: number
  objection_handling: number
  next_step_clarity: number
  total: number
}

interface Feedback {
  things_done_well: string[]
  corrections: { instead_of: string; say: string }[]
  suggested_questions: string[]
  redo_script: string
  suggested_next_step: string
}

export default function DebriefPage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params.sessionId as string

  const [data, setData] = useState<DebreifData | null>(null)
  const [scenario, setScenario] = useState<ScenarioConfig | null>(null)
  const [score, setScore] = useState<Score | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadDebriefData()
  }, [sessionId])

  const loadDebriefData = async () => {
    setLoading(true)

    // Try to load from Supabase first
    if (supabase) {
      const { data: sessionData } = await supabase
        .from('sessions')
        .select('*, scores(*)')
        .eq('id', sessionId)
        .single()

      if (sessionData) {
        setData({
          scenarioId: sessionData.scenario_id || '',
          outcome: sessionData.outcome || 'ABANDONED',
          messages: [],
        })

        // Load scenario
        if (sessionData.scenario_id) {
          const scenarioData = await getScenarioById(sessionData.scenario_id)
          setScenario(scenarioData)
        }

        // Load scores if available
        const scores = sessionData.scores as any[] | null
        if (scores && scores.length > 0) {
          const scoreData = scores[0]
          setScore({
            discovery_quality: scoreData.discovery_quality || 0,
            credibility: scoreData.credibility || 0,
            call_control: scoreData.call_control || 0,
            objection_handling: scoreData.objection_handling || 0,
            next_step_clarity: scoreData.next_step_clarity || 0,
            total: scoreData.total || 0,
          })

          setFeedback({
            things_done_well: (scoreData.things_done_well as string[]) || [],
            corrections: (scoreData.corrections as { instead_of: string; say: string }[]) || [],
            suggested_questions: (scoreData.suggested_questions as string[]) || [],
            redo_script: scoreData.redo_script || '',
            suggested_next_step: scoreData.suggested_next_step || '',
          })
        }

        setLoading(false)
        return
      }
    }

    // Fallback to localStorage
    const savedData = localStorage.getItem(`debrief_${sessionId}`)
    if (savedData) {
      const parsed = JSON.parse(savedData)
      setData(parsed)

      // Load scenario
      if (parsed.scenarioId) {
        const scenarioData = await getScenarioById(parsed.scenarioId)
        setScenario(scenarioData)
      }

      // Check for saved scores
      const savedScores = localStorage.getItem(`scores_${sessionId}`)
      if (savedScores) {
        const parsedScores = JSON.parse(savedScores)
        setScore(parsedScores.score)
        setFeedback(parsedScores.feedback)
      }

      // Update user stats
      updateUserStats(parsed.outcome, parsed.scenarioId)
    }

    setLoading(false)
  }

  const updateUserStats = async (outcome: string, scenarioId: string) => {
    // Try Supabase first
    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        // Call the record_outcome function
        await supabase.rpc('record_outcome', {
          p_session_id: sessionId,
          p_outcome: outcome
        })
        return
      }
    }

    // Fallback to localStorage
    const stats = JSON.parse(localStorage.getItem('dojo_stats') || '{"streak_count":0,"rank":"E","total_wins":0,"total_losses":0}')
    const history = JSON.parse(localStorage.getItem('dojo_history') || '[]')

    if (outcome === 'WIN') {
      stats.total_wins++
      stats.streak_count++
    } else {
      stats.total_losses++
    }

    // Rank up logic
    const totalGames = stats.total_wins + stats.total_losses
    const winRate = stats.total_wins / totalGames
    if (totalGames >= 10 && winRate >= 0.7) stats.rank = 'A'
    else if (totalGames >= 8 && winRate >= 0.6) stats.rank = 'B'
    else if (totalGames >= 5 && winRate >= 0.5) stats.rank = 'C'
    else if (totalGames >= 3 && winRate >= 0.4) stats.rank = 'D'

    stats.last_practice_date = new Date().toISOString()

    // Add to history
    history.push({
      scenarioId,
      outcome,
      score: score?.total || 0,
      date: new Date().toISOString()
    })

    localStorage.setItem('dojo_stats', JSON.stringify(stats))
    localStorage.setItem('dojo_history', JSON.stringify(history.slice(-50)))
  }

  const handleGoAgain = () => {
    if (data?.scenarioId) {
      router.push(`/battle/${data.scenarioId}`)
    } else {
      router.push('/lobby')
    }
  }

  const handleBackToLobby = () => {
    router.push('/lobby')
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-dojo-bg flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin text-4xl mb-4">🥊</div>
          <p className="text-gray-400">Loading debrief...</p>
        </div>
      </main>
    )
  }

  if (!data) {
    return (
      <main className="min-h-screen bg-dojo-bg flex flex-col items-center justify-center p-4">
        <p className="text-gray-400 mb-4">Session not found</p>
        <button
          onClick={handleBackToLobby}
          className="px-6 py-2 bg-dojo-orange text-white rounded-lg"
        >
          Back to Lobby
        </button>
      </main>
    )
  }

  const isWin = data.outcome === 'WIN'

  return (
    <main className="min-h-screen bg-dojo-bg p-4 pb-32">
      <div className="max-w-lg mx-auto">
        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold mb-4">
            Sales<span className="text-dojo-orange">Dojo</span>
          </h1>

          {/* Outcome Badge */}
          <div className={`inline-block px-8 py-3 rounded-lg border-2 mb-4 ${
            isWin
              ? 'bg-dojo-green/20 border-dojo-green text-dojo-green'
              : 'bg-dojo-red/20 border-dojo-red text-dojo-red'
          }`}>
            <p className="text-2xl font-bold">
              {isWin ? 'WIN' : 'KNOCKED OUT'}
            </p>
          </div>

          {/* Score */}
          {score && (
            <div className="mb-6">
              <p className="text-6xl font-bold text-white">
                {score.total}
                <span className="text-2xl text-gray-400"> / 50</span>
              </p>
            </div>
          )}
        </div>

        {/* Score Breakdown */}
        {score && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-gray-400 text-sm mb-3 font-medium">SCORE BREAKDOWN</h3>
            <div className="space-y-3">
              {[
                { label: 'Discovery quality', value: score.discovery_quality },
                { label: 'Credibility', value: score.credibility },
                { label: 'Call control', value: score.call_control },
                { label: 'Objection handling', value: score.objection_handling },
                { label: 'Next-step clarity', value: score.next_step_clarity },
              ].map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className="text-gray-300">{item.label}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          item.value >= 7 ? 'bg-dojo-green' :
                          item.value >= 4 ? 'bg-yellow-500' : 'bg-dojo-red'
                        }`}
                        style={{ width: `${item.value * 10}%` }}
                      />
                    </div>
                    <span className="text-white font-mono w-6">{item.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Things Done Well */}
        {feedback && feedback.things_done_well.length > 0 && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-dojo-green text-sm mb-3 font-bold flex items-center gap-2">
              <span>✅</span> THINGS DONE WELL
            </h3>
            <ul className="space-y-2">
              {feedback.things_done_well.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-gray-300">
                  <span className="text-dojo-green">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Corrections */}
        {feedback && feedback.corrections.length > 0 && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-dojo-orange text-sm mb-3 font-bold flex items-center gap-2">
              <span>💪</span> CORRECTIONS
            </h3>
            <div className="space-y-4">
              {feedback.corrections.map((item, idx) => (
                <div key={idx} className="space-y-1">
                  <p className="text-gray-500 text-sm">
                    <span className="text-gray-400">Instead of:</span> "{item.instead_of}"
                  </p>
                  <p className="text-dojo-green">
                    <span className="text-gray-400">Say:</span> "{item.say}"
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Suggested Questions */}
        {feedback && feedback.suggested_questions.length > 0 && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-blue-400 text-sm mb-3 font-bold flex items-center gap-2">
              <span>❓</span> QUESTIONS YOU SHOULD HAVE ASKED
            </h3>
            <ul className="space-y-2">
              {feedback.suggested_questions.map((question, idx) => (
                <li key={idx} className="flex items-start gap-2 text-gray-300">
                  <span className="text-blue-400">{idx + 1}.</span>
                  {question}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Redo Script */}
        {feedback && feedback.redo_script && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6 border border-dojo-green/30">
            <h3 className="text-dojo-green text-sm mb-3 font-bold flex items-center gap-2">
              <span>✨</span> REDO SCRIPT (FIRST 60 SECONDS)
            </h3>
            <p className="text-white italic">"{feedback.redo_script}"</p>
          </div>
        )}

        {/* Suggested Next Step */}
        {feedback && feedback.suggested_next_step && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-purple-400 text-sm mb-3 font-bold flex items-center gap-2">
              <span>🎯</span> SUGGESTED NEXT STEP
            </h3>
            <p className="text-gray-300">{feedback.suggested_next_step}</p>
          </div>
        )}

        {/* Scenario Info */}
        {scenario && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <div className="flex items-center gap-3">
              <span className="text-2xl">{scenario.icon}</span>
              <div>
                <p className="text-gray-400 text-xs">Scenario</p>
                <p className="text-white font-bold">{scenario.title}</p>
              </div>
            </div>
          </div>
        )}

        {/* No scores message */}
        {!score && (
          <div className="bg-dojo-card rounded-xl p-6 mb-6 text-center">
            <p className="text-gray-400 mb-2">No detailed scores available.</p>
            <p className="text-sm text-gray-500">
              Say "DEBRIEF" during your next call to get AI-generated feedback.
            </p>
          </div>
        )}
      </div>

      {/* Fixed Bottom Actions */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-dojo-bg via-dojo-bg to-transparent">
        <div className="max-w-lg mx-auto flex gap-3">
          <button
            onClick={handleBackToLobby}
            className="flex-1 py-4 bg-dojo-card border border-gray-600 text-white font-bold rounded-xl transition hover:border-gray-500"
          >
            BACK TO LOBBY
          </button>
          <button
            onClick={handleGoAgain}
            className="flex-1 py-4 bg-dojo-orange hover:bg-dojo-orangeHover text-white font-bold rounded-xl transition"
          >
            GO AGAIN
          </button>
        </div>
      </div>
    </main>
  )
}
