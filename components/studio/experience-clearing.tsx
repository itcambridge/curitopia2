'use client'

import { ArrowLeftRight, Eraser, ImagePlus, Link2, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { ConceptEditor } from '@/components/studio/concept-editor'
import { coralButton, Eyebrow, IconAction, quietButton } from '@/components/studio/studio-ui'
import { ExperienceVisualise } from '@/components/studio/experience-visualise'
import { SuggestionCard, HeldInvitation } from '@/components/studio/experience-suggestions'
import { TopicCarousel } from '@/components/studio/topic-carousel'
import {
  circleById,
  circleItemMaxLength,
  circles,
  eligibleLinkPartners,
  experienceContentView,
  itemsByCircle,
  northStarMaxLength,
  proposeRelationship,
  reconcileRelationships,
  relationshipCapMessage,
  relationshipSentence,
  relationshipVisitNote,
  withoutPhrase,
  type CircleItem,
  type CircleName,
  type PhraseRelationship,
} from '@/lib/questions/experience-content'
import { conceptsForCircleItem, displayedConceptForItem } from '@/lib/questions/experience-gallery'
import { requestCircleNote } from '@/lib/questions/circle-note-client'
import { addCircleItem, deleteCircleItem, editCircleItem, moveCircleItem, saveNorthStar } from '@/lib/questions/supabase-experience-content'
import type { HeldExperiment, LandscapeProposal, ProposalActions } from '@/lib/questions/experience-proposals'
import type { ConceptRecord, Workspace } from '@/lib/questions/types'
import { holdExperiment } from '@/lib/questions/experience-proposals'
import { experimentVisitNote } from '@/lib/questions/experience-facilitator'
import { focusAddedTopic, focusAfterRemoval, focusMovedTopic, initialTopicFocus, topicIndex } from '@/lib/questions/topic-carousel'

const fieldClass = 'w-full rounded-2xl border border-studio-line bg-studio-cream px-4 py-3 text-base outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-studio-coral'
const textAction = 'min-h-11 rounded-md px-1 text-sm font-semibold text-studio-ink underline decoration-studio-line underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral disabled:opacity-40'
const topicFace = 'flex h-full w-full flex-col overflow-hidden rounded-2xl border border-studio-line bg-[#fffdf9] text-left text-studio-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral'
const topicFaceRest = topicFace
const topicFaceOpen = `${topicFace} ring-2 ring-[#8e4e00]`
const detailAction = `${quietButton} flex w-full items-center justify-start gap-2`

function replaceItem(items: CircleItem[], next: CircleItem) {
  return experienceContentView({
    northStar: null,
    items: items.map((item) => item.id === next.id ? next : item),
  }).items
}

const circleCopy: Record<CircleName, string> = {
  control: 'Things you can directly act upon.',
  influence: 'Things you can shape through your actions and relationships.',
  concern: 'Things that matter to you but are outside your direct control.',
}

const composerOrder: CircleName[] = ['control', 'influence', 'concern']
const composerQuiet = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-studio-line bg-[#fffdf9] px-4 text-sm font-semibold text-studio-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral disabled:opacity-40'
const composerInk = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-studio-ink px-4 text-sm font-semibold text-studio-ivory focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral disabled:opacity-40'

export function ExperienceClearing({
  curiosityId,
  experienceId,
  northStar,
  items,
  proposals,
  heldExperiments,
  onBind,
  onSettled,
  onHold,
  onRecordConcept,
  productionOpen,
  concepts,
  workspace,
  onChange,
  saving,
  savedConceptId,
}: {
  curiosityId: string
  experienceId: string
  northStar: string | null
  items: CircleItem[]
  proposals: LandscapeProposal[]
  heldExperiments: HeldExperiment[]
  productionOpen: boolean
  onBind: (actions: ProposalActions) => void
  onSettled: (id: string) => void
  onHold: (experiment: HeldExperiment) => void
  onRecordConcept: (concept: ConceptRecord) => Promise<void>
  concepts: readonly ConceptRecord[]
  workspace: Workspace
  onChange: (workspace: Workspace) => void
  saving: boolean
  savedConceptId: string | null
}) {
  const [star, setStar] = useState(northStar)
  const [notes, setNotes] = useState(items)
  const [links, setLinks] = useState<PhraseRelationship[]>([])
  const [editingStar, setEditingStar] = useState(false)
  const [starDraft, setStarDraft] = useState(northStar ?? '')
  const [confirmingClear, setConfirmingClear] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focus, setFocus] = useState(initialTopicFocus)
  const [visualisingId, setVisualisingId] = useState<string | null>(null)
  const [imagineNoteId, setImagineNoteId] = useState<string | null>(null)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [itemDraft, setItemDraft] = useState('')
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [pendingMove, setPendingMove] = useState<CircleName | null>(null)
  const [choosingMove, setChoosingMove] = useState(false)
  const [pendingPartnerId, setPendingPartnerId] = useState<string | null>(null)
  const [detailConceptId, setDetailConceptId] = useState<string | null>(null)
  const [noteCircle, setNoteCircle] = useState<CircleName>('control')
  const [noteDraft, setNoteDraft] = useState('')
  const [suggestion, setSuggestion] = useState<{ circle: CircleName; body: string } | null>(null)
  const [editingSuggestion, setEditingSuggestion] = useState(false)
  const [suggestionDraft, setSuggestionDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const starField = useId()
  const busyRef = useRef(false)
  const notesRef = useRef(notes)
  const actionsRef = useRef<ProposalActions>(null as unknown as ProposalActions)
  notesRef.current = notes
  const grouped = itemsByCircle(notes)
  const selected = notes.find((item) => item.id === selectedId) ?? null
  const visualising = notes.find((item) => item.id === visualisingId) ?? null
  const heldSentences = links.flatMap((link) => {
    const sentence = relationshipSentence(link, notes)
    return sentence ? [sentence] : []
  })

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (reason: unknown) {
      setMessage(reason instanceof Error ? reason.message : 'The experience could not be saved.')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function rejectSuggestion(id: string) {
    onSettled(id)
  }

  function acceptSuggestedPhrase(proposal: Extract<LandscapeProposal, { kind: 'phrase' }>, body: string, circle: CircleName) {
    void run(async () => {
      const saved = await addCircleItem(experienceId, circle, body, productionOpen)
      setNotes((current) => experienceContentView({ northStar: null, items: [...current, saved] }).items)
      setFocus((current) => focusAddedTopic(current, circle, saved.id))
      onSettled(proposal.id)
    })
  }

  function acceptSuggestedStar(proposal: Extract<LandscapeProposal, { kind: 'north-star' }>, wording: string) {
    void run(async () => {
      const saved = await saveNorthStar(experienceId, wording, productionOpen)
      setStar(saved)
      setStarDraft(saved ?? '')
      setEditingStar(false)
      onSettled(proposal.id)
    })
  }

  function acceptSuggestedShift(proposal: Extract<LandscapeProposal, { kind: 'shift' }>, circle: CircleName) {
    void run(async () => {
      const saved = await moveCircleItem(proposal.itemId, circle, productionOpen)
      const previous = notesRef.current
      const from = previous.find((item) => item.id === saved.id)?.circle
      const next = previous.some((item) => item.id === saved.id) ? replaceItem(previous, saved) : previous
      setNotes(next)
      setLinks((present) => reconcileRelationships(present, next))
      if (from && from !== circle) setFocus((current) => focusMovedTopic(current, saved.id, from, circle, previous, next))
      onSettled(proposal.id)
    })
  }

  function acceptSuggestedRevision(proposal: Extract<LandscapeProposal, { kind: 'revision' }>, body: string) {
    void run(async () => {
      const saved = await editCircleItem(proposal.itemId, body, productionOpen)
      setNotes((current) => current.some((item) => item.id === saved.id) ? replaceItem(current, saved) : current)
      onSettled(proposal.id)
    })
  }

  function acceptSuggestedExperiment(proposal: Extract<LandscapeProposal, { kind: 'experiment' }>, invitation: string, why: string, mightReveal: string) {
    const held = holdExperiment(proposal, invitation, why, mightReveal)
    if (!held) return
    onHold(held)
    onSettled(proposal.id)
  }

  actionsRef.current = {
    acceptPhrase: acceptSuggestedPhrase,
    acceptStar: acceptSuggestedStar,
    acceptShift: acceptSuggestedShift,
    acceptRevision: acceptSuggestedRevision,
    acceptExperiment: acceptSuggestedExperiment,
    reject: rejectSuggestion,
  }

  useEffect(() => {
    onBind({
      acceptPhrase: (proposal, body, circle) => actionsRef.current.acceptPhrase(proposal, body, circle),
      acceptStar: (proposal, wording) => actionsRef.current.acceptStar(proposal, wording),
      acceptShift: (proposal, circle) => actionsRef.current.acceptShift(proposal, circle),
      acceptRevision: (proposal, body) => actionsRef.current.acceptRevision(proposal, body),
      acceptExperiment: (proposal, invitation, why, mightReveal) => actionsRef.current.acceptExperiment(proposal, invitation, why, mightReveal),
      reject: (id) => actionsRef.current.reject(id),
    })
  }, [onBind])

  function saveStar() {
    const draft = starDraft
    void run(async () => {
      const saved = await saveNorthStar(experienceId, draft, productionOpen)
      setStar(saved)
      setStarDraft(saved ?? '')
      setEditingStar(false)
      setConfirmingClear(false)
    })
  }

  function clearStar() {
    void run(async () => {
      const saved = await saveNorthStar(experienceId, '', productionOpen)
      setStar(saved)
      setStarDraft('')
      setEditingStar(false)
      setConfirmingClear(false)
    })
  }

  function rememberNote(saved: CircleItem) {
    setNotes((current) => experienceContentView({ northStar: null, items: [...current, saved] }).items)
    setFocus((current) => focusAddedTopic(current, saved.circle, saved.id))
  }

  function addNote() {
    const circle = noteCircle
    const draft = noteDraft
    void run(async () => {
      const saved = await addCircleItem(experienceId, circle, draft, productionOpen)
      rememberNote(saved)
      setNoteDraft('')
    })
  }

  function generateNote() {
    const circle = noteCircle
    const connections = heldSentences
    void run(async () => {
      const suggested = await requestCircleNote({ curiosityId, experienceId, circle, connections })
      setSuggestion({ circle: suggested.circle, body: suggested.note })
      setSuggestionDraft(suggested.note)
      setEditingSuggestion(false)
    })
  }

  function acceptSuggestion() {
    const pending = suggestion
    if (!pending) return
    const body = editingSuggestion ? suggestionDraft : pending.body
    void run(async () => {
      const saved = await addCircleItem(experienceId, pending.circle, body, productionOpen)
      rememberNote(saved)
      setSuggestion(null)
      setEditingSuggestion(false)
      setSuggestionDraft('')
      setNoteDraft('')
      setImagineNoteId(saved.id)
      setVisualisingId(saved.id)
    })
  }

  function discardSuggestion() {
    setSuggestion(null)
    setEditingSuggestion(false)
    setSuggestionDraft('')
    setMessage(null)
  }

  function saveNote(itemId: string) {
    const draft = itemDraft
    void run(async () => {
      const saved = await editCircleItem(itemId, draft, productionOpen)
      setNotes((current) => replaceItem(current, saved))
      setEditingItemId(null)
      setItemDraft('')
    })
  }

  function confirmMove(item: CircleItem) {
    const circle = pendingMove
    if (!circle || circle === item.circle) return
    const from = item.circle
    void run(async () => {
      const saved = await moveCircleItem(item.id, circle, productionOpen)
      const previous = notesRef.current
      const next = replaceItem(previous, saved)
      setNotes(next)
      setLinks((present) => reconcileRelationships(present, next))
      setFocus((current) => focusMovedTopic(current, item.id, from, circle, previous, next))
      setPendingMove(null)
      setChoosingMove(false)
    })
  }

  function removeNote(itemId: string) {
    void run(async () => {
      await deleteCircleItem(itemId, productionOpen)
      const previous = notesRef.current
      const next = previous.filter((item) => item.id !== itemId)
      setNotes(next)
      setFocus((current) => focusAfterRemoval(current, itemId, previous, next))
      setLinks((current) => withoutPhrase(current, itemId))
      setRemovingId(null)
      setSelectedId(null)
      setEditingItemId(null)
      setPendingMove(null)
      setChoosingMove(false)
      setPendingPartnerId(null)
    })
  }

  function inspect(item: CircleItem) {
    const open = selectedId === item.id
    setSelectedId(open ? null : item.id)
    setRemovingId(null)
    setPendingMove(null)
    setChoosingMove(false)
    setPendingPartnerId(null)
    setEditingItemId(null)
    setFocus((current) => ({ ...current, [item.circle]: item.id }))
  }

  function keepLink(item: CircleItem, partner: CircleItem) {
    const proposed = proposeRelationship(item, partner, links)
    if ('error' in proposed) {
      setMessage(proposed.error)
      return
    }
    setLinks((current) => [...current, proposed.link])
    setPendingPartnerId(null)
    setMessage(null)
  }

  const detailConcept = detailConceptId ? concepts.find((concept) => concept.id === detailConceptId) ?? null : null

  return (
    <div className="relative min-w-0">
      <div className="relative z-10">
      <section className="rounded-3xl border border-studio-line bg-studio-paper p-4 sm:p-5" aria-labelledby={starField}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-3xl">
            <Eyebrow>North Star</Eyebrow>
            <h3 id={starField} className={star && !editingStar ? 'sr-only' : 'mt-1 font-serif text-2xl leading-tight'}>What are you moving towards?</h3>
            {star && !editingStar ? <p className="mt-1 font-serif text-xl leading-snug">{star}</p> : null}
            {!star && !editingStar ? <p className="mt-1 text-sm leading-relaxed text-studio-body">What are you moving towards?</p> : null}
          </div>
          {!editingStar ? (
            <div className="flex flex-wrap gap-2">
              {confirmingClear ? (
                <>
                  <p className="w-full text-sm text-studio-body">Clear this North Star?</p>
                  <button type="button" className={coralButton} disabled={busy} onClick={clearStar}>Clear</button>
                  <button type="button" className={quietButton} disabled={busy} onClick={() => setConfirmingClear(false)}>Keep</button>
                </>
              ) : (
                <>
                  <IconAction label="Edit North Star" treatment="quiet" tipAlign="end" disabled={busy} onClick={() => { setEditingStar(true); setStarDraft(star ?? ''); setConfirmingClear(false) }}>
                    <Pencil aria-hidden="true" />
                  </IconAction>
                  {star ? (
                    <IconAction label="Clear North Star" treatment="quiet" tipAlign="end" disabled={busy} onClick={() => setConfirmingClear(true)}>
                      <Eraser aria-hidden="true" />
                    </IconAction>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
        {message ? <p role="alert" className="mt-4 text-sm">{message}</p> : null}
        {editingStar ? (
          <form className="mt-5 max-w-xl" onSubmit={(event) => { event.preventDefault(); saveStar() }}>
            <label htmlFor={`${starField}-draft`} className="sr-only">North Star</label>
            <textarea id={`${starField}-draft`} value={starDraft} maxLength={northStarMaxLength} rows={3} autoComplete="off" onChange={(event) => setStarDraft(event.target.value)} placeholder="A direction you want to move towards" className={`${fieldClass} min-h-28`} />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" className={coralButton} disabled={busy}>Save</button>
              <button type="button" className={quietButton} disabled={busy} onClick={() => { setEditingStar(false); setStarDraft(star ?? '') }}>Cancel</button>
            </div>
          </form>
        ) : null}
        {proposals.some((proposal) => proposal.kind === 'north-star') ? (
          <div className="mt-4 grid gap-3">
            {proposals.filter((proposal) => proposal.kind === 'north-star').map((proposal) => (
              <SuggestionCard key={proposal.id} proposal={proposal} busy={busy} actions={actionsRef.current} />
            ))}
          </div>
        ) : null}
      </section>
      <section aria-label="Add a Circle note" className="mt-6 rounded-3xl border border-studio-line bg-[#f6efe6] p-4 sm:p-5">
        <form onSubmit={(event) => { event.preventDefault(); if (!suggestion) addNote() }}>
          <label htmlFor={`${starField}-note`} className="text-sm font-semibold">Add a Circle note</label>
          <input id={`${starField}-note`} value={noteDraft} maxLength={circleItemMaxLength} autoComplete="off" disabled={busy || suggestion !== null} placeholder="e.g., Evening rest, Studio light" onChange={(event) => setNoteDraft(event.target.value)} className="mt-3 w-full rounded-full border border-studio-line bg-[#fffdf9] px-4 py-3 text-base outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-studio-coral disabled:opacity-60" />
          <p id={`${starField}-classification`} className="mt-4 text-sm font-semibold">Classification</p>
          <div role="radiogroup" aria-labelledby={`${starField}-classification`} className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-[#efe4d6] p-1">
            {composerOrder.map((circle) => {
              const selected = noteCircle === circle
              return (
                <button key={circle} type="button" role="radio" aria-checked={selected} disabled={busy || suggestion !== null} onClick={() => setNoteCircle(circle)} className={`min-h-11 rounded-full px-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral disabled:opacity-60 ${selected ? 'bg-studio-ink text-studio-ivory' : 'text-studio-ink'}`}>
                  {circleById(circle).label}
                </button>
              )
            })}
          </div>
          {suggestion ? (
            <div className="mt-4 rounded-2xl border border-[#8e4e00] bg-[#fffdf9] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-studio-eyebrow">Suggestion for {circleById(suggestion.circle).label}</p>
              {editingSuggestion ? (
                <textarea value={suggestionDraft} maxLength={circleItemMaxLength} rows={3} autoComplete="off" disabled={busy} onChange={(event) => setSuggestionDraft(event.target.value)} className={`${fieldClass} mt-3 min-h-24`} />
              ) : (
                <p className="mt-2 font-serif text-xl leading-snug">{suggestion.body}</p>
              )}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <button type="button" className={composerInk} disabled={busy} onClick={acceptSuggestion}>Accept</button>
                <button type="button" className={composerQuiet} disabled={busy} onClick={() => { if (!editingSuggestion) setSuggestionDraft(suggestion.body); setEditingSuggestion(true) }}>Edit</button>
                <button type="button" className={composerQuiet} disabled={busy} onClick={discardSuggestion}>Discard</button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button type="submit" className={composerQuiet} disabled={busy}>Add note</button>
              <button type="button" className={composerInk} disabled={busy} onClick={generateNote}><Sparkles className="size-4" aria-hidden="true" />Generate with AI</button>
            </div>
          )}
        </form>
      </section>
      <section aria-label="Control, Influence, and Concern" className="mt-6">
        <div className="relative">
          <div className="experience-circles relative z-10">
          {circles.map((circle) => (
            <div key={circle.id} data-circle={circle.id} className="relative rounded-3xl border border-studio-line bg-studio-paper p-4 sm:p-5">
              <div className={`min-w-0 ${grouped[circle.id].length > 1 ? 'pe-28' : ''}`}>
                <h3 id={`${starField}-${circle.id}`} className="font-serif text-2xl leading-tight">{circle.label}</h3>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-studio-body">{circleCopy[circle.id]}</p>
              </div>
              <div className="min-w-0">
              {grouped[circle.id].length === 0 && !proposals.some((proposal) => proposal.kind === 'phrase' && proposal.circle === circle.id) ? <p className="mt-4 text-sm text-studio-muted">Nothing here yet.</p> : null}
              {grouped[circle.id].length > 0 ? (
                <TopicCarousel
                  className="mt-1"
                  label={circle.label}
                  cardWidth="note"
                  navPlacement="corner"
                  items={grouped[circle.id]}
                  index={topicIndex(grouped[circle.id], focus[circle.id])}
                  onIndex={(next) => {
                    const item = grouped[circle.id][next]
                    if (!item) return
                    setFocus((current) => ({ ...current, [circle.id]: item.id }))
                  }}
                  renderItem={(item, interactive) => (
                    <TopicFace item={item} concept={displayedConceptForItem(concepts, experienceId, item.id)} interactive={interactive} open={selectedId === item.id} fill={grouped[circle.id].length > 1} onSelect={() => inspect(item)} />
                  )}
                />
              ) : null}
              {selected && selected.circle === circle.id ? (
                <div data-topic-detail="" className="z-20 mt-3 w-full max-w-2xl rounded-2xl border border-studio-line bg-[#fffdf9] p-4">
                  {editingItemId === selected.id ? (
                    <form onSubmit={(event) => { event.preventDefault(); saveNote(selected.id) }}>
                      <label htmlFor={`${starField}-${selected.id}`} className="sr-only">Edit {selected.body}</label>
                      <input id={`${starField}-${selected.id}`} value={itemDraft} maxLength={circleItemMaxLength} autoComplete="off" onChange={(event) => setItemDraft(event.target.value)} className={fieldClass} />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="submit" className={coralButton} disabled={busy}>Save</button>
                        <button type="button" className={quietButton} disabled={busy} onClick={() => setEditingItemId(null)}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-studio-eyebrow">Circle note</p>
                      <p className="mt-2 font-serif text-xl leading-snug">{selected.body}</p>
                      <p className="mt-3 text-sm leading-relaxed text-studio-body"><span className="mr-2 inline-block rounded-full bg-[#f6e4da] px-2.5 py-0.5 text-studio-coral-text">{circle.label}</span>for now. {circle.hint}</p>
                      {(() => {
                        const pictured = displayedConceptForItem(concepts, experienceId, selected.id)
                        const related = conceptsForCircleItem(concepts, experienceId, selected.id).filter((concept) => concept.id !== pictured?.id)
                        return (
                          <>
                            {pictured ? <PicturedConcept concept={pictured} onOpen={() => setDetailConceptId(pictured.id)} /> : null}
                            {related.length > 0 ? (
                              <div className="mt-3 grid gap-2">
                                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-studio-eyebrow">Other saved visualisations</p>
                                {related.map((concept) => (
                                  <button key={concept.id} type="button" className={detailAction} onClick={() => setDetailConceptId(concept.id)}>{concept.title.trim() || 'Saved visualisation'}</button>
                                ))}
                              </div>
                            ) : null}
                          </>
                        )
                      })()}
                      {removingId === selected.id ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <p className="w-full text-sm">Remove this?</p>
                          <button type="button" className={coralButton} disabled={busy} onClick={() => removeNote(selected.id)}>Remove</button>
                          <button type="button" className={quietButton} disabled={busy} onClick={() => setRemovingId(null)}>Keep</button>
                        </div>
                      ) : pendingMove ? (
                        <div className="mt-4 grid gap-2">
                          <p className="text-sm">Move to {circleById(pendingMove).label}?</p>
                          <p className="text-sm text-studio-body">{circleById(pendingMove).hint}</p>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className={coralButton} disabled={busy} onClick={() => confirmMove(selected)}>Move</button>
                            <button type="button" className={quietButton} disabled={busy} onClick={() => setPendingMove(null)}>Cancel</button>
                          </div>
                        </div>
                      ) : choosingMove ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {circles.filter((choice) => choice.id !== selected.circle).map((choice) => (
                            <button key={choice.id} type="button" className={quietButton} disabled={busy} onClick={() => { setPendingMove(choice.id); setChoosingMove(false) }}>{choice.label}</button>
                          ))}
                          <button type="button" className={quietButton} disabled={busy} onClick={() => setChoosingMove(false)}>Cancel</button>
                        </div>
                      ) : pendingPartnerId && pendingPartnerId !== 'choose' ? (
                        <div className="mt-4">
                          <PartnerSentence item={selected} partner={notes.find((note) => note.id === pendingPartnerId) ?? null} links={links} busy={busy} onKeep={keepLink} onLeave={() => setPendingPartnerId(null)} />
                        </div>
                      ) : pendingPartnerId === 'choose' ? (
                        <div className="mt-4">
                          <PartnerChoices item={selected} notes={notes} links={links} onChoose={setPendingPartnerId} onCancel={() => setPendingPartnerId(null)} />
                        </div>
                      ) : (
                        <div className="mt-4 grid gap-2">
                          <button type="button" className={detailAction} disabled={busy} onClick={() => { setEditingItemId(selected.id); setItemDraft(selected.body) }}><Pencil className="size-4" aria-hidden="true" />Edit</button>
                          <button type="button" className={detailAction} disabled={busy} onClick={() => { setChoosingMove(true); setPendingPartnerId(null); setRemovingId(null) }}><ArrowLeftRight className="size-4" aria-hidden="true" />Move</button>
                          <button type="button" className={detailAction} disabled={busy} onClick={() => setRemovingId(selected.id)}><Trash2 className="size-4" aria-hidden="true" />Remove</button>
                          <button type="button" className={detailAction} disabled={busy} onClick={() => { setPendingPartnerId('choose'); setChoosingMove(false) }}><Link2 className="size-4" aria-hidden="true" />Link</button>
                          <button type="button" className={detailAction} disabled={busy} onClick={() => { setImagineNoteId(null); setVisualisingId(selected.id) }}><ImagePlus className="size-4" aria-hidden="true" />Visualise</button>
                          <button type="button" className={textAction} onClick={() => setSelectedId(null)}>Close</button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : null}
              {proposals.some((proposal) => (proposal.kind === 'phrase' && proposal.circle === circle.id) || ((proposal.kind === 'shift' || proposal.kind === 'revision') && grouped[circle.id].some((item) => item.id === proposal.itemId))) ? (
                <div className="mt-3 grid max-w-xl gap-3">
                  {grouped[circle.id].flatMap((item) => proposals.filter((proposal) => (proposal.kind === 'shift' || proposal.kind === 'revision') && proposal.itemId === item.id).map((proposal) => (
                    <SuggestionCard key={proposal.id} proposal={proposal} busy={busy} actions={actionsRef.current} />
                  )))}
                  {proposals.filter((proposal) => proposal.kind === 'phrase' && proposal.circle === circle.id).map((proposal) => (
                    <SuggestionCard key={proposal.id} proposal={proposal} busy={busy} actions={actionsRef.current} />
                  ))}
                </div>
              ) : null}
              </div>
            </div>
          ))}
          </div>
          <div className="px-1 pb-2 pt-4">
            <p className="text-sm text-studio-body">{relationshipVisitNote}</p>
            {heldSentences.length > 0 ? (
              <ul className="mt-3 grid gap-2">
                {heldSentences.map((sentence) => (
                  <li key={sentence} className="flex gap-3 text-sm leading-relaxed text-studio-body">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-studio-coral" />
                    <span>{sentence}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </section>
      {heldExperiments.length > 0 || proposals.some((proposal) => proposal.kind === 'experiment') ? (
        <section aria-label="Possibilities to explore" className="px-4 pb-10 pt-2 sm:px-10 lg:px-12">
          <Eyebrow>Possibilities to explore</Eyebrow>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-studio-body">{experimentVisitNote}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {heldExperiments.map((experiment) => (
              <HeldInvitation key={experiment.id} experiment={experiment} />
            ))}
            {proposals.filter((proposal) => proposal.kind === 'experiment').map((proposal) => (
              <SuggestionCard key={proposal.id} proposal={proposal} busy={busy} actions={actionsRef.current} />
            ))}
          </div>
        </section>
      ) : null}
      </div>
      {visualising && experienceId ? (
        <ExperienceVisualise
          key={visualising.id}
          imagine={imagineNoteId === visualising.id}
          topic={{
            curiosityId,
            experienceId,
            itemId: visualising.id,
            circle: visualising.circle,
            originalText: visualising.body,
          }}
          onClose={() => { setVisualisingId(null); setImagineNoteId(null) }}
          onSaved={onRecordConcept}
        />
      ) : null}
      {detailConcept ? (
        <div className="fixed inset-0 z-30 overflow-y-auto bg-studio-cream px-4 py-6 sm:px-8 sm:py-10">
          <div className="mx-auto max-w-5xl">
            <ConceptEditor
              concept={detailConcept}
              workspace={workspace}
              onChange={onChange}
              onClose={() => setDetailConceptId(null)}
              saving={saving}
              savedConceptId={savedConceptId}
              closeLabel="Back to this experience"
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

const cardWell = 'relative aspect-[3/4] w-full shrink-0 overflow-hidden'
const cardCaption = 'flex min-h-[5.5rem] flex-col gap-1 px-3 py-2.5'

function PicturedConcept({ concept, onOpen }: { concept: ConceptRecord; onOpen: () => void }) {
  const image = concept.imageSrc.trim()
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = failedSrc !== null && failedSrc === image
  return (
    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="relative aspect-[3/4] w-full max-w-48 overflow-hidden rounded-2xl border border-studio-line bg-[#f4ece4]">
        {image && !failed ? (
          <img src={image} alt="" onError={() => setFailedSrc(image)} className="h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center px-3 text-center text-sm text-studio-muted">This image could not be opened.</span>
        )}
      </div>
      <div className="min-w-0">
        <p className="font-serif text-xl leading-tight">{concept.title}</p>
        <button type="button" className={`${detailAction} mt-2`} onClick={onOpen}>Open this concept</button>
      </div>
    </div>
  )
}

function TopicFace({
  item,
  concept,
  interactive,
  open,
  fill,
  onSelect,
}: {
  item: CircleItem
  concept: ConceptRecord | null
  interactive: boolean
  open: boolean
  fill: boolean
  onSelect: () => void
}) {
  const image = concept?.imageSrc.trim() ?? ''
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = failedSrc !== null && failedSrc === image
  const className = `${open ? topicFaceOpen : topicFaceRest} ${fill ? 'max-w-none' : 'max-w-none'}`
  const label = circleById(item.circle).label
  const face = (
    <>
      {concept ? (
        <span className={`${cardWell} bg-[#f4ece4]`}>
          {image && !failed ? (
            <img src={image} alt="" onError={() => setFailedSrc(image)} className="h-full w-full object-cover" />
          ) : (
            <span className="absolute inset-0 grid place-items-center px-3 text-center text-sm text-studio-muted">This image could not be opened.</span>
          )}
        </span>
      ) : (
        <span className={`${cardWell} flex items-end bg-[#f4ece4] p-3`}>
          <span className="line-clamp-6 font-serif text-xl leading-snug">{item.body}</span>
        </span>
      )}
      <span className={cardCaption}>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-studio-eyebrow">{label}</span>
        {concept ? <span className="truncate font-serif text-lg leading-tight">{concept.title}</span> : null}
        <span className="line-clamp-2 text-sm leading-snug">{item.body}</span>
      </span>
    </>
  )
  if (!interactive) return <div className={className}>{face}</div>
  return (
    <button type="button" data-phrase-id={item.id} aria-pressed={open} className={className} onClick={onSelect}>
      {face}
    </button>
  )
}

function PartnerChoices({
  item,
  notes,
  links,
  onChoose,
  onCancel,
}: {
  item: CircleItem
  notes: CircleItem[]
  links: PhraseRelationship[]
  onChoose: (id: string) => void
  onCancel: () => void
}) {
  if (links.length >= 3) {
    return (
      <div className="grid gap-2">
        <p className="text-sm text-studio-body">{relationshipCapMessage}</p>
        <button type="button" className={quietButton} onClick={onCancel}>Close</button>
      </div>
    )
  }
  const partners = eligibleLinkPartners(item, notes, links)
  return (
    <div className="grid gap-2">
      {partners.length === 0 ? <p className="text-sm text-studio-body">A concern connects through an influence.</p> : (
        <div className="flex flex-wrap gap-2">
          {partners.map((partner) => (
            <button key={partner.id} type="button" className={quietButton} onClick={() => onChoose(partner.id)}>{partner.body}</button>
          ))}
        </div>
      )}
      <button type="button" className={quietButton} onClick={onCancel}>Cancel</button>
    </div>
  )
}

function PartnerSentence({
  item,
  partner,
  links,
  busy,
  onKeep,
  onLeave,
}: {
  item: CircleItem
  partner: CircleItem | null
  links: PhraseRelationship[]
  busy: boolean
  onKeep: (item: CircleItem, partner: CircleItem) => void
  onLeave: () => void
}) {
  if (!partner) return null
  const proposed = proposeRelationship(item, partner, links)
  const sentence = 'error' in proposed ? proposed.error : relationshipSentence(proposed.link, [item, partner])
  return (
    <div className="grid gap-2">
      <p className="text-sm leading-relaxed">{sentence}</p>
      {'error' in proposed ? null : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={coralButton} disabled={busy} onClick={() => onKeep(item, partner)}>Keep</button>
          <button type="button" className={quietButton} disabled={busy} onClick={onLeave}>Leave</button>
        </div>
      )}
    </div>
  )
}
