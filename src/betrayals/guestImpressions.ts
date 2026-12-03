import { getSocialPersonality } from '../social/socialPersonalityBank.ts'
import { mulberry32 } from '../store/rng.ts'
import { investigationFor, PROFILE_TRAITS } from './investigationRecords.ts'
import type { ProfileTrait, TableImpression } from './investigationRecords.ts'
import { between, getSocialView } from './perception.ts'
import { hashId } from './run.ts'
import type { Run } from './run.ts'

const traitDescriptions = {
  sociability: ['Reserved', 'Outgoing'],
  openness: ['Private', 'Open'],
  influence: ['Low sway', 'Persuasive'],
  impulsiveness: ['Measured', 'Quick to act'],
  strategy: ['Improvises', 'Plans ahead'],
  composure: ['Easily rattled', 'Steady'],
} satisfies Record<ProfileTrait, [string, string]>

const traits = Object.keys(PROFILE_TRAITS) as ProfileTrait[]
const observationWindow = 7

export function guestImpressions(run: Run, guestId: string) {
  const guest = run.seats.find(({ id }) => id === guestId)
  const totals = new Map<ProfileTrait, { signal: number; weight: number }>()
  const latestDay = guest?.exit?.day ?? run.day
  const firstDay = Math.max(1, latestDay - observationWindow + 1)

  function note(trait: ProfileTrait, day: number, signal: number, strength: number) {
    if (day < firstDay || day > latestDay) return
    const weight = strength / (1 + (latestDay - day) * 0.45)
    const total = totals.get(trait) ?? { signal: 0, weight: 0 }
    totals.set(trait, { signal: total.signal + signal * weight, weight: total.weight + weight })
  }

  if (guest && guestId !== run.humanId) {
    // Shared rooms give everyone a little exposure through normal play. Rebuild those
    // passing impressions from completed days, including on saves before this feature.
    // The sample uses cast personality as a bias, with no access to allegiances, hidden
    // conversations, or unrevealed game results. A single day is only a passing read.
    const p = getSocialPersonality(guestId)
    const tendencies = {
      sociability: (p.socialEnergy + p.warmth) / 2,
      openness: (p.warmth + p.gossipPropensity) / 2,
      influence: (p.assertiveness + p.socialEnergy) / 2,
      impulsiveness: (p.emotionalReactivity + p.riskTolerance) / 2,
      strategy: p.strategicCalculation,
      composure: 1 - p.emotionalReactivity,
    }
    for (let day = firstDay; day < run.day && day <= latestDay; day++) {
      if (guest.exit?.cause !== 'banished' && day === guest.exit?.day) break
      const random = mulberry32(run.publicSeed ^ hashId(`${day}:familiarity:${guestId}`))
      for (const trait of traits) {
        const passingRead = tendencies[trait] * 0.6 + random() * 0.4
        note(trait, day, passingRead < 0.43 ? -1 : passingRead > 0.59 ? 1 : 0, 0.65)
      }
    }

    const state = investigationFor(run)
    const seen = new Set<string>()
    for (const { access, claim, incidentId, id, guestId: subject } of state.reports) {
      if (subject !== guestId || access !== 'observed' || !claim || claim.denies) continue
      const day = claim.day
      function observed(trait: ProfileTrait, signal: number) {
        const key = `${incidentId ?? id}:${trait}`
        if (seen.has(key)) return
        seen.add(key)
        note(trait, day, signal, 2)
      }
      if (claim.behavior === 'alone' || claim.behavior === 'avoided') observed('sociability', -1)
      else if (claim.behavior || claim.contactId) observed('sociability', 1)
      if (claim.behavior === 'lobbied' || claim.behavior === 'defended') {
        observed('strategy', 1)
        observed('influence', 0.5)
      } else if (claim.behavior && claim.behavior !== 'alone') observed('strategy', -0.5)
      if (claim.behavior === 'avoided' || claim.mood === 'hurried') observed('impulsiveness', 1)
      else if (claim.mood === 'at ease') observed('impulsiveness', -0.5)
      if (claim.mood) {
        observed(
          'composure',
          claim.mood === 'at ease'
            ? 1
            : claim.mood === 'restless' || claim.mood === 'hurried'
              ? -1
              : 0
        )
      }
    }

    for (const move of getSocialView(run, run.humanId)) {
      if (!between(move, run.humanId, guestId)) continue
      const tookLead = move.actorId === guestId
      switch (move.kind) {
        case 'rapport':
        case 'group-chat':
          note('sociability', move.day, tookLead ? 1 : 0.65, 1.35)
          break
        case 'vote-plan':
        case 'alliance':
          if (tookLead || move.accepted) note('strategy', move.day, 0.85, 1.4)
          if (tookLead) note('influence', move.day, move.accepted ? 1 : -0.5, 1.55)
          break
        case 'debrief':
        case 'question':
        case 'ask-about':
          note('openness', move.day, move.reaction === 'held-back' ? -1 : 0.65, 1.2)
          if (tookLead) note('strategy', move.day, 0.65, 1.25)
          break
        case 'share-suspicion':
        case 'defend-guest':
          if (tookLead) note('strategy', move.day, 0.75, 1.35)
          if (tookLead && move.reaction === 'landed') note('influence', move.day, 0.85, 1.5)
          break
        case 'mend-fences':
          if (move.reaction === 'repaired') {
            note('composure', move.day, 0.85, 1.4)
            note('impulsiveness', move.day, -0.7, 1.4)
          }
          break
      }
    }

    function hearRemark(remark: TableImpression, day: number) {
      if (remark.speakerId !== guestId) return
      note('sociability', day, 0.55, 1.3)
      note('influence', day, remark.stance === 'question' ? 0.35 : 0.8, 1.4)
      note('strategy', day, remark.basis === 'impression' ? -0.5 : 1, 1.75)
      const measured = remark.tone === 'careful'
      note('impulsiveness', day, measured ? -0.6 : 0.85, 1.5)
      note('composure', day, measured ? 0.8 : -0.45, 1.5)
    }
    for (const vote of state.votes) {
      for (const remark of vote.remarks ?? []) hearRemark(remark, vote.day)
    }
    // A restore from before remarks were archived still has the last public receipt.
    if (run.lastTable?.blind === false) {
      const day = run.seats.find(({ id }) => id === run.lastTable?.banishedId)?.exit?.day
      if (day && !state.votes.some((vote) => vote.day === day && vote.remarks)) {
        for (const remark of run.lastTable.campaigns ?? []) hearRemark(remark, day)
        for (const remark of run.lastTable.defenses ?? []) {
          hearRemark(
            { speakerId: remark.speakerId, tone: 'careful', basis: 'impression', stance: 'defend' },
            day
          )
        }
      }
    }
    if (run.phase === 'round-table' || run.phase === 'table-reveal') {
      for (const remark of run.tableArguments ?? []) hearRemark(remark, run.day)
    }
  }

  return traits.map((id) => {
    const total = totals.get(id)
    const result = total && total.signal / total.weight
    const band = result === undefined ? undefined : result < -0.28 ? 0 : result > 0.28 ? 2 : 1
    return {
      id,
      label: PROFILE_TRAITS[id],
      // A three-band display speaks to an impression, rather than a character stat.
      level: band === undefined ? undefined : [22, 50, 78][band],
      value:
        band === undefined ? undefined : band === 1 ? 'Mixed' : traitDescriptions[id][band / 2],
    }
  })
}
