/** Exact strings spoken by app TTS — used to filter STT echo. */
export const TTS = {
  SESSION_STARTED:
    "Session started. Press Start Listening, then describe the suspect. Say 'stop session' at any time to end.",
  LISTENING: 'Listening. Describe the suspect now.',
  SKETCH_UPDATED:
    'Sketch updated. Continue describing or add details.',
  SESSION_COMPLETE: 'Session ended. You can now save your report.',
}

const PHRASE_LIST = Object.values(TTS)
export const TTS_PHRASES = Object.freeze(PHRASE_LIST)
const TTS_PHRASE_SET_CI = new Set(
  PHRASE_LIST.map((s) => s.trim().toLowerCase()),
)

/**
 * True if transcript matches an app TTS line (trimmed, case-insensitive).
 * @param {string} text
 * @returns {boolean}
 */
export function isExactAppTtsPhrase(text) {
  return TTS_PHRASE_SET_CI.has((text || '').trim().toLowerCase())
}
