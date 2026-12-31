import { DarkForestCeremony } from './DarkForestCeremony'
import {
  FinaleBroadcast,
  FinaleFilmGate,
  ForestBallot,
  ForestExile,
  ForestVictory,
  type ForestBallotControls,
} from './FinaleFilmOverlays'
import { forestOutcome, type FilmState, type FinaleFilmRequest } from './finaleFilmMedia'
import type { EndVote, Run } from './run'
import { fireRulesFor, requiresOpeningBlindBallot } from './fireRules'
import { FinaleStatement } from './FinaleStatement'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

export function BetrayalsFinaleSequence({
  run,
  request,
  state,
  playerPortrait,
  canVote,
  onVote,
  onPosition,
  onBack,
  onReveal,
  onContinue,
  ballot,
}: {
  run: Run
  request: FinaleFilmRequest
  state: FilmState
  playerPortrait?: string
  canVote: boolean
  onVote: (vote: EndVote['choice']) => void
  onPosition?: (guestId: string, stance: 'trust' | 'doubt') => void
  onBack: () => void
  onReveal: () => void
  onContinue: () => void
  ballot?: ForestBallotControls
}) {
  const { castName } = useBetrayalsLanguage()
  if (state.kind !== 'ready' && state.kind !== 'broadcast') {
    return (
      <FinaleFilmGate state={state} onBack={request.kind === 'decision' ? onBack : undefined} />
    )
  }
  const images = state.kind === 'ready' ? state.images : undefined
  const guests = request.cast.map((guest) => ({ ...guest, name: castName(guest.id, guest.name) }))
  const rules = fireRulesFor(run)
  const balanced = run.ruleset === 'balanced-v2'
  const statement = balanced && onPosition && rules === 'standard' && (
    <FinaleStatement run={run} onPosition={onPosition} />
  )
  switch (request.kind) {
    case 'decision':
      return images ? (
        <DarkForestCeremony
          guests={guests}
          images={images}
          canVote={canVote}
          rules={rules}
          balanced={balanced}
          statement={statement}
          arriving={!run.lastTable?.blind}
          onVote={onVote}
          onBack={onBack}
        />
      ) : (
        <FinaleBroadcast
          scene={{ kind: 'decision', canVote, onVote, onBack, rules, balanced, statement }}
        />
      )
    case 'votes': {
      const votes = run.fireVotes ?? []
      return images ? (
        <DarkForestCeremony
          guests={guests}
          images={images}
          votes={votes}
          rules={rules}
          onContinue={onContinue}
        />
      ) : (
        <FinaleBroadcast scene={{ kind: 'votes', guests, votes, onContinue, rules }} />
      )
    }
    case 'table':
      return images ? (
        <ForestBallot guests={guests} onContinue={onContinue} />
      ) : (
        <FinaleBroadcast scene={{ kind: 'table', onContinue }} />
      )
    case 'ballot':
      return (
        <ForestBallot
          guests={guests}
          controls={ballot}
          firstBlind={requiresOpeningBlindBallot(run)}
          statement={statement}
        />
      )
    case 'exile': {
      if (!request.exile) return null
      const guest = { ...request.exile, name: castName(request.exile.id, request.exile.name) }
      return images ? (
        <ForestExile guest={guest} images={images} onContinue={onContinue} />
      ) : (
        <FinaleBroadcast scene={{ kind: 'exile', guest, onContinue }} />
      )
    }
    case 'result': {
      const result = forestOutcome(run, guests, playerPortrait)
      const outcome = {
        ...result,
        winners: result.winners.map((guest) => ({
          ...guest,
          name: castName(guest.id, guest.name),
        })),
        traitors: result.traitors.map((guest) => ({
          ...guest,
          name: castName(guest.id, guest.name),
        })),
      }
      return images ? (
        <ForestVictory outcome={outcome} images={images} onReveal={onReveal} onEnd={onContinue} />
      ) : (
        <FinaleBroadcast scene={{ kind: 'result', outcome, onReveal, onContinue }} />
      )
    }
  }
}
