import { GoogleGenAI, Modality, MediaResolution, Session, LiveServerMessage } from '@google/genai'

// Gemini 2.5 Flash Native Audio Preview model
const GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-preview-12-2025'

// Configuration for Gemini Live audio sessions
export interface GeminiLiveConfig {
  systemPrompt: string
  voiceName?: string
  onMessage?: (message: string) => void
  onAudio?: (audioData: string, mimeType: string) => void
  onError?: (error: Error) => void
  onClose?: () => void
  onOpen?: () => void
}

export class GeminiLiveSession {
  private ai: GoogleGenAI
  private session: Session | null = null
  private config: GeminiLiveConfig
  private responseQueue: LiveServerMessage[] = []
  private audioParts: string[] = []

  constructor(apiKey: string, config: GeminiLiveConfig) {
    this.ai = new GoogleGenAI({ apiKey })
    this.config = config
  }

  async connect(): Promise<void> {
    try {
      this.session = await this.ai.live.connect({
        model: GEMINI_LIVE_MODEL,
        callbacks: {
          onopen: () => {
            console.log('Gemini Live session opened')
            this.config.onOpen?.()
          },
          onmessage: (message: LiveServerMessage) => {
            this.handleMessage(message)
          },
          onerror: (e: ErrorEvent) => {
            console.error('Gemini Live error:', e.message)
            this.config.onError?.(new Error(e.message))
          },
          onclose: (e: CloseEvent) => {
            console.log('Gemini Live session closed:', e.reason)
            this.config.onClose?.()
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: this.config.voiceName || 'Zephyr',
              }
            }
          },
          contextWindowCompression: {
            triggerTokens: '25600',
            slidingWindow: { targetTokens: '12800' },
          },
          systemInstruction: {
            parts: [{ text: this.config.systemPrompt }]
          },
        }
      })
    } catch (error) {
      console.error('Failed to connect to Gemini Live:', error)
      throw error
    }
  }

  private handleMessage(message: LiveServerMessage) {
    if (message.serverContent?.modelTurn?.parts) {
      for (const part of message.serverContent.modelTurn.parts) {
        // Handle text response
        if (part.text) {
          this.config.onMessage?.(part.text)
        }

        // Handle audio response
        if (part.inlineData) {
          const { data, mimeType } = part.inlineData
          if (data) {
            this.audioParts.push(data)
            this.config.onAudio?.(data, mimeType || 'audio/L16;rate=24000')
          }
        }
      }
    }

    // Check if turn is complete
    if (message.serverContent?.turnComplete) {
      // Reset audio parts for next turn
      this.audioParts = []
    }
  }

  // Get accumulated audio parts for WAV conversion
  getAudioParts(): string[] {
    return [...this.audioParts]
  }

  async sendAudio(audioBase64: string, mimeType: string = 'audio/webm'): Promise<void> {
    if (!this.session) {
      throw new Error('Session not connected')
    }

    await this.session.sendRealtimeInput({
      media: {
        mimeType,
        data: audioBase64,
      }
    })
  }

  async sendText(text: string): Promise<void> {
    if (!this.session) {
      throw new Error('Session not connected')
    }

    this.session.sendClientContent({
      turns: [text]
    })
  }

  close(): void {
    if (this.session) {
      this.session.close()
      this.session = null
    }
  }
}

// Helper to convert Blob to Base64
export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(',')[1]
      resolve(base64)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

// Helper to convert Base64 audio to playable audio
export function playBase64Audio(base64Data: string, mimeType: string = 'audio/wav'): void {
  const audio = new Audio(`data:${mimeType};base64,${base64Data}`)
  audio.play().catch(console.error)
}

// WAV conversion utilities (from Gemini Live audio output)
interface WavConversionOptions {
  numChannels: number
  sampleRate: number
  bitsPerSample: number
}

export function parseMimeType(mimeType: string): WavConversionOptions {
  const [fileType, ...params] = mimeType.split(';').map(s => s.trim())
  const [, format] = fileType.split('/')

  const options: Partial<WavConversionOptions> = {
    numChannels: 1,
    bitsPerSample: 16,
  }

  // Parse format like "L16" for 16-bit
  if (format && format.startsWith('L')) {
    const bits = parseInt(format.slice(1), 10)
    if (!isNaN(bits)) {
      options.bitsPerSample = bits
    }
  }

  // Parse rate parameter
  for (const param of params) {
    const [key, value] = param.split('=').map(s => s.trim())
    if (key === 'rate') {
      options.sampleRate = parseInt(value, 10)
    }
  }

  return options as WavConversionOptions
}

export function createWavHeader(dataLength: number, options: WavConversionOptions): ArrayBuffer {
  const { numChannels, sampleRate, bitsPerSample } = options
  const byteRate = sampleRate * numChannels * bitsPerSample / 8
  const blockAlign = numChannels * bitsPerSample / 8
  const buffer = new ArrayBuffer(44)
  const view = new DataView(buffer)

  // RIFF chunk descriptor
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataLength, true) // ChunkSize
  writeString(view, 8, 'WAVE')

  // fmt sub-chunk
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // Subchunk1Size (PCM)
  view.setUint16(20, 1, true) // AudioFormat (1 = PCM)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)

  // data sub-chunk
  writeString(view, 36, 'data')
  view.setUint32(40, dataLength, true) // Subchunk2Size

  return buffer
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i))
  }
}

// Convert base64 audio parts to WAV Blob
export function convertToWav(rawData: string[], mimeType: string): Blob {
  const options = parseMimeType(mimeType)

  // Decode all base64 parts
  const binaryStrings = rawData.map(data => atob(data))
  const totalLength = binaryStrings.reduce((a, b) => a + b.length, 0)

  // Create header
  const header = createWavHeader(totalLength, options)

  // Create data buffer
  const audioData = new Uint8Array(totalLength)
  let offset = 0
  for (const str of binaryStrings) {
    for (let i = 0; i < str.length; i++) {
      audioData[offset++] = str.charCodeAt(i)
    }
  }

  // Combine header and data
  return new Blob([header, audioData], { type: 'audio/wav' })
}

// Create AudioContext for playback
export class AudioPlayer {
  private audioContext: AudioContext | null = null
  private audioQueue: AudioBuffer[] = []
  private isPlaying = false

  async init() {
    if (!this.audioContext) {
      this.audioContext = new AudioContext({ sampleRate: 24000 })
    }
  }

  async playBase64PCM(base64Data: string, mimeType: string = 'audio/L16;rate=24000') {
    if (!this.audioContext) await this.init()

    const options = parseMimeType(mimeType)
    const binaryString = atob(base64Data)
    const bytes = new Uint8Array(binaryString.length)

    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }

    // Convert to Float32Array for Web Audio API
    const int16Array = new Int16Array(bytes.buffer)
    const float32Array = new Float32Array(int16Array.length)

    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / 32768.0
    }

    const audioBuffer = this.audioContext!.createBuffer(
      options.numChannels,
      float32Array.length,
      options.sampleRate
    )
    audioBuffer.getChannelData(0).set(float32Array)

    const source = this.audioContext!.createBufferSource()
    source.buffer = audioBuffer
    source.connect(this.audioContext!.destination)
    source.start()
  }

  close() {
    this.audioContext?.close()
    this.audioContext = null
  }
}
