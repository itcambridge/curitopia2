'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { curiosityFontClass } from '@/components/studio/curiosity-fonts'
import { CuriosityWorkspace } from '@/components/studio/curiosity-workspace'
import { LeaveGuard } from '@/components/studio/leave-guard'
import { StudioShell } from '@/components/studio/studio-shell'
import { useAccountWorkspace } from '@/components/studio/use-account-workspace'
import type { StageId } from '@/lib/questions/types'
import { surfaceStage } from '@/lib/questions/curiosity-switch'
import { studioPath } from '@/lib/paths'
import { initialLibraryFocus } from '@/lib/questions/library-focus'
import { branchContextNotice, noticeWithoutBranchContext } from '@/lib/questions/branch-notice'
import { workspaceCounts } from '@/lib/questions/workspace'

export function CuritopiaApp({ curiosityId, reviseConceptId = null, openGarden = false }: { curiosityId: string; reviseConceptId?: string | null; openGarden?: boolean }) {
  const router = useRouter()
  const account = useAccountWorkspace(curiosityId, reviseConceptId, openGarden)
  const [editId, setEditId] = useState<string | null>(reviseConceptId)

  useEffect(() => {
    setEditId(reviseConceptId)
  }, [reviseConceptId])

  useEffect(() => {
    if (!openGarden || reviseConceptId) return
    router.replace(studioPath(`/?curiosity=${encodeURIComponent(curiosityId)}`))
  }, [openGarden, reviseConceptId, curiosityId, router])

  function openStage(stage: StageId) {
    setEditId(null)
    account.write({ ...account.workspace, stage: surfaceStage(stage) })
  }

  const notice = noticeWithoutBranchContext(account.storeError)
  const branchNotice = branchContextNotice(account.storeError)

  return (
    <LeaveGuard>
      <StudioShell continuous className={curiosityFontClass} stage={account.workspace.stage} counts={workspaceCounts(account.workspace)} onStage={openStage} email={account.email} curiosityId={curiosityId} curiosityName={account.curiosityName} onBeforeLeave={account.holdDrafts} onSignOut={() => { void account.signOut() }}>
      {notice && <p role="alert" className="mb-4 text-sm">{notice}</p>}
      {!account.ready ? <p className="text-sm text-studio-muted">Opening the workspace…</p> : account.missingCuriosity ? (
        <p className="text-sm">This curiosity is not in your account. <Link className="font-semibold underline-offset-2 hover:underline" href={studioPath('/')}>Return to your curiosities</Link></p>
      ) : (
        <CuriosityWorkspace
          curiosityId={curiosityId}
          curiosityName={account.curiosityName}
          workspace={account.workspace}
          onChange={account.write}
          branchNotice={branchNotice}
          saving={account.saving}
          savedConceptId={account.savedConceptId}
          initialFocus={initialLibraryFocus('curiosity', curiosityId)}
          requestedEditId={editId}
          onEditClosed={() => setEditId(null)}
        />
      )}
      </StudioShell>
    </LeaveGuard>
  )
}
