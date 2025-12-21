import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI } from '@google/genai'
import { getScenarioById } from '@/lib/scenarios'

// Initialize Gemini client
const getAI = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY not configured')
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { scenarioId, action, messages, scenarioId: debriefScenarioId } = body

    if (action === 'start') {
      // Create a new session
      const scenario = getScenarioById(scenarioId)
      if (!scenario) {
        return NextResponse.json({ error: 'Scenario not found' }, { status: 404 })
      }

      // For now, return session config
      // Real-time audio streaming requires WebSocket which Next.js API routes don't support
      // In production, you'd use a separate WebSocket server or Vercel Edge Functions
      return NextResponse.json({
        sessionId: `session_${Date.now()}`,
        scenario: {
          id: scenario.id,
          title: scenario.title,
          persona_type: scenario.persona_type,
        },
        status: 'created',
        message: 'Session created. Use WebSocket for real-time audio.',
      })
    }

    if (action === 'debrief') {
      // Generate debrief using Gemini
      const scenario = getScenarioById(debriefScenarioId || scenarioId)

      const conversationText = (messages || [])
        .map((m: { role: string; content: string }) => `${m.role}: ${m.content}`)
        .join('\n')

      const debriefPrompt = `
You are a sales coach reviewing a practice call. The salesperson was trying to get a meeting/commitment from a ${scenario?.persona_type || 'healthcare professional'}.

Conversation:
${conversationText}

Please provide a debrief in this exact JSON format:
{
  "scores": {
    "first_20s": <0-10>,
    "discovery": <0-10>,
    "credibility": <0-10>,
    "interruptions": <0-10>,
    "micro_commit": <0-10>
  },
  "brutal_truths": ["<truth1>", "<truth2>", "<truth3>"],
  "muscle_memory": [
    {"instead_of": "<bad phrase>", "say": "<better phrase>"}
  ],
  "perfect_opener": "<ideal 15-second opener>"
}

Be harsh but constructive. Focus on discovery questions, avoiding pitches, and earning micro-commitments.
`

      try {
        const ai = getAI()
        const result = await ai.models.generateContent({
          model: 'gemini-2.0-flash',
          contents: debriefPrompt,
        })
        const responseText = result.text || ''

        // Parse JSON from response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          return NextResponse.json(JSON.parse(jsonMatch[0]))
        }
      } catch (aiError) {
        console.error('Gemini API error:', aiError)
        // Fall through to return simulated response
      }

      // Return simulated debrief if API fails
      return NextResponse.json({
        scores: {
          first_20s: 5,
          discovery: 4,
          credibility: 5,
          interruptions: 4,
          micro_commit: 3,
        },
        brutal_truths: [
          "Configure GEMINI_API_KEY for real AI feedback",
          "Practice mode active - scores are simulated",
          "Add your API key to .env.local",
        ],
        muscle_memory: [
          { instead_of: "Demo mode", say: "Configure API for real feedback" }
        ],
        perfect_opener: "Add your Gemini API key for personalized coaching feedback."
      })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('Session API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// For real-time audio, we'll need a WebSocket approach
// This is a placeholder for the text-based interaction
export async function GET(request: NextRequest) {
  return NextResponse.json({
    message: 'SalesDojo Session API',
    endpoints: {
      'POST /api/session': {
        'action: start': 'Create new practice session',
        'action: debrief': 'Get AI-generated debrief scores',
      }
    }
  })
}
