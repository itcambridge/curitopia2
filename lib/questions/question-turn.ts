import { metaphorDirections } from '../providers/prompts.ts'
import type { MetaphorId } from '../providers/types.ts'
import { titleProblem } from './title.ts'

// One request asks for one direction. The next attempt moves to the next direction.
export function nextImageDirection(used: readonly MetaphorId[]): MetaphorId {
  const ids = metaphorDirections.map((direction) => direction.id)
  const last = used.length > 0 ? used[used.length - 1] : null
  if (!last) return ids[0]
  const index = ids.indexOf(last)
  if (index < 0) return ids[0]
  return ids[(index + 1) % ids.length]
}

export function singleImageBody(input: {
  consideredText: string
  originalText: string
  direction: MetaphorId
  runId: string
}) {
  return {
    consideredText: input.consideredText,
    originalText: input.originalText,
    direction: input.direction,
    runId: input.runId,
  }
}

export function firstUsableTitle(titles: readonly string[]): string | null {
  for (const title of titles) {
    if (!titleProblem(title)) return title.trim().replace(/\s+/g, ' ')
  }
  return null
}
