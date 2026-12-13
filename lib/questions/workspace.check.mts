import { readFileSync } from 'node:fs'
import { shouldApplyReturnedImage } from '../providers/image-run.ts'
import { conceptRemainsVisible, originatingQuestionId, questionDispositionMap } from './library-carousel.ts'
import { addQuestion, addImageCandidate, beginImageSet, branchPartners, clearImageDraft, duplicateGroups, emptyWorkspace, gardenAfterSavedConcept, gardenConceptForQuestion, gardenOrbit, linkQuestions, mergeQuestions, migrateLegacyQuestions, openVisualise, plantedQuestion, prepareQuestionVisual, questionPlace, removeBranch, restoreQuestion, saveConcept, selectCandidate, setDisposition, applyImageResult, updateConcept, visualiseFocusQuestion, visualiseQuestions, visualiseTarget, workspaceCounts } from './workspace.ts'
import { titleProblem } from './title.ts'
import assert from 'node:assert/strict'

function fresh() {
  return emptyWorkspace()
}

assert.equal(plantedQuestion('What makes people curious'), 'What makes people curious?')
assert.equal(plantedQuestion('What makes people curious?'), 'What makes people curious?')
assert.equal(plantedQuestion('  What makes people curious?  '), 'What makes people curious?')
assert.equal(plantedQuestion('What makes people curious!'), 'What makes people curious!?')

const first = addQuestion(fresh(), '  Why does the room feel far away?  ')
assert.equal(first.questions[0].originalText, 'Why does the room feel far away?')
assert.equal(first.questions[0].disposition, 'gathered')
const second = addQuestion(first, 'Why does the room feel far away?')
const third = addQuestion(second, 'What keeps a finished answer from staying finished?')
assert.equal(third.questions.length, 3)
assert.equal(third.questions[2].originalText, 'Why does the room feel far away?')

const groups = duplicateGroups(third)
assert.equal(groups.length, 1)
assert.equal(groups[0].length, 2)

const survivor = third.questions[1]
const source = third.questions[2]
const merged = mergeQuestions(third, source.id, survivor.id)
assert.equal(merged.questions.find((item) => item.id === source.id)?.mergedIntoId, survivor.id)
assert.equal(merged.questions.find((item) => item.id === source.id)?.originalText, source.originalText)
assert.equal(merged.questions.find((item) => item.id === survivor.id)?.originalText, survivor.originalText)
assert.equal(duplicateGroups(merged).length, 0)

const left = third.questions[0]
const right = third.questions[1]
const linked = linkQuestions(third, left.id, right.id)
assert.equal(linked.branches.length, 1)
assert.equal(linked.questions.find((item) => item.id === left.id)?.originalText, left.originalText)
assert.equal(linked.questions.find((item) => item.id === right.id)?.originalText, right.originalText)
assert.equal(linked.questions.find((item) => item.id === left.id)?.disposition, left.disposition)
assert.equal(linked.questions.find((item) => item.id === right.id)?.mergedIntoId, null)
assert.equal(linkQuestions(linked, right.id, left.id).branches.length, 1)
assert.equal(linkQuestions(linked, left.id, left.id).branches.length, 1)
assert.equal(branchPartners(linked, left.id)[0]?.id, right.id)
assert.equal(branchPartners(linked, right.id)[0]?.id, left.id)
assert.equal(removeBranch(linked, linked.branches[0].id).branches.length, 0)
assert.equal(removeBranch(linked, linked.branches[0].id).questions.length, linked.questions.length)

const restored = restoreQuestion(merged, source.id)
assert.equal(restored.questions.find((item) => item.id === source.id)?.mergedIntoId, null)
assert.equal(restored.questions.find((item) => item.id === source.id)?.disposition, 'gathered')

const gatheredId = third.questions[0].id
const retainedId = third.questions[1].id
const parkedId = third.questions[2].id
const mixed = {
  ...third,
  focusQuestionId: parkedId,
  focusConceptId: 'concept-kept',
  questions: third.questions.map((item) => {
    if (item.id === retainedId) return { ...item, disposition: 'retained' as const }
    if (item.id === parkedId) return { ...item, disposition: 'parked' as const }
    return item
  }),
}
assert.deepEqual(visualiseQuestions(mixed).map((item) => item.disposition), ['gathered', 'retained', 'parked'])
const openedGathered = openVisualise(mixed, gatheredId)
assert.equal(openedGathered.stage, 'visualise')
assert.equal(openedGathered.focusQuestionId, gatheredId)
assert.equal(openedGathered.focusConceptId, null)
assert.equal(openedGathered.questions.find((item) => item.id === gatheredId)?.disposition, 'gathered')
const openedRetained = openVisualise(mixed, retainedId)
assert.equal(openedRetained.focusQuestionId, retainedId)
assert.equal(openedRetained.questions.find((item) => item.id === retainedId)?.disposition, 'retained')
const openedParked = openVisualise(mixed, parkedId)
assert.equal(openedParked.focusQuestionId, parkedId)
assert.equal(openedParked.questions.find((item) => item.id === parkedId)?.disposition, 'parked')
assert.equal(visualiseTarget(mixed)?.id, parkedId)
assert.equal(visualiseTarget({ ...mixed, focusQuestionId: null })?.id, gatheredId)

const discarded = {
  ...mixed,
  questions: mixed.questions.map((item) => item.id === gatheredId ? { ...item, disposition: 'discarded' as const } : item),
}
assert.equal(visualiseQuestions(discarded).some((item) => item.id === gatheredId), false)
assert.equal(openVisualise(discarded, gatheredId), discarded)
assert.equal(visualiseQuestions(merged).some((item) => item.mergedIntoId), false)
assert.equal(openVisualise(merged, source.id), merged)
assert.equal(visualiseQuestions(linked).length, linked.questions.length)
assert.equal(openVisualise(linked, left.id).questions.find((item) => item.id === left.id)?.mergedIntoId, null)
assert.equal(openVisualise(linked, left.id).branches.length, 1)

const parked = { ...third, questions: third.questions.map((item) => item.id === third.questions[2].id ? { ...item, disposition: 'parked' as const } : item) }
assert.equal(workspaceCounts(parked).parked, 1)
const back = restoreQuestion(parked, third.questions[2].id)
assert.equal(back.questions.find((item) => item.id === third.questions[2].id)?.disposition, 'gathered')
assert.equal(back.questions.length, 3)

const considered = {
  ...third,
  questions: third.questions.map((item, index) => index === 2 ? { ...item, consideredText: 'What remains unresolved after an answer arrives?', disposition: 'retained' as const } : item),
}
const withImages = applyImageResult(considered, considered.questions[2].id, {
  source: 'demo',
  notice: 'Demo fixtures.',
  reportedCostUsd: null,
  stoppedBecause: 'complete',
  model: null,
  promptVersion: null,
  candidates: [
    { id: 'tension', label: 'Tension', metaphor: 'two forces', prompt: 'hidden', src: 'data:image/svg+xml,one', source: 'demo', usage: null },
    { id: 'trace', label: 'Trace', metaphor: 'a residue', prompt: 'hidden', src: 'data:image/svg+xml,two', source: 'demo', usage: null },
  ],
}, 'What remains unresolved after an answer arrives?')
const chosen = selectCandidate(withImages, considered.questions[2].id, 'trace')
const failedReplace = applyImageResult(chosen, considered.questions[2].id, {
  source: 'openai',
  notice: 'The image provider did not return an image. Nothing was retried.',
  reportedCostUsd: 0,
  stoppedBecause: 'error',
  model: 'gpt-image-2.5-flare',
  promptVersion: 'image-eval-1',
  candidates: [],
}, 'What remains unresolved after an answer arrives?')
assert.equal(failedReplace.drafts[0].candidates.length, 2)

function oneImage(id: 'tension' | 'trace' | 'scale' | 'relation', src: string) {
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
const prompt = 'What remains unresolved after an answer arrives?'
const questionId = considered.questions[2].id
const started = beginImageSet(considered, questionId, prompt)
assert.equal(started.drafts[0].candidates.length, 0)
const firstImage = addImageCandidate(started, questionId, oneImage('tension', 'one'), prompt)
assert.equal(firstImage.drafts[0].candidates.length, 1)
const pickedImage = selectCandidate(firstImage, questionId, 'tension')
const secondImage = addImageCandidate(pickedImage, questionId, oneImage('trace', 'two'), prompt)
assert.deepEqual(secondImage.drafts[0].candidates.map((candidate) => candidate.id), ['tension', 'trace'])
assert.equal(secondImage.drafts[0].selectedId, 'tension')
assert.equal(secondImage.drafts[0].candidates[0].src, 'data:image/svg+xml,one')
const failedImage = addImageCandidate(secondImage, questionId, { ...oneImage('scale', 'three'), candidates: [] }, prompt)
assert.equal(failedImage, secondImage)
const retriedImage = addImageCandidate(failedImage, questionId, oneImage('trace', 'retried'), prompt)
assert.equal(retriedImage.drafts[0].candidates.length, 2)
assert.equal(retriedImage.drafts[0].candidates.find((candidate) => candidate.id === 'trace')?.src, 'data:image/svg+xml,retried')
assert.equal(retriedImage.drafts[0].selectedId, 'tension')
const revised = {
  ...retriedImage,
  questions: retriedImage.questions.map((item) => item.id === questionId ? { ...item, consideredText: 'A revised question.' } : item),
}
assert.equal(addImageCandidate(revised, questionId, oneImage('scale', 'late'), prompt), revised)
assert.equal(beginImageSet(revised, questionId, prompt), revised)
const keptImage = selectCandidate(secondImage, questionId, 'tension')
const savedDuringRun = saveConcept(keptImage, questionId, 'Held still', [])
assert.equal(savedDuringRun.concepts[0].forConsideredText, prompt)
assert.equal(savedDuringRun.concepts[0].anchorQuestionId, questionId)
assert.equal(savedDuringRun.concepts[0].imageSrc, 'data:image/svg+xml,one')
assert.equal(savedDuringRun.concepts[0].questionIds[0], questionId)
assert.equal(savedDuringRun.drafts.some((draft) => draft.questionId === questionId), false)
const lateImage = shouldApplyReturnedImage(false) ? addImageCandidate(savedDuringRun, questionId, oneImage('scale', 'late'), prompt) : savedDuringRun
assert.equal(lateImage, savedDuringRun)
assert.equal(lateImage.concepts[0].imageSrc, 'data:image/svg+xml,one')
assert.equal(lateImage.concepts[0].forConsideredText, prompt)
assert.equal(lateImage.concepts[0].id, savedDuringRun.concepts[0].id)
assert.equal(lateImage.drafts.some((draft) => draft.questionId === questionId), false)

const stale = {
  ...chosen,
  questions: chosen.questions.map((item) => item.id === considered.questions[2].id ? { ...item, consideredText: 'A revised question.' } : item),
}
assert.equal(saveConcept(stale, considered.questions[2].id, 'After answer', [considered.questions[1].id]), stale)

assert.equal(saveConcept(chosen, considered.questions[2].id, 'After', []).concepts[0]?.title, 'After')
assert.equal(saveConcept(chosen, considered.questions[2].id, 'one two three', []), chosen)
assert.equal(titleProblem('one two three'), 'Use one or two words.')
assert.equal(titleProblem('After'), null)
assert.equal(titleProblem('After answer'), null)

const kept = saveConcept(chosen, considered.questions[2].id, 'After answer', [considered.questions[1].id])
assert.equal(kept.concepts.length, 1)
assert.deepEqual(kept.concepts[0].questionIds, [considered.questions[2].id, considered.questions[1].id])
assert.equal(kept.concepts[0].title, 'After answer')
assert.equal(kept.concepts[0].forConsideredText, 'What remains unresolved after an answer arrives?')
assert.notEqual(kept.concepts[0].forConsideredText, considered.questions[2].originalText)
assert.equal(kept.concepts[0].anchorQuestionId, considered.questions[2].id)
assert.equal(kept.concepts[0].imageSource, 'demo')
assert.equal(kept.drafts.length, 0)
assert.equal(kept.stage, 'gather')
assert.equal(kept.focusConceptId, kept.concepts[0].id)

const anchorId = considered.questions[2].id
const contributorId = considered.questions[1].id
const secondDraft = { ...kept, drafts: chosen.drafts }
assert.equal(saveConcept(secondDraft, anchorId, 'Second bloom', [contributorId]), secondDraft)
assert.equal(kept.concepts.length, 1)
assert.equal(kept.questions.find((item) => item.id === anchorId)?.disposition, 'retained')
assert.equal(visualiseQuestions(kept).some((item) => item.id === anchorId), false)
assert.equal(visualiseQuestions(kept).some((item) => item.id === contributorId), true)
assert.equal(questionPlace(kept, kept.questions.find((item) => item.id === anchorId)!), 'Blossom')
assert.equal(questionPlace(kept, kept.questions.find((item) => item.id === contributorId)!), 'In a concept')
assert.equal(openVisualise(kept, anchorId), kept)
assert.equal(openVisualise(kept, contributorId).stage, 'visualise')
const visualising = { ...kept, stage: 'visualise' as const, focusQuestionId: anchorId }
assert.equal(visualiseFocusQuestion(visualising)?.id, anchorId)
assert.equal(visualiseQuestions(visualising).some((item) => item.id === anchorId), false)
const returned = gardenAfterSavedConcept(visualising, anchorId, kept.concepts[0].id)
assert.equal(returned.stage, 'gather')
assert.equal(returned.focusQuestionId, anchorId)
assert.equal(returned.focusConceptId, kept.concepts[0].id)
assert.equal(gardenOrbit(returned.questions, returned.concepts).orbit.find((node) => node.key === anchorId)?.kind, 'blossom')
assert.equal(gardenAfterSavedConcept(visualising, anchorId, 'missing-concept'), visualising)
assert.equal(gardenAfterSavedConcept({ ...visualising, stage: 'library' }, anchorId, kept.concepts[0].id).stage, 'library')
assert.equal(prepareQuestionVisual(kept, anchorId), kept)
const plantedLeaf = addQuestion(emptyWorkspace(), 'Why do leaves turn')
const freshId = plantedLeaf.focusQuestionId ?? ''
const prepared = prepareQuestionVisual(plantedLeaf, freshId)
assert.equal(prepared.stage, 'visualise')
assert.equal(prepared.questions[0]?.originalText, 'Why do leaves turn')
assert.equal(prepared.questions[0]?.consideredText, null)
assert.equal(prepared.questions.length, 1)
const preparedAgain = prepareQuestionVisual({
  ...prepared,
  questions: prepared.questions.map((item) => item.id === freshId ? { ...item, consideredText: 'A direction already kept.' } : item),
}, freshId)
assert.equal(preparedAgain.questions[0]?.consideredText, 'A direction already kept.')
const drafted = beginImageSet(prepared, freshId, 'Why do leaves turn')
const cleared = clearImageDraft(drafted, freshId)
assert.equal(cleared.stage, 'gather')
assert.equal(cleared.drafts.length, 0)
assert.equal(cleared.questions.length, 1)
assert.equal(cleared.questions[0]?.originalText, 'Why do leaves turn')
const beforeSave = openVisualise(chosen, anchorId)
assert.equal(visualiseFocusQuestion(beforeSave)?.id, anchorId)
assert.equal(visualiseFocusQuestion({ ...beforeSave, focusQuestionId: null }), null)
const blossomed = gardenOrbit(kept.questions, kept.concepts)
const blossom = blossomed.orbit.find((node) => node.key === anchorId)
assert.equal(blossom?.kind, 'blossom')
assert.equal(blossomed.orbit.filter((node) => node.key === anchorId).length, 1)
if (blossom?.kind === 'blossom') {
  assert.equal(blossom.title, 'After answer')
  assert.equal(blossom.conceptId, kept.concepts[0].id)
  assert.equal(blossom.questionId, anchorId)
}
assert.equal(blossomed.orbit.find((node) => node.key === contributorId)?.kind, 'seed')
const reloadedAnchor = originatingQuestionId({
  anchorQuestionId: null,
  forConsideredText: kept.concepts[0].forConsideredText,
  sources: [
    { questionId: contributorId, consideredText: 'A later contributor prompt' },
    { questionId: anchorId, consideredText: kept.concepts[0].forConsideredText },
  ],
})
assert.equal(reloadedAnchor, anchorId)
const reloaded = { ...kept, concepts: [{ ...kept.concepts[0], anchorQuestionId: reloadedAnchor }] }
assert.equal(gardenConceptForQuestion(reloaded.concepts, anchorId)?.id, kept.concepts[0].id)
assert.equal(gardenConceptForQuestion(reloaded.concepts, contributorId), null)
assert.equal(gardenOrbit(reloaded.questions, reloaded.concepts).orbit.find((node) => node.key === anchorId)?.kind, 'blossom')
const earlierConcept = { ...kept.concepts[0], id: 'earlier-concept', title: 'First bloom', createdAt: '2026-01-01T00:00:00.000Z' }
const laterConcept = { ...kept.concepts[0], id: 'later-concept', title: 'Later bloom', createdAt: '2026-03-01T00:00:00.000Z' }
const historical = { ...kept, concepts: [laterConcept, earlierConcept] }
assert.equal(gardenConceptForQuestion(historical.concepts, anchorId)?.id, earlierConcept.id)
const historicalNode = gardenOrbit(historical.questions, historical.concepts).orbit.find((node) => node.key === anchorId)
assert.equal(historicalNode?.kind, 'blossom')
if (historicalNode?.kind === 'blossom') assert.equal(historicalNode.conceptId, earlierConcept.id)
assert.equal(visualiseQuestions(historical).some((item) => item.id === anchorId), false)
const experienceClaim = {
  ...kept.concepts[0],
  id: 'experience-concept',
  anchorQuestionId: anchorId,
  experienceSource: {
    linkId: 'experience-link',
    experienceId: 'experience-1',
    itemId: 'topic-1',
    curiosityId: 'curiosity-1',
    circle: 'concern' as const,
    originalText: 'A topic in concern',
  },
}
assert.equal(gardenConceptForQuestion([experienceClaim], anchorId), null)
assert.equal(visualiseQuestions({ ...kept, concepts: [experienceClaim] }).some((item) => item.id === anchorId), true)
const discardedSource = setDisposition(kept, anchorId, 'discarded')
assert.equal(discardedSource.questions.find((item) => item.id === anchorId)?.disposition, 'discarded')
assert.equal(discardedSource.questions.length, kept.questions.length)
assert.equal(visualiseQuestions(discardedSource).some((item) => item.id === anchorId), false)
assert.equal(discardedSource.concepts, kept.concepts)
assert.equal(discardedSource.concepts[0].title, 'After answer')
assert.equal(discardedSource.concepts[0].imageSrc, kept.concepts[0].imageSrc)
assert.equal(discardedSource.concepts[0].forConsideredText, kept.concepts[0].forConsideredText)
assert.equal(discardedSource.concepts.length, 1)
assert.equal(conceptRemainsVisible(discardedSource.concepts[0], questionDispositionMap(discardedSource.questions)), true)
assert.equal(workspaceCounts(discardedSource).concepts, 1)
assert.equal(gardenOrbit(discardedSource.questions, discardedSource.concepts).orbit.some((node) => node.key === anchorId), false)
const onlyContributor = setDisposition(kept, contributorId, 'discarded')
assert.equal(onlyContributor.concepts, kept.concepts)
assert.equal(conceptRemainsVisible(onlyContributor.concepts[0], questionDispositionMap(onlyContributor.questions)), true)
assert.equal(workspaceCounts(onlyContributor).concepts, 1)
const discardedContributor = setDisposition(discardedSource, contributorId, 'discarded')
assert.equal(discardedContributor.concepts, kept.concepts)
const retitled = updateConcept(discardedContributor, kept.concepts[0].id, 'After answer', [contributorId])
assert.deepEqual(retitled.concepts[0].questionIds, [anchorId, contributorId])
assert.equal(retitled.concepts[0].imageSrc, kept.concepts[0].imageSrc)
assert.equal(retitled.concepts.length, 1)
const restoredConcept = restoreQuestion(discardedContributor, anchorId)
assert.equal(restoredConcept.questions.find((item) => item.id === anchorId)?.disposition, 'gathered')
assert.equal(restoredConcept.concepts.length, 1)
assert.equal(restoredConcept.concepts[0].id, kept.concepts[0].id)
assert.equal(restoredConcept.concepts[0].title, 'After answer')
assert.equal(restoredConcept.concepts[0].imageSrc, kept.concepts[0].imageSrc)
assert.equal(restoredConcept.concepts[0].forConsideredText, kept.concepts[0].forConsideredText)
assert.equal(conceptRemainsVisible(restoredConcept.concepts[0], questionDispositionMap(restoredConcept.questions)), true)
assert.equal(workspaceCounts(restoredConcept).concepts, 1)
const restoredOrbit = gardenOrbit(restoredConcept.questions, restoredConcept.concepts)
assert.equal(restoredOrbit.orbit.filter((node) => node.key === anchorId).length, 1)
const restoredBlossom = restoredOrbit.orbit.find((node) => node.key === anchorId)
assert.equal(restoredBlossom?.kind, 'blossom')
if (restoredBlossom?.kind === 'blossom') assert.equal(restoredBlossom.conceptId, kept.concepts[0].id)

const legacy = migrateLegacyQuestions([{
  id: 'legacy-1',
  originalText: 'I am in the room and still outside it.',
  consideredText: 'How can someone be present among others and still be unreached?',
  imageTitle: 'Quiet distance',
  imageSrc: 'data:image/svg+xml,kept',
  imageLabel: 'Tension',
  imageSource: 'demo',
  createdAt: '2026-10-25T00:00:00.000Z',
  updatedAt: '2026-10-25T00:00:00.000Z',
}])
assert.equal(legacy.questions.length, 1)
assert.equal(legacy.concepts.length, 1)
assert.equal(legacy.concepts[0].questionIds.length, 1)
assert.equal(legacy.concepts[0].imageSource, 'demo')
assert.equal('imageSrc' in legacy.questions[0], false)

const gatherView = readFileSync(new URL('../../components/studio/gather-stage.tsx', import.meta.url), 'utf8')
assert.equal(gatherView.includes('Visualise: ${item.originalText}'), true)
assert.equal(gatherView.includes('Open Curate'), false)
assert.equal(gatherView.includes('openVisualise'), true)
assert.equal(gatherView.includes('Open {concept.title}'), true)
const gardenView = readFileSync(new URL('../../components/studio/question-garden.tsx', import.meta.url), 'utf8')
assert.equal(gardenView.includes('gardenOrbit'), true)
assert.equal(gardenView.includes('onOpenConcept(node.conceptId)'), true)
assert.equal(gardenView.includes('concepts.slice(0, 3)'), false)
const conceptStore = readFileSync(new URL('./supabase-concepts.ts', import.meta.url), 'utf8')
const createStart = conceptStore.indexOf('export async function createStoredConcept')
const storedInsert = conceptStore.indexOf("const inserted = await supabase.from('concepts').insert", createStart)
const storedGuard = conceptStore.indexOf('await primaryConceptStored', createStart)
assert.equal(createStart >= 0 && storedGuard > createStart && storedInsert > storedGuard, true)
assert.equal(conceptStore.includes('origin_question_id'), false)
const visualiseView = readFileSync(new URL('../../components/studio/visualise-stage.tsx', import.meta.url), 'utf8')
assert.equal(visualiseView.includes('visualiseQuestions'), true)
assert.equal(visualiseView.includes('visualiseFocusQuestion'), true)
assert.equal(visualiseView.includes('choices.length === 0 && !selected'), true)
const saveHandler = visualiseView.slice(visualiseView.indexOf('function saveSelected'))
const gardenNav = saveHandler.indexOf('gardenAfterSavedConcept')
assert.equal(saveHandler.indexOf('problem !== null') < gardenNav, true)
assert.equal(saveHandler.indexOf('if (!topic)') < gardenNav, true)
assert.equal(gardenNav < saveHandler.indexOf('const direction = savedDirection'), true)
assert.equal(visualiseView.includes("disposition === 'retained' || item.disposition === 'gathered'"), false)
assert.equal(visualiseView.includes('/api/images'), true)
assert.equal(visualiseView.includes('/api/titles'), true)
assert.equal(visualiseView.includes('Suggest titles'), true)
assert.equal(visualiseView.includes("stage: 'distil'"), false)
assert.equal(visualiseView.includes("stage: 'library'"), true)
const suggestStart = visualiseView.indexOf('async function askForTitles')
const suggestEnd = visualiseView.indexOf('function saveSelected')
const suggestBody = visualiseView.slice(suggestStart, suggestEnd)
assert.equal(suggestStart >= 0 && suggestEnd > suggestStart, true)
assert.equal(suggestBody.includes('setTitle'), false)
assert.equal(suggestBody.includes('/api/images'), false)
assert.equal(suggestBody.includes('saveConcept'), false)

const migration = readFileSync(new URL('../../supabase/migrations/20261030200000_question_branches.sql', import.meta.url), 'utf8')
assert.equal(migration.includes('create table public.question_branches'), true)
assert.equal(migration.includes('question_low_id < question_high_id'), true)
assert.equal(migration.includes('original_text'), false)
assert.equal(migration.includes('merged_into_id'), false)
assert.equal(migration.includes('enable row level security'), true)
assert.equal(migration.includes('grant select, insert, delete'), true)
assert.equal(migration.includes('grant update'), false)

console.log('workspace checks passed')
