import { beginAiTurn, type AiSession } from './policy.ts'
import {
  acceptNoteSuggestion,
  circleNoteMessages,
  readCircleNoteRequest,
  type CircleNoteContext,
} from '../questions/circle-note-suggestion.ts'
import type { CircleName } from '../questions/experience-content.ts'
import type { ExperienceWriteTarget } from '../questions/experience.ts'

type Gate = {
  session: AiSession
  authenticate: (endpoint: 'experience', session: AiSession) => Promise<Response | { userId: string }>
}

const productionNotice = 'This copy is connected to the production database. The curiosity stays as it is. Nothing was sent.'
const refusedNotice = 'Experience records are stored only for the development project named in the allowlist. Nothing was sent.'

export async function circleNoteTurnHttp(
  request: Request,
  gate: Gate,
  deps: {
    writeTarget: () => ExperienceWriteTarget
    loadContext: (input: {
      curiosityId: string
      experienceId: string
      connections: readonly string[]
    }) => Promise<(CircleNoteContext & { circleNotes: readonly string[] }) | null>
    wouldCall: () => boolean
    complete: (input: { circle: CircleName; context: CircleNoteContext }) => Promise<{ note: string } | { error: string }>
  },
) {
  const auth = await gate.authenticate('experience', gate.session)
  if (auth instanceof Response) return auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'The request could not be read. Nothing was saved.' }, { status: 400 })
  }
  const parsed = readCircleNoteRequest(body)
  if ('error' in parsed) return Response.json({ error: parsed.error }, { status: 400 })

  const target = deps.writeTarget()
  if (target !== 'allowed') {
    return Response.json({ error: target === 'production' ? productionNotice : refusedNotice }, { status: 403 })
  }

  let context: (CircleNoteContext & { circleNotes: readonly string[] }) | null
  try {
    context = await deps.loadContext({
      curiosityId: parsed.curiosityId,
      experienceId: parsed.experienceId,
      connections: parsed.connections,
    })
  } catch {
    return Response.json({ error: 'The experience could not be read. Nothing was saved.' }, { status: 503 })
  }
  if (!context) {
    return Response.json({ error: 'That experience is not in this curiosity. Nothing was saved.' }, { status: 404 })
  }
  if (!deps.wouldCall()) {
    return Response.json({ error: 'No text model is connected. You can still write the note yourself. Nothing was saved.' }, { status: 503 })
  }

  const turn = beginAiTurn(auth.userId, 'experience')
  if (turn instanceof Response) return turn
  try {
    const result = await deps.complete({
      circle: parsed.circle,
      context: {
        curiosityName: context.curiosityName,
        northStar: context.northStar,
        notes: context.notes,
        questions: context.questions,
        concepts: context.concepts,
        connections: context.connections,
      },
    })
    if ('error' in result) return Response.json({ error: result.error }, { status: 502 })
    const accepted = acceptNoteSuggestion(result.note, context.circleNotes)
    if ('error' in accepted) return Response.json({ error: accepted.error }, { status: 422 })
    return Response.json({ note: accepted.note, circle: parsed.circle })
  } catch {
    return Response.json({ error: 'A suggestion could not be prepared. Nothing was saved.' }, { status: 502 })
  } finally {
    turn()
  }
}

export function circleNoteCompletion(input: { circle: CircleName; context: CircleNoteContext }) {
  return circleNoteMessages(input.circle, input.context)
}
