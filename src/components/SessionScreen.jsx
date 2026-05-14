import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MicButton } from './MicButton'
import { SketchCanvas } from './SketchCanvas'
import { TranscriptPanel } from './TranscriptPanel'
import { LogoMark } from './LogoMark'
import { useSpeech } from '../hooks/useSpeech'
import { runClaudeTurn } from '../hooks/useClaude'
import { generateFluxSketch } from '../hooks/useSketch'
import { speakElevenLabs, stopTtsPlayback } from '../lib/elevenlabsTts'
import { TTS, isExactAppTtsPhrase } from '../lib/ttsPhrases'
import { exportSessionPdf } from '../utils/exportSession'
import {
  hasAnthropicKey,
  hasElevenLabsKey,
  hasFalKey,
} from '../lib/apiUrls'

function formatTimeLabel(d) {
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

function formatClock(d) {
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function SessionScreen({ sessionId, caseDetails, onNewSession }) {
  const [clock, setClock] = useState(() => new Date())
  const captureRef = useRef(null)
  const [sketchUrl, setSketchUrl] = useState('')
  const [iteration, setIteration] = useState(0)
  const [entries, setEntries] = useState([])
  const [micOn, setMicOn] = useState(false)
  const [micPhase, setMicPhase] = useState('idle')
  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState('')

  const sessionActiveRef = useRef(true)
  const claudeMessagesRef = useRef([])
  const lineQueueRef = useRef([])
  const drainingRef = useRef(false)
  const micOnRef = useRef(false)
  const speechApiRef = useRef({
    start: async () => {},
    stop: async () => {},
    flushPendingSegment: async () => {},
    pauseForTtsPlayback: async () => {},
    resumeAfterTtsPlayback: async () => {},
  })

  /** Mute mic + discard segment before TTS; unmute when audio ends (or fetch fails). */
  const speakWithMicPaused = useCallback((phrase) => {
    return speakElevenLabs(phrase, {
      onBegin: () => speechApiRef.current.pauseForTtsPlayback(),
      onEnd: () => speechApiRef.current.resumeAfterTtsPlayback(),
    })
  }, [])

  useEffect(() => {
    micOnRef.current = micOn
  }, [micOn])

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const missingKeys = useMemo(() => {
    const m = []
    if (!hasElevenLabsKey()) m.push('VITE_ELEVENLABS_API_KEY')
    if (!hasAnthropicKey()) m.push('VITE_ANTHROPIC_API_KEY')
    if (!hasFalKey()) m.push('VITE_FAL_API_KEY')
    return m
  }, [])

  const appendEntry = useCallback((text, role = 'witness') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setEntries((prev) => [
      ...prev,
      { id, timeLabel: formatTimeLabel(new Date()), text, role },
    ])
  }, [])

  const processWitnessLine = useCallback(
    async (text) => {
      appendEntry(text, 'witness')
      setMicPhase('generating')
      if (!sessionActiveRef.current) {
        setMicPhase('idle')
        return
      }
      try {
        const { imagePrompt, messages } = await runClaudeTurn(
          claudeMessagesRef.current,
          text,
        )
        claudeMessagesRef.current = messages
        const url = await generateFluxSketch(imagePrompt)
        if (!sessionActiveRef.current) {
          setMicPhase('idle')
          return
        }
        setSketchUrl(url)
        setIteration((n) => n + 1)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setApiError(msg)
        appendEntry(`System: sketch update failed — ${msg}`, 'system')
      }
      if (!sessionActiveRef.current) {
        setMicPhase('idle')
        return
      }
      try {
        await speakWithMicPaused(TTS.SKETCH_UPDATED)
      } catch {
        /* non-fatal */
      }
      if (micOnRef.current && sessionActiveRef.current) {
        setMicPhase('listening')
      } else {
        setMicPhase('idle')
      }
    },
    [appendEntry, speakWithMicPaused],
  )

  const drainQueue = useCallback(async () => {
    if (drainingRef.current) return
    drainingRef.current = true
    try {
      while (lineQueueRef.current.length > 0 && sessionActiveRef.current) {
        const next = lineQueueRef.current.shift()
        await processWitnessLine(next)
      }
    } finally {
      drainingRef.current = false
      if (lineQueueRef.current.length > 0 && sessionActiveRef.current) {
        void drainQueue()
      }
    }
  }, [processWitnessLine])

  const finalizeSessionAudio = useCallback(async () => {
    lineQueueRef.current = []
    sessionActiveRef.current = false
    setMicOn(false)
    setMicPhase('idle')
    stopTtsPlayback()
    await speechApiRef.current.stop()
    try {
      await speakElevenLabs(TTS.SESSION_COMPLETE)
    } catch {
      /* non-fatal */
    }
  }, [])

  const stopSession = useCallback(() => {
    appendEntry('Session ended by voice command.', 'system')
    void finalizeSessionAudio()
  }, [appendEntry, finalizeSessionAudio])

  const handleNewSession = useCallback(async () => {
    lineQueueRef.current = []
    claudeMessagesRef.current = []
    drainingRef.current = false
    sessionActiveRef.current = false
    setEntries([])
    setSketchUrl('')
    setIteration(0)
    setMicOn(false)
    setMicPhase('idle')
    setApiError('')
    stopTtsPlayback()
    await speechApiRef.current.stop()
    onNewSession?.()
  }, [onNewSession])

  const onTranscript = useCallback(
    (text) => {
      const trimmed = text.trim()
      if (!trimmed) return
      if (isExactAppTtsPhrase(trimmed)) {
        console.log('onTranscript: discarded app TTS phrase echo')
        return
      }
      if (!sessionActiveRef.current) return
      lineQueueRef.current.push(trimmed)
      void drainQueue()
    },
    [appendEntry, drainQueue],
  )

  const onSpeechError = useCallback((e) => {
    setApiError(e.message)
  }, [])

  const speech = useSpeech({ onTranscript, onError: onSpeechError, stopSession })

  useEffect(() => {
    speechApiRef.current = speech
  }, [speech])

  useEffect(() => {
    const flagKey = `voicesketch_intro_${sessionId}`
    if (sessionStorage.getItem(flagKey)) return
    sessionStorage.setItem(flagKey, '1')
    void speakWithMicPaused(TTS.SESSION_STARTED).catch(() => {})
  }, [sessionId, speakWithMicPaused])

  const handleSessionPillClick = async () => {
    setApiError('')
    if (micOn && micPhase === 'generating') return
    if (!micOn) {
      sessionActiveRef.current = true
      setMicOn(true)
      setMicPhase('listening')
      try {
        await speech.start()
        try {
          await speakWithMicPaused(TTS.LISTENING)
        } catch {
          /* non-fatal */
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setApiError(msg)
        setMicOn(false)
        setMicPhase('idle')
      }
    } else {
      await finalizeSessionAudio()
    }
  }

  const savePdf = async () => {
    setApiError('')
    setSaving(true)
    try {
      await exportSessionPdf({
        caseNumber: caseDetails.caseNumber,
        officerName: caseDetails.officerName,
        witnessName: caseDetails.witnessName,
        sketchImageUrl: sketchUrl || null,
        transcriptLines: entries.map((e) => ({
          timeLabel: e.timeLabel,
          text: e.text,
        })),
      })
    } catch (e) {
      setApiError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const highlightEntryId = entries.length ? entries[entries.length - 1].id : null

  const sessionDateLabel = useMemo(
    () =>
      clock.toLocaleDateString(undefined, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
    [clock],
  )

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-[#0e0e0d] font-mono text-[#e8e6e0]">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[#2a2a28] bg-[#0e0e0d] px-4 py-3">
        <div className="flex items-center gap-3">
          <LogoMark />
          <span className="vs-header-title text-[13px] font-bold uppercase tracking-[0.28em] text-[#e8e6e0]">
            VOICESKETCH
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-end gap-x-8 gap-y-2 text-[9px] uppercase">
          <div className="text-right leading-tight">
            <div className="tracking-wider text-[#555553]">Case no.</div>
            <div className="mt-0.5 text-[#e8e6e0]">{caseDetails.caseNumber}</div>
          </div>
          <div className="text-right leading-tight">
            <div className="tracking-wider text-[#555553]">Officer</div>
            <div className="mt-0.5 text-[#888780]">{caseDetails.officerName}</div>
          </div>
          <div className="text-right leading-tight">
            <div className="tracking-wider text-[#555553]">Witness</div>
            <div className="mt-0.5 text-[#888780]">{caseDetails.witnessName}</div>
          </div>
          <div className="text-right leading-tight">
            <div className="tracking-wider text-[#555553]">Time</div>
            <div className="mt-0.5 text-[#378add]">{formatClock(clock)}</div>
          </div>
        </div>
      </header>

      {missingKeys.length > 0 && (
        <div className="shrink-0 border-b border-amber-900/50 bg-amber-950/40 px-4 py-2 text-[10px] uppercase tracking-wide text-amber-200">
          Add {missingKeys.join(', ')} to .env (see .env.example). Mic and sketch
          generation need these keys.
        </div>
      )}

      {apiError ? (
        <div className="shrink-0 border-b border-red-900/40 bg-red-950/30 px-4 py-2 text-[10px] uppercase tracking-wide text-red-200">
          {apiError}
        </div>
      ) : null}

      <main className="flex min-h-0 min-w-0 flex-1 flex-row">
        <section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#0e0e0d] p-6">
          <SketchCanvas
            imageUrl={sketchUrl}
            iteration={iteration}
            captureRef={captureRef}
            sessionDateLabel={sessionDateLabel}
          />
        </section>

        <aside className="flex min-h-0 w-[320px] shrink-0 flex-col border-l border-[#2a2a28] bg-[#0e0e0d]">
          <TranscriptPanel
            entries={entries}
            highlightEntryId={highlightEntryId}
          />
          <div className="h-px shrink-0 bg-[#2a2a28]" aria-hidden />
          <MicButton
            isOn={micOn}
            phase={micPhase}
            onPress={() => void handleSessionPillClick()}
          />
        </aside>
      </main>

      <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[#2a2a28] bg-[#0e0e0d] px-4 py-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2a2a28] bg-[#161615] px-4 py-2 text-[9px] font-bold uppercase tracking-[0.2em] text-[#e8e6e0]">
          <span
            className="h-2 w-2 shrink-0 rounded-full bg-[#378add]"
            aria-hidden
          />
          SESSION ACTIVE
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => void handleNewSession()}
            className="rounded border border-[#444441] bg-[#161615] px-4 py-2.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#e8e6e0] transition-colors hover:border-[#555553] hover:bg-[#1a1a18]"
          >
            NEW SESSION
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void savePdf()}
            className="rounded border border-[#378add] bg-transparent px-5 py-2.5 text-[9px] font-bold uppercase tracking-[0.22em] text-[#e8e6e0] transition-colors hover:bg-[#378add]/10 disabled:opacity-40"
          >
            {saving ? 'BUILDING…' : 'SAVE REPORT'}
          </button>
        </div>
      </footer>
    </div>
  )
}
