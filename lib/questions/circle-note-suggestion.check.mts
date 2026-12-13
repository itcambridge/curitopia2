import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { circleNoteTurnHttp } from '../ai/circle-note-turn.ts'
import {
  acceptNoteSuggestion,
  circleNoteMessages,
  readCircleNoteRequest,
  repeatsExistingNote,
  type CircleNoteContext,
} from './circle-note-suggestion.ts'

const existing = ['Evening rest before the noise of the day']
assert.equal(repeatsExistingNote('Evening rest before the noise of the day.', existing), true)
assert.equal(repeatsExistingNote('Choose one quiet hour before messages begin', existing), false)
assert.equal('note' in acceptNoteSuggestion('   ', existing), false)
assert.equal('note' in acceptNoteSuggestion('a'.repeat(241), existing), false)
assert.equal('error' in acceptNoteSuggestion(existing[0], existing) && acceptNoteSuggestion(existing[0], existing).error.includes('Nothing was saved'), true)
const kept = acceptNoteSuggestion('Choose one quiet hour before messages begin', existing)
assert.equal('note' in kept && kept.note, 'Choose one quiet hour before messages begin')

const request = readCircleNoteRequest({
  curiosityId: '11111111-1111-4111-8111-111111111111',
  experienceId: '22222222-2222-4222-8222-222222222222',
  circle: 'influence',
  connections: ['A concern can move through an influence.', 12, ''],
})
assert.equal('circle' in request && request.circle, 'influence')
assert.deepEqual('connections' in request && request.connections, ['A concern can move through an influence.'])
assert.equal('error' in readCircleNoteRequest({ circle: 'garden' }), true)

const context: CircleNoteContext = {
  curiosityName: 'Creative abundance',
  northStar: 'Build friendships through shared interests',
  notes: [{ circle: 'control', body: existing[0] }],
  questions: [{ originalText: 'How do I make friends without forcing it?', consideredText: 'Which invitations can I offer this week?' }],
  concepts: [{ title: 'Shared table', forConsideredText: 'A table set for two', originalText: 'How do I make friends without forcing it?', consideredText: 'Which invitations can I offer this week?' }],
  connections: ['A concern can move through an influence.'],
}
const messages = circleNoteMessages('control', context)
const prompt = messages.map((message) => message.content).join('\n')
assert.equal(prompt.includes('classification is Control'), true)
assert.equal(prompt.includes('Selected classification: Control'), true)
assert.equal(prompt.includes('directly choose, do, or manage'), true)
assert.equal(prompt.includes('Build friendships through shared interests'), true)
assert.equal(prompt.includes('How do I make friends without forcing it?'), true)
assert.equal(prompt.includes('Which invitations can I offer this week?'), true)
assert.equal(prompt.includes('Shared table'), true)
assert.equal(prompt.includes(existing[0]), true)
assert.equal(prompt.includes('A concern can move through an influence.'), true)
assert.equal(circleNoteMessages('concern', context).map((message) => message.content).join('\n').includes('outside their direct control'), true)

const gate = {
  session: { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } },
  authenticate: async () => ({ userId: 'user-1' }),
}
const loaded = {
  ...context,
  circleNotes: context.notes.map((note) => note.body),
}
let saved = false
const response = await circleNoteTurnHttp(new Request('http://localhost/api/experience/note', {
  method: 'POST',
  body: JSON.stringify({
    curiosityId: '11111111-1111-4111-8111-111111111111',
    experienceId: '22222222-2222-4222-8222-222222222222',
    circle: 'control',
  }),
}), gate, {
  writeTarget: () => 'allowed',
  loadContext: async () => loaded,
  wouldCall: () => true,
  complete: async ({ circle }) => {
    assert.equal(circle, 'control')
    return { note: 'Choose one quiet hour before messages begin' }
  },
})
assert.equal(response.status, 200)
assert.deepEqual(await response.json(), { note: 'Choose one quiet hour before messages begin', circle: 'control' })
assert.equal(saved, false)

const duplicate = await circleNoteTurnHttp(new Request('http://localhost/api/experience/note', {
  method: 'POST',
  body: JSON.stringify({
    curiosityId: '11111111-1111-4111-8111-111111111111',
    experienceId: '22222222-2222-4222-8222-222222222222',
    circle: 'concern',
  }),
}), gate, {
  writeTarget: () => 'allowed',
  loadContext: async () => loaded,
  wouldCall: () => true,
  complete: async () => ({ note: existing[0] }),
})
assert.equal(duplicate.status, 422)
const duplicateBody = await duplicate.json() as { error: string }
assert.equal(duplicateBody.error.includes('Nothing was saved'), true)

const missing = await circleNoteTurnHttp(new Request('http://localhost/api/experience/note', {
  method: 'POST',
  body: JSON.stringify({
    curiosityId: '11111111-1111-4111-8111-111111111111',
    experienceId: '22222222-2222-4222-8222-222222222222',
    circle: 'influence',
  }),
}), gate, {
  writeTarget: () => 'allowed',
  loadContext: async () => null,
  wouldCall: () => true,
  complete: async () => {
    saved = true
    return { note: 'This must not be kept' }
  },
})
assert.equal(missing.status, 404)
assert.equal(saved, false)

const route = readFileSync(new URL('../../app/api/experience/note/route.ts', import.meta.url), 'utf8')
const turn = readFileSync(new URL('../ai/circle-note-turn.ts', import.meta.url), 'utf8')
const contextSource = readFileSync(new URL('./circle-note-context.ts', import.meta.url), 'utf8')
const clearing = readFileSync(new URL('../../components/studio/experience-clearing.tsx', import.meta.url), 'utf8')
const client = readFileSync(new URL('./circle-note-client.ts', import.meta.url), 'utf8')
assert.equal(route.includes('loadCircleNoteContext'), true)
assert.equal(route.includes('experienceRouteWriteTarget'), true)
assert.equal(route.includes('addCircleItem'), false)
assert.equal(route.includes('.insert('), false)
assert.equal(route.includes('service_role'), false)
assert.equal(turn.includes('beginAiTurn'), true)
assert.equal(turn.includes('addCircleItem'), false)
assert.equal(turn.includes('reserve_ai_request'), false)
assert.equal(turn.indexOf('deps.writeTarget()') < turn.indexOf('deps.loadContext'), true)
assert.equal(contextSource.includes(".from('questions')"), true)
assert.equal(contextSource.includes(".from('experience_circle_items')"), true)
assert.equal(contextSource.includes(".eq('curiosity_id', input.curiosityId)"), true)
assert.equal(contextSource.includes('.insert('), false)
assert.equal(contextSource.includes('.update('), false)
assert.equal(contextSource.includes('.delete('), false)
const manual = clearing.slice(clearing.indexOf('function addNote'), clearing.indexOf('function generateNote'))
assert.equal(manual.includes('addCircleItem'), true)
assert.equal(manual.includes('setVisualisingId'), false)
assert.equal(manual.includes('setImagineNoteId'), false)
const generate = clearing.slice(clearing.indexOf('function generateNote'), clearing.indexOf('function acceptSuggestion'))
assert.equal(generate.includes('requestCircleNote'), true)
assert.equal(generate.includes('addCircleItem'), false)
assert.equal(generate.includes('setVisualisingId'), false)
const accept = clearing.slice(clearing.indexOf('function acceptSuggestion'), clearing.indexOf('function discardSuggestion'))
assert.equal(accept.includes('addCircleItem'), true)
assert.equal(accept.includes('pending.circle'), true)
assert.equal(accept.indexOf('await addCircleItem') < accept.indexOf('setVisualisingId(saved.id)'), true)
assert.equal(accept.includes('setImagineNoteId(saved.id)'), true)
const discard = clearing.slice(clearing.indexOf('function discardSuggestion'), clearing.indexOf('function saveNote'))
assert.equal(discard.includes('addCircleItem'), false)
assert.equal(discard.includes('setVisualisingId'), false)
assert.equal(clearing.includes('fetch('), false)
assert.equal(clearing.includes('/api/'), false)
assert.equal(client.includes("payload.circle !== input.circle"), true)
assert.equal(client.includes('addCircleItem'), false)

console.log('circle note suggestion checks passed')
