import { isCurrentCommand, nightShieldWinners } from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { hasRequiredIncoming, settleOptionalContacts } from './incoming.ts'
import { canAskPlayerForNightShield } from './nightShields.ts'
import { finishShieldConversations, prepareShieldConversations } from './shieldSocial.ts'
import { hasAlliance, rapport } from './perception.ts'
import { resolveSafetyPledge } from './dayFlow.ts'
import { settleDayWitnesses } from './investigation.ts'
import { prepareVotePlans, settleUnansweredVoteOffers } from './votePlans.ts'
import { openAfternoonInvestigation } from './castleIncidents.ts'
import { closeCastleMoment, openCastleMoment } from './castleLife.ts'
import { prepareDayCastleRoles, preparePolitician } from './castleRoleEvents.ts'
import { pendingPaidNightShieldPurchase } from './economy.ts'

export function openShieldDeals(run: Run): Run {
  const next = prepareShieldConversations(run)
  const standings = next.private.safetyStandings
  if (
    !standings ||
    standings.requestId ||
    !nightShieldWinners(next).includes(next.humanId) ||
    !next.private.nightShieldIds.includes(next.humanId)
  )
    return next

  const requestId = next.seats
    .filter(
      ({ id, exit }) =>
        !exit && canAskPlayerForNightShield(next, id) && hasAlliance(next.social, id, next.humanId)
    )
    .sort(
      (first, second) =>
        rapport(next.social, second.id, next.humanId) - rapport(next.social, first.id, next.humanId)
    )[0]?.id

  return requestId
    ? {
        ...next,
        private: {
          ...next.private,
          safetyStandings: {
            ...standings,
            requestId,
            ...(!standings.publicResults && { requestSawAward: true as const }),
          },
        },
      }
    : next
}

export function advanceDayAftermath(run: Run, token: CommandToken): Run {
  if (
    !isCurrentCommand(run, token) ||
    run.pendingChallengePrize ||
    run.presentation?.length ||
    run.private.departurePower ||
    hasRequiredIncoming(run) ||
    pendingPaidNightShieldPurchase(run)
  )
    return run
  if (run.phase === 'cocktail') {
    const next = closeCastleMoment(settleOptionalContacts(run))
    return { ...next, revision: next.revision + 1, phase: 'night' }
  }
  if (run.phase === 'after-immunity') {
    if (run.dayFlow?.castleDay) {
      const previous = prepareVotePlans(closeCastleMoment(settleOptionalContacts(run)))
      const afternoon: Run = { ...previous, revision: previous.revision + 1, phase: 'social' }
      return openCastleMoment(openAfternoonInvestigation(afternoon), 'afternoon')
    }
    const next = settleUnansweredVoteOffers(run)
    return { ...next, revision: run.revision + 1, phase: 'safety' }
  }

  if (run.phase === 'shield-deals') {
    const next = settleDayWitnesses(
      resolveSafetyPledge(finishShieldConversations(closeCastleMoment(settleOptionalContacts(run))))
    )
    const standings = next.private.safetyStandings
    const advised = prepareDayCastleRoles(next)
    return preparePolitician({
      ...advised,
      revision: run.revision + 1,
      phase: 'round-table',
      private: {
        ...advised.private,
        safetyStandings: standings && { ...standings, dealsClosed: true },
      },
    })
  }

  return run
}
