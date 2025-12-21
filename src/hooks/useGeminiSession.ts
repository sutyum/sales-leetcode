'use client'

import { useState, useCallback, useRef } from 'react'
import { getScenarioById, type ScenarioConfig } from '@/lib/scenarios'

interface Message {
  role: 'user' | 'ai'
  content: string
  timestamp: Date
}

interface UseGeminiSessionReturn {
  messages: Message[]
  isConnected: boolean
  isProcessing: boolean
  error: string | null
  connect: (scenarioId: string) => Promise<void>
  sendMessage: (text: string) => Promise<string>
  disconnect: () => void
  scenario: ScenarioConfig | null
}

// Simulated AI responses based on scenario and user input
function generateAIResponse(
  scenario: ScenarioConfig,
  userMessage: string,
  messageCount: number
): { text: string; shouldEnd: boolean; isWin: boolean } {
  const input = userMessage.toLowerCase()

  // Check for pitch (immediate fail)
  if (
    input.includes('our product') ||
    input.includes('we offer') ||
    input.includes('features') ||
    input.includes('can i tell you about')
  ) {
    return {
      text: "Don't care. Bye.",
      shouldEnd: true,
      isWin: false,
    }
  }

  // Check for weak openers
  if (
    input.includes('do you have time') ||
    input.includes('is this a good time') ||
    input.includes('can i have a moment')
  ) {
    return {
      text: "No. WhatsApp. Bye.",
      shouldEnd: true,
      isWin: false,
    }
  }

  // Check for good discovery questions
  const goodQuestions = [
    'send out',
    'in-house',
    'tat',
    'turnaround',
    'how many patients',
    'pain point',
    'biggest challenge',
    'current workflow',
    'anc patients',
    'screening',
  ]

  const isGoodQuestion = goodQuestions.some(q => input.includes(q))

  if (isGoodQuestion) {
    // Reward with a small detail
    const responses = [
      "We send out to a reference lab. Takes 5 days usually. Why do you ask?",
      "About 40-50 ANC patients a week need screening. What's your point?",
      "TAT is the biggest problem. Patients complain constantly. So?",
      "We've been with our current vendor 3 years. Why should I change?",
      "Staff training is my main concern. They barely manage what we have.",
    ]
    return {
      text: responses[Math.floor(Math.random() * responses.length)],
      shouldEnd: false,
      isWin: false,
    }
  }

  // Check for micro-commitment ask
  const commitmentPatterns = [
    'whatsapp',
    '15 minutes',
    '15 min',
    'quick call',
    'brief meeting',
    'validation deck',
    'pilot',
    'send you',
  ]

  const hasCommitmentAsk = commitmentPatterns.some(p => input.includes(p))

  if (hasCommitmentAsk && messageCount > 3) {
    // If they've earned it through good questions, might grant
    if (Math.random() > 0.4) {
      return {
        text: "Fine. Send WhatsApp: 3 bullets, price range, TAT. I'll look when free.",
        shouldEnd: true,
        isWin: true,
      }
    }
  }

  // Default impatient responses
  const defaultResponses = [
    "I don't have time for this. What's your point?",
    "Get to the point. I have patients waiting.",
    "Why are you calling? I didn't ask for this.",
    "We're not looking. Already have a vendor.",
    "Email me. I don't do phone calls.",
    "What do you actually want from me?",
  ]

  // After several turns, try to end the call
  if (messageCount > 5 && Math.random() > 0.6) {
    return {
      text: "I have to go. Send email if you must. Bye.",
      shouldEnd: true,
      isWin: false,
    }
  }

  return {
    text: defaultResponses[Math.floor(Math.random() * defaultResponses.length)],
    shouldEnd: false,
    isWin: false,
  }
}

export function useGeminiSession(): UseGeminiSessionReturn {
  const [messages, setMessages] = useState<Message[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scenario, setScenario] = useState<ScenarioConfig | null>(null)

  const messageCountRef = useRef(0)

  const connect = useCallback(async (scenarioId: string) => {
    try {
      setError(null)
      const scenarioConfig = getScenarioById(scenarioId)

      if (!scenarioConfig) {
        throw new Error('Scenario not found')
      }

      setScenario(scenarioConfig)
      setIsConnected(true)
      messageCountRef.current = 0

      // Add opening message from AI
      const openingMessages: Record<string, string> = {
        'gynae': "Yes? Make it quick, I have patients waiting.",
        'lab_director': "We're not looking. Already have a vendor.",
        'procurement': "Rate sheet. Email it. Next.",
        'pathologist': "I've heard this pitch before. What's your CV%?",
      }

      const opening = openingMessages[scenarioConfig.persona_type] || "What do you want?"

      setMessages([{
        role: 'ai',
        content: opening,
        timestamp: new Date(),
      }])

    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to connect'
      setError(errorMsg)
      throw err
    }
  }, [])

  const sendMessage = useCallback(async (text: string): Promise<string> => {
    if (!scenario || !isConnected) {
      throw new Error('Not connected')
    }

    setIsProcessing(true)
    messageCountRef.current++

    // Add user message
    setMessages(prev => [...prev, {
      role: 'user',
      content: text,
      timestamp: new Date(),
    }])

    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 500))

    // Generate AI response
    const response = generateAIResponse(scenario, text, messageCountRef.current)

    // Add AI response
    setMessages(prev => [...prev, {
      role: 'ai',
      content: response.text,
      timestamp: new Date(),
    }])

    setIsProcessing(false)

    // Return status for the caller to handle
    if (response.shouldEnd) {
      setIsConnected(false)
      return response.isWin ? 'WIN' : 'KO'
    }

    return 'CONTINUE'
  }, [scenario, isConnected])

  const disconnect = useCallback(() => {
    setIsConnected(false)
    setScenario(null)
  }, [])

  return {
    messages,
    isConnected,
    isProcessing,
    error,
    connect,
    sendMessage,
    disconnect,
    scenario,
  }
}
