import { firsthandAt, investigationFor } from './investigationRecords.ts'
import type { Run } from './run.ts'

/** A guest can revisit public outcomes and their own witnessed conversations.
 * These are probabilistic clues, never checks of a living guest's allegiance. */
export function publicCaseMemory(run: Run, actorId: string): ReadonlyMap<string, number> {
  const knowledge = new Map(
    run.seats.flatMap(({ id, exit }) =>
      exit?.revealedRole ? [[id, exit.revealedRole] as const] : []
    )
  )
  const memory = new Map<string, number>()
  const add = (id: string, value: number) => {
    if (id !== actorId) memory.set(id, (memory.get(id) ?? 0) + value)
  }
  const history = investigationFor(run).votes
  for (const { day, firstBallots } of history) {
    // Never use a constrained runoff as an independently chosen ballot.
    if (!firstBallots?.length) continue
    const fade = Math.max(0.2, 1 - (run.day - day - 1) * 0.13)
    const tallied = new Map<string, number>()
    for (const { targetId } of firstBallots) tallied.set(targetId, (tallied.get(targetId) ?? 0) + 1)
    for (const { voterId, targetId } of firstBallots) {
      const share = (tallied.get(targetId) ?? 0) / firstBallots.length
      const target = knowledge.get(targetId)
      // Risking a ballot against a revealed Betrayer is stronger than joining
      // an overwhelming majority. A single correct vote never proves loyalty.
      if (target === 'betrayer') add(voterId, -(0.2 - share * 0.1) * fade)
      if (target === 'loyal') add(voterId, 0.038 * fade)
      if (knowledge.get(voterId) === 'betrayer') {
        // Their own public slate is useful retrospective evidence, even though
        // they might have sacrificed a teammate or been recruited later.
        add(targetId, -(0.14 + (1 - share) * 0.06) * fade)
        if (target === 'loyal' && share <= 0.5) {
          for (const ally of firstBallots) {
            if (ally.targetId === targetId && ally.voterId !== voterId)
              add(ally.voterId, 0.055 * (1 - share) * fade)
          }
        }
      }
    }
  }
  for (const review of run.caseReviews ?? []) {
    if (review.day < run.day - 5) continue
    const fade = Math.max(0.2, 1 - (run.day - review.day - 1) * 0.17)
    add(review.speakerId, (review.result === 'caught' ? -0.13 : 0.09) * fade)
  }
  if (run.lastTable?.blind === false) {
    for (const { speakerId, targetId } of run.lastTable.defenses ?? []) {
      if (knowledge.get(targetId) === 'betrayer') add(speakerId, 0.22)
    }
    const first = run.lastTable.firstBallots ?? []
    for (const { speakerId, targetId } of run.lastTable.campaigns ?? []) {
      const ballot = first.find(({ voterId }) => voterId === speakerId)
      if (ballot && ballot.targetId !== targetId) add(speakerId, 0.055)
    }
  }
  // Losing someone overnight shortly after their public vote is a clue, but
  // the elimination could have an unrelated strategic or social motive.
  for (const { id, exit } of run.seats) {
    if (!exit || (exit.cause !== 'night' && exit.cause !== 'ultimatum')) continue
    const last = history.filter(({ day }) => day <= exit.day).at(-1)
    const ballot = last?.firstBallots?.find(({ voterId }) => voterId === id)
    if (ballot) add(ballot.targetId, 0.09 * Math.max(0.15, 1 - (run.day - exit.day) * 0.16))
  }
  // Do not read the player's journal: only the observer's own accessible
  // conversations about subsequently exposed guests support this case.
  for (const incident of investigationFor(run).incidents) {
    const { guestId, fact, relayIds } = incident
    if (!fact.topicId || knowledge.get(fact.topicId) !== 'betrayer' || run.day - fact.day > 5)
      continue
    const direct = firsthandAt(incident, actorId)
    if (!direct && !relayIds.includes(actorId)) continue
    const weight = fact.behavior === 'defended' ? 0.15 : fact.behavior === 'lobbied' ? -0.09 : 0
    add(guestId, weight * (direct ? 1 : 0.42) * Math.max(0.2, 1 - (run.day - fact.day) * 0.14))
  }
  return new Map([...memory].map(([id, value]) => [id, Math.max(-0.5, Math.min(0.42, value))]))
}
