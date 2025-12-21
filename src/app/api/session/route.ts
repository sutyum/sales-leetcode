import { NextRequest, NextResponse } from 'next/server'
import { GoogleGenAI } from '@google/genai'
import { createClient } from '@supabase/supabase-js'
import { getScenarioById } from '@/lib/scenarios'

// Create non-typed Supabase client for API routes
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
                        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || ''
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null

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
    const { scenarioId, action, messages, scenarioId: debriefScenarioId, userId, sessionId: existingSessionId } = body

    if (action === 'start') {
      // Create a new session
      const scenario = await getScenarioById(scenarioId)
      if (!scenario) {
        return NextResponse.json({ error: 'Scenario not found' }, { status: 404 })
      }

      let sessionId = `session_${Date.now()}`

      // Try to create session in Supabase
      if (supabase && userId) {
        const { data: session, error } = await supabase
          .from('sessions')
          .insert({
            user_id: userId,
            scenario_id: scenarioId,
          })
          .select()
          .single()

        if (!error && session) {
          sessionId = session.id
        }
      }

      return NextResponse.json({
        sessionId,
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
      const scenario = await getScenarioById(debriefScenarioId || scenarioId)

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
    "discovery_quality": <0-10>,
    "credibility": <0-10>,
    "call_control": <0-10>,
    "objection_handling": <0-10>,
    "next_step_clarity": <0-10>
  },
  "things_done_well": ["<item1>", "<item2>", "<item3>"],
  "corrections": [
    {"instead_of": "<bad phrase>", "say": "<better phrase>"}
  ],
  "suggested_questions": ["<question1>", "<question2>", "<question3>", "<question4>", "<question5>"],
  "redo_script": "<ideal 60-second opener>",
  "suggested_next_step": "<lowest-friction next step for this persona>"
}

Be harsh but constructive. Focus on discovery questions, avoiding pitches, and earning micro-commitments.
`

      const ai = getAI()
      const result = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: debriefPrompt,
      })
      const responseText = result.text || ''

      // Parse JSON from response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        return NextResponse.json({ error: 'Failed to parse debrief response' }, { status: 500 })
      }

      const debrief = JSON.parse(jsonMatch[0])

      // Save to Supabase if session exists
      if (supabase && existingSessionId) {
        const scores = debrief.scores || {}
        const total = (scores.discovery_quality || 0) +
                      (scores.credibility || 0) +
                      (scores.call_control || 0) +
                      (scores.objection_handling || 0) +
                      (scores.next_step_clarity || 0)

        await supabase.from('scores').insert({
          session_id: existingSessionId,
          discovery_quality: scores.discovery_quality,
          credibility: scores.credibility,
          call_control: scores.call_control,
          objection_handling: scores.objection_handling,
          next_step_clarity: scores.next_step_clarity,
          total,
          things_done_well: debrief.things_done_well || [],
          corrections: debrief.corrections || [],
          suggested_questions: debrief.suggested_questions || [],
          redo_script: debrief.redo_script || '',
          suggested_next_step: debrief.suggested_next_step || '',
        })
      }

      return NextResponse.json(debrief)
    }

    if (action === 'end') {
      // End session and record outcome
      const { outcome, transcript } = body

      if (supabase && existingSessionId) {
        await supabase
          .from('sessions')
          .update({
            ended_at: new Date().toISOString(),
            outcome,
            transcript,
          })
          .eq('id', existingSessionId)

        // Update user stats
        if (userId) {
          await supabase.rpc('record_outcome', {
            p_session_id: existingSessionId,
            p_outcome: outcome
          })
        }
      }

      return NextResponse.json({ success: true })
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
export async function GET() {
  return NextResponse.json({
    message: 'SalesDojo Session API',
    endpoints: {
      'POST /api/session': {
        'action: start': 'Create new practice session',
        'action: debrief': 'Get AI-generated debrief scores',
        'action: end': 'End session and record outcome',
      }
    }
  })
}
