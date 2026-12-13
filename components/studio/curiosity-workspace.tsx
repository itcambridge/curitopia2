'use client'

import { useRef, useState, type FormEvent } from 'react'
import { GatherStage } from '@/components/studio/gather-stage'
import { useScreenDraft } from '@/components/studio/leave-guard'
import { LibraryView } from '@/components/studio/library-view'
import { QuestionTurn } from '@/components/studio/question-turn'
import { inkButton } from '@/components/studio/studio-ui'
import { abandonPendingExploration, beginExploration, explorationShouldCommit, keptExplorationWorkspace } from '@/lib/questions/exploration'
import { clearImageDraft, gardenAfterSavedConcept, openVisualise } from '@/lib/questions/workspace'
import type { Workspace } from '@/lib/questions/types'

export function CuriosityWorkspace({
  curiosityId,
  curiosityName,
  workspace,
  onChange,
  branchNotice,
  saving,
  savedConceptId,
  initialFocus,
  requestedEditId,
  onEditClosed,
}: {
  curiosityId: string
  curiosityName: string | null
  workspace: Workspace
  onChange: (next: Workspace | ((current: Workspace) => Workspace)) => void | Promise<string | null>
  branchNotice: string | null
  saving: boolean
  savedConceptId: string | null
  initialFocus: string
  requestedEditId: string | null
  onEditClosed: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [localEditId, setLocalEditId] = useState<string | null>(null)
  const [autoId, setAutoId] = useState<string | null>(null)
  const [launch, setLaunch] = useState(0)
  const [draftWorkspace, setDraftWorkspace] = useState<Workspace | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const asking = useRef(false)
  const draftRef = useRef<Workspace | null>(null)
  const accountRef = useRef(workspace)
  accountRef.current = workspace
  const view = draftWorkspace ?? workspace
  const focus = view.questions.find((item) => item.id === view.focusQuestionId) ?? null
  const exploring = Boolean(
    view.stage === 'visualise'
    && focus
    && !focus.mergedIntoId
    && focus.disposition !== 'discarded',
  )
  const explorationId = draftWorkspace?.focusQuestionId ?? null
  const listedWorkspace = explorationId
    ? {
        ...workspace,
        questions: workspace.questions.filter((item) => item.id !== explorationId),
        focusQuestionId: workspace.focusQuestionId === explorationId ? null : workspace.focusQuestionId,
      }
    : workspace
  const galleryWorkspace = explorationId
    ? { ...workspace, concepts: workspace.concepts.filter((concept) => concept.anchorQuestionId !== explorationId) }
    : workspace
  const openQuestions = listedWorkspace.questions.filter((item) => !item.mergedIntoId)
  useScreenDraft(text.trim() !== '' || draftWorkspace !== null)

  function rememberDraft(next: Workspace | null) {
    draftRef.current = next
    setDraftWorkspace(next)
  }

  function ask(value: string) {
    if (asking.current) return
    const started = beginExploration(workspace, value)
    if ('error' in started) {
      if (value.trim()) setError(started.error)
      return
    }
    asking.current = true
    setError(null)
    rememberDraft(started.workspace)
    setText('')
    setAutoId(started.question.id)
    setLaunch((current) => current + 1)
    asking.current = false
    field.current?.focus()
  }

  function explore(questionId: string) {
    let opened = false
    void onChange((current) => {
      const next = openVisualise(current, questionId)
      opened = next !== current
      return next
    })
    if (!opened) {
      setError('This question already has an image, so it stays with that concept.')
      return
    }
    rememberDraft(null)
    setError(null)
    setAutoId(questionId)
    setLaunch((current) => current + 1)
  }

  function onExploreChange(next: Workspace | ((current: Workspace) => Workspace)) {
    const local = draftRef.current
    if (!local) return onChange(next)
    const resolved = typeof next === 'function' ? next(local) : next
    const pending = local.questions.find((item) => item.id === local.focusQuestionId)
    if (!pending) return onChange(resolved)
    const account = accountRef.current
    const alreadyStored = account.questions.some((item) => item.id === pending.id)
    if (abandonPendingExploration(resolved, pending.id)) {
      rememberDraft(null)
      if (alreadyStored) return onChange(clearImageDraft(account, pending.id))
      return Promise.resolve(null)
    }
    if (!explorationShouldCommit(local, resolved, pending.id)) {
      rememberDraft(resolved)
      return Promise.resolve(null)
    }
    const withConcept = keptExplorationWorkspace(account, { ...resolved, stage: 'visualise' }, pending)
    const conceptId = resolved.concepts.find((concept) => !local.concepts.some((item) => item.id === concept.id))?.id ?? resolved.focusConceptId
    const finished = conceptId ? gardenAfterSavedConcept(withConcept, pending.id, conceptId) : withConcept
    const problem = onChange(finished)
    return Promise.resolve(problem).then((result) => {
      if (result) return result
      rememberDraft(null)
      return null
    })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void ask(text)
  }

  return (
    <div className="min-w-0">
      <header className="mb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-studio-eyebrow">Curiosity</p>
        <h1 className="mt-2 font-serif text-4xl leading-none tracking-[-0.04em] sm:text-5xl">{curiosityName ?? 'This curiosity'}</h1>
      </header>
      <form onSubmit={submit} className="rounded-3xl border border-studio-line bg-studio-paper p-4 shadow-studio-card sm:p-6">
        <label htmlFor="curiosity-question" className="block font-serif text-3xl leading-tight tracking-[-0.03em] sm:text-4xl">What are you curious about?</label>
        <textarea
          ref={field}
          id="curiosity-question"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            void ask(text)
          }}
          rows={3}
          placeholder="I wonder…"
          className="mt-4 min-h-28 w-full resize-y rounded-2xl border border-studio-line bg-studio-cream px-4 py-3 font-serif text-xl text-studio-ink outline-none placeholder:text-studio-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral"
        />
        <div className="mt-4 flex items-center gap-3">
          <button type="submit" className={`${inkButton} min-h-11 px-5`} disabled={!text.trim()}>Ask</button>
        </div>
        {error ? <p role="alert" className="mt-3 text-sm">{error}</p> : null}
      </form>
      {exploring && focus ? (
        <div className="mt-6">
          <QuestionTurn
            key={focus.id}
            question={focus}
            workspace={view}
            launch={autoId === focus.id ? launch : 0}
            autostart={autoId === focus.id}
            saving={saving}
            onChange={draftWorkspace ? onExploreChange : onChange}
          />
        </div>
      ) : null}
      <div className="mt-10">
        <LibraryView
          presentation="workspace"
          workspace={galleryWorkspace}
          onChange={(next) => {
            if (!explorationId) {
              onChange(next)
              return
            }
            const hidden = workspace.concepts.filter((concept) => concept.anchorQuestionId === explorationId && !next.concepts.some((item) => item.id === concept.id))
            onChange(hidden.length > 0 ? { ...next, concepts: [...hidden, ...next.concepts] } : next)
          }}
          openCuriosityId={curiosityId}
          openCuriosityName={curiosityName}
          initialFocus={initialFocus}
          requestedEditId={localEditId ?? requestedEditId}
          onEditClosed={() => {
            setLocalEditId(null)
            onEditClosed()
          }}
          saving={saving}
          savedConceptId={savedConceptId}
        />
      </div>
      <details className="mt-10 rounded-3xl border border-studio-line bg-studio-paper p-4 sm:p-6">
        <summary className="cursor-pointer font-serif text-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral">
          Questions ({openQuestions.length})
        </summary>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-studio-body">Correct a question, set it aside, or return to one that does not have an image yet.</p>
        <div className="mt-4">
          <GatherStage
            presentation="questions"
            workspace={listedWorkspace}
            onChange={(next) => {
              if (!explorationId || next.questions.some((item) => item.id === explorationId)) {
                onChange(next)
                return
              }
              const pending = workspace.questions.find((item) => item.id === explorationId)
              onChange(pending ? { ...next, questions: [pending, ...next.questions] } : next)
            }}
            saveIssue={null}
            branchNotice={branchNotice}
            onOpenConcept={(concept) => setLocalEditId(concept.id)}
            onExplore={explore}
          />
        </div>
      </details>
    </div>
  )
}
