import { useRef, useCallback } from 'react'

interface VoiceFeedbackOptions {
  enabled: boolean
  rate?: number
  pitch?: number
  volume?: number
}

export function useVoiceFeedback(options: VoiceFeedbackOptions = { enabled: false }) {
  const { enabled, rate = 1, pitch = 1, volume = 1 } = options
  const synthRef = useRef<SpeechSynthesis | null>(null)
  const isSpeakingRef = useRef(false)

  const speak = useCallback((text: string) => {
    if (!enabled || !text) return

    // Cancel any ongoing speech
    if (synthRef.current) {
      synthRef.current.cancel()
    }

    if (!('speechSynthesis' in window)) {
      console.warn('Speech synthesis not supported in this browser')
      return
    }

    const synth = window.speechSynthesis
    synthRef.current = synth

    const utterance = new SpeechSynthesisUtterance(text)
    
    // Configure voice settings
    utterance.rate = rate
    utterance.pitch = pitch
    utterance.volume = volume

    // Select a good voice if available
    const voices = synth.getVoices()
    const preferredVoice = voices.find(
  voice =>
    voice.lang.startsWith('en') &&
    /Google|Samantha|Daniel/i.test(voice.name)
)
    if (preferredVoice) {
      utterance.voice = preferredVoice
    }

    utterance.onstart = () => {
      isSpeakingRef.current = true
    }

    utterance.onend = () => {
      isSpeakingRef.current = false
    }

    utterance.onerror = (event) => {
      console.error('Speech synthesis error:', event)
      isSpeakingRef.current = false
    }

    synth.speak(utterance)
  }, [enabled, rate, pitch, volume])

  const cancel = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel()
      isSpeakingRef.current = false
    }
  }, [])

  const isSpeaking = isSpeakingRef.current

  return { speak, cancel, isSpeaking }
}
