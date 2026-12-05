import { useRef, useCallback, useState } from 'react'

interface VideoRecordingOptions {
  enabled: boolean
  mimeType?: string
  maxDurationMs?: number
}

interface VideoRecordingState {
  isRecording: boolean
  duration: number
  error: string | null
}

export function useVideoRecording(options: VideoRecordingOptions = { enabled: false }) {
  const { enabled, mimeType = 'video/webm;codecs=vp9', maxDurationMs = 60000 } = options
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const completedBlobRef = useRef<Blob | null>(null)
  const timerRef = useRef<number | null>(null)
  
  const [state, setState] = useState<VideoRecordingState>({
    isRecording: false,
    duration: 0,
    error: null
  })

  const stopRecording = useCallback((): Promise<Blob | null> => {
    const recorder = mediaRecorderRef.current
    if (!recorder) return Promise.resolve(completedBlobRef.current)
    if (recorder.state === 'inactive') return Promise.resolve(completedBlobRef.current)

    return new Promise((resolve) => {
      const recordingStream = streamRef.current
      const chunks = chunksRef.current

      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }

      recorder.onstop = () => {
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'video/webm',
        })
        const result = blob.size > 0 ? blob : null
        completedBlobRef.current = result

        recordingStream?.getTracks().forEach((track) => track.stop())
        if (streamRef.current === recordingStream) streamRef.current = null
        if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null
        if (chunksRef.current === chunks) chunksRef.current = []

        setState((prev) => ({ ...prev, isRecording: false }))
        resolve(result)
      }

      recorder.onerror = (event) => {
        console.error('MediaRecorder error:', event)
        recordingStream?.getTracks().forEach((track) => track.stop())
        if (streamRef.current === recordingStream) streamRef.current = null
        if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null
        setState((prev) => ({
          ...prev,
          error: 'Recording error occurred',
          isRecording: false,
        }))
        resolve(null)
      }

      try {
        recorder.stop()
      } catch (error) {
        console.error('Failed to stop recording:', error)
        resolve(null)
      }
    })
  }, [])

  const startRecording = useCallback(async (stream: MediaStream) => {
    if (!enabled) return null

    try {
      // Check if mimeType is supported
      const supportedTypes = MediaRecorder.isTypeSupported
        ? [
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm',
            'video/mp4'
          ].filter(type => MediaRecorder.isTypeSupported(type))
        : ['video/webm']

      const selectedMimeType = supportedTypes.find(type => type === mimeType) || supportedTypes[0]
      
      if (!selectedMimeType) {
        throw new Error('No supported video format found')
      }

      const recordingStream = stream.clone()
      const mediaRecorder = new MediaRecorder(recordingStream, {
        mimeType: selectedMimeType,
        videoBitsPerSecond: 2500000 // 2.5 Mbps
      })

      mediaRecorderRef.current = mediaRecorder
      streamRef.current = recordingStream
      chunksRef.current = []
      completedBlobRef.current = null

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        setState(prev => ({ ...prev, isRecording: false }))
      }

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event)
        setState(prev => ({ ...prev, error: 'Recording error occurred', isRecording: false }))
      }

      mediaRecorder.start(1000) // Collect data every second
      setState(prev => ({ ...prev, isRecording: true, error: null, duration: 0 }))

      // Start duration timer
      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = window.setInterval(() => {
        setState(prev => {
          const newDuration = prev.duration + 1000
          if (maxDurationMs && newDuration >= maxDurationMs) {
            stopRecording()
            return { ...prev, duration: newDuration }
          }
          return { ...prev, duration: newDuration }
        })
      }, 1000)

      return selectedMimeType
    } catch (error) {
      console.error('Failed to start recording:', error)
      setState(prev => ({ 
        ...prev, 
        error: error instanceof Error ? error.message : 'Failed to start recording',
        isRecording: false 
      }))
      return null
    }
  }, [enabled, mimeType, maxDurationMs, stopRecording])

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current && state.isRecording) {
      mediaRecorderRef.current.onstop = null
      mediaRecorderRef.current.stop()
      chunksRef.current = []
      completedBlobRef.current = null
      
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop())
        streamRef.current = null
      }
      mediaRecorderRef.current = null

      setState(prev => ({ ...prev, isRecording: false, duration: 0, error: null }))
    }
  }, [state.isRecording])

  const downloadVideo = useCallback((blob: Blob, filename: string = 'exercise-recording.webm') => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [])

  return {
    startRecording,
    stopRecording,
    cancelRecording,
    downloadVideo,
    ...state
  }
}
