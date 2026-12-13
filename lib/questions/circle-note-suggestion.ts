import { circleById, circleItemMaxLength, circleName, prepareCircleText, type CircleName } from './experience-content.ts'

export type CircleNoteQuestion = {
  originalText: string
  consideredText: string | null
}

export type CircleNoteConcept = {
  title: string
  forConsideredText: string
  originalText: string
  consideredText: string | null
}

export type CircleNoteContext = {
  curiosityName: string
  northStar: string | null
  notes: { circle: CircleName; body: string }[]
  questions: CircleNoteQuestion[]
  concepts: CircleNoteConcept[]
  connections: string[]
}

const unchanged = 'Nothing was saved.'

const guidance: Record<CircleName, string> = {
  control: 'Suggest something the person can directly choose, do, or manage.',
  influence: 'Suggest something the person can affect through actions, relationships, or collaboration, without guaranteeing the outcome.',
  concern: 'Suggest something that matters to the person but is substantially outside their direct control.',
}

export function noteIdentity(value: string) {
  return value.trim().toLowerCase().replace(/[“”"'`.!?,;:]+/g, '').replace(/\s+/g, ' ').trim()
}

export function repeatsExistingNote(suggestion: string, existing: readonly string[]) {
  const next = noteIdentity(suggestion)
  if (!next) return false
  return existing.some((item) => {
    const current = noteIdentity(item)
    if (!current) return false
    if (current === next) return true
    const shorter = current.length < next.length ? current : next
    const longer = current.length < next.length ? next : current
    return shorter.length >= 20 && longer.includes(shorter)
  })
}

export function acceptNoteSuggestion(note: string, existing: readonly string[]): { note: string } | { error: string } {
  const prepared = prepareCircleText(note)
  if ('error' in prepared) return { error: `${prepared.error} ${unchanged}` }
  if (repeatsExistingNote(prepared.value, existing)) {
    return { error: `That suggestion repeats a note already in the circles. ${unchanged}` }
  }
  return { note: prepared.value }
}

export function readSuggestedNote(content: string): { note: string } | { error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch {
    return { error: `The suggestion could not be understood. ${unchanged}` }
  }
  if (!parsed || typeof parsed !== 'object' || !('note' in parsed) || typeof parsed.note !== 'string') {
    return { error: `The suggestion could not be understood. ${unchanged}` }
  }
  return { note: parsed.note }
}

function line(label: string, value: string) {
  return `${label}: ${value}`
}

export function circleNoteMessages(circle: CircleName, context: CircleNoteContext) {
  const selected = circleById(circle)
  const notes = context.notes.length === 0
    ? 'None yet.'
    : context.notes.map((note) => `- ${circleById(note.circle).label}: ${note.body}`).join('\n')
  const questions = context.questions.length === 0
    ? 'None yet.'
    : context.questions.map((question) => {
      const considered = question.consideredText?.trim()
      return considered
        ? `- ${question.originalText} (considered: ${considered})`
        : `- ${question.originalText}`
    }).join('\n')
  const concepts = context.concepts.length === 0
    ? 'None yet.'
    : context.concepts.map((concept) => {
      const considered = concept.consideredText?.trim()
      return `- ${concept.title || 'Untitled'}: ${concept.originalText}${considered ? ` (considered: ${considered})` : ''}. Direction: ${concept.forConsideredText}`
    }).join('\n')
  const connections = context.connections.length === 0
    ? 'None recorded for this visit.'
    : context.connections.map((item) => `- ${item}`).join('\n')
  return [
    {
      role: 'system' as const,
      content: [
        'You suggest one Circle note for Curitopia.',
        'A Circle note is the person’s own short record. You do not save it, create an image, or invent a title.',
        `The selected classification is ${selected.label}. ${guidance[circle]}`,
        'Do not choose a different classification.',
        'Use this person’s curiosity and experience. Do not offer generic advice.',
        'Do not repeat an existing note or lightly rephrase one.',
        `Write one concise note of at most ${circleItemMaxLength} characters.`,
        'Return JSON with a single "note" field.',
      ].join(' '),
    },
    {
      role: 'user' as const,
      content: [
        line('Curiosity', context.curiosityName),
        line('North Star', context.northStar ?? 'None yet.'),
        line('Selected classification', selected.label),
        'Questions:',
        questions,
        'Saved concepts and their wording:',
        concepts,
        'Circle notes already kept:',
        notes,
        'Connections held for this visit:',
        connections,
      ].join('\n'),
    },
  ]
}

export function readCircleNoteRequest(body: unknown): { curiosityId: string; experienceId: string; circle: CircleName; connections: string[] } | { error: string } {
  if (!body || typeof body !== 'object') return { error: `The request could not be read. ${unchanged}` }
  const input = body as { curiosityId?: unknown; experienceId?: unknown; circle?: unknown; connections?: unknown }
  const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (typeof input.curiosityId !== 'string' || !idPattern.test(input.curiosityId)) return { error: `The curiosity could not be read. ${unchanged}` }
  if (typeof input.experienceId !== 'string' || !idPattern.test(input.experienceId)) return { error: `The experience could not be read. ${unchanged}` }
  const circle = typeof input.circle === 'string' ? circleName(input.circle) : null
  if (!circle) return { error: `Choose Control, Influence, or Concern. ${unchanged}` }
  const connections = Array.isArray(input.connections)
    ? input.connections.flatMap((item) => typeof item === 'string' && item.trim() ? [item.trim().slice(0, 240)] : []).slice(0, 8)
    : []
  return {
    curiosityId: input.curiosityId.toLowerCase(),
    experienceId: input.experienceId.toLowerCase(),
    circle,
    connections,
  }
}
