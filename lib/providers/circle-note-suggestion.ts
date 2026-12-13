import { assistantText } from './title-suggestions.ts'
import { providerFailure, readProviderError } from './provider-error.ts'
import { readSuggestedNote } from '../questions/circle-note-suggestion.ts'

const noteSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['note'],
  properties: {
    note: { type: 'string', maxLength: 240 },
  },
} as const

const unchanged = 'Nothing was saved.'

function failure(status: number, code: string) {
  const specific = providerFailure(status, '', code, 'text model', 'Nothing was saved. ')
  if (specific) return specific
  return `The text model could not reply. ${unchanged}`
}

export async function requestCircleNoteSuggestion(input: {
  apiKey: string
  model: string
  messages: readonly { role: 'system' | 'user'; content: string }[]
  fetchImpl?: typeof fetch
}): Promise<{ note: string } | { error: string }> {
  if (!input.apiKey.trim() || !input.model.trim()) {
    return { error: `No text model is connected. You can still write the note yourself. ${unchanged}` }
  }
  const fetchImpl = input.fetchImpl ?? fetch
  let response: Response
  try {
    response = await fetchImpl('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${input.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: input.model,
        reasoning_effort: 'low',
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'circle_note_suggestion',
            strict: true,
            schema: noteSchema,
          },
        },
        max_completion_tokens: 400,
        messages: input.messages,
      }),
      signal: AbortSignal.timeout(60_000),
    })
  } catch {
    return { error: `The text model did not finish. ${unchanged}` }
  }
  if (!response.ok) {
    let code = ''
    try {
      code = readProviderError(await response.json()).code
    } catch {
      code = ''
    }
    return { error: failure(response.status, code) }
  }
  let choice: { finish_reason?: string; message?: { content?: unknown; refusal?: unknown } } | undefined
  try {
    const body = await response.json() as { choices?: { finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }[] }
    choice = body.choices?.[0]
  } catch {
    return { error: `The suggestion could not be understood. ${unchanged}` }
  }
  const content = assistantText(choice?.message)
  if (!content) return { error: `The text model returned no suggestion. ${unchanged}` }
  const parsed = readSuggestedNote(content)
  if ('error' in parsed) return parsed
  return { note: parsed.note }
}
