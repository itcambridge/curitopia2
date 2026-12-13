'use client'

import { useState } from 'react'
import { ConceptEditor } from '@/components/studio/concept-editor'
import { TopicCarousel } from '@/components/studio/topic-carousel'
import { circleById, type CircleItem } from '@/lib/questions/experience-content'
import { unlinkedExperienceConcepts } from '@/lib/questions/experience-gallery'
import { topicIndex } from '@/lib/questions/topic-carousel'
import type { ConceptRecord, Workspace } from '@/lib/questions/types'

function KeptCard({
  concept,
  interactive,
  onOpen,
}: {
  concept: ConceptRecord
  interactive: boolean
  onOpen: () => void
}) {
  const source = concept.experienceSource
  const wording = source?.originalText ?? ''
  const title = concept.title.trim()
  const image = concept.imageSrc.trim()
  const circle = source ? circleById(source.circle).label : ''
  const [failed, setFailed] = useState(false)
  const face = (
    <span className="flex h-full flex-col">
      <span className="relative block aspect-[3/4] bg-[#f6efe6]">
        {image && !failed ? (
          <img src={image} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-studio-muted">This image could not be opened.</span>
        )}
      </span>
      <span className="flex flex-col gap-1 px-3 py-2.5">
        {circle ? <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-studio-eyebrow">{circle}</span> : null}
        {title ? <span className="font-serif text-xl leading-none">{title}</span> : null}
        <span className="line-clamp-3 text-sm leading-snug text-studio-body">{wording}</span>
      </span>
    </span>
  )
  const className = 'flex h-full w-full flex-col overflow-hidden rounded-2xl border border-studio-line bg-[#fffdf9] text-left'
  if (!interactive) return <div className={className}>{face}</div>
  return (
    <button type="button" className={`${className} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral`} onClick={onOpen}>
      <span className="sr-only">Open {title || wording}</span>
      {face}
    </button>
  )
}

export function ExperienceGallery({
  experienceId,
  items,
  concepts,
  workspace,
  onChange,
  saving,
  savedConceptId,
}: {
  experienceId: string
  items: readonly CircleItem[]
  concepts: readonly ConceptRecord[]
  workspace: Workspace
  onChange: (workspace: Workspace) => void
  saving: boolean
  savedConceptId: string | null
}) {
  const kept = unlinkedExperienceConcepts(concepts, experienceId, items.map((item) => item.id))
  const [focusId, setFocusId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = openId ? kept.find((concept) => concept.id === openId) ?? null : null
  if (kept.length === 0) return null

  return (
    <section aria-labelledby="earlier-experience-visualisations" className="min-w-0">
      <h3 id="earlier-experience-visualisations" className="font-serif text-2xl leading-tight">Earlier visualisations</h3>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-studio-body">These belong to notes that are no longer in the circles. Their images, titles, and original wording stay here.</p>
      <TopicCarousel
        className="mt-4"
        label="Earlier visualisations"
        itemNoun="visualisation"
        cardWidth="note"
        items={kept}
        index={topicIndex(kept, focusId)}
        onIndex={(next) => {
          const item = kept[next]
          if (!item) return
          setFocusId(item.id)
        }}
        renderItem={(item, interactive) => (
          <KeptCard concept={item} interactive={interactive} onOpen={() => setOpenId(item.id)} />
        )}
      />
      {open ? (
        <div className="fixed inset-0 z-30 overflow-y-auto bg-studio-cream px-4 py-6 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-5xl">
            <ConceptEditor
              concept={open}
              workspace={workspace}
              onChange={onChange}
              onClose={() => setOpenId(null)}
              saving={saving}
              savedConceptId={savedConceptId}
              closeLabel="Back to this experience"
            />
          </div>
        </div>
      ) : null}
    </section>
  )
}
