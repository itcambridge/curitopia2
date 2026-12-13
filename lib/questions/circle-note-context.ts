import { createClient } from '@/lib/supabase/server'
import { circleName, type CircleName } from '@/lib/questions/experience-content'
import { assembleCuratedExploration } from '@/lib/questions/experience-exploration'
import type { CircleNoteConcept, CircleNoteContext, CircleNoteQuestion } from '@/lib/questions/circle-note-suggestion'

function clip(value: string, limit: number) {
  const text = value.trim()
  return text.length <= limit ? text : text.slice(0, limit)
}

export async function loadCircleNoteContext(input: {
  curiosityId: string
  experienceId: string
  connections: readonly string[]
}): Promise<(CircleNoteContext & { circleNotes: string[] }) | null> {
  const supabase = await createClient()
  const curiosity = await supabase.from('curiosities').select('name').eq('id', input.curiosityId).maybeSingle()
  if (curiosity.error) throw new Error('The experience could not be read.')
  if (!curiosity.data?.name) return null

  const experience = await supabase
    .from('experiences')
    .select('north_star')
    .eq('id', input.experienceId)
    .eq('curiosity_id', input.curiosityId)
    .maybeSingle()
  if (experience.error) throw new Error('The experience could not be read.')
  if (!experience.data) return null

  const notes = await supabase
    .from('experience_circle_items')
    .select('circle, body')
    .eq('experience_id', input.experienceId)
    .order('created_at', { ascending: true })
  if (notes.error) throw new Error('The experience could not be read.')
  const kept: { circle: CircleName; body: string }[] = []
  for (const row of notes.data ?? []) {
    const circle = circleName(row.circle)
    const body = clip(row.body ?? '', 240)
    if (!circle || !body) continue
    kept.push({ circle, body })
  }

  const questions = await supabase
    .from('questions')
    .select('original_text, considered_text, disposition, merged_into_id, created_at')
    .eq('curiosity_id', input.curiosityId)
    .order('created_at', { ascending: false })
    .limit(24)
  if (questions.error) throw new Error('The experience could not be read.')
  const questionContext: CircleNoteQuestion[] = []
  for (const row of questions.data ?? []) {
    if (row.disposition === 'discarded' || row.merged_into_id) continue
    const originalText = clip(row.original_text ?? '', 400)
    if (!originalText) continue
    const considered = row.considered_text ? clip(row.considered_text, 400) : ''
    questionContext.push({ originalText, consideredText: considered || null })
  }

  const conceptRows = await supabase
    .from('concepts')
    .select('id, title, for_considered_text, created_at')
    .eq('curiosity_id', input.curiosityId)
    .order('created_at', { ascending: false })
    .limit(16)
  if (conceptRows.error) throw new Error('The experience could not be read.')
  const conceptIds = (conceptRows.data ?? []).map((row) => row.id)
  const linkRows = conceptIds.length === 0
    ? { data: [], error: null }
    : await supabase
      .from('concept_questions')
      .select('concept_id, question_id, original_text_snapshot, considered_text_snapshot')
      .eq('curiosity_id', input.curiosityId)
      .in('concept_id', conceptIds)
  if (linkRows.error) throw new Error('The experience could not be read.')

  const exploration = assembleCuratedExploration(
    (conceptRows.data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      forConsideredText: row.for_considered_text,
      createdAt: row.created_at,
    })),
    (linkRows.data ?? []).map((row) => ({
      conceptId: row.concept_id,
      questionId: row.question_id,
      originalText: row.original_text_snapshot,
      consideredText: row.considered_text_snapshot,
    })),
  )
  const provenanceById = new Map(exploration.provenance.map((entry) => [entry.id, entry]))
  const concepts: CircleNoteConcept[] = exploration.concepts.map((concept) => {
    const origin = concept.provenanceIds.map((id) => provenanceById.get(id)).find((entry) => entry?.originalText)
    return {
      title: clip(concept.title, 80),
      forConsideredText: clip(concept.forConsideredText, 400),
      originalText: clip(origin?.originalText ?? concept.forConsideredText, 400),
      consideredText: origin?.consideredText ? clip(origin.consideredText, 400) : null,
    }
  })

  return {
    curiosityName: clip(curiosity.data.name, 200),
    northStar: experience.data.north_star ? clip(experience.data.north_star, 400) : null,
    notes: kept,
    questions: questionContext,
    concepts,
    connections: input.connections.map((item) => clip(item, 240)).filter(Boolean).slice(0, 8),
    circleNotes: kept.map((note) => note.body),
  }
}
