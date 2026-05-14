import { useCallback, useEffect, useRef, useState } from 'react'
import { elevenLabsOrigin, hasElevenLabsKey } from '../lib/apiUrls'
import { isExactAppTtsPhrase } from '../lib/ttsPhrases'

const SILENCE_MS = 2500
const MIN_UTTERANCE_MS = 400
const MIN_BLOB_BYTES = 400
const RMS_THRESHOLD = 0.022
/** Minimum words of descriptive content (after removing [...] tags) before sketch pipeline. */
const MIN_DESCRIPTOR_WORDS = 3

/**
 * True when the whole transcript is only ElevenLabs-style sound tags like [pause] [clicking].
 * @param {string} s
 */
function isOnlySquareBracketSoundAnnotations(s) {
  const t = s.trim()
  if (!t) return true
  return /^\s*(\[[^\]]+\]\s*)+$/i.test(t)
}

/** Remove [...] segments; collapse whitespace. */
function stripSquareBracketTags(s) {
  return s.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
}

function countWords(s) {
  if (!s.trim()) return 0
  return s.trim().split(/\s+/).length
}

/**
 * Continuous listen + VAD: on silence, sends audio to ElevenLabs STT.
 */
export function useSpeech({ onTranscript, onError, stopSession }) {
  const listeningRef = useRef(false)
  const [isListening, setIsListening] = useState(false)
  const [voiceRms, setVoiceRms] = useState(0)
  const streamRef = useRef(null)
  const ctxRef = useRef(null)
  const analyserRef = useRef(null)
  const rafRef = useRef(null)
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const utteranceStartRef = useRef(null)
  const speechActiveRef = useRef(false)
  const silenceStartedRef = useRef(null)
  const onTranscriptRef = useRef(onTranscript)
  const onErrorRef = useRef(onError)
  /** True while app TTS is playing — blocks STT → onTranscript. */
  const isSpeakingRef = useRef(false)
  const [isSpeaking, setIsSpeaking] = useState(false)

  const stopSessionRef = useRef(stopSession)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
    onErrorRef.current = onError
    stopSessionRef.current = stopSession
  }, [onTranscript, onError, stopSession])

  const transcribe = useCallback(async (blob) => {
    if (!blob.size) {
      console.log('transcribe: skip empty blob')
      return
    }
    if (isSpeakingRef.current) {
      console.log('transcribe: skip, TTS active (isSpeaking) before STT request')
      return
    }
    if (!hasElevenLabsKey()) {
      onErrorRef.current?.(new Error('Missing VITE_ELEVENLABS_API_KEY'))
      return
    }
    try {
      const fd = new FormData()
      fd.append('model_id', 'scribe_v2')
      const mime = blob.type || 'audio/webm'
      const ext = mime.includes('mp4')
        ? 'mp4'
        : mime.includes('ogg')
          ? 'ogg'
          : 'webm'
      fd.append('file', blob, `speech.${ext}`)
      const headers = {}
      if (!import.meta.env.DEV) {
        headers['xi-api-key'] = import.meta.env.VITE_ELEVENLABS_API_KEY
      }
      const res = await fetch(`${elevenLabsOrigin()}/v1/speech-to-text`, {
        method: 'POST',
        headers,
        body: fd,
      })
      if (!res.ok) {
        const msg = await res.text()
        throw new Error(`STT ${res.status}: ${msg}`)
      }
      const data = await res.json()
      const text = (data.text || '').trim()
      const lower = text.toLowerCase()
      if (
        lower.includes('end session') ||
        lower.includes('stop session') ||
        lower.includes('end the session') ||
        lower.includes('stop the session')
      ) {
        console.log("stop command detected")
        stopSessionRef.current?.()
        return
      }
      if (isSpeakingRef.current) {
        console.log('skip transcript: TTS playback active (isSpeaking) after STT')
        return
      }
      if (isExactAppTtsPhrase(text)) {
        console.log('discard transcript: matches app TTS phrase exactly:', text)
        return
      }
      if (!text) {
        console.log('transcription received: (empty string from STT)', data)
        return
      }
      if (isOnlySquareBracketSoundAnnotations(text)) {
        console.log(
          'discard transcript: only square-bracket sound tags:',
          text,
        )
        return
      }
      const cleaned = stripSquareBracketTags(text)
      const wordCount = countWords(cleaned)
      if (wordCount < MIN_DESCRIPTOR_WORDS) {
        console.log(
          'discard transcript: fewer than',
          MIN_DESCRIPTOR_WORDS,
          'words after removing tags (',
          wordCount,
          '):',
          text,
        )
        return
      }
      console.log('transcription received:', cleaned)
      onTranscriptRef.current?.(cleaned)
    } catch (e) {
      console.error('useSpeech: transcribe failed', e)
      onErrorRef.current?.(e instanceof Error ? e : new Error(String(e)))
    }
  }, [])

  /**
   * Stop the current MediaRecorder, assemble blob, optionally send to STT.
   * Must run BEFORE stopping MediaStream tracks or onstop may never fire with data.
   */
  const finalizeRecorderAsync = useCallback(
    (shouldTranscribe) => {
      return new Promise((resolve) => {
        const mr = mediaRecorderRef.current
        if (!mr || mr.state === 'inactive') {
          console.log(
            'finalizeRecorder: no active recorder (state:',
            mr?.state,
            ')',
          )
          mediaRecorderRef.current = null
          resolve()
          return
        }

        const mimeType = mr.mimeType || 'audio/webm'
        const started = utteranceStartRef.current
        utteranceStartRef.current = null

        mr.onstop = () => {
          void (async () => {
            try {
              console.log('MediaRecorder onstop fired')
              const chunks = chunksRef.current
              chunksRef.current = []
              mediaRecorderRef.current = null

              if (!shouldTranscribe) {
                return
              }

              const blob = new Blob(chunks, { type: mimeType })
              console.log('recording stopped, sending audio', {
                blobSize: blob.size,
                chunkCount: chunks.length,
                mimeType,
              })

              if (!started) {
                console.log('skip STT: missing utterance start timestamp')
                return
              }

              const durMs = performance.now() - started
              if (durMs < MIN_UTTERANCE_MS) {
                console.log(
                  'skip STT: utterance too short',
                  durMs,
                  'ms (min',
                  MIN_UTTERANCE_MS,
                  ')',
                )
                return
              }

              if (blob.size < MIN_BLOB_BYTES) {
                console.log(
                  'skip STT: blob too small',
                  blob.size,
                  '(min',
                  MIN_BLOB_BYTES,
                  ')',
                )
                return
              }

              await transcribe(blob)
            } finally {
              resolve()
            }
          })()
        }

        try {
          if (typeof mr.requestData === 'function') {
            mr.requestData()
          }
          mr.stop()
        } catch (e) {
          console.error('finalizeRecorder: mr.stop failed', e)
          mediaRecorderRef.current = null
          resolve()
        }
      })
    },
    [transcribe],
  )

  const startRecorder = useCallback((stream) => {
    if (mediaRecorderRef.current?.state === 'recording') return
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : ''
    const mr = mime
      ? new MediaRecorder(stream, { mimeType: mime })
      : new MediaRecorder(stream)
    mediaRecorderRef.current = mr
    chunksRef.current = []
    mr.ondataavailable = (ev) => {
      if (ev.data.size) chunksRef.current.push(ev.data)
    }
    utteranceStartRef.current = performance.now()
    mr.start(250)
    console.log('recording started')
  }, [])

  /** Manual flush: stop current segment, send to STT, keep mic stream + VAD running. */
  const flushPendingSegment = useCallback(async () => {
    if (isSpeakingRef.current) {
      console.log('flushPendingSegment: skipped during TTS')
      return
    }
    if (mediaRecorderRef.current?.state !== 'recording') {
      console.log('flushPendingSegment: no recording in progress')
      return
    }
    console.log('flushPendingSegment: stopping recorder for manual flush')
    speechActiveRef.current = false
    silenceStartedRef.current = null
    await finalizeRecorderAsync(true)
    console.log('flushPendingSegment: done, listening continues')
  }, [finalizeRecorderAsync])

  const pauseForTtsPlayback = useCallback(async () => {
    isSpeakingRef.current = true
    setIsSpeaking(true)
    speechActiveRef.current = false
    silenceStartedRef.current = null
    console.log('useSpeech: pausing mic for TTS')
    await finalizeRecorderAsync(false)
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = false
    })
    await ctxRef.current?.suspend?.().catch(() => {})
  }, [finalizeRecorderAsync])

  const resumeAfterTtsPlayback = useCallback(async () => {
    await ctxRef.current?.resume?.().catch(() => {})
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = true
    })
    isSpeakingRef.current = false
    setIsSpeaking(false)
    console.log('useSpeech: mic resumed after TTS')
  }, [])

  const start = useCallback(async () => {
    if (!hasElevenLabsKey()) {
      const err = new Error('Missing VITE_ELEVENLABS_API_KEY')
      onErrorRef.current?.(err)
      throw err
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      const err = new Error(
        'Microphone is not available (try HTTPS or a supported browser).',
      )
      console.error(
        'useSpeech: getUserMedia unavailable',
        navigator.mediaDevices,
      )
      onErrorRef.current?.(err)
      throw err
    }

    console.log('requesting mic permission')

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      console.error('useSpeech: getUserMedia failed', e)
      let message = 'Could not access microphone.'
      if (e instanceof DOMException) {
        if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
          message =
            'Microphone permission denied. Allow microphone access in your browser settings and try again.'
        } else if (e.name === 'NotFoundError') {
          message = 'No microphone was found.'
        } else if (e.name === 'NotReadableError') {
          message =
            'Microphone is in use by another application or could not be opened.'
        } else {
          message = `Microphone error (${e.name}): ${e.message}`
        }
      } else if (e instanceof Error) {
        message = e.message
      }
      const err = new Error(message)
      onErrorRef.current?.(err)
      throw err
    }

    console.log('mic granted')

    streamRef.current = stream

    try {
      const ctx = new AudioContext()
      ctxRef.current = ctx
      await ctx.resume().catch(() => {})
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.88
      source.connect(analyser)
      analyserRef.current = analyser
    } catch (e) {
      console.error('useSpeech: audio graph setup failed', e)
      stream.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      const err = new Error(
        e instanceof Error
          ? `Audio setup failed: ${e.message}`
          : 'Audio setup failed.',
      )
      onErrorRef.current?.(err)
      throw err
    }

    listeningRef.current = true
    setIsListening(true)

    const loop = () => {
      if (!listeningRef.current || !analyserRef.current) return
      if (isSpeakingRef.current) {
        setVoiceRms(0)
        rafRef.current = requestAnimationFrame(loop)
        return
      }
      const a = analyserRef.current
      const bufferLength = a.fftSize
      const dataArray = new Uint8Array(bufferLength)
      a.getByteTimeDomainData(dataArray)
      let sum = 0
      for (let i = 0; i < bufferLength; i++) {
        const v = (dataArray[i] - 128) / 128
        sum += v * v
      }
      const rms = Math.sqrt(sum / bufferLength)
      setVoiceRms(rms)

      const now = performance.now()

      if (rms > RMS_THRESHOLD) {
        silenceStartedRef.current = null
        if (!speechActiveRef.current) {
          speechActiveRef.current = true
          if (streamRef.current) startRecorder(streamRef.current)
        }
      } else if (speechActiveRef.current) {
        if (!silenceStartedRef.current) silenceStartedRef.current = now
        else if (now - silenceStartedRef.current > SILENCE_MS) {
          speechActiveRef.current = false
          silenceStartedRef.current = null
          void finalizeRecorderAsync(true)
        }
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
  }, [finalizeRecorderAsync, startRecorder])

  const stop = useCallback(async () => {
    listeningRef.current = false
    isSpeakingRef.current = false
    setIsSpeaking(false)
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    speechActiveRef.current = false
    silenceStartedRef.current = null
    setVoiceRms(0)
    setIsListening(false)

    // Flush any in-flight recording BEFORE releasing the mic stream.
    await finalizeRecorderAsync(true)

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (ctxRef.current) {
      ctxRef.current.close().catch(() => {})
      ctxRef.current = null
    }
    analyserRef.current = null
  }, [finalizeRecorderAsync])

  useEffect(() => {
    return () => {
      void stop()
    }
  }, [stop])

  return {
    start,
    stop,
    flushPendingSegment,
    pauseForTtsPlayback,
    resumeAfterTtsPlayback,
    isListening,
    isSpeaking,
    voiceRms,
  }
}
