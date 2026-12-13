import type { MetaphorId, ProviderSource } from '../providers/types.ts'
import type { CircleName } from './experience-content.ts'
import { nextImageDirection } from './question-turn.ts'
import { cleanTitle } from './title.ts'
import type { ConceptRecord } from './types.ts'

export type ExperienceNoteTopic = {
  curiosityId: string
  experienceId: string
  itemId: string
  circle: CircleName
  originalText: string
  snapshotToken: string
}

// One image request for a saved Circle note. The signed snapshot, not this body, is the source of the note wording.
export function experienceNoteImageBody(input: {
  consideredText: string
  direction: MetaphorId
  runId: string
  snapshotToken: string
}) {
  return {
    consideredText: input.consideredText,
    direction: input.direction,
    runId: input.runId,
    source: { kind: 'experience-topic' as const, token: input.snapshotToken },
  }
}

export function experienceNoteTitleBody(input: {
  consideredText: string
  metaphor: string
  imageSrc: string
  snapshotToken: string
}) {
  return {
    consideredText: input.consideredText,
    metaphor: input.metaphor,
    imageSrc: input.imageSrc,
    questions: [] as { originalText: string; consideredText: null }[],
    source: { kind: 'experience-topic' as const, token: input.snapshotToken },
  }
}

export function firstExperienceNoteDirection() {
  return nextImageDirection([])
}

export function nextExperienceNoteDirection(used: readonly MetaphorId[]) {
  return nextImageDirection(used)
}

export function experienceNoteConcept(input: {
  id: string
  now: string
  title: string
  consideredText: string
  model: string
  promptVersion: string
  candidate: { src: string; label: string; source: ProviderSource }
  topic: ExperienceNoteTopic
}): ConceptRecord {
  return {
    id: input.id,
    title: cleanTitle(input.title),
    imageSrc: input.candidate.src,
    imagePath: null,
    imageLabel: input.candidate.label,
    imageSource: input.candidate.source,
    model: input.model,
    promptVersion: input.promptVersion,
    forConsideredText: input.consideredText.trim(),
    anchorQuestionId: null,
    questionIds: [],
    sources: [],
    experienceSource: {
      linkId: crypto.randomUUID(),
      experienceId: input.topic.experienceId,
      itemId: input.topic.itemId,
      curiosityId: input.topic.curiosityId,
      circle: input.topic.circle,
      originalText: input.topic.originalText.trim(),
      snapshotToken: input.topic.snapshotToken,
    },
    createdAt: input.now,
    updatedAt: input.now,
  }
}
