'use client'

import { useEffect, useRef, useState } from 'react'
import { inkButton, quietButton } from '@/components/studio/studio-ui'
import { withBasePath } from '@/lib/paths'
import {
  experienceNoteConcept,
  experienceNoteImageBody,
  experienceNoteTitleBody,
  firstExperienceNoteDirection,
  nextExperienceNoteDirection,
  type ExperienceNoteTopic,
} from '@/lib/questions/experience-note-image'
import { firstUsableTitle } from '@/lib/questions/question-turn'
import { titleProblem } from '@/lib/questions/title'
import type { ConceptRecord } from '@/lib/questions/types'
import { isMetaphorId } from '@/lib/providers/prompts'
import type { ImageSetResult, MetaphorId, ProviderSource } from '@/lib/providers/types'

type HeldImage = {
  id: MetaphorId
  label: string
  metaphor: string
  src: string
  source: ProviderSource
  model: string
  promptVersion: string
}

const actionClass = 'min-h-11 w-full rounded-2xl px-4 py-3 text-sm font-semibold'

export function ExperienceNoteImage({
  topic,
  onClose,
  onSaved,
  onSavingChange,
}: {
  topic: ExperienceNoteTopic
  onClose: () => void
  onSaved: (concept: ConceptRecord) => Promise<void>
  onSavingChange?: (saving: boolean) => void
}) {
  const wording = topic.originalText.trim()
  const [image, setImage] = useState<HeldImage | null>(null)
  const [title, setTitle] = useState('')
  const [needsTitle, setNeedsTitle] = useState(false)
  const [busy, setBusy] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const imageRef = useRef<HeldImage | null>(null)
  const usedRef = useRef<MetaphorId[]>([])
  const runRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const keepingRef = useRef(false)
  const conceptIds = useRef(new Map<string, string>())
  const titleWait = useRef<Promise<string | null> | null>(null)
  const mounted = useRef(true)
  imageRef.current = image

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      runRef.current += 1
      abortRef.current?.abort()
    }
  }, [])

  async function suggestTitle(candidate: HeldImage, run: number) {
    const pending = (async () => {
      try {
        const response = await fetch(withBasePath('/api/titles'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(experienceNoteTitleBody({
            consideredText: wording,
            metaphor: candidate.metaphor,
            imageSrc: candidate.src,
            snapshotToken: topic.snapshotToken,
          })),
        })
        const body = await response.json() as { titles?: unknown; error?: unknown }
        const titles = Array.isArray(body.titles) ? body.titles.filter((item): item is string => typeof item === 'string') : []
        if (!mounted.current || run !== runRef.current || !response.ok || typeof body.error === 'string') return null
        return firstUsableTitle(titles)
      } catch {
        return null
      }
    })()
    titleWait.current = pending
    const usable = await pending
    if (mounted.current && run === runRef.current && usable) setTitle((current) => current.trim() ? current : usable)
    return usable
  }

  async function requestOne(direction: MetaphorId) {
    if (keepingRef.current) return
    const run = runRef.current + 1
    runRef.current = run
    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller
    setBusy(true)
    setError(null)
    setNeedsTitle(false)
    try {
      const response = await fetch(withBasePath('/api/images'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(experienceNoteImageBody({
          consideredText: wording,
          direction,
          runId: crypto.randomUUID(),
          snapshotToken: topic.snapshotToken,
        })),
        signal: controller.signal,
      })
      const body = await response.json() as ImageSetResult & { error?: string }
      if (!mounted.current || run !== runRef.current) return
      const incoming = body.candidates?.[0]
      const source = incoming?.source === 'demo' || incoming?.source === 'openai' ? incoming.source : null
      if (!response.ok || !incoming?.src || !source || !isMetaphorId(incoming.id) || !body.model?.trim() || !body.promptVersion?.trim()) {
        setError(body.error || body.notice || 'This image did not come back. You can try again. The note was kept.')
        return
      }
      const held: HeldImage = {
        id: incoming.id,
        label: incoming.label,
        metaphor: incoming.metaphor,
        src: incoming.src,
        source,
        model: body.model.trim(),
        promptVersion: body.promptVersion.trim(),
      }
      usedRef.current = [...usedRef.current, direction]
      setTitle('')
      setImage(held)
      if (incoming.source !== 'demo') void suggestTitle(held, run)
    } catch (caught) {
      if (controller.signal.aborted || run !== runRef.current) return
      if (caught instanceof DOMException && caught.name === 'AbortError') return
      if (mounted.current) setError('This image did not come back. You can try again. The note was kept.')
    } finally {
      if (run === runRef.current) setBusy(false)
    }
  }

  useEffect(() => {
    void requestOne(firstExperienceNoteDirection())
    // The saved note's snapshot is the request to make one image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.snapshotToken])

  function discard() {
    if (keepingRef.current) return
    runRef.current += 1
    abortRef.current?.abort()
    onClose()
  }

  function conceptIdFor(candidateId: string) {
    const existing = conceptIds.current.get(candidateId)
    if (existing) return existing
    const created = crypto.randomUUID()
    conceptIds.current.set(candidateId, created)
    return created
  }

  async function keep() {
    const candidate = imageRef.current
    if (keepingRef.current || busy || !candidate || candidate.source === 'demo') return
    keepingRef.current = true
    setKeeping(true)
    setError(null)
    onSavingChange?.(true)
    try {
      let name = title.trim()
      if (titleProblem(name)) {
        const suggested = await (titleWait.current ?? suggestTitle(candidate, runRef.current))
        if (!suggested || titleProblem(suggested)) {
          setNeedsTitle(true)
          setError('A title did not come back. You can name it yourself. The note was kept.')
          return
        }
        name = suggested
        setTitle(suggested)
      }
      const concept = experienceNoteConcept({
        id: conceptIdFor(candidate.id),
        now: new Date().toISOString(),
        title: name,
        consideredText: wording,
        model: candidate.model,
        promptVersion: candidate.promptVersion,
        candidate,
        topic,
      })
      await onSaved(concept)
      onSavingChange?.(false)
      onClose()
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'The image could not be kept. The note was kept.')
    } finally {
      onSavingChange?.(false)
      keepingRef.current = false
      if (mounted.current) setKeeping(false)
    }
  }

  const titleIssue = title.trim() ? titleProblem(title) : null
  const shown = image

  return (
    <div className="flex flex-col gap-4">
      {error ? <p role="alert" className="rounded-2xl bg-studio-coral/20 px-4 py-3 text-sm">{error}</p> : null}
      <div className="relative overflow-hidden rounded-3xl bg-studio-ink">
        {shown ? (
          <>
            <img src={shown.src} alt={wording} className="mx-auto aspect-[3/4] max-h-[70vh] w-full object-contain sm:aspect-square" />
            {title && !needsTitle ? <p className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-studio-ink/80 px-4 py-4 font-serif text-3xl leading-none text-studio-ivory">{title}</p> : null}
            {shown.source === 'demo' ? <p className="px-4 py-3 text-center text-sm text-studio-ivory">This is a demo fixture. It was not generated, and it cannot be stored in the account.</p> : null}
          </>
        ) : (
          <div className="grid aspect-[3/4] place-items-center px-6 text-center sm:aspect-square" aria-busy={busy}>
            <p role="status" className="font-serif text-2xl text-studio-ivory">{busy ? 'Making one image…' : 'An image will appear here.'}</p>
          </div>
        )}
      </div>
      {keeping ? <p role="status" className="text-sm">Saving this image…</p> : null}
      {needsTitle ? (
        <div>
          <label htmlFor="experience-note-title" className="text-sm font-semibold">One- or two-word title</label>
          <input
            id="experience-note-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={40}
            autoComplete="off"
            className="mt-2 min-h-11 w-full rounded-2xl border border-studio-line bg-studio-cream px-4 py-3 text-base outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-studio-coral"
          />
          {titleIssue ? <p className="mt-2 text-sm">{titleIssue}</p> : null}
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-3">
        <button type="button" className={`${inkButton} ${actionClass}`} disabled={!shown || busy || keeping || shown.source === 'demo'} onClick={() => { void keep() }}>Keep this</button>
        <button type="button" className={`${quietButton} ${actionClass}`} disabled={busy || keeping} onClick={() => { void requestOne(nextExperienceNoteDirection(usedRef.current)) }}>Try again</button>
        <button type="button" className={`${quietButton} ${actionClass}`} disabled={keeping} onClick={discard}>Discard</button>
      </div>
    </div>
  )
}
