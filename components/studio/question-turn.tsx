'use client'

import { useEffect, useRef, useState } from 'react'
import { useScreenDraft } from '@/components/studio/leave-guard'
import { inkButton, quietButton } from '@/components/studio/studio-ui'
import { isMetaphorId } from '@/lib/providers/prompts'
import type { ImageSetResult, MetaphorId } from '@/lib/providers/types'
import { withBasePath } from '@/lib/paths'
import { firstUsableTitle, nextImageDirection, singleImageBody } from '@/lib/questions/question-turn'
import { titleProblem } from '@/lib/questions/title'
import {
  addImageCandidate,
  beginImageSet,
  blossomedQuestionNotice,
  clearImageDraft,
  draftFor,
  draftIsCurrent,
  gardenAfterSavedConcept,
  gardenConceptForQuestion,
  generationWording,
  saveConcept,
  selectCandidate,
} from '@/lib/questions/workspace'
import type { QuestionRecord, Workspace } from '@/lib/questions/types'

const seenLaunches = new Set<string>()

export function QuestionTurn({
  question,
  workspace,
  launch,
  autostart,
  saving,
  onChange,
}: {
  question: QuestionRecord
  workspace: Workspace
  launch: number
  autostart: boolean
  saving: boolean
  onChange: (next: Workspace | ((current: Workspace) => Workspace)) => void | Promise<string | null>
}) {
  const [busy, setBusy] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [needsTitle, setNeedsTitle] = useState(false)
  const [used, setUsed] = useState<MetaphorId[]>([])
  const imageRun = useRef(0)
  const imageAbort = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const regionRef = useRef<HTMLElement>(null)
  const draft = draftFor(workspace, question.id)
  const current = draftIsCurrent(question, draft)
  const visible = current && draft ? draft.candidates.filter((candidate) => !draft.rejectedIds.includes(candidate.id) && candidate.src) : []
  const selected = current && draft ? visible.find((candidate) => candidate.id === draft.selectedId) ?? visible[visible.length - 1] ?? null : null
  const directionText = generationWording(question)
  const acceptedDirection = question.consideredText?.trim() ?? ''
  useScreenDraft(busy || keeping || (needsTitle && title.trim() !== ''))

  useEffect(() => {
    mounted.current = true
    regionRef.current?.focus()
    return () => {
      mounted.current = false
      const runAtCleanup = imageRun.current
      window.setTimeout(() => {
        if (!mounted.current && imageRun.current === runAtCleanup) imageAbort.current?.abort()
      }, 0)
    }
  }, [])

  async function requestOne(direction: MetaphorId) {
    const sentText = generationWording(question)
    if (!sentText) return
    const run = imageRun.current + 1
    imageRun.current = run
    const runId = crypto.randomUUID()
    imageAbort.current?.abort()
    const controller = new AbortController()
    imageAbort.current = controller
    setBusy(true)
    setError(null)
    setNeedsTitle(false)
    setTitle('')
    setUsed((previous) => previous[previous.length - 1] === direction ? previous : [...previous, direction])
    onChange((currentWorkspace) => beginImageSet(currentWorkspace, question.id, sentText))
    try {
      const response = await fetch(withBasePath('/api/images'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(singleImageBody({
          consideredText: sentText,
          originalText: question.originalText,
          direction,
          runId,
        })),
        signal: controller.signal,
      })
      const body = await response.json() as ImageSetResult & { error?: string }
      if (!mounted.current || run !== imageRun.current) return
      const incoming = body.candidates?.[0]
      if (!response.ok || !incoming?.src) {
        setError(body.error || body.notice || 'This image did not come back. You can try again.')
        return
      }
      onChange((currentWorkspace) => {
        if (run !== imageRun.current) return currentWorkspace
        const added = addImageCandidate(currentWorkspace, question.id, body, sentText)
        return selectCandidate(added, question.id, incoming.id)
      })
      if (incoming.source !== 'demo') void suggestTitleFor(sentText, incoming.metaphor, incoming.src, run)
    } catch (caught) {
      if (controller.signal.aborted || run !== imageRun.current) return
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      if (mounted.current) setError('This image did not come back. You can try again.')
    } finally {
      if (run === imageRun.current) setBusy(false)
    }
  }

  useEffect(() => {
    if (!autostart || launch === 0 || !directionText) return
    const key = `${question.id}:${launch}`
    if (seenLaunches.has(key)) return
    seenLaunches.add(key)
    const existing = draftFor(workspace, question.id)
    const hasImage = Boolean(existing && draftIsCurrent(question, existing) && existing.candidates.some((candidate) => !existing.rejectedIds.includes(candidate.id) && candidate.src))
    if (hasImage) return
    void requestOne(nextImageDirection([]))
    // The launch id is the request to make one image. Later workspace updates must not start another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autostart, launch, question.id, directionText])

  function directionsSoFar(): MetaphorId[] {
    if (used.length > 0) return used
    if (selected && isMetaphorId(selected.id)) return [selected.id]
    return []
  }

  function discard() {
    imageRun.current += 1
    imageAbort.current?.abort()
    setBusy(false)
    setKeeping(false)
    onChange(clearImageDraft(workspace, question.id))
  }

  async function suggestTitleFor(consideredText: string, metaphor: string, imageSrc: string, run: number) {
    try {
      const response = await fetch(withBasePath('/api/titles'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          consideredText,
          metaphor,
          imageSrc,
          questions: [{ originalText: question.originalText, consideredText: question.consideredText }],
        }),
      })
      const body = await response.json() as { titles?: unknown; error?: unknown }
      const titles = Array.isArray(body.titles) ? body.titles.filter((item): item is string => typeof item === 'string') : []
      if (!mounted.current || run !== imageRun.current || !response.ok || typeof body.error === 'string') return null
      const usable = firstUsableTitle(titles)
      if (usable) setTitle((current) => current.trim() ? current : usable)
      return usable
    } catch {
      return null
    }
  }

  async function suggestTitle() {
    if (!selected || !draft?.forConsideredText.trim()) return null
    const response = await fetch(withBasePath('/api/titles'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        consideredText: draft.forConsideredText,
        metaphor: selected.metaphor,
        imageSrc: selected.src,
        questions: [{ originalText: question.originalText, consideredText: question.consideredText }],
      }),
    })
    const body = await response.json() as { titles?: unknown; error?: unknown }
    const titles = Array.isArray(body.titles) ? body.titles.filter((item): item is string => typeof item === 'string') : []
    if (!response.ok || typeof body.error === 'string') {
      setError(typeof body.error === 'string' ? body.error : 'A title did not come back. You can name it yourself.')
      setNeedsTitle(true)
      return null
    }
    const usable = firstUsableTitle(titles)
    if (!usable) {
      setError('A title did not come back. You can name it yourself.')
      setNeedsTitle(true)
      return null
    }
    return usable
  }

  async function keep() {
    if (keeping || saving || busy || !selected || !current) return
    if (gardenConceptForQuestion(workspace.concepts, question.id)) {
      setError(blossomedQuestionNotice)
      return
    }
    if (selected.source === 'demo') {
      setError('This is a demo fixture. It was not generated, and it cannot be stored in the account.')
      return
    }
    setKeeping(true)
    setError(null)
    let name = title.trim()
    if (titleProblem(name)) {
      try {
        const suggested = await suggestTitle()
        if (!suggested) {
          setKeeping(false)
          return
        }
        name = suggested
        setTitle(suggested)
      } catch {
        setKeeping(false)
        setNeedsTitle(true)
        setError('A title did not come back. You can name it yourself.')
        return
      }
    }
    let savedId: string | null = null
    const pending = onChange((currentWorkspace) => {
      const chosen = selectCandidate(currentWorkspace, question.id, selected.id)
      const next = saveConcept(chosen, question.id, name, [])
      if (next === chosen) return currentWorkspace
      savedId = next.focusConceptId
      return next
    })
    if (!savedId) {
      setKeeping(false)
      setError('This image could not be kept.')
      return
    }
    const conceptId = savedId
    const problem = await Promise.resolve(pending)
    if (problem !== null) {
      setKeeping(false)
      if (typeof problem === 'string') setError(problem)
      return
    }
    onChange((currentWorkspace) => gardenAfterSavedConcept(currentWorkspace, question.id, conceptId))
  }

  const titleIssue = title.trim() ? titleProblem(title) : null
  const actionClass = 'min-h-11 w-full rounded-2xl px-4 py-3 text-sm font-semibold'

  return (
    <section
      ref={regionRef}
      tabIndex={-1}
      aria-labelledby="question-turn-heading"
      className="rounded-3xl border border-studio-line bg-studio-paper p-4 shadow-studio-card outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-studio-coral sm:p-6"
    >
      <p id="question-turn-heading" className="font-mono text-[10px] uppercase tracking-[0.18em] text-studio-eyebrow">One image</p>
      <h2 className="mt-2 font-serif text-3xl leading-tight tracking-[-0.03em] sm:text-4xl">{question.originalText}</h2>
      {acceptedDirection && acceptedDirection !== question.originalText.trim() ? <p className="mt-3 text-sm leading-relaxed text-studio-body">This image follows the wording already accepted for this question: {acceptedDirection}</p> : null}
      {error ? <p role="alert" className="mt-4 rounded-2xl bg-studio-coral/15 px-4 py-3 text-sm">{error}</p> : null}
      <div className="relative mt-5 overflow-hidden rounded-3xl bg-studio-ink">
        {selected ? (
          <>
            <img src={selected.src} alt={question.originalText} className="aspect-[3/4] max-h-[70vh] w-full object-contain sm:aspect-square" />
            {title && !needsTitle ? <p className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-studio-ink/80 px-4 py-4 font-serif text-3xl leading-none text-studio-ivory">{title}</p> : null}
            {selected.source === 'demo' ? <p className="px-4 py-3 text-center text-sm text-studio-ivory">This is a demo fixture. It was not generated, and it cannot be stored in the account.</p> : null}
          </>
        ) : (
          <div className="grid aspect-[3/4] place-items-center px-6 text-center sm:aspect-square" aria-busy={busy}>
            <p role="status" className="font-serif text-2xl text-studio-ivory">{busy ? 'Making one image…' : 'An image will appear here.'}</p>
          </div>
        )}
      </div>
      {keeping || saving ? <p role="status" className="mt-4 text-sm">Saving this image…</p> : null}
      {needsTitle ? (
        <div className="mt-4">
          <label htmlFor="question-turn-title" className="text-sm font-semibold">One- or two-word title</label>
          <input
            id="question-turn-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={40}
            className="mt-2 min-h-11 w-full rounded-2xl border border-studio-line bg-studio-cream px-4 py-3 text-base outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-studio-coral"
          />
          {titleIssue ? <p className="mt-2 text-sm">{titleIssue}</p> : null}
        </div>
      ) : null}
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        <button type="button" className={`${inkButton} ${actionClass}`} disabled={!selected || busy || keeping || saving || selected.source === 'demo'} onClick={() => { void keep() }}>
          Keep this
        </button>
        <button type="button" className={`${quietButton} ${actionClass}`} disabled={keeping || saving} onClick={discard}>
          Discard
        </button>
        <button
          type="button"
          className={`${quietButton} ${actionClass}`}
          disabled={!directionText || keeping || saving}
          onClick={() => { void requestOne(nextImageDirection(directionsSoFar())) }}
        >
          Try again
        </button>
      </div>
    </section>
  )
}
