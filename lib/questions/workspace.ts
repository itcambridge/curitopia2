import { metaphorDirections } from '../providers/prompts.ts'
import type { ImageSetResult } from '../providers/types'
import { groupSimilarIds } from './duplicates.ts'
import { conceptRemainsVisible, questionDispositionMap } from './library-carousel.ts'
import { cleanTitle, titleProblem } from './title.ts'
import type { CandidateDraft, ConceptRecord, Disposition, QuestionBranch, QuestionRecord, StageId, StoredCandidate, Workspace } from './types'

const stages: StageId[] = ['gather', 'curate', 'visualise', 'distil', 'library']

export function emptyWorkspace(): Workspace {
  return { stage: 'gather', focusQuestionId: null, focusConceptId: null, questions: [], branches: [], drafts: [], concepts: [] }
}

export function isStageId(value: unknown): value is StageId {
  return typeof value === 'string' && stages.includes(value as StageId)
}

function now() {
  return new Date().toISOString()
}

function question(workspace: Workspace, id: string) {
  return workspace.questions.find((item) => item.id === id) ?? null
}

export function createQuestion(originalText: string): QuestionRecord {
  const stamp = now()
  return {
    id: crypto.randomUUID(),
    originalText,
    consideredText: null,
    disposition: 'gathered',
    mergedIntoId: null,
    createdAt: stamp,
    updatedAt: stamp,
  }
}

export function plantedQuestion(text: string) {
  const trimmed = text.trim()
  if (!trimmed || trimmed.endsWith('?')) return trimmed
  return `${trimmed}?`
}

export function addQuestion(workspace: Workspace, text: string) {
  const originalText = text.trim()
  if (!originalText || originalText.length > 2000) return workspace
  const created = createQuestion(originalText)
  return { ...workspace, questions: [created, ...workspace.questions], focusQuestionId: created.id }
}

export function correctOriginal(workspace: Workspace, id: string, text: string) {
  const originalText = text.trim()
  if (!originalText || originalText.length > 2000) return workspace
  return {
    ...workspace,
    questions: workspace.questions.map((item) => item.id === id ? { ...item, originalText, updatedAt: now() } : item),
  }
}

export function setDisposition(workspace: Workspace, id: string, disposition: Disposition) {
  const current = question(workspace, id)
  if (!current || current.mergedIntoId) return workspace
  return {
    ...workspace,
    questions: workspace.questions.map((item) => item.id === id ? { ...item, disposition, updatedAt: now() } : item),
  }
}

export function restoreQuestion(workspace: Workspace, id: string) {
  const current = question(workspace, id)
  if (!current) return workspace
  return {
    ...workspace,
    questions: workspace.questions.map((item) => item.id === id
      ? { ...item, disposition: 'gathered' as const, mergedIntoId: null, updatedAt: now() }
      : item),
  }
}

function pointsAt(workspace: Workspace, startId: string, targetId: string) {
  let current = question(workspace, startId)?.mergedIntoId ?? null
  const seen = new Set<string>()
  while (current && !seen.has(current)) {
    if (current === targetId) return true
    seen.add(current)
    current = question(workspace, current)?.mergedIntoId ?? null
  }
  return false
}

export function orderedQuestionIds(leftId: string, rightId: string): [string, string] {
  return leftId.toLowerCase() < rightId.toLowerCase() ? [leftId, rightId] : [rightId, leftId]
}

export function linkQuestions(workspace: Workspace, leftId: string, rightId: string) {
  if (leftId === rightId) return workspace
  const left = question(workspace, leftId)
  const right = question(workspace, rightId)
  if (!left || !right || left.mergedIntoId || right.mergedIntoId) return workspace
  const [questionLowId, questionHighId] = orderedQuestionIds(leftId, rightId)
  if (workspace.branches.some((branch) => branch.questionLowId === questionLowId && branch.questionHighId === questionHighId)) return workspace
  const branch: QuestionBranch = { id: crypto.randomUUID(), questionLowId, questionHighId, createdAt: now() }
  return { ...workspace, branches: [...workspace.branches, branch] }
}

export function removeBranch(workspace: Workspace, id: string) {
  if (!workspace.branches.some((branch) => branch.id === id)) return workspace
  return { ...workspace, branches: workspace.branches.filter((branch) => branch.id !== id) }
}

export function branchPartners(workspace: Workspace, id: string) {
  return workspace.branches.flatMap((branch) => {
    const otherId = branch.questionLowId === id ? branch.questionHighId : branch.questionHighId === id ? branch.questionLowId : null
    if (!otherId) return []
    const other = question(workspace, otherId)
    return other ? [other] : []
  })
}

export function mergeQuestions(workspace: Workspace, sourceId: string, survivorId: string) {
  if (sourceId === survivorId) return workspace
  const source = question(workspace, sourceId)
  const survivor = question(workspace, survivorId)
  if (!source || !survivor || source.mergedIntoId || survivor.mergedIntoId) return workspace
  if (pointsAt(workspace, survivorId, sourceId)) return workspace
  const stamp = now()
  return {
    ...workspace,
    questions: workspace.questions.map((item) => {
      if (item.id === sourceId) return { ...item, mergedIntoId: survivorId, updatedAt: stamp }
      if (item.id === survivorId) return { ...item, updatedAt: stamp }
      return item
    }),
  }
}

export function acceptConsidered(workspace: Workspace, id: string, text: string) {
  const consideredText = text.trim()
  if (!consideredText || consideredText.length > 2000) return workspace
  const current = question(workspace, id)
  if (!current || current.mergedIntoId) return workspace
  return {
    ...workspace,
    focusQuestionId: id,
    questions: workspace.questions.map((item) => item.id === id ? { ...item, consideredText, updatedAt: now() } : item),
  }
}

export function draftFor(workspace: Workspace, questionId: string) {
  return workspace.drafts.find((draft) => draft.questionId === questionId) ?? null
}

// The image prompt is an accepted considered wording when one exists.
// Otherwise it is the original question. This does not copy either field.
export function generationWording(item: QuestionRecord) {
  return item.consideredText?.trim() || item.originalText.trim()
}

export function draftIsCurrent(item: QuestionRecord, draft: CandidateDraft | null) {
  const prompt = generationWording(item)
  return Boolean(draft && prompt && draft.forConsideredText === prompt)
}

function storedCandidate(candidate: ImageSetResult['candidates'][number]): StoredCandidate {
  return {
    id: candidate.id,
    label: candidate.label,
    metaphor: candidate.metaphor,
    src: candidate.src,
    source: candidate.source,
  }
}

function orderedCandidates(candidates: StoredCandidate[]) {
  const order = metaphorDirections.map((direction) => direction.id)
  return [...candidates].sort((left, right) => order.indexOf(left.id as typeof order[number]) - order.indexOf(right.id as typeof order[number]))
}

export function beginImageSet(workspace: Workspace, questionId: string, forConsideredText: string): Workspace {
  const item = question(workspace, questionId)
  const prompt = forConsideredText.trim()
  if (!item || generationWording(item) !== prompt) return workspace
  const draft: CandidateDraft = {
    questionId,
    forConsideredText: prompt,
    model: null,
    promptVersion: null,
    reportedCostUsd: null,
    notice: '',
    candidates: [],
    selectedId: null,
    rejectedIds: [],
  }
  return {
    ...workspace,
    focusQuestionId: questionId,
    drafts: [draft, ...workspace.drafts.filter((itemDraft) => itemDraft.questionId !== questionId)],
  }
}

// Adds one finished image to the set for the prompt that requested it.
// A late result for a different prompt or question is ignored. A failed result adds nothing.
export function addImageCandidate(workspace: Workspace, questionId: string, result: ImageSetResult, forConsideredText: string): Workspace {
  const item = question(workspace, questionId)
  const prompt = forConsideredText.trim()
  const incoming = result.candidates[0]
  if (!item || generationWording(item) !== prompt || !incoming?.src) return workspace
  const existing = draftFor(workspace, questionId)
  const base: CandidateDraft = existing && existing.forConsideredText === prompt
    ? existing
    : {
        questionId,
        forConsideredText: prompt,
        model: null,
        promptVersion: null,
        reportedCostUsd: null,
        notice: '',
        candidates: [],
        selectedId: null,
        rejectedIds: [],
      }
  const stored = storedCandidate(incoming)
  const spent = base.reportedCostUsd == null && result.reportedCostUsd == null
    ? null
    : (base.reportedCostUsd ?? 0) + (result.reportedCostUsd ?? 0)
  const draft: CandidateDraft = {
    ...base,
    model: result.model ?? base.model,
    promptVersion: result.promptVersion ?? base.promptVersion,
    reportedCostUsd: spent,
    notice: result.stoppedBecause === 'complete' ? base.notice : result.notice,
    candidates: orderedCandidates([...base.candidates.filter((candidate) => candidate.id !== stored.id), stored]),
    rejectedIds: base.rejectedIds.filter((id) => id !== stored.id),
  }
  return {
    ...workspace,
    focusQuestionId: questionId,
    drafts: [draft, ...workspace.drafts.filter((itemDraft) => itemDraft.questionId !== questionId)],
  }
}

export function applyImageResult(workspace: Workspace, questionId: string, result: ImageSetResult, forConsideredText: string) {
  if (result.candidates.length === 0 || !forConsideredText.trim()) return workspace
  if (!question(workspace, questionId)) return workspace
  const draft: CandidateDraft = {
    questionId,
    forConsideredText,
    model: result.model,
    promptVersion: result.promptVersion,
    reportedCostUsd: result.reportedCostUsd,
    notice: result.notice,
    candidates: result.candidates.map((candidate): StoredCandidate => ({
      id: candidate.id,
      label: candidate.label,
      metaphor: candidate.metaphor,
      src: candidate.src,
      source: candidate.source,
    })),
    selectedId: null,
    rejectedIds: [],
  }
  const rest = workspace.drafts.filter((itemDraft) => itemDraft.questionId !== questionId)
  return { ...workspace, drafts: [draft, ...rest], focusQuestionId: questionId }
}

export function rejectCandidate(workspace: Workspace, questionId: string, candidateId: string) {
  return {
    ...workspace,
    drafts: workspace.drafts.map((draft) => draft.questionId === questionId
      ? {
          ...draft,
          rejectedIds: draft.rejectedIds.includes(candidateId) ? draft.rejectedIds : [...draft.rejectedIds, candidateId],
          selectedId: draft.selectedId === candidateId ? null : draft.selectedId,
        }
      : draft),
  }
}

export function restoreCandidate(workspace: Workspace, questionId: string, candidateId: string) {
  return {
    ...workspace,
    drafts: workspace.drafts.map((draft) => draft.questionId === questionId
      ? { ...draft, rejectedIds: draft.rejectedIds.filter((id) => id !== candidateId) }
      : draft),
  }
}

export function selectCandidate(workspace: Workspace, questionId: string, candidateId: string) {
  const draft = draftFor(workspace, questionId)
  if (!draft || draft.rejectedIds.includes(candidateId)) return workspace
  if (!draft.candidates.some((candidate) => candidate.id === candidateId)) return workspace
  return {
    ...workspace,
    focusQuestionId: questionId,
    drafts: workspace.drafts.map((item) => item.questionId === questionId ? { ...item, selectedId: candidateId } : item),
  }
}

export function selectedCandidate(workspace: Workspace, questionId: string) {
  const item = question(workspace, questionId)
  const draft = draftFor(workspace, questionId)
  if (!item || !draft || !draftIsCurrent(item, draft) || !draft.selectedId) return null
  if (draft.rejectedIds.includes(draft.selectedId)) return null
  return draft.candidates.find((candidate) => candidate.id === draft.selectedId) ?? null
}

export { blossomedQuestionNotice } from './library-carousel.ts'

// The primary represented question is the concept anchor. Experience concepts
// are not Garden blossoms. When several concepts already name one question,
// the earliest created concept is the Blossom.
export function gardenConceptForQuestion(concepts: readonly ConceptRecord[], questionId: string) {
  const matches = concepts.filter((concept) => !concept.experienceSource && concept.anchorQuestionId === questionId)
  return [...matches].sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))[0] ?? null
}

export function conceptForAnchor(workspace: Workspace, anchorQuestionId: string) {
  return gardenConceptForQuestion(workspace.concepts, anchorQuestionId)
}

function relatedIds(workspace: Workspace, anchorId: string, extraIds: string[], retainedIds: string[] = []) {
  const allowed = new Set(workspace.questions.filter((item) => !item.mergedIntoId && item.disposition !== 'discarded').map((item) => item.id))
  const retained = new Set(retainedIds)
  const ids = [anchorId, ...extraIds.filter((id) => id !== anchorId && (allowed.has(id) || retained.has(id)))]
  return [...new Set(ids)]
}

export function saveConcept(workspace: Workspace, anchorId: string, title: string, extraIds: string[]): Workspace {
  if (gardenConceptForQuestion(workspace.concepts, anchorId)) return workspace
  if (titleProblem(title)) return workspace
  const item = question(workspace, anchorId)
  const chosen = selectedCandidate(workspace, anchorId)
  const draft = draftFor(workspace, anchorId)
  if (!item || !generationWording(item) || !chosen || !draft) return workspace
  const stamp = now()
  const concept: ConceptRecord = {
    id: crypto.randomUUID(),
    title: cleanTitle(title),
    imageSrc: chosen.src,
    imagePath: null,
    imageLabel: chosen.label,
    imageSource: chosen.source,
    model: draft.model,
    promptVersion: draft.promptVersion,
    forConsideredText: draft.forConsideredText.trim(),
    anchorQuestionId: anchorId,
    questionIds: relatedIds(workspace, anchorId, extraIds),
    sources: [],
    createdAt: stamp,
    updatedAt: stamp,
  }
  const concepts = [concept, ...workspace.concepts]
  return {
    ...workspace,
    concepts,
    drafts: workspace.drafts.filter((itemDraft) => itemDraft.questionId !== anchorId),
    focusConceptId: concept.id,
    focusQuestionId: anchorId,
  }
}

export function updateConcept(workspace: Workspace, conceptId: string, title: string, extraIds: string[]) {
  if (titleProblem(title)) return workspace
  const current = workspace.concepts.find((concept) => concept.id === conceptId)
  if (!current) return workspace
  return {
    ...workspace,
    focusConceptId: conceptId,
    concepts: workspace.concepts.map((concept) => concept.id === conceptId
      ? {
          ...concept,
          title: cleanTitle(title),
          questionIds: concept.anchorQuestionId
            ? relatedIds(workspace, concept.anchorQuestionId, extraIds, concept.questionIds)
            : concept.questionIds,
          updatedAt: now(),
        }
      : concept),
  }
}

export function foldedQuestions(workspace: Workspace, id: string): QuestionRecord[] {
  const direct = workspace.questions.filter((item) => item.mergedIntoId === id)
  return direct.flatMap((item) => [item, ...foldedQuestions(workspace, item.id)])
}

export function reviewQuestions(workspace: Workspace) {
  return workspace.questions.filter((item) => !item.mergedIntoId && item.disposition !== 'discarded')
}

// Gathered, retained, and parked questions can open Visualise.
// Discarded questions, merge sources, and a question that already has a primary
// concept stay out. A contributing question stays eligible. A branch does not affect this.
export function visualiseQuestions(workspace: Workspace) {
  return workspace.questions.filter((item) => !item.mergedIntoId && item.disposition !== 'discarded' && !gardenConceptForQuestion(workspace.concepts, item.id))
}

export function visualiseTarget(workspace: Workspace) {
  const eligible = visualiseQuestions(workspace)
  if (eligible.length === 0) return null
  return eligible.find((item) => item.id === workspace.focusQuestionId) ?? eligible[0]
}

// The question open in Visualise stays on screen after its concept is saved.
// It has left the choosable list, and the save confirmation still belongs to it.
export function visualiseFocusQuestion(workspace: Workspace) {
  const listed = visualiseQuestions(workspace).find((item) => item.id === workspace.focusQuestionId)
  if (listed) return listed
  const focused = workspace.questions.find((item) => item.id === workspace.focusQuestionId)
  if (!focused || focused.mergedIntoId || focused.disposition === 'discarded') return null
  return gardenConceptForQuestion(workspace.concepts, focused.id) ? focused : null
}

// A confirmed Garden save leaves Visualise. A missing concept, or a workspace
// that has already moved on, stays where it is.
export function gardenAfterSavedConcept(workspace: Workspace, questionId: string, conceptId: string): Workspace {
  if (workspace.stage !== 'visualise') return workspace
  const concept = workspace.concepts.find((item) => item.id === conceptId)
  if (!concept || concept.anchorQuestionId !== questionId) return workspace
  return { ...workspace, stage: 'gather', focusQuestionId: questionId, focusConceptId: conceptId }
}

export function openVisualise(workspace: Workspace, questionId: string): Workspace {
  if (!visualiseQuestions(workspace).some((item) => item.id === questionId)) return workspace
  return { ...workspace, stage: 'visualise', focusQuestionId: questionId, focusConceptId: null }
}

// Opens Visualise. It does not invent a considered wording from the original question.
export function prepareQuestionVisual(workspace: Workspace, questionId: string): Workspace {
  return openVisualise(workspace, questionId)
}

// Drops the unsaved image draft and leaves Visualise.
// The question itself stays in the curiosity.
export function clearImageDraft(workspace: Workspace, questionId: string): Workspace {
  const drafts = workspace.drafts.filter((draft) => draft.questionId !== questionId)
  const leave = workspace.stage === 'visualise' && workspace.focusQuestionId === questionId
  if (drafts.length === workspace.drafts.length && !leave) return workspace
  return {
    ...workspace,
    drafts,
    stage: leave ? 'gather' : workspace.stage,
    focusQuestionId: questionId,
  }
}

export function duplicateGroups(workspace: Workspace) {
  const eligible = workspace.questions.filter((item) => !item.mergedIntoId && item.disposition !== 'discarded')
  return groupSimilarIds(eligible.map((item) => ({ id: item.id, text: item.originalText })))
}

export function workspaceCounts(workspace: Workspace) {
  const open = workspace.questions.filter((item) => !item.mergedIntoId)
  return {
    gathered: open.filter((item) => item.disposition === 'gathered').length,
    retained: open.filter((item) => item.disposition === 'retained').length,
    parked: open.filter((item) => item.disposition === 'parked').length,
    discarded: open.filter((item) => item.disposition === 'discarded').length,
    merged: workspace.questions.filter((item) => item.mergedIntoId).length,
    images: workspace.drafts.filter((draft) => draft.candidates.length > 0).length,
    concepts: workspace.concepts.filter((concept) => conceptRemainsVisible(concept, questionDispositionMap(workspace.questions))).length,
    questions: open.length,
  }
}

export type GardenOrbitNode =
  | { key: string; kind: 'blossom'; title: string; conceptId: string; questionId: string }
  | { key: string; kind: 'seed' | 'shoot' | 'parked'; question: QuestionRecord }

// One living question is one node. Its primary saved concept replaces the
// Seed, Shoot, or Parked face. Contributing questions keep their own nodes.
export function gardenOrbit(questions: readonly QuestionRecord[], concepts: readonly ConceptRecord[], limit = 6) {
  const living = questions.filter((item) => !item.mergedIntoId && item.disposition !== 'discarded')
  const orbit = living.slice(0, limit).map((question): GardenOrbitNode => {
    const concept = gardenConceptForQuestion(concepts, question.id)
    if (concept) return { key: question.id, kind: 'blossom', title: concept.title, conceptId: concept.id, questionId: question.id }
    const kind = question.disposition === 'retained' ? 'shoot' as const : question.disposition === 'parked' ? 'parked' as const : 'seed' as const
    return { key: question.id, kind, question }
  })
  return { orbit, hiddenQuestions: Math.max(0, living.length - orbit.length) }
}

export function questionPlace(workspace: Workspace, item: QuestionRecord) {
  if (item.mergedIntoId) return 'Merged'
  if (item.disposition === 'discarded') return 'Discarded'
  if (gardenConceptForQuestion(workspace.concepts, item.id)) return 'Blossom'
  if (item.disposition === 'parked') return 'Parked'
  if (workspace.concepts.some((concept) => concept.questionIds.includes(item.id))) return 'In a concept'
  const draft = draftFor(workspace, item.id)
  if (draft && draftIsCurrent(item, draft) && draft.selectedId && !draft.rejectedIds.includes(draft.selectedId)) return 'Image chosen'
  if (draft?.candidates.length) return 'Images to compare'
  if (item.disposition === 'retained') return 'Retained'
  return 'Gathered'
}

type LegacyQuestion = {
  id?: unknown
  originalText?: unknown
  consideredText?: unknown
  imageTitle?: unknown
  imageSrc?: unknown
  imageLabel?: unknown
  imageSource?: unknown
  createdAt?: unknown
  updatedAt?: unknown
}

export function migrateLegacyQuestions(records: unknown[]): Workspace {
  const workspace = emptyWorkspace()
  if (!Array.isArray(records)) return workspace
  for (const value of records) {
    if (!value || typeof value !== 'object') continue
    const record = value as LegacyQuestion
    if (typeof record.id !== 'string' || typeof record.originalText !== 'string' || typeof record.createdAt !== 'string') continue
    const consideredText = typeof record.consideredText === 'string' && record.consideredText.trim() ? record.consideredText : null
    const imageSrc = typeof record.imageSrc === 'string' && record.imageSrc ? record.imageSrc : null
    const imageTitle = typeof record.imageTitle === 'string' && record.imageTitle.trim() ? record.imageTitle.trim() : null
    const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : record.createdAt
    workspace.questions.push({
      id: record.id,
      originalText: record.originalText,
      consideredText,
      disposition: consideredText || imageSrc ? 'retained' : 'gathered',
      mergedIntoId: null,
      createdAt: record.createdAt,
      updatedAt,
    })
    if (imageSrc && imageTitle && consideredText && !titleProblem(imageTitle)) {
      workspace.concepts.push({
        id: crypto.randomUUID(),
        title: cleanTitle(imageTitle),
        imageSrc,
        imageLabel: typeof record.imageLabel === 'string' && record.imageLabel ? record.imageLabel : 'Chosen',
        imageSource: record.imageSource === 'demo' ? 'demo' : 'openai',
        model: null,
        promptVersion: null,
        forConsideredText: consideredText,
        imagePath: null,
        anchorQuestionId: record.id,
        questionIds: [record.id],
        sources: [],
        createdAt: updatedAt,
        updatedAt,
      })
    }
  }
  if (workspace.concepts.length > 0) workspace.stage = 'library'
  return workspace
}
