import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { firstUsableTitle, nextImageDirection, singleImageBody } from './question-turn.ts'

assert.equal(nextImageDirection([]), 'tension')
assert.equal(nextImageDirection(['tension']), 'trace')
assert.equal(nextImageDirection(['tension', 'trace']), 'scale')
assert.equal(nextImageDirection(['tension', 'trace', 'scale']), 'relation')
assert.equal(nextImageDirection(['tension', 'trace', 'scale', 'relation']), 'tension')

const body = singleImageBody({
  consideredText: 'Why do leaves turn?',
  originalText: 'Why do leaves turn?',
  direction: 'trace',
  runId: '55555555-5555-4555-8555-555555555555',
})
assert.deepEqual(Object.keys(body).sort(), ['consideredText', 'direction', 'originalText', 'runId'])
assert.equal(body.direction, 'trace')
assert.equal(firstUsableTitle(['one two three', 'Quiet horizon']), 'Quiet horizon')
assert.equal(firstUsableTitle(['', '   ']), null)

const view = readFileSync(new URL('../../components/studio/question-turn.tsx', import.meta.url), 'utf8')
const keepStart = view.indexOf('async function keep')
const keepBody = view.slice(keepStart, view.indexOf('const titleIssue', keepStart))
assert.equal(keepStart > 0, true)
assert.equal(keepBody.includes('problem !== null'), true)
assert.equal(keepBody.indexOf('problem !== null') < keepBody.indexOf('gardenAfterSavedConcept'), true)
assert.equal(keepBody.includes('saveConcept'), true)
assert.equal(view.includes('/api/images'), true)
assert.equal(view.includes('/api/titles'), true)
assert.equal(view.includes('/api/consider'), false)
assert.equal(view.includes('singleImageBody'), true)
assert.equal(view.includes('imageCounts'), false)
assert.equal(view.includes('addQuestion'), false)
assert.equal(view.includes('generationWording'), true)
assert.equal(view.includes('Keep this'), true)
assert.equal(view.includes('Discard'), true)
assert.equal(view.includes('Try again'), true)
assert.equal(view.includes('clearImageDraft'), true)

const workspace = readFileSync(new URL('../../components/studio/curiosity-workspace.tsx', import.meta.url), 'utf8')
const askStart = workspace.indexOf('function ask')
const askBody = workspace.slice(askStart, workspace.indexOf('function explore', askStart))
assert.equal(askBody.includes('beginExploration'), true)
assert.equal(askBody.includes('addQuestion'), false)
assert.equal(askBody.includes('onChange'), false)
assert.equal(askBody.includes('prepareQuestionVisual'), false)
assert.equal(workspace.includes('keptExplorationWorkspace'), true)
assert.equal(workspace.includes('abandonPendingExploration'), true)
assert.equal(workspace.includes('What are you curious about?'), true)
assert.equal(workspace.includes('presentation="workspace"'), true)
assert.equal(workspace.includes('presentation="questions"'), true)
assert.equal(workspace.includes('Saving your question'), false)

console.log('question turn checks passed')
