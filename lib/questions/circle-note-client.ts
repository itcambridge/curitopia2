import { withBasePath } from '@/lib/paths'
import type { CircleName } from '@/lib/questions/experience-content'

const unchanged = 'Nothing was saved.'

export async function requestCircleNote(input: {
  curiosityId: string
  experienceId: string
  circle: CircleName
  connections: readonly string[]
}): Promise<{ note: string; circle: CircleName }> {
  let response: Response
  try {
    response = await fetch(withBasePath('/api/experience/note'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        curiosityId: input.curiosityId,
        experienceId: input.experienceId,
        circle: input.circle,
        connections: input.connections,
      }),
    })
  } catch {
    throw new Error(`A suggestion could not be prepared. ${unchanged}`)
  }
  let payload: { note?: unknown; circle?: unknown; error?: string } = {}
  try {
    payload = await response.json() as { note?: unknown; circle?: unknown; error?: string }
  } catch {
    payload = {}
  }
  if (!response.ok || typeof payload.note !== 'string' || payload.circle !== input.circle) {
    throw new Error(payload.error || `A suggestion could not be prepared. ${unchanged}`)
  }
  return { note: payload.note, circle: input.circle }
}
