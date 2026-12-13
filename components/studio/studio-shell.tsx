'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Home, Orbit, Sprout } from 'lucide-react'
import { BrandBanner } from '@/components/site-banner'
import { CuriositySwitcher } from '@/components/studio/curiosity-switcher'
import { curiosityOpenPath, experiencePath } from '@/lib/questions/curiosity-switch'
import { studioPath } from '@/lib/paths'
import type { StageId } from '@/lib/questions/types'
import type { workspaceCounts } from '@/lib/questions/workspace'

type Counts = ReturnType<typeof workspaceCounts>

function destinationClass(current: boolean, layout: 'bar' | 'stack') {
  const shape = layout === 'bar'
    ? 'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold'
    : 'flex min-w-0 items-center gap-3 rounded-2xl p-3 text-left text-sm font-semibold'
  const tone = current ? 'bg-studio-ink text-studio-ivory' : 'text-studio-ink hover:bg-studio-sidebar-hover'
  return `${shape} ${tone} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-coral`
}

function PrimaryDestinations({
  curiosityId,
  curiosityName,
  experienceActive,
  layout,
}: {
  curiosityId: string
  curiosityName: string | null
  experienceActive: boolean
  layout: 'bar' | 'stack'
}) {
  const name = curiosityName ?? 'this curiosity'
  return (
    <nav aria-label="Primary" className={layout === 'bar' ? 'flex w-full items-center gap-1.5' : 'flex w-full min-w-0 flex-col gap-1'}>
      <Link href={studioPath('/')} className={destinationClass(false, layout)}>
        <Home size={16} aria-hidden="true" />
        Home
      </Link>
      <Link href={studioPath(curiosityOpenPath(curiosityId))} aria-current={experienceActive ? undefined : 'page'} aria-label={`Curiosity for ${name}`} className={destinationClass(!experienceActive, layout)}>
        <Sprout size={16} aria-hidden="true" />
        Curiosity
      </Link>
      <Link href={studioPath(experiencePath(curiosityId))} aria-current={experienceActive ? 'page' : undefined} aria-label={`Experience for ${name}`} className={destinationClass(experienceActive, layout)}>
        <Orbit size={16} aria-hidden="true" />
        Experience
      </Link>
    </nav>
  )
}

export function StudioShell({
  email,
  curiosityId,
  curiosityName,
  onBeforeLeave,
  onSignOut,
  experienceActive = false,
  continuous = false,
  className = '',
  children,
}: {
  stage: StageId
  counts: Counts
  onStage: (stage: StageId) => void
  email: string | null
  curiosityId: string
  curiosityName: string | null
  onBeforeLeave: () => void
  onSignOut: () => void
  experienceActive?: boolean
  continuous?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <main className={`min-h-screen bg-studio-cream text-studio-ink ${className}`}>
      <BrandBanner email={email} onSignOut={onSignOut} />
      <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col lg:flex-row">
        <div className="border-b border-studio-line bg-studio-sidebar px-3 py-3 lg:hidden">
          <PrimaryDestinations curiosityId={curiosityId} curiosityName={curiosityName} experienceActive={experienceActive} layout="bar" />
          <div className="mt-2">
            <CuriositySwitcher compact curiosityId={curiosityId} curiosityName={curiosityName} onBeforeLeave={onBeforeLeave} />
          </div>
        </div>
        <aside className="hidden w-full min-w-0 flex-col overflow-x-hidden border-b border-studio-line bg-studio-sidebar px-5 py-5 lg:flex lg:w-[250px] lg:border-b-0 lg:border-r lg:px-6 lg:py-8">
          <PrimaryDestinations curiosityId={curiosityId} curiosityName={curiosityName} experienceActive={experienceActive} layout="stack" />
          <div className="mt-4">
            <CuriositySwitcher curiosityId={curiosityId} curiosityName={curiosityName} onBeforeLeave={onBeforeLeave} />
          </div>
        </aside>
        <section className="relative min-w-0 flex-1 overflow-x-clip px-3 py-4 sm:px-8 sm:py-7 lg:px-12 lg:py-10">
          {continuous ? null : <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-studio-mint-wash opacity-70 blur-3xl" />}
          <div className="relative z-10 min-w-0">
            {children}
          </div>
        </section>
      </div>
    </main>
  )
}
