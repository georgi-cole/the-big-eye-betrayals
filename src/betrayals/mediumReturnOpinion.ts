import { createCastleJudgment, type CastleJudgment } from './castleJudgment.ts'
import type { Run } from './run.ts'

export type MediumReturnReason =
  | { kind: 'record'; caseId: string }
  | { kind: 'ally' | 'trust' | 'only' | 'wait' }

export function mediumRevivalTargets(run: Pick<Run, 'seats' | 'day'>) {
  return run.seats
    .filter(
      ({ exit }) =>
        exit &&
        exit.day < run.day &&
        (exit.cause === 'night' ||
          exit.cause === 'plain-sight' ||
          (exit.cause === 'banished' && exit.revealedRole === 'loyal'))
    )
    .map(({ id }) => id)
}

export function mediumReturnOpinion(
  run: Run,
  contactId: string,
  targets: readonly string[] = mediumRevivalTargets(run),
  judgment: CastleJudgment = createCastleJudgment(run, contactId)
): { targetId?: string; reason: MediumReturnReason } {
  const [best, ...others] = judgment.rank('medium', targets)
  if (!best || (others.length && !best.provedCase && !best.close))
    return { reason: { kind: 'wait' } }
  if (best.provedCase)
    return { targetId: best.id, reason: { kind: 'record', caseId: best.provedCase.targetId } }
  if (best.bond === 'ally' || best.bond === 'pact')
    return { targetId: best.id, reason: { kind: 'ally' } }
  return { targetId: best.id, reason: { kind: best.close ? 'trust' : 'only' } }
}

export function mediumReturnOpinionCopy({ kind }: MediumReturnReason) {
  switch (kind) {
    case 'record':
      return "I'd bring back {subject}. They made the case against {target}, and that vote caught a Betrayer."
    case 'ally':
      return "I'd bring back {subject}. We worked well together, and I trust their judgment at the table."
    case 'trust':
      return "I'd pick {subject}. Our conversations made me trust their read on the castle."
    case 'only':
      return "I'd consider {subject}. They're the only one we can bring back right now, and another voice at the table could help."
    case 'wait':
      return "I'd save the revival. I haven't heard a strong case for anyone we could bring back."
  }
}
