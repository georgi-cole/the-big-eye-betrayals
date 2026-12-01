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
import { fireRulesFor } from './fireRules'

export function BetrayalsFinaleSequence({
  run,
  request,
  state,
  playerPortrait,
  canVote,
  onVote,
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
  onBack: () => void
  onReveal: () => void
  onContinue: () => void
  ballot?: ForestBallotControls
}) {
  if (state.kind !== 'ready' && state.kind !== 'broadcast') {
    return (
      <FinaleFilmGate state={state} onBack={request.kind === 'decision' ? onBack : undefined} />
    )
  }
  const images = state.kind === 'ready' ? state.images : undefined
  const guests = request.cast
  const rules = fireRulesFor(run)
  switch (request.kind) {
    case 'decision':
      return images ? (
        <DarkForestCeremony
          guests={guests}
          images={images}
          canVote={canVote}
          rules={rules}
          arriving={!run.lastTable?.blind}
          onVote={onVote}
          onBack={onBack}
        />
      ) : (
        <FinaleBroadcast scene={{ kind: 'decision', canVote, onVote, onBack, rules }} />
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
      return <ForestBallot guests={guests} controls={ballot} />
    case 'exile':
      if (!request.exile) return null
      return images ? (
        <ForestExile guest={request.exile} images={images} onContinue={onContinue} />
      ) : (
        <FinaleBroadcast scene={{ kind: 'exile', guest: request.exile, onContinue }} />
      )
    case 'result': {
      const outcome = forestOutcome(run, guests, playerPortrait)
      return images ? (
        <ForestVictory outcome={outcome} images={images} onReveal={onReveal} onEnd={onContinue} />
      ) : (
        <FinaleBroadcast scene={{ kind: 'result', outcome, onReveal, onContinue }} />
      )
    }
  }
}
