/**
 * In dev, Vite proxies avoid CORS and keep keys off browser-visible requests.
 * In production, calls go directly to providers (requires CORS where supported;
 * Anthropic may need your own edge proxy).
 */
export function elevenLabsOrigin() {
  return import.meta.env.DEV ? '/__proxy/elevenlabs' : 'https://api.elevenlabs.io'
}

export function anthropicOrigin() {
  return import.meta.env.DEV ? '/__proxy/anthropic' : 'https://api.anthropic.com'
}

export function falOrigin() {
  return import.meta.env.DEV ? '/__proxy/fal' : 'https://fal.run'
}

export function hasElevenLabsKey() {
  return Boolean(import.meta.env.VITE_ELEVENLABS_API_KEY)
}

export function hasAnthropicKey() {
  return Boolean(import.meta.env.VITE_ANTHROPIC_API_KEY)
}

export function hasFalKey() {
  return Boolean(import.meta.env.VITE_FAL_API_KEY)
}
