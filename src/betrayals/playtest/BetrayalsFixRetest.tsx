import { useCallback, useEffect, useState, type ReactNode } from 'react'
import ChainOfGreed from '../../components/ChainOfGreed/ChainOfGreed'
import BetrayalsCinematicSkipButton from '../BetrayalsCinematicSkipButton'
import CrystalPathShatteredGame from '../../minigames/crystalPathShattered/CrystalPathShatteredGame'
import RiskWheelAbyss from '../../minigames/socialChallenges/abyss/RiskWheelAbyss'
import QuickTapSeasons from '../../screens/QuickTapSeasons/QuickTapSeasons'
import { flushDurablePersistence, setDurableItem } from '../../store/durablePersistence'
import { cryptoSeed } from '../../features/riskWheel/cryptoSpin'
import { SEASON_INTRO_TOUR } from '../../remotion/betrayalsSeasonIntroTiming'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import BetrayalsChallengeGame from '../BetrayalsChallengeGame'
import { BetrayalsChallengeStage } from '../BetrayalsChallengeStage'
import BetrayalsScreen from '../BetrayalsScreen'
import BetrayalsSeasonOpeningFilm from '../BetrayalsSeasonOpeningFilm'
import { BetrayalsSeasonOutro } from '../BetrayalsSeasonOutro'
import { FinaleFilmGate, ForestExile } from '../FinaleFilmOverlays'
import { challengePlayers } from '../challengeRotation'
import { challengeRewindKey, readChallengeRewind, type ChallengeRewind } from '../challengeRewind'
import { useFinaleFilm, type ForestMember } from '../finaleFilmMedia'
import type { Run } from '../run'
import { CapitalizationAiRetest } from './CapitalizationAiRetest'
import {
  abyssPlaytestSeed,
  fixChallenge,
  infinityShieldPlaytest,
  isSeasonFix,
  prepareSeasonFix,
  seasonFixes,
  type FixRetestId,
} from './fixRetestScenarios'
import { retestRun } from './retestScenarios'
import '../betrayals-season-opening.css'

function ForestCase({ run, onFinish }: { run: Run; onFinish: () => void }) {
  const exile = run.seats.find(({ id }) => id === 'dex') as ForestMember
  const film = useFinaleFilm({ id: run.id, kind: 'exile', cast: [], exile }, false)
  if (film?.kind === 'ready') {
    return <ForestExile guest={exile} images={film.images} onContinue={onFinish} />
  }
  return film && film.kind !== 'broadcast' ? (
    <FinaleFilmGate state={film} onBack={onFinish} />
  ) : null
}

function Finished({ onReplay }: { onReplay(): void }) {
  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body followup-playtest__intro">
        <h1>Preview complete</h1>
        <div className="followup-playtest__launches">
          <button type="button" onClick={onReplay}>
            Play again
          </button>
        </div>
      </div>
    </main>
  )
}

const challengeCases: Partial<Record<FixRetestId, readonly [key: string, field: number]>> = {
  'crystal-standard': ['glass_bridge_brutal', 6],
  'vault-opening': ['logicLocks', 8],
  'challenge-rewind': ['quickTap', 8],
  'darkness-endless': ['houseOfDarkness', 12],
  'abyss-playoff': ['riskWheelAbyss', 16],
  'chain-solo': ['chainOfGreed', 7],
  'quicktap-stable': ['quickTapSeasons', 8],
  'capitalization-live': ['capitalization', 12],
  'infinity-shield': ['crystal_path_shattered', 1],
}

function ChallengeCase({
  run,
  scenario,
  onFinish,
}: {
  run: Run
  scenario: FixRetestId
  onFinish: () => void
}) {
  const [key, count] = challengeCases[scenario]!
  const { match, game } = fixChallenge(run, key, scenario === 'infinity-shield' ? 8 : count)
  const participants = challengePlayers(match, game)
  const participantIds = participants.map(({ id }) => id)
  const rewindKey = challengeRewindKey(match, game)
  const [ready, setReady] = useState(scenario !== 'challenge-rewind')

  useEffect(() => {
    if (scenario !== 'challenge-rewind') return
    const receipt: ChallengeRewind = {
      status: 'offered',
      result: { score: 0 },
    }
    if (!readChallengeRewind(rewindKey)) setDurableItem(rewindKey, JSON.stringify(receipt))
    let mounted = true
    void flushDurablePersistence().then(() => {
      if (mounted) setReady(true)
    })
    return () => {
      mounted = false
    }
  }, [rewindKey, scenario])

  if (!ready) return null
  let challenge: ReactNode
  switch (scenario) {
    case 'abyss-playoff':
      challenge = (
        <RiskWheelAbyss
          participants={participants}
          challengeArtwork="betrayals"
          seed={abyssPlaytestSeed(participantIds)}
          onFinish={onFinish}
        />
      )
      break
    case 'chain-solo':
      challenge = (
        <ChainOfGreed
          participants={participants}
          seed={28}
          soloRushOnly
          playtestRoundMs={12_000}
          onFinish={onFinish}
        />
      )
      break
    case 'quicktap-stable':
      challenge = <QuickTapSeasons participants={participants} seed={28} onFinish={onFinish} />
      break
    case 'infinity-shield':
      challenge = (
        <CrystalPathShatteredGame
          participantIds={[match.humanId]}
          participants={participants.filter(({ isHuman }) => isHuman)}
          seed={infinityShieldPlaytest().seed}
          onComplete={onFinish}
        />
      )
      break
    default:
      challenge = (
        <BetrayalsChallengeGame
          run={match}
          game={game}
          previewRewardedAd={scenario === 'challenge-rewind'}
          onFinish={async () => {
            onFinish()
            return true
          }}
        />
      )
  }

  return (
    <BetrayalsChallengeStage
      title="Immunity Challenge"
      game={game}
      recoveringResult
      onForfeit={onFinish}
    >
      {challenge}
    </BetrayalsChallengeStage>
  )
}

function FixCase({ scenario, take }: { scenario: FixRetestId; take: string }) {
  const { t } = useBetrayalsLanguage()
  const [finished, setFinished] = useState(false)
  const finish = useCallback(() => setFinished(true), [])
  const [run, setRun] = useState(() => {
    const source =
      scenario === 'roster-hold'
        ? 'round-table'
        : scenario === 'finale-roster'
          ? 'finale'
          : 'darkness'
    const base = retestRun(source, take)
    if (isSeasonFix(scenario)) return prepareSeasonFix(base, scenario)
    return scenario === 'capitalization-live' ? { ...base, publicSeed: cryptoSeed() } : base
  })

  if (finished)
    return (
      <Finished
        onReplay={() => {
          if (scenario === 'capitalization-live')
            setRun((current) => ({ ...current, publicSeed: cryptoSeed() }))
          setFinished(false)
        }}
      />
    )
  if (scenario === 'capitalization-ai') return <CapitalizationAiRetest />
  if (isSeasonFix(scenario))
    return <BetrayalsScreen playtestRun={run} playtestSetup={seasonFixes[scenario]} />
  if (scenario === 'intro-portraits') {
    return (
      <main className="betrayals-season-opening" aria-label="Haunting intro portrait reveal">
        <BetrayalsSeasonOpeningFilm
          cast={run.seats}
          seasonNumber={2}
          cut="haunting"
          initialFrame={SEASON_INTRO_TOUR.find(({ room }) => room === 0)?.start}
          onComplete={finish}
          onFailure={finish}
        />
        <BetrayalsCinematicSkipButton ariaLabel={t('Skip')} label={t('Skip')} onClick={finish} />
      </main>
    )
  }
  if (scenario === 'credits-skip')
    return <BetrayalsSeasonOutro clip="credits" volume={0} onComplete={finish} />
  if (scenario === 'forest-exile') return <ForestCase run={run} onFinish={finish} />
  return <ChallengeCase run={run} scenario={scenario} onFinish={finish} />
}

export default FixCase
