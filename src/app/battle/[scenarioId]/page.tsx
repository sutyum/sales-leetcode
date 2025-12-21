'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { GoogleGenAI, Modality, MediaResolution, Session, LiveServerMessage, TurnCoverage } from '@google/genai'
import { getScenarioById, ScenarioConfig } from '@/lib/scenarios'

export default function BattlePage() {
  const params = useParams()
  const router = useRouter()
  const scenarioId = params.scenarioId as string

  const [scenario, setScenario] = useState<ScenarioConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<'loading' | 'connecting' | 'live' | 'ended' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [aiSpeaking, setAiSpeaking] = useState(false)

  const sessionRef = useRef<Session | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mountedRef = useRef(true)
  const nextPlayTimeRef = useRef(0)
  const transcriptRef = useRef<string>('')
  const scenarioLoadedRef = useRef(false)
  const sessionStartedRef = useRef(false)

  // Load scenario from database
  useEffect(() => {
    const loadScenario = async () => {
      if (scenarioLoadedRef.current) return
      scenarioLoadedRef.current = true

      const scenarioData = await getScenarioById(scenarioId)
      if (scenarioData) {
        setScenario(scenarioData)
        setLoading(false)
        setStatus('connecting')
      } else {
        setLoading(false)
        setError('Scenario not found')
        setStatus('error')
      }
    }

    loadScenario()
  }, [scenarioId])

  // Start session after scenario is loaded
  useEffect(() => {
    if (!scenario || sessionStartedRef.current) return
    sessionStartedRef.current = true

    mountedRef.current = true
    startSession()

    return () => {
      mountedRef.current = false
      cleanup()
    }
  }, [scenario])

  const cleanup = () => {
    if (processorRef.current) {
      processorRef.current.disconnect()
      processorRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    if (sessionRef.current) {
      sessionRef.current.close()
      sessionRef.current = null
    }
  }

  const playAudio = async (base64Data: string, mimeType: string) => {
    try {
      // Create audio context if needed
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new AudioContext({ sampleRate: 24000 })
        nextPlayTimeRef.current = 0
      }

      // Resume if suspended (browser autoplay policy)
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume()
      }

      const rateMatch = mimeType.match(/rate=(\d+)/)
      const sampleRate = rateMatch ? parseInt(rateMatch[1]) : 24000

      const binaryString = atob(base64Data)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }

      const int16 = new Int16Array(bytes.buffer)
      const float32 = new Float32Array(int16.length)
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768.0
      }

      const audioBuffer = audioContextRef.current.createBuffer(1, float32.length, sampleRate)
      audioBuffer.getChannelData(0).set(float32)

      const source = audioContextRef.current.createBufferSource()
      source.buffer = audioBuffer
      source.connect(audioContextRef.current.destination)

      // Schedule audio to play in sequence without gaps
      const currentTime = audioContextRef.current.currentTime
      const startTime = Math.max(currentTime, nextPlayTimeRef.current)
      source.start(startTime)
      nextPlayTimeRef.current = startTime + audioBuffer.duration
    } catch (err) {
      console.error('Audio playback error:', err)
    }
  }

  const startSession = async () => {
    if (!scenario) return

    try {
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY
      if (!apiKey) {
        throw new Error('Add NEXT_PUBLIC_GEMINI_API_KEY to .env.local')
      }

      // Get microphone first
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      })
      streamRef.current = stream

      const ai = new GoogleGenAI({ apiKey })

      const session = await ai.live.connect({
        model: 'models/gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            console.log('Connected to Gemini Live')
            if (mountedRef.current) {
              setStatus('live')
              startAudioStream()
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (!mountedRef.current) return

            if (message.serverContent?.modelTurn?.parts) {
              for (const part of message.serverContent.modelTurn.parts) {
                if (part.text) {
                  // Save transcript for download, don't show live
                  transcriptRef.current += part.text
                  setAiSpeaking(true)
                }
                if (part.inlineData?.data) {
                  playAudio(part.inlineData.data, part.inlineData.mimeType || 'audio/L16;rate=24000')
                  setAiSpeaking(true)
                }
              }
            }

            if (message.serverContent?.turnComplete) {
              setAiSpeaking(false)
              // Reset audio queue for next turn
              nextPlayTimeRef.current = 0
              // Add newline to transcript between turns
              if (transcriptRef.current) {
                transcriptRef.current += '\n\n'
              }
            }
          },
          onerror: (e: ErrorEvent) => {
            console.error('Gemini error:', e)
            if (mountedRef.current) {
              setError(e.message || 'Connection error')
              setStatus('error')
            }
          },
          onclose: (e: CloseEvent) => {
            console.log('Connection closed:', e.code, e.reason, e.wasClean)
            if (mountedRef.current) {
              setStatus('ended')
              setError(`Connection closed: ${e.code} ${e.reason || 'No reason'}`)
            }
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Gacrux',
              }
            }
          },
          realtimeInputConfig: {
            turnCoverage: TurnCoverage.TURN_INCLUDES_ALL_INPUT,
          },
          contextWindowCompression: {
            triggerTokens: '25600',
            slidingWindow: { targetTokens: '12800' },
          },
          systemInstruction: {
            parts: [{ text: scenario.systemPrompt }]
          },
        }
      })

      sessionRef.current = session
      console.log('Session created, waiting for audio stream to start...')

    } catch (err) {
      console.error('Setup error:', err)
      const errorMsg = err instanceof Error ? err.message : String(err)
      console.error('Full error:', err)
      if (mountedRef.current) {
        setError(errorMsg)
        setStatus('error')
      }
    }
  }

  const startAudioStream = () => {
    if (!streamRef.current || !sessionRef.current) return

    try {
      const audioContext = new AudioContext({ sampleRate: 16000 })
      const source = audioContext.createMediaStreamSource(streamRef.current)
      const processor = audioContext.createScriptProcessor(4096, 1, 1)
      processorRef.current = processor

      let chunkCount = 0
      processor.onaudioprocess = (e) => {
        if (!sessionRef.current) return

        const inputData = e.inputBuffer.getChannelData(0)
        const int16 = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          int16[i] = Math.max(-32768, Math.min(32767, inputData[i] * 32768))
        }

        const uint8 = new Uint8Array(int16.buffer)
        let binary = ''
        for (let i = 0; i < uint8.length; i++) {
          binary += String.fromCharCode(uint8[i])
        }
        const base64 = btoa(binary)

        chunkCount++
        if (chunkCount % 50 === 1) {
          console.log('Sending audio chunk', chunkCount, 'size:', base64.length)
        }

        try {
          sessionRef.current.sendRealtimeInput({
            media: {
              mimeType: 'audio/pcm;rate=16000',
              data: base64,
            }
          })
        } catch (err) {
          console.error('Error sending audio:', err)
        }
      }

      source.connect(processor)
      processor.connect(audioContext.destination)

    } catch (err) {
      console.error('Audio stream error:', err)
    }
  }

  const downloadTranscript = () => {
    if (!transcriptRef.current) return
    const blob = new Blob([transcriptRef.current], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `salesdojo-${scenarioId}-${Date.now()}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const endCall = () => {
    cleanup()
    router.push('/lobby')
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#1a1a1a] flex items-center justify-center text-white">
        <div className="text-center">
          <div className="animate-spin text-4xl mb-4">🥊</div>
          <p className="text-gray-400">Loading scenario...</p>
        </div>
      </main>
    )
  }

  if (!scenario) {
    return (
      <main className="min-h-screen bg-[#1a1a1a] flex items-center justify-center text-white">
        <div className="text-center">
          <p className="text-xl mb-4">Scenario not found</p>
          <button
            onClick={() => router.push('/lobby')}
            className="px-6 py-2 bg-dojo-orange rounded-lg"
          >
            Back to Lobby
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#1a1a1a] flex flex-col text-white">
      {/* Header */}
      <div className="bg-[#2a2a2a] p-4 border-b border-gray-800">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{scenario.icon}</span>
            <div>
              <p className="text-xs text-gray-400">Fighting:</p>
              <p className="font-bold">{scenario.title}</p>
            </div>
          </div>
          <div className={`px-3 py-1 rounded text-sm font-bold ${
            status === 'live' ? 'bg-green-600' :
            status === 'connecting' ? 'bg-yellow-600' :
            status === 'error' ? 'bg-red-600' : 'bg-gray-600'
          }`}>
            {status === 'live' ? '🔴 LIVE' :
             status === 'connecting' ? 'CONNECTING...' :
             status === 'error' ? 'ERROR' : 'ENDED'}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-900/50 p-4 text-center text-red-300">
          {error}
        </div>
      )}

      {/* Conversation area */}
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-lg w-full text-center">
          {status === 'connecting' && (
            <div className="animate-pulse">
              <p className="text-2xl mb-2">📞</p>
              <p className="text-gray-400">Connecting to {scenario.title}...</p>
            </div>
          )}

          {status === 'live' && (
            <div>
              <div className={`text-8xl mb-6 ${aiSpeaking ? 'animate-pulse' : ''}`}>
                {aiSpeaking ? '🗣️' : '👂'}
              </div>
              <p className="text-xl text-gray-300 mb-2">
                {aiSpeaking ? 'AI is speaking...' : 'Listening...'}
              </p>
              <p className="text-gray-500 text-sm">Just talk naturally</p>
            </div>
          )}

          {status === 'ended' && (
            <div>
              <p className="text-2xl mb-2">📵</p>
              <p className="text-gray-400">Call ended</p>
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="p-6">
        <div className="max-w-lg mx-auto flex gap-3">
          <button
            onClick={downloadTranscript}
            className="flex-1 py-4 bg-[#2a2a2a] hover:bg-[#333] rounded-xl font-bold border border-gray-700"
          >
            📥 Download Transcript
          </button>
          <button
            onClick={endCall}
            className="flex-1 py-4 bg-red-600 hover:bg-red-700 rounded-xl font-bold"
          >
            END CALL
          </button>
        </div>
      </div>
    </main>
  )
}
