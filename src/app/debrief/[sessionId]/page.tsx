'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getScenarioById } from '@/lib/scenarios'

interface DebreifData {
  scenarioId: string
  outcome: 'WIN' | 'KO' | 'ABANDONED'
  messages: { role: string; content: string }[]
  reason?: string
  commitment?: string
}

interface Score {
  first_20s: number
  discovery: number
  credibility: number
  interruptions: number
  micro_commit: number
  total: number
}

interface Feedback {
  brutal_truths: string[]
  muscle_memory: { instead_of: string; say: string }[]
  perfect_opener: string
}

export default function DebriefPage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params.sessionId as string

  const [data, setData] = useState<DebreifData | null>(null)
  const [score, setScore] = useState<Score | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Load session data from localStorage
    const savedData = localStorage.getItem(`debrief_${sessionId}`)
    if (savedData) {
      const parsed = JSON.parse(savedData)
      setData(parsed)

      // Generate scores (in production, this comes from Gemini DEBRIEF mode)
      generateScores(parsed)
    }
    setLoading(false)
  }, [sessionId])

  const generateScores = (sessionData: DebreifData) => {
    // Simulated scoring - in production, Gemini would grade this
    const isWin = sessionData.outcome === 'WIN'
    const messageCount = sessionData.messages?.length || 0

    const scores: Score = {
      first_20s: isWin ? Math.floor(Math.random() * 3) + 7 : Math.floor(Math.random() * 4) + 2,
      discovery: isWin ? Math.floor(Math.random() * 3) + 6 : Math.floor(Math.random() * 4) + 1,
      credibility: isWin ? Math.floor(Math.random() * 3) + 6 : Math.floor(Math.random() * 4) + 2,
      interruptions: isWin ? Math.floor(Math.random() * 3) + 5 : Math.floor(Math.random() * 4) + 2,
      micro_commit: isWin ? Math.floor(Math.random() * 3) + 7 : Math.floor(Math.random() * 3),
      total: 0
    }

    scores.total = Number(((scores.first_20s + scores.discovery + scores.credibility + scores.interruptions + scores.micro_commit) / 5).toFixed(1))

    setScore(scores)

    // Generate feedback
    const feedbackData: Feedback = {
      brutal_truths: isWin ? [
        "You held attention but could've asked sharper discovery questions.",
        "Good recovery after the first objection.",
        "Your micro-commitment ask was specific - that's rare."
      ] : [
        "You pitched the product immediately - that's a death sentence.",
        "You didn't ask about their current TAT or pain points.",
        "When they said 'not interested', you didn't pivot to a question."
      ],
      muscle_memory: isWin ? [
        { instead_of: "I'd like to share...", say: "Quick question - do you send out or run in-house?" },
        { instead_of: "Our solution offers...", say: "What's your biggest headache with screening today?" }
      ] : [
        { instead_of: "Can I tell you about our product?", say: "What's your biggest pain point right now?" },
        { instead_of: "We have a great solution...", say: "Are you currently sending out for screening?" },
        { instead_of: "Let me explain our features...", say: "How many ANC patients do you see weekly?" }
      ],
      perfect_opener: "Hi Dr. [Name], quick question - are you currently running first-trimester screening in-house or sending out? I ask because we're seeing labs cut TAT from 5 days to same-day, and I wanted to see if that's relevant for you. 30 seconds to explain?"
    }

    setFeedback(feedbackData)

    // Update user stats
    updateUserStats(sessionData.outcome, scores.total, sessionData.scenarioId)
  }

  const updateUserStats = (outcome: string, totalScore: number, scenarioId: string) => {
    // Update localStorage stats
    const stats = JSON.parse(localStorage.getItem('dojo_stats') || '{"streak":0,"rank":"E","totalWins":0,"totalLosses":0}')
    const history = JSON.parse(localStorage.getItem('dojo_history') || '[]')

    if (outcome === 'WIN') {
      stats.totalWins++
      stats.streak++
    } else {
      stats.totalLosses++
      // Don't break streak on first loss, but reset after 2 consecutive
    }

    // Rank up logic
    const totalGames = stats.totalWins + stats.totalLosses
    const winRate = stats.totalWins / totalGames
    if (totalGames >= 10 && winRate >= 0.7) stats.rank = 'A'
    else if (totalGames >= 8 && winRate >= 0.6) stats.rank = 'B'
    else if (totalGames >= 5 && winRate >= 0.5) stats.rank = 'C'
    else if (totalGames >= 3 && winRate >= 0.4) stats.rank = 'D'

    stats.last_practice_date = new Date().toISOString()

    // Add to history
    history.push({
      scenarioId,
      outcome,
      score: totalScore,
      date: new Date().toISOString()
    })

    localStorage.setItem('dojo_stats', JSON.stringify(stats))
    localStorage.setItem('dojo_history', JSON.stringify(history.slice(-50))) // Keep last 50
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
        <p className="text-gray-400">Loading debrief...</p>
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

  const scenario = getScenarioById(data.scenarioId)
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
                <span className="text-2xl text-gray-400"> / 10</span>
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
                { label: 'First 20 seconds', value: score.first_20s },
                { label: 'Discovery sharpness', value: score.discovery },
                { label: 'Credibility under pressure', value: score.credibility },
                { label: 'Handling interruptions', value: score.interruptions },
                { label: 'Micro-commitment quality', value: score.micro_commit },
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

        {/* Brutal Truths */}
        {feedback && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-dojo-red text-sm mb-3 font-bold flex items-center gap-2">
              <span>💀</span> BRUTAL TRUTHS
            </h3>
            <ul className="space-y-2">
              {feedback.brutal_truths.map((truth, idx) => (
                <li key={idx} className="flex items-start gap-2 text-gray-300">
                  <span className="text-dojo-red">•</span>
                  {truth}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Muscle Memory */}
        {feedback && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6">
            <h3 className="text-dojo-orange text-sm mb-3 font-bold flex items-center gap-2">
              <span>💪</span> MUSCLE MEMORY (FIX IT)
            </h3>
            <div className="space-y-4">
              {feedback.muscle_memory.map((item, idx) => (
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

        {/* Perfect Opener */}
        {feedback && (
          <div className="bg-dojo-card rounded-xl p-4 mb-6 border border-dojo-green/30">
            <h3 className="text-dojo-green text-sm mb-3 font-bold flex items-center gap-2">
              <span>✨</span> PERFECT FIRST 15 SECONDS
            </h3>
            <p className="text-white italic">"{feedback.perfect_opener}"</p>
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
