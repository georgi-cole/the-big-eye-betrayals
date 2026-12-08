import { useState } from 'react'
import ChainOfGreed from '../../components/ChainOfGreed/ChainOfGreed'
import type { ReactMinigameCompletion } from '../../minigames/competitionResult'
import BetrayalsChallengeGame from '../BetrayalsChallengeGame'
import { BetrayalsChallengeStage } from '../BetrayalsChallengeStage'
import { BetrayalsHome } from '../BetrayalsHome'
import BetrayalsScreen from '../BetrayalsScreen'
import BetrayalsStore from '../BetrayalsStore'
import { CinematicScene, type CinematicSceneData } from '../CinematicScene'
import { SafetyResults } from '../SafetyResults'
import { useBetrayalsUtilities } from '../betrayalsPreferences'
import { challengeGame, challengePlayers, scoreField } from '../challengeRotation'
import { BETRAYALS_AI_POOL } from '../cast'
import { resolveChallenge, safetyResultsFor } from '../challenges'
import {
  confirmPaidNightShieldPurchase,
  paidNightShieldOffer,
  preparePaidNightShieldPurchase,
} from '../economy'
import { betrayalsCastNames } from '../localization/castNamesBg'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import { commandToken, type Run } from '../run'
import type { Dec9RetestId } from './dec9RetestChecks'
import { dec9ShieldRun, dec9SoloResult, prepareDec9Season } from './dec9RetestScenarios'
import { fixChallenge } from './fixRetestScenarios'
import { retestRun } from './retestScenarios'

const challenges = {
  'dec9-majority': ['majorityRules', 9],
  'dec9-majority-dice': ['majorityRules', 2],
  'dec9-quicktap': ['quickTap', 16],
  'dec9-tap-label': ['quickTapSeasons', 8],
  'dec9-capitalization': ['capitalization', 12],
  'dec9-solo-live': ['chainOfGreed', 7],
  'dec9-gates': ['gatesOfTheEye', 8],
  'dec9-shared-chain': ['chainOfGreed', 5],
} as const

type ChallengeScenario = keyof typeof challenges

function Finished() {
  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body followup-playtest__intro">
        <h1>Preview complete</h1>
        <p>Use Restart case above to play it again.</p>
      </div>
    </main>
  )
}

function HomePreview() {
  const [name, setName] = useState('Georgi')
  const utilities = useBetrayalsUtilities()
  return (
    <BetrayalsHome
      name={name}
      utilities={utilities}
      onNameChange={setName}
      onReplayTutorial={() => {}}
      prepareNewSeason={() => () => {}}
      onReturnToSeason={() => {}}
    />
  )
}

function ShieldPreview({ startingRun }: { startingRun: Run }) {
  const [{ run, balance }, setWallet] = useState({ run: startingRun, balance: 55_350 })
  return (
    <BetrayalsStore
      profileName="Georgi"
      balance={balance}
      shield={paidNightShieldOffer(run, balance)}
      initialSection="items"
      onBuyShield={() =>
        setWallet((wallet) => {
          const offer = paidNightShieldOffer(wallet.run, wallet.balance)
          if (!offer.available) return wallet
          const pending = preparePaidNightShieldPurchase(
            wallet.run,
            commandToken(wallet.run),
            wallet.balance
          )
          const confirmed = confirmPaidNightShieldPurchase(pending, offer.transactionId)
          if (confirmed === pending) return wallet
          return { run: confirmed, balance: wallet.balance - offer.price }
        })
      }
    />
  )
}

function ScenePreview({
  run,
  scenario,
  onComplete,
}: {
  run: Run
  scenario: 'dec9-skip-outline' | 'dec9-departure' | 'dec9-death-letter'
  onComplete: () => void
}) {
  const utilities = useBetrayalsUtilities()
  const subjectId = scenario === 'dec9-departure' ? 'nico' : 'rey'
  const { castName } = useBetrayalsLanguage(betrayalsCastNames(BETRAYALS_AI_POOL, run.humanId))
  const guest = BETRAYALS_AI_POOL.find(({ id }) => id === subjectId)
  const subject = guest && { ...guest, name: castName(guest.id, guest.name) }
  const scene: CinematicSceneData =
    scenario === 'dec9-skip-outline'
      ? { id: run.id, kind: 'nightfall', weather: 'rain', castleNightShot: 'gate' }
      : scenario === 'dec9-departure'
        ? { id: run.id, kind: 'departure', role: 'Betrayer', subject }
        : { id: run.id, kind: 'death-letter', subject }
  return <CinematicScene scene={scene} playEffect={utilities.playEffect} onComplete={onComplete} />
}

function SafetyPreview({ run, onComplete }: { run: Run; onComplete: () => void }) {
  const { castName } = useBetrayalsLanguage()
  return (
    <SafetyResults
      rows={safetyResultsFor(run, run.humanId, castName)}
      gameKey={run.challengeHistory?.at(-1)}
      publicResults={run.private.safetyStandings?.publicResults ?? false}
      onComplete={onComplete}
    />
  )
}

function ChallengePreview({
  base,
  scenario,
  onComplete,
}: {
  base: Run
  scenario: ChallengeScenario
  onComplete: () => void
}) {
  const [key, count] = challenges[scenario]
  const { match } = fixChallenge(base, key, count)
  const safety =
    scenario === 'dec9-quicktap' || scenario === 'dec9-tap-label' || scenario === 'dec9-solo-live'
  const shared = scenario === 'dec9-shared-chain'
  const run: Run = {
    ...match,
    ...(shared
      ? { publicSeed: (268 ^ Math.imul(match.day, 1193) ^ Math.imul(match.revision, 71)) >>> 0 }
      : {}),
    phase: safety ? 'safety' : shared ? 'final-challenge' : 'immunity',
  }
  const game = challengeGame(run, key)
  if (!game) throw new Error('Missing retest challenge: ' + key)
  const [result, setResult] = useState<Run>()

  async function finish(score?: number, tieBreak?: number, completion?: ReactMinigameCompletion) {
    if (safety && score !== undefined) {
      const field = scoreField(run, game!, { score, tieBreak, completion })
      setResult(resolveChallenge(run, commandToken(run), field, key))
    } else {
      onComplete()
    }
    return true
  }

  if (result) return <SafetyPreview run={result} onComplete={onComplete} />
  const solo = scenario === 'dec9-solo-live'
  return (
    <BetrayalsChallengeStage
      title={safety ? 'Safety Challenge' : shared ? 'Final Challenge' : 'Immunity Challenge'}
      game={game}
      premiumGames={false}
      onForfeit={onComplete}
    >
      {solo ? (
        <ChainOfGreed
          participants={challengePlayers(run, game)}
          seed={28}
          soloRushOnly
          playtestRoundMs={12_000}
          onFinish={finish}
        />
      ) : (
        <BetrayalsChallengeGame
          run={run}
          game={game}
          premiumGames={false}
          previewRewardedAd
          onFinish={finish}
        />
      )}
    </BetrayalsChallengeStage>
  )
}

function isChallengeScenario(scenario: Dec9RetestId): scenario is ChallengeScenario {
  return Object.hasOwn(challenges, scenario)
}

export default function Dec9RetestCase({
  scenario,
  take,
}: {
  scenario: Dec9RetestId
  take: string
}) {
  const [base] = useState(() => retestRun('darkness', 'dec9-' + take))
  const [prepared] = useState(() => prepareDec9Season(base, scenario, 'dec9-' + take))
  const [complete, setComplete] = useState(false)
  const finish = () => setComplete(true)

  if (complete) return <Finished />
  if (isChallengeScenario(scenario))
    return <ChallengePreview base={base} scenario={scenario} onComplete={finish} />
  switch (scenario) {
    case 'dec9-share':
      return <HomePreview />
    case 'dec9-shield-open':
    case 'dec9-shield-closed':
      return <ShieldPreview startingRun={dec9ShieldRun(base, scenario === 'dec9-shield-open')} />
    case 'dec9-skip-outline':
    case 'dec9-departure':
    case 'dec9-death-letter':
      return <ScenePreview run={base} scenario={scenario} onComplete={finish} />
    case 'dec9-solo-result':
      return <SafetyPreview run={dec9SoloResult(base)} onComplete={finish} />
    default:
      return <BetrayalsScreen playtestRun={prepared.run} playtestSetup={prepared.setup} />
  }
}
