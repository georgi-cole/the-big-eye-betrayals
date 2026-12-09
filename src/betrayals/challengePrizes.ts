import { challengePrizeSummary } from './challengePrizeSummaries.ts'
import type { ChallengePrizeEvidence } from '../minigames/competitionResult'
import type { RankedScore } from './challenges'
import type { Phase, Run } from './run'

export interface ChallengePrizeRule {
  description: string
  details: string[]
  cap: number | null
}
export interface ChallengePrizeReceipt {
  gameKey: string
  day: number
  phase: Phase
  cap: number | null
  amount: number
  lines: { label: string; amount: number; detail?: string }[]
}

type PrizeShare = { label: string; detail: string; budget: number }
type ScoreRule = { target: number; label: string; description: string }
const scoreRules: Record<string, ScoreRule> = {
  gridOfLuck: {
    target: 500,
    label: 'Life Points preserved',
    description:
      'Each contestant earns an equal share for keeping up to their original 500 Life Points.',
  },

  boxedOut: {
    target: 2500,
    label: 'Safe box points',
    description:
      'Each contestant earns an equal share for collecting up to 2,500 points from safe boxes.',
  },
  gatesOfTheEye: {
    target: 600,
    label: 'Gate points secured',
    description:
      'Each contestant earns an equal share for scoring up to 600 points from doors and streaks.',
  },
  colorMatch: {
    target: 100,
    label: 'Color match accuracy',
    description:
      'The field earns its average color accuracy after hint penalties. A perfect mix scores 100%.',
  },
  majorityRules: {
    target: 6,
    label: 'Majority picks',
    description:
      'Each contestant earns one sixth of their share per majority pick, up to six picks.',
  },

  batteryLow: {
    target: 100,
    label: 'Charge secured',
    description:
      'Each contestant earns their secured charge as a percentage of their share, whether they took an offer or kept their battery.',
  },
  timingBar: {
    target: 100,
    label: 'Stop accuracy',
    description:
      'Each contestant earns their average stop accuracy as a percentage of their share.',
  },
  estimationGame: {
    target: 100,
    label: 'Estimate accuracy',
    description:
      'Each contestant earns their average accuracy across five estimates as a percentage of their share.',
  },
  famousFigures: {
    target: 60,
    label: 'Identification points',
    description:
      'Each contestant earns an equal share for scoring up to 60 identification points. Earlier correct guesses score more.',
  },
  pressurePlank: {
    target: 150,
    label: 'Time balanced',
    description: 'Each contestant earns an equal share for balancing up to the full 150 seconds.',
  },
  logicLocks: {
    target: 100,
    label: 'Vault points',
    description: 'Each contestant earns an equal share for scoring up to 100 vault points.',
  },
  threeDigitsQuiz: {
    target: 5000,
    label: 'Number Trivia points',
    description:
      'Each contestant earns an equal share for scoring up to 5,000 cumulative Number Trivia points.',
  },
}

const single = (label: string, detail: string): PrizeShare[] => [{ label, detail, budget: 1000 }]
const objectiveRules: Record<string, PrizeShare[]> = {
  cardClash: [
    {
      label: 'Board completion points',
      detail:
        'Each contestant earns a share of 500 for scoring up to 28,000 points across four boards.',
      budget: 500,
    },
    {
      label: 'Board efficiency',
      detail:
        'Each contestant earns a share of 500 for points above 24,000, reaching full credit at 28,000.',
      budget: 500,
    },
  ],
  houseOfDarkness: single(
    'Lifespan preserved',
    'Each of six boards earns the fraction of the field’s original lifespan still intact. If play ends early, remaining boards use the secured final lifespan.'
  ),
  riskWheel: single(
    'Wheel points banked',
    'The two highest final-round balances earn one Eyero per wheel point, up to 500 each. Zero and negative balances earn nothing.'
  ),
  rockPaperScissors: single(
    'Lives preserved',
    'Each contestant earns one third of their share per life left after the tournament, up to three lives.'
  ),
  lastLight: single(
    'Original flames preserved',
    'Earn the fraction of the original flames still lit after the third ballot, or the last ballot if play ends sooner. Donations move flames between contestants.'
  ),
  riskWheelAbyss: single(
    'Net points locked',
    'Each regulation round earns an equal share. Add the signed balances locked that round, with 250 per active contestant for full credit. A negative round earns zero. The tiebreak earns no money.'
  ),
  mysticChamber: single(
    'New Power created',
    'Earn up to 1,000 for net Power above the field’s original 500 per contestant. An average gain of 500 earns the full prize. Transfers within the field cancel out.'
  ),
  percentagePanic: [
    {
      label: 'Survey accuracy',
      detail:
        'The nine survey rounds share 900 equally. Each guess within 5 percentage points earns full credit and within 10 earns half.',
      budget: 900,
    },
    {
      label: 'Five-guess duel',
      detail: 'Add 100 when the finalists find the exact answer in five duel guesses or fewer.',
      budget: 100,
    },
  ],
  holdWall: [
    {
      label: 'Opening hold',
      detail: 'Earn 250 if at least 60% of the starting field holds for 10 seconds.',
      budget: 250,
    },
    {
      label: 'Midpoint hold',
      detail: 'Earn 350 if at least 30% of the starting field holds for 20 seconds.',
      budget: 350,
    },
    {
      label: 'Two still standing',
      detail: 'Earn 400 if at least two contestants hold for 35 seconds.',
      budget: 400,
    },
  ],
  capitalization: single(
    'Capital answers',
    'The nine questions share the prize equally. Each player offered a question earns a fraction of its share against the 1,110-point maximum, including hint and time deductions.'
  ),
  glass_bridge_brutal: [
    {
      label: 'Deepest safe row',
      detail:
        'Earn up to 600 for the deepest safely crossed row as a fraction of the bridge length.',
      budget: 600,
    },
    {
      label: 'First full crossing',
      detail: 'Add 400 once when anyone crosses the entire bridge.',
      budget: 400,
    },
  ],
  dontGoOver: single(
    'Final duel accuracy',
    'The final duel earns the average accuracy of its two guesses. An exact answer earns full credit, an underbid earns its fraction of the answer, and an overbid earns zero.'
  ),
  crystal_path_shattered: single(
    'Deepest Infinity run',
    'The deepest contestant earns 10 Eyeros per cleared row, up to 100 rows.'
  ),
  trapAuction: single(
    'Auction reserves',
    'Earn the fraction of the starting tokens that remain across all contestants’ banks after bidding ends.'
  ),
  chainOfGreed: single(
    'Solo Rush round banks',
    'Each of three rounds earns an equal share of the 1,000-Eyero prize. Average the active contestants’ round banks against a target of 500 each. Unplayed rounds pay zero.'
  ),
  tiltLabyrinth: single(
    'Time below two minutes',
    'Each contestant earns the fraction of two minutes saved on their adjusted maze time. A missing finish or a time of two minutes or longer earns zero.'
  ),
}
const sharedChain: PrizeShare[] = [
  {
    label: 'Shared bank',
    detail: 'Every unit secured in the team bank goes into the pot.',
    budget: 0,
  },
]

export const challengePrizeGameKeys = [
  ...Object.keys(scoreRules),
  ...Object.keys(objectiveRules),
  'quickTap',
  'quickTapSeasons',
]

function prizeShares(
  key: string,
  phase: Phase,
  sweep: boolean,
  vip: boolean
): PrizeShare[] | undefined {
  if (phase === 'final-challenge' && key === 'chainOfGreed') return sharedChain
  if (key === 'quickTap' || key === 'quickTapSeasons') {
    const target = key === 'quickTap' ? (vip ? 750 : 300) : vip ? 756 : 360
    const multiplier = phase === 'final-challenge' && sweep && key === 'quickTap' ? 2 : 1
    return [
      {
        label: 'Field tap progress',
        detail: `Each contestant earns an equal share of ${700 * multiplier} for reaching up to ${target} points.`,
        budget: 700 * multiplier,
      },
      {
        label: 'Race target reached',
        detail: `Add ${300 * multiplier} once when the fastest scorer reaches ${target} points.`,
        budget: 300 * multiplier,
      },
    ]
  }
  const scoreRule = Object.hasOwn(scoreRules, key) ? scoreRules[key] : undefined
  if (scoreRule) return single(scoreRule.label, scoreRule.description)
  return Object.hasOwn(objectiveRules, key) ? objectiveRules[key] : undefined
}

export function getChallengePrizeRule(
  gameKey: string,
  phase: Phase,
  loyalSweep = false,
  vip = false
): ChallengePrizeRule | undefined {
  const shares = prizeShares(gameKey, phase, loyalSweep, vip)
  if (!shares) return undefined
  const details = shares.map(({ detail }) => detail)
  return {
    description: challengePrizeSummary(gameKey, shares === sharedChain),
    details,
    cap: shares === sharedChain ? null : shares.reduce((sum, share) => sum + share.budget, 0),
  }
}

function fraction(value: number | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
}

export function calculateChallengePrize(
  run: Run,
  gameKey: string,
  standings: readonly RankedScore[],
  evidence?: ChallengePrizeEvidence,
  sharedBank?: number
): ChallengePrizeReceipt | undefined {
  const shares = prizeShares(gameKey, run.phase, Boolean(run.loyalSweep), Boolean(evidence?.vip))
  if (!shares) return undefined
  const scores = standings.map((s) => (s.forfeited || !Number.isFinite(s.score) ? 0 : s.score))
  const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / (values.length || 1)
  const scoreFraction = (target: number) => average(scores.map((score) => fraction(score / target)))
  let fractions = [fraction(evidence?.group), Number(evidence?.bonus === 1)]
  if (Object.hasOwn(scoreRules, gameKey)) {
    fractions = [scoreFraction(scoreRules[gameKey].target)]
  } else if (gameKey === 'quickTap' || gameKey === 'quickTapSeasons') {
    const target = gameKey === 'quickTap' ? (evidence?.vip ? 750 : 300) : evidence?.vip ? 756 : 360
    fractions = [scoreFraction(target), Number(scores.some((score) => score >= target))]
  } else if (gameKey === 'cardClash') {
    fractions = [
      scoreFraction(28000),
      average(scores.map((score) => fraction((score - 24000) / 4000))),
    ]
  } else if (gameKey === 'riskWheel') {
    const bestTwo = [...scores].sort((a, b) => b - a).slice(0, 2)
    fractions = [bestTwo.reduce((sum, score) => sum + fraction(score / 500), 0) / 2]
  } else if (gameKey === 'holdWall') {
    fractions = (evidence?.milestones ?? []).map((met) => Number(met === 1))
  } else if (gameKey === 'mysticChamber') {
    fractions = [fraction((average(scores) - 500) / 500)]
  } else if (gameKey === 'tiltLabyrinth') {
    fractions = [
      average(
        standings.map((row) =>
          row.forfeited || row.score <= 0 ? 0 : fraction(1 - row.score / 120000)
        )
      ),
    ]
  } else if (gameKey === 'crystal_path_shattered') {
    fractions = [fraction(Math.max(0, ...scores) / 100)]
  }
  const cap = shares === sharedChain ? null : shares.reduce((sum, share) => sum + share.budget, 0)
  const lines = shares.map(({ label, budget, detail }, i) => ({
    detail,
    label,
    amount:
      shares === sharedChain
        ? Math.max(0, Math.round(Number.isFinite(sharedBank) ? sharedBank! : 0))
        : Math.round(budget * fraction(fractions[i])),
  }))
  return {
    gameKey,
    day: run.day,
    phase: run.phase,
    cap,
    amount: lines.reduce((sum, line) => sum + line.amount, 0),
    lines,
  }
}
