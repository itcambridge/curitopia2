import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { abandonPendingExploration, beginExploration, explorationShouldCommit, keptExplorationWorkspace, unkeptQuestionCanBeRemoved } from './exploration.ts'
import { originatingQuestionId } from './library-carousel.ts'
import {
  addImageCandidate,
  beginImageSet,
  clearImageDraft,
  emptyWorkspace,
  gardenAfterSavedConcept,
  gardenConceptForQuestion,
  questionPlace,
  saveConcept,
  selectCandidate,
} from './workspace.ts'

const account = emptyWorkspace()
const started = beginExploration(account, 'Why do leaves turn')
assert.equal('question' in started, true)
if (!('question' in started)) throw new Error('exploration did not start')
assert.equal(account.questions.length, 0)
assert.equal(started.question.consideredText, null)
assert.equal(started.question.originalText, 'Why do leaves turn?')
assert.equal(started.workspace.stage, 'visualise')
assert.equal(started.workspace.questions.length, 1)
assert.equal(started.workspace.concepts.length, 0)

const again = beginImageSet(started.workspace, started.question.id, started.question.originalText)
const first = addImageCandidate(again, started.question.id, oneImage('tension', 'one'), started.question.originalText)
const retried = beginImageSet(first, started.question.id, started.question.originalText)
const second = addImageCandidate(retried, started.question.id, oneImage('trace', 'two'), started.question.originalText)
assert.equal(second.questions.length, 1)
assert.equal(second.questions[0]?.id, started.question.id)
assert.equal(second.concepts.length, 0)
assert.equal(second.drafts[0]?.candidates.length, 1)
assert.equal(second.drafts[0]?.candidates[0]?.id, 'trace')
assert.equal(explorationShouldCommit(first, second, started.question.id), false)

const discarded = clearImageDraft(second, started.question.id)
assert.equal(abandonPendingExploration(discarded, started.question.id), true)
assert.equal(discarded.questions.length, 1)
assert.equal(discarded.concepts.length, 0)

const chosen = selectCandidate(second, started.question.id, 'trace')
const saved = saveConcept(chosen, started.question.id, 'Quiet leaf', [])
assert.equal(explorationShouldCommit(second, saved, started.question.id), true)
assert.equal(saved.questions[0]?.consideredText, null)
assert.equal(saved.questions[0]?.originalText, 'Why do leaves turn?')
assert.equal(saved.concepts.length, 1)
assert.equal(saved.concepts[0]?.title, 'Quiet leaf')
assert.equal(saved.concepts[0]?.forConsideredText, 'Why do leaves turn?')
assert.equal(saved.concepts[0]?.anchorQuestionId, started.question.id)
assert.equal(saved.concepts[0]?.questionIds[0], started.question.id)
const committed = keptExplorationWorkspace(account, saved, started.question)
assert.equal(committed.questions.length, 1)
assert.equal(committed.questions[0]?.id, started.question.id)
assert.equal(committed.concepts.length, 1)
assert.equal(questionPlace(committed, committed.questions[0]!), 'Blossom')
assert.equal(gardenConceptForQuestion(committed.concepts, started.question.id)?.id, saved.concepts[0]?.id)
const reloaded = originatingQuestionId({
  anchorQuestionId: null,
  forConsideredText: saved.concepts[0]!.forConsideredText,
  sources: [{ questionId: started.question.id, consideredText: null }],
})
assert.equal(reloaded, started.question.id)
const repeated = keptExplorationWorkspace(committed, saved, started.question)
assert.equal(repeated.questions.length, 1)
assert.equal(repeated.concepts.length, 1)
const settled = gardenAfterSavedConcept(saved, started.question.id, saved.concepts[0]!.id)
assert.equal(explorationShouldCommit(saved, settled, started.question.id), true)
assert.equal(settled.stage, 'gather')
const withConcept = keptExplorationWorkspace(account, { ...saved, stage: 'visualise' }, started.question)
const finished = gardenAfterSavedConcept(withConcept, started.question.id, saved.concepts[0]!.id)
assert.equal(finished.stage, 'gather')
assert.equal(finished.questions.length, 1)
assert.equal(finished.questions[0]?.consideredText, null)
assert.equal(finished.concepts.length, 1)
assert.equal(finished.concepts[0]?.questionIds[0], started.question.id)

const existing = beginExploration(emptyWorkspace(), 'What stays after discard')
if (!('question' in existing)) throw new Error('existing exploration did not start')
const stored = { ...emptyWorkspace(), questions: [existing.question] }
const reopened = beginImageSet({ ...stored, stage: 'visualise', focusQuestionId: existing.question.id }, existing.question.id, existing.question.originalText)
const dropped = clearImageDraft(reopened, existing.question.id)
assert.equal(dropped.questions.length, 1)
assert.equal(dropped.questions[0]?.id, existing.question.id)
assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: false, failure: 'The selected image could not be uploaded. The concept was not kept.', hasProvenanceLink: false }), false)

assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: true, failure: 'The selected image could not be uploaded. The concept was not kept.', hasProvenanceLink: false }), true)
assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: true, failure: 'The concept could not be saved.', hasProvenanceLink: false }), true)
assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: true, failure: 'The concept sources could not be saved.', hasProvenanceLink: true }), false)
assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: true, failure: 'The network could not reach the account. Nothing new was confirmed.', hasProvenanceLink: false }), false)
assert.equal(unkeptQuestionCanBeRemoved({ createdInThisSave: true, failure: 'The save could not be confirmed.', hasProvenanceLink: false }), false)
const persistence = readFileSync(new URL('./supabase-questions.ts', import.meta.url), 'utf8')
const accountWrite = readFileSync(new URL('../../components/studio/use-account-workspace.ts', import.meta.url), 'utf8')
assert.equal(persistence.includes('removeQuestionIfUnkept'), true)
assert.equal(persistence.includes("from('questions').delete()"), true)
assert.equal(accountWrite.includes('questionsSaved && conceptsChanged'), true)
assert.equal(accountWrite.indexOf('await syncQuestionChanges') < accountWrite.indexOf('await syncConceptChanges'), true)
assert.equal(accountWrite.includes('removeQuestionIfUnkept'), true)

function oneImage(id: 'tension' | 'trace', src: string) {
  return {
    source: 'openai' as const,
    notice: 'Made 1 image call.',
    reportedCostUsd: 0.1,
    stoppedBecause: 'complete' as const,
    model: 'gpt-image-2.5-flare',
    promptVersion: 'image-eval-1',
    candidates: [{ id, label: id, metaphor: id, prompt: 'hidden', src: `data:image/svg+xml,${src}`, source: 'openai' as const, usage: null }],
  }
}

console.log('exploration checks passed')
