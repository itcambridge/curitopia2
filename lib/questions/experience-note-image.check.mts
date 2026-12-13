import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { metaphorDirections } from '../providers/prompts.ts'
import {
  experienceNoteConcept,
  experienceNoteImageBody,
  experienceNoteTitleBody,
  firstExperienceNoteDirection,
  nextExperienceNoteDirection,
} from './experience-note-image.ts'

const topic = {
  curiosityId: '11111111-1111-4111-8111-111111111111',
  experienceId: '22222222-2222-4222-8222-222222222222',
  itemId: '33333333-3333-4333-8333-333333333333',
  circle: 'control' as const,
  originalText: 'Choose one quiet hour before messages begin',
  snapshotToken: 'signed-snapshot',
}
const first = firstExperienceNoteDirection()
assert.equal(first, metaphorDirections[0].id)
const second = nextExperienceNoteDirection([first])
assert.equal(second, metaphorDirections[1].id)
assert.notEqual(first, second)

const image = experienceNoteImageBody({
  consideredText: topic.originalText,
  direction: first,
  runId: '44444444-4444-4444-8444-444444444444',
  snapshotToken: topic.snapshotToken,
})
assert.equal(image.direction, first)
assert.equal(image.source.kind, 'experience-topic')
assert.equal(image.source.token, topic.snapshotToken)
assert.equal('originalText' in image, false)
assert.equal('n' in image, false)

const title = experienceNoteTitleBody({
  consideredText: topic.originalText,
  metaphor: 'a held hour',
  imageSrc: 'data:image/png;base64,aaaa',
  snapshotToken: topic.snapshotToken,
})
assert.equal(title.source.kind, 'experience-topic')
assert.equal(title.questions.length, 0)

const concept = experienceNoteConcept({
  id: '55555555-5555-4555-8555-555555555555',
  now: '2026-12-13T12:00:00.000Z',
  title: 'Quiet Hour',
  consideredText: topic.originalText,
  model: 'test-image',
  promptVersion: 'v1',
  candidate: { src: 'data:image/png;base64,aaaa', label: 'Tension', source: 'openai' },
  topic,
})
assert.equal(concept.id === topic.itemId, false)
assert.equal(concept.questionIds.length, 0)
assert.equal(concept.anchorQuestionId, null)
assert.equal(concept.sources.length, 0)
assert.equal(concept.title, 'Quiet Hour')
assert.equal(concept.forConsideredText, topic.originalText)
assert.equal(concept.experienceSource?.itemId, topic.itemId)
assert.equal(concept.experienceSource?.circle, 'control')
assert.equal(concept.experienceSource?.originalText, topic.originalText)
assert.equal(concept.experienceSource?.snapshotToken, topic.snapshotToken)
assert.equal(concept.experienceSource?.curiosityId, topic.curiosityId)
assert.equal(concept.experienceSource?.experienceId, topic.experienceId)
assert.equal(concept.imagePath, null)

const retried = experienceNoteConcept({
  id: concept.id,
  now: concept.createdAt,
  title: concept.title,
  consideredText: topic.originalText,
  model: 'test-image',
  promptVersion: 'v1',
  candidate: { src: 'data:image/png;base64,aaaa', label: 'Tension', source: 'openai' },
  topic,
})
assert.equal(retried.id, concept.id)

const view = readFileSync(new URL('../../components/studio/experience-note-image.tsx', import.meta.url), 'utf8')
const overlay = readFileSync(new URL('../../components/studio/experience-visualise.tsx', import.meta.url), 'utf8')
const clearing = readFileSync(new URL('../../components/studio/experience-clearing.tsx', import.meta.url), 'utf8')
assert.equal(view.includes('/api/images'), true)
assert.equal(view.includes('/api/titles'), true)
assert.equal(view.includes('experienceNoteImageBody'), true)
assert.equal(view.includes('experienceNoteConcept'), true)
assert.equal(view.includes('Keep this'), true)
assert.equal(view.includes('Try again'), true)
assert.equal(view.includes('Discard'), true)
assert.equal(view.includes('addCircleItem'), false)
assert.equal(view.includes('saveConcept('), false)
assert.equal(view.includes('.insert('), false)
assert.equal(view.includes('.from('), false)
const keep = view.slice(view.indexOf('async function keep'), view.indexOf('const titleIssue'))
assert.equal(keep.indexOf('onSavingChange?.(true)') < keep.indexOf('await onSaved'), true)
assert.equal(keep.indexOf('await onSaved') < keep.indexOf('onClose()'), true)
assert.equal(overlay.includes('ExperienceNoteImage'), true)
assert.equal(overlay.includes('ExperienceTopicVisualisation'), true)
assert.equal(overlay.includes('imagine'), true)
assert.equal(clearing.includes('imagine={imagineNoteId === visualising.id}'), true)
assert.equal(clearing.includes('setVisualisingId(null)'), true)
const phrase = clearing.slice(clearing.indexOf('function acceptSuggestedPhrase'), clearing.indexOf('function acceptSuggestedStar'))
assert.equal(phrase.includes('setVisualisingId'), false)
assert.equal(phrase.includes('setImagineNoteId'), false)

console.log('experience note image checks passed')
