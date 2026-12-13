'use client'

import { useEffect, useState } from 'react'
import { ConceptComparison } from '@/components/studio/concept-comparison'
import { ConceptEditor } from '@/components/studio/concept-editor'
import { panelClass } from '@/components/studio/studio-ui'
import { conceptCardQuestion } from '@/lib/questions/library-carousel'
import type { ComparisonPair } from '@/lib/questions/comparison'
import type { ConceptRecord, LibraryConcept, QuestionRecord, Workspace } from '@/lib/questions/types'

const cardDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function WorkspaceGallery({
  concepts,
  loading,
  error,
  workspace,
  names,
  questions,
  editing,
  pair,
  scopeLabel,
  openCuriosityId,
  saving,
  savedConceptId,
  onChange,
  onPair,
  onClosePair,
  onEdit,
  onEditClosed,
}: {
  concepts: LibraryConcept[]
  loading: boolean
  error: string | null
  workspace: Workspace
  names: { id: string; name: string }[]
  questions: QuestionRecord[]
  editing: ConceptRecord | null
  pair: ComparisonPair | null
  scopeLabel: string | null
  openCuriosityId: string | null
  saving: boolean
  savedConceptId: string | null
  onChange: (workspace: Workspace) => void
  onPair: (pair: ComparisonPair) => void
  onClosePair: () => void
  onEdit: (concept: LibraryConcept) => void
  onEditClosed: () => void
}) {
  const [slot, setSlot] = useState<'left' | 'right'>('left')
  const [sides, setSides] = useState<{ left: string | null; right: string | null }>({
    left: pair?.leftId ?? null,
    right: pair?.rightId ?? null,
  })
  const pairKey = pair ? `${pair.leftId}:${pair.rightId}` : ''

  useEffect(() => {
    setSides(pair ? { left: pair.leftId, right: pair.rightId } : { left: null, right: null })
  }, [pair, pairKey])

  function assign(id: string) {
    const next = { ...sides, [slot]: id }
    if (next.left && next.right && next.left === next.right) return
    setSides(next)
    if (next.left && next.right) onPair({ leftId: next.left, rightId: next.right })
    setSlot(slot === 'left' ? 'right' : 'left')
  }

  if (editing) {
    return (
      <ConceptEditor
        concept={editing}
        workspace={workspace}
        onChange={onChange}
        onClose={onEditClosed}
        saving={saving}
        savedConceptId={savedConceptId}
        closeLabel="Back to concepts"
      />
    )
  }

  const left = concepts.find((concept) => concept.id === sides.left) ?? null
  const right = concepts.find((concept) => concept.id === sides.right) ?? null

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.9fr)]">
      <section aria-labelledby="concept-gallery-heading" className="min-w-0">
        <h2 id="concept-gallery-heading" className="font-serif text-3xl tracking-[-0.03em] sm:text-4xl">Concepts</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-studio-body">Images you keep from this curiosity.</p>
        {error ? <p role="alert" className="mt-4 text-sm">{error}</p> : null}
        {loading ? <p className="mt-4 text-sm text-studio-muted">Opening the concepts…</p> : null}
        {!loading && concepts.length === 0 ? (
          <div className={`mt-4 ${panelClass}`}>
            <p className="max-w-xl text-studio-body">Saved images will gather here. A question stays a question until you keep an image.</p>
          </div>
        ) : null}
        {concepts.length > 0 ? (
          <ul className="mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:snap-none lg:grid-cols-3 lg:overflow-visible">
            {concepts.map((concept) => {
              const question = conceptCardQuestion(concept, questions)
              const placed = sides.left === concept.id ? 'Left' : sides.right === concept.id ? 'Right' : null
              return (
                <li key={concept.id} className="w-[70vw] max-w-[16rem] shrink-0 snap-start lg:w-auto lg:max-w-none">
                  <article className={`relative overflow-hidden rounded-3xl bg-studio-ink ${placed ? 'ring-2 ring-studio-coral ring-offset-2 ring-offset-studio-cream' : ''}`}>
                    <GalleryImage src={concept.imageSrc} alt={concept.title} />
                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-studio-ink via-studio-ink/75 to-transparent px-3 pb-10 pt-3">
                      <h3 className="font-serif text-2xl leading-none text-studio-ivory">{concept.title}</h3>
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-studio-ink via-studio-ink/80 to-transparent px-3 pb-3 pt-12">
                      <p className="line-clamp-3 font-serif text-sm leading-snug text-studio-ivory">{question}</p>
                      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-studio-ivory/80">
                        <time dateTime={concept.createdAt}>{cardDate.format(new Date(concept.createdAt))}</time>
                        {placed ? ` · ${placed}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="absolute inset-0 rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-studio-coral"
                      onClick={() => assign(concept.id)}
                    >
                      <span className="sr-only">Place {concept.title} on the {slot} side</span>
                    </button>
                    <button
                      type="button"
                      className="absolute right-2 top-2 z-10 min-h-11 rounded-xl bg-studio-cream px-3 text-sm font-semibold text-studio-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral"
                      onClick={() => onEdit(concept)}
                    >
                      Open
                      <span className="sr-only"> {concept.title}</span>
                    </button>
                  </article>
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>
      <section aria-labelledby="concept-comparison-heading" className="min-w-0">
        <h2 id="concept-comparison-heading" className="font-serif text-3xl tracking-[-0.03em]">Compare</h2>
        <p className="mt-2 text-sm leading-relaxed text-studio-body">Choose Left or Right, then choose a concept.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {(['left', 'right'] as const).map((side) => {
            const concept = side === 'left' ? left : right
            const active = slot === side
            return (
              <button
                key={side}
                type="button"
                aria-pressed={active}
                onClick={() => setSlot(side)}
                className={`min-h-11 rounded-2xl border px-3 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral ${active ? 'border-studio-ink bg-studio-ink text-studio-ivory' : 'border-studio-line bg-studio-paper text-studio-ink'}`}
              >
                <span className="block font-mono text-[10px] uppercase tracking-[0.16em]">{side === 'left' ? 'Left' : 'Right'}</span>
                <span className="mt-1 block truncate font-serif text-lg">{concept?.title ?? 'Not chosen'}</span>
              </button>
            )
          })}
        </div>
        {pair ? (
          <div className="mt-6">
            <ConceptComparison
              concepts={concepts}
              names={names}
              questions={questions}
              workspace={workspace}
              pair={pair}
              scopeLabel={scopeLabel}
              openCuriosityId={openCuriosityId}
              onPair={onPair}
              onChange={onChange}
              onClose={onClosePair}
            />
          </div>
        ) : (
          <p className="mt-4 text-sm text-studio-body">Two concepts will sit together here.</p>
        )}
      </section>
    </div>
  )
}

function GalleryImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (failed || !src) {
    return <div className="grid aspect-[3/4] place-items-center px-4 text-center text-sm text-studio-ivory">This image could not be opened.</div>
  }
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className="aspect-[3/4] w-full object-contain"
    />
  )
}
