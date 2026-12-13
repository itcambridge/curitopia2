import { circles, type CircleName } from './experience-content.ts'
import type { ConceptRecord } from './types.ts'

export type ExperienceGallery = Record<CircleName, ConceptRecord[]>

export function emptyExperienceGallery(): ExperienceGallery {
  return { concern: [], influence: [], control: [] }
}

// Saved concepts for one experience, newest first.
// The circle and wording are the snapshot from when Visualise opened.
// A later note edit, move, or deletion does not change this list.
function savedForExperience(concepts: readonly ConceptRecord[], experienceId: string): ConceptRecord[] {
  const seen = new Set<string>()
  const matches = concepts.filter((concept) => {
    const source = concept.experienceSource
    if (!source || source.experienceId !== experienceId) return false
    if (!source.originalText.trim()) return false
    if (seen.has(concept.id)) return false
    seen.add(concept.id)
    return true
  })
  matches.sort((left, right) => {
    const byTime = right.createdAt.localeCompare(left.createdAt)
    return byTime === 0 ? left.id.localeCompare(right.id) : byTime
  })
  return matches
}

// Groups saved concepts by the circle stored when Visualise opened.
// Live topic edits, moves, and deletions are not an input.
export function experienceGallery(concepts: readonly ConceptRecord[], experienceId: string): ExperienceGallery {
  const grouped = emptyExperienceGallery()
  for (const concept of savedForExperience(concepts, experienceId)) {
    const circle = concept.experienceSource?.circle
    if (!circle) continue
    grouped[circle].push(concept)
  }
  return grouped
}

export function conceptsForCircleItem(concepts: readonly ConceptRecord[], experienceId: string, itemId: string): ConceptRecord[] {
  return savedForExperience(concepts, experienceId).filter((concept) => concept.experienceSource?.itemId === itemId)
}

// The note card shows one visual: the newest saved concept that has both a title and an image.
export function displayedConceptForItem(concepts: readonly ConceptRecord[], experienceId: string, itemId: string): ConceptRecord | null {
  return conceptsForCircleItem(concepts, experienceId, itemId).find((concept) => concept.title.trim() && concept.imageSrc.trim()) ?? null
}

// Concepts whose live circle note is gone. The snapshot stays; nothing is deleted.
export function unlinkedExperienceConcepts(concepts: readonly ConceptRecord[], experienceId: string, liveItemIds: readonly string[]): ConceptRecord[] {
  const live = new Set(liveItemIds)
  return savedForExperience(concepts, experienceId).filter((concept) => {
    const itemId = concept.experienceSource?.itemId
    return !itemId || !live.has(itemId)
  })
}

export function galleryHasVisualisations(gallery: ExperienceGallery) {
  return circles.some((circle) => gallery[circle.id].length > 0)
}
