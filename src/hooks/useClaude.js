import { anthropicOrigin, hasAnthropicKey } from '../lib/apiUrls'

export const CLAUDE_SYSTEM_PROMPT = `You maintain a cumulative facial description profile of a suspect. Each new input ADDS or MODIFIES attributes — never discard previous ones unless explicitly told to.

Output ONLY a fal.ai image generation prompt as a single quoted string, nothing else.

The string MUST begin verbatim with this style prefix (same wording, comma-separated flow), immediately followed by a comma and space, then the subject description:
pencil sketch on white paper, forensic composite drawing, black and white only, hand-drawn pencil lines, police sketch artist style, no color, no shading fills, line art only, white background

After that prefix, add the portrait details in this order: [age] [gender], [hair description], [face shape], [eye description], [nose], [mouth], [any distinguishing features]. Keep it forensic and neutral.

The full prompt MUST also include this exact phrase verbatim (you may place it after the subject details): NO color, NO digital art, NO illustration style, NO comic book style.

Example shape (your output is only the quoted string, one line or with commas as needed):
'pencil sketch on white paper, forensic composite drawing, black and white only, hand-drawn pencil lines, police sketch artist style, no color, no shading fills, line art only, white background, [age] [gender], [hair], [face shape], [eyes], [nose], [mouth], [distinguishing features], NO color, NO digital art, NO illustration style, NO comic book style'`

const MODEL = 'claude-sonnet-4-5'

const FAL_STYLE_PREFIX =
  'pencil sketch on white paper, forensic composite drawing, black and white only, hand-drawn pencil lines, police sketch artist style, no color, no shading fills, line art only, white background'

const FAL_NEGATIVE_CONSTRAINTS =
  'NO color, NO digital art, NO illustration style, NO comic book style'

/**
 * Strip wrapping quotes and guarantee style prefix + negative phrase for fal.ai.
 * @param {string} raw
 */
function normalizeFalImagePrompt(raw) {
  let s = raw.trim().replace(/^['"]+|['"]+$/g, '').trim()
  const low = s.toLowerCase()
  const preLow = FAL_STYLE_PREFIX.toLowerCase()
  if (!low.startsWith(preLow)) {
    s = `${FAL_STYLE_PREFIX}, ${s}`
  }
  const negLow = FAL_NEGATIVE_CONSTRAINTS.toLowerCase()
  if (!s.toLowerCase().includes(negLow)) {
    s = `${s}, ${FAL_NEGATIVE_CONSTRAINTS}`
  }
  return s
}

/**
 * @param {Array<{ role: 'user' | 'assistant', content: string }>} priorMessages
 * @param {string} witnessUtterance
 * @returns {Promise<{ imagePrompt: string, messages: typeof priorMessages }>}
 */
export async function runClaudeTurn(priorMessages, witnessUtterance) {
  if (!hasAnthropicKey()) {
    throw new Error('Missing VITE_ANTHROPIC_API_KEY')
  }

  const messages = [
    ...priorMessages,
    { role: 'user', content: witnessUtterance },
  ]

  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': import.meta.env.VITE_ANTHROPIC_API_KEY,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  }

  const res = await fetch(`${anthropicOrigin()}/v1/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1024,
      system: CLAUDE_SYSTEM_PROMPT,
      messages,
    }),
  })

  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Claude ${res.status}: ${body}`)
  }

  const data = await res.json()
  const block = data.content?.find((b) => b.type === 'text')
  const rawPrompt = (block?.text || '').trim()
  if (!rawPrompt) {
    throw new Error('Claude returned an empty prompt')
  }

  const imagePrompt = normalizeFalImagePrompt(rawPrompt)

  const nextMessages = [
    ...messages,
    { role: 'assistant', content: imagePrompt },
  ]

  return { imagePrompt, messages: nextMessages }
}
