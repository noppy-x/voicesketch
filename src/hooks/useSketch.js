import { falOrigin, hasFalKey } from '../lib/apiUrls'

/**
 * @param {string} prompt
 * @returns {Promise<string>} image URL
 */
export async function generateFluxSketch(prompt) {
  if (!hasFalKey()) {
    throw new Error('Missing VITE_FAL_API_KEY')
  }

  const url = `${falOrigin()}/fal-ai/flux/schnell`
  const headers = { 'Content-Type': 'application/json' }
  if (!import.meta.env.DEV) {
    headers.Authorization = `Key ${import.meta.env.VITE_FAL_API_KEY}`
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt,
      num_inference_steps: 4,
      image_size: { width: 320, height: 400 },
      num_images: 1,
      enable_safety_checker: true,
      output_format: 'jpeg',
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`fal.ai ${res.status}: ${err}`)
  }

  const data = await res.json()
  const imageUrl =
    data.images?.[0]?.url ?? data.data?.images?.[0]?.url ?? data.output?.images?.[0]?.url
  if (!imageUrl) {
    throw new Error('fal.ai response missing image URL')
  }
  return imageUrl
}
