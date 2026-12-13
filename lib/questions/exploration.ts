import { gardenConceptForQuestion, openVisualise, plantedQuestion, createQuestion } from './workspace.ts'
import type { QuestionRecord, Workspace } from './types.ts'

// A new question lives in this returned workspace until Keep this.
// The account workspace passed in is not modified.
export function beginExploration(account: Workspace, text: string): { workspace: Workspace; question: QuestionRecord } | { error: string } {
  const original = plantedQuestion(text)
  if (!original) return { error: 'Enter a question first.' }
  if (original.length > 2000) return { error: 'Keep a question within 2000 characters.' }
  const question = createQuestion(original)
  const opened = openVisualise({
    ...account,
    questions: [question, ...account.questions.filter((item) => item.id !== question.id)],
    focusQuestionId: question.id,
    focusConceptId: null,
  }, question.id)
  if (opened.stage !== 'visualise' || opened.focusQuestionId !== question.id) return { error: 'This question could not be opened.' }
  return { workspace: opened, question }
}

// Discard of a question that has never been stored. No concept was saved.
export function abandonPendingExploration(after: Workspace, questionId: string) {
  return after.stage !== 'visualise' && !gardenConceptForQuestion(after.concepts, questionId)
}

// Keep this, or the follow-up that leaves Visualise after the concept exists.
export function explorationShouldCommit(before: Workspace, after: Workspace, questionId: string) {
  const addedConcept = after.concepts.some((concept) => !before.concepts.some((item) => item.id === concept.id))
  const savedConcept = Boolean(gardenConceptForQuestion(after.concepts, questionId))
  const stageChanged = after.stage !== before.stage || after.focusConceptId !== before.focusConceptId
  return addedConcept || (savedConcept && stageChanged)
}

// The account workspace plus the question and concept from a kept exploration.
// A question that is already stored is left as it is.
export function keptExplorationWorkspace(account: Workspace, local: Workspace, question: QuestionRecord): Workspace {
  const questions = account.questions.some((item) => item.id === question.id)
    ? account.questions
    : [question, ...account.questions]
  const created = local.concepts.filter((concept) => !account.concepts.some((item) => item.id === concept.id))
  return {
    ...account,
    questions,
    concepts: [...created, ...account.concepts],
    drafts: account.drafts.filter((draft) => draft.questionId !== question.id),
    stage: local.stage,
    focusQuestionId: local.focusQuestionId,
    focusConceptId: local.focusConceptId,
  }
}

// A question inserted for this Keep can be removed when the concept was definitely not stored.
// An existing question, a saved provenance link, or an uncertain response stays.
export function unkeptQuestionCanBeRemoved(input: { createdInThisSave: boolean; failure: string; hasProvenanceLink: boolean }) {
  if (!input.createdInThisSave || input.hasProvenanceLink) return false
  if (!input.failure.trim()) return false
  if (/confirmed|network could not reach|failed to fetch|fetch failed/i.test(input.failure)) return false
  return true
}
