import { elevenLabsOrigin, hasElevenLabsKey } from './apiUrls'

const DEFAULT_VOICE = 'IKne3meq5aSn9XLyUdCD'

let currentAudio = null

export function stopTtsPlayback() {
  if (currentAudio) {
    currentAudio.pause()
    currentAudio.src = ''
    currentAudio = null
  }
}

/**
 * @param {string} text
 * @param {{ onBegin?: () => void | Promise<void>, onEnd?: () => void | Promise<void> }} [playbackHooks]
 *   onBegin: run before any TTS network request or playback (mute mic / block STT early).
 *   onEnd: run in finally after playback ends or if fetch/play fails (always pair with onBegin).
 * @returns {Promise<void>}
 */
export async function speakElevenLabs(text, playbackHooks = {}) {
  const { onBegin, onEnd } = playbackHooks || {}

  if (!hasElevenLabsKey() || !text?.trim()) {
    return
  }

  stopTtsPlayback()

  let hooksActive = false
  try {
    if (onBegin) {
      await Promise.resolve(onBegin())
      hooksActive = true
    }

    const voiceId =
      import.meta.env.VITE_ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE
    const base = elevenLabsOrigin()
    const url = `${base}/v1/text-to-speech/${voiceId}`

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    }
    if (!import.meta.env.DEV) {
      headers['xi-api-key'] = import.meta.env.VITE_ELEVENLABS_API_KEY
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      throw new Error(`TTS failed (${res.status}): ${errText}`)
    }

    const blob = await res.blob()
    const objectUrl = URL.createObjectURL(blob)
    const audio = new Audio(objectUrl)
    currentAudio = audio

    await new Promise((resolve, reject) => {
      audio.onended = () => {
        URL.revokeObjectURL(objectUrl)
        if (currentAudio === audio) currentAudio = null
        resolve()
      }
      audio.onerror = () => {
        URL.revokeObjectURL(objectUrl)
        if (currentAudio === audio) currentAudio = null
        reject(new Error('Audio playback failed'))
      }
      audio.play().catch(reject)
    })
  } finally {
    if (hooksActive && onEnd) {
      await Promise.resolve(onEnd()).catch((e) => {
        console.error('speakElevenLabs: onEnd hook failed', e)
      })
    }
  }
}
