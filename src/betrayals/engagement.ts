import { mulberry32 } from '../store/rng.ts'
import { getCastlePersonality } from './characterPersonality.ts'
import { getSocialView, relationship } from './perception.ts'
import { hashId, type Run } from './run.ts'

export const ENGAGEMENT_KINDS = ['passed', 'talked', 'forfeited'] as const
export type EngagementNote = {
  source: string
  day: number
  guestId?: string
  kind: (typeof ENGAGEMENT_KINDS)[number]
}

export function recordEngagement(run: Run, notes: readonly EngagementNote[]): Run {
  if (!notes.length) return run
  const recent = (run.engagement ?? []).filter(({ day }) => day >= run.day - 3)
  for (const note of notes) {
    if (!recent.some(({ source }) => source === note.source)) recent.push(note)
  }
  return { ...run, engagement: recent.slice(-24) }
}

export function engagementRead(run: Run, observerId: string) {
  if (observerId === run.humanId || !run.engagement?.length) return
  const noticed = run.engagement.filter(
    ({ day, guestId }) => day >= run.day - 3 && (guestId === undefined || guestId === observerId)
  )
  const recent = noticed.filter(({ day, kind }) => day >= run.day - 1 && kind !== 'talked')
  const history = noticed.filter(({ kind }) => kind !== 'talked')
  if (!recent.length || new Set(history.map(({ day }) => day)).size < 2) return
  const latest = history.at(-1)
  if (!latest) return
  const personality = getCastlePersonality(observerId)
  const { bond } = relationship(run.social, observerId, run.humanId)
  const talked =
    noticed.some(({ day, kind }) => day >= latest.day && kind === 'talked') ||
    getSocialView(run, observerId).some(
      ({ day, actorId, recipientId, kind }) =>
        day >= latest.day &&
        actorId === run.humanId &&
        recipientId === observerId &&
        ['rapport', 'mend-fences', 'question', 'vote-plan', 'alliance', 'defend-guest'].includes(
          kind
        )
    )
  const roll = mulberry32(run.publicSeed ^ hashId(`engagement:${run.day}:${observerId}`))()
  const chance = 0.3 + personality.strategicCalculation * 0.3 - Math.max(0, bond) * 0.35
  if (talked || roll > chance) return
  return {
    observation: latest.kind === 'forfeited' ? 'forfeited' : 'passed',
    pressure: Math.min(0.13, 0.035 * history.length) * (1 - Math.max(0, bond) * 0.5),
  } as const
}
