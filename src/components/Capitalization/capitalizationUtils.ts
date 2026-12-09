import { capitalizationCapitalsBg } from '../../betrayals/localization/capitalizationNamesBg'
import { mulberry32 } from '../../store/rng'
import { cryptoSeed } from '../../features/riskWheel/cryptoSpin'
import { CAPITAL_RECALL_CHANCE, capitalFamiliarity } from './capitalizationFamiliarity'
import {
  CAPITALIZATION_CONTINENTS,
  CAPITALIZATION_COUNTRIES_BY_CONTINENT,
  type CapitalizationContinent,
  type CapitalizationCountry,
} from './capitalizationData'

export const CAPITALIZATION_TOTAL_CONTINENTS = 3
export const CAPITALIZATION_QUESTIONS_PER_CONTINENT = 3
export const CAPITALIZATION_TOTAL_QUESTIONS =
  CAPITALIZATION_TOTAL_CONTINENTS * CAPITALIZATION_QUESTIONS_PER_CONTINENT
export const CAPITALIZATION_ELIMINATION_RATE = 0.3

export interface CapitalizationQuestion extends CapitalizationCountry {
  continent: CapitalizationContinent
  questionNumber: number
}

export interface CapitalizationQuestionSet {
  continents: CapitalizationContinent[]
  questions: CapitalizationQuestion[]
}

export interface CapitalizationParticipant {
  id: string
  name: string
  isHuman: boolean
  precomputedScore: number
}

export interface CapitalizationRoundPerformance {
  guessed: boolean
  attempts: number
  timeMs: number
  skipped?: boolean
  incorrect?: boolean
  hintUsed?: boolean
}

export interface CapitalizationStanding {
  participantId: string
  participantName: string
  isHuman: boolean
  cumulativeScore: number
  /** Question shares earned, each divided among the contestants actually offered it. */
  earnedQuestionShares?: number
  correctAnswers: number
  questionsPlayed: number
  lastQuestionScore: number
  lastQuestionAttempts: number
  lastQuestionTimeMs: number
  lastQuestionGuessed: boolean
  lastQuestionHintUsed: boolean
  hintsUsed: number
  eliminatedAfterQuestion: number | null
}

export interface CapitalizationAiRngContext {
  seed: number
  questionNumber: number
  participantId: string
}

export interface CapitalizationAiPerformanceContext {
  aiCapability?: number
  participant: CapitalizationParticipant
  question: CapitalizationQuestion
  hintOptions?: readonly string[]
}

export function resolveCapitalizationRunSeed(
  seed: number | undefined,
  makeSeed: () => number = cryptoSeed
): number {
  return seed !== undefined && seed !== 0 ? seed : makeSeed()
}

export function buildCapitalizationQuestionSet(seed: number): CapitalizationQuestionSet {
  const rng = mulberry32(seed >>> 0)
  const continents = shuffleWithRng(CAPITALIZATION_CONTINENTS, rng).slice(
    0,
    CAPITALIZATION_TOTAL_CONTINENTS
  )
  const questions = continents.flatMap((continent, continentIndex) => {
    const countries = CAPITALIZATION_COUNTRIES_BY_CONTINENT[continent]
    const difficultyPools = [
      countries.filter((country) => country.difficulty <= 2),
      countries.filter((country) => country.difficulty === 3),
      countries.filter((country) => country.difficulty >= 4),
    ]
    return difficultyPools
      .map((pool) => shuffleWithRng(pool, rng)[0])
      .filter((item): item is CapitalizationCountry => Boolean(item))
      .map((item, questionIndex) => ({
        ...item,
        continent,
        questionNumber: continentIndex * CAPITALIZATION_QUESTIONS_PER_CONTINENT + questionIndex + 1,
      }))
  })

  return { continents, questions }
}

export function createCapitalizationStandings(
  participants: CapitalizationParticipant[]
): CapitalizationStanding[] {
  return participants.map((participant) => ({
    participantId: participant.id,
    participantName: participant.name,
    isHuman: participant.isHuman,
    cumulativeScore: 0,
    correctAnswers: 0,
    questionsPlayed: 0,
    lastQuestionScore: 0,
    lastQuestionAttempts: 0,
    lastQuestionTimeMs: 0,
    lastQuestionGuessed: false,
    lastQuestionHintUsed: false,
    hintsUsed: 0,
    eliminatedAfterQuestion: null,
  }))
}

export function normalizeCapitalAnswer(value: string): string {
  return value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(capital|city|the)\b/g, '')
    .replace(/[^\p{Script=Latin}\p{Script=Cyrillic}0-9]/gu, '')
}

export function isCapitalAnswerAccepted(
  answer: string,
  question: Pick<CapitalizationQuestion, 'accepted'>
): boolean {
  const normalizedAnswer = normalizeCapitalAnswer(answer)
  return (
    Boolean(normalizedAnswer) &&
    question.accepted.some((acceptedAnswer) => {
      const translated = capitalizationCapitalsBg[acceptedAnswer]
      return (
        normalizeCapitalAnswer(acceptedAnswer) === normalizedAnswer ||
        Boolean(translated && normalizeCapitalAnswer(translated) === normalizedAnswer)
      )
    })
  )
}

export function computeCapitalizationQuestionScore(
  performance: CapitalizationRoundPerformance
): number {
  const attempts = Math.max(1, performance.attempts)
  if (!performance.guessed || performance.skipped) return 0

  const timePenalty = Math.min(620, Math.round((performance.timeMs / 1000) * 18))
  const attemptPenalty = Math.max(0, attempts - 1) * 140
  const firstTryBonus = attempts === 1 ? 110 : 0
  const score = Math.max(90, 1000 + firstTryBonus - timePenalty - attemptPenalty)
  return performance.hintUsed ? Math.floor(score / 2) : score
}

const MAX_QUESTION_SCORE = computeCapitalizationQuestionScore({
  guessed: true,
  attempts: 1,
  timeMs: 0,
})

export function capitalizationPrizeEvidence(standings: CapitalizationStanding[]) {
  const earned = standings.reduce((sum, standing) => sum + (standing.earnedQuestionShares ?? 0), 0)
  return { group: Math.min(1, earned / CAPITALIZATION_TOTAL_QUESTIONS) }
}

export function createCapitalizationAiRng(context: CapitalizationAiRngContext): () => number {
  const roundSeed = Math.imul(context.questionNumber >>> 0, 0x9e3779b9) >>> 0
  const participantSeed = hashStringU32(context.participantId)
  return mulberry32(((context.seed >>> 0) ^ roundSeed ^ participantSeed) >>> 0)
}

const allCountries = Object.values(CAPITALIZATION_COUNTRIES_BY_CONTINENT).flat()
const countryByCapital = new Map(allCountries.map((country) => [country.capital, country]))

const commonWrongAnswers: Readonly<Record<string, readonly string[]>> = {
  france: ['Marseille', 'Lyon'],
  brazil: ['Rio de Janeiro', 'São Paulo'],
  australia: ['Sydney', 'Melbourne'],
  kenya: ['Mombasa', 'Kampala'],
  guyana: ['Paramaribo', 'Cayenne'],
  'country-mz': ['Beira', 'Harare'],
  canada: ['Toronto', 'Vancouver'],
  'new-zealand': ['Auckland', 'Christchurch'],
  tanzania: ['Dar es Salaam', 'Arusha'],
  nigeria: ['Lagos', 'Kano'],
}

function regionalAlternatives(question: CapitalizationQuestion) {
  return CAPITALIZATION_COUNTRIES_BY_CONTINENT[question.continent].filter(
    ({ capital }) => !isCapitalAnswerAccepted(capital, question)
  )
}

export function buildCapitalizationHintOptions(
  question: CapitalizationQuestion,
  seed: number
): string[] {
  const rng = createCapitalizationAiRng({
    seed,
    questionNumber: question.questionNumber,
    participantId: 'capitalization-hints:' + question.id,
  })
  const recall = CAPITAL_RECALL_CHANCE[capitalFamiliarity(question)]
  const regional = shuffleWithRng(regionalAlternatives(question), rng)
  const comparable = regional
    .slice()
    .sort(
      (left, right) =>
        Math.abs(CAPITAL_RECALL_CHANCE[capitalFamiliarity(left)] - recall) -
        Math.abs(CAPITAL_RECALL_CHANCE[capitalFamiliarity(right)] - recall)
    )
  const alternatives = [...comparable.slice(0, 1), ...regional, ...allCountries].filter(
    ({ capital }) => !isCapitalAnswerAccepted(capital, question)
  )
  const capitals = [...new Set(alternatives.map(({ capital }) => capital))].slice(0, 2)
  return shuffleWithRng([question.capital, ...capitals], rng)
}

export interface CapitalizationAiPerformance extends CapitalizationRoundPerformance {
  wrongGuesses: string[]
  hint?: { ruledOut: string[]; answer: string }
}

export function simulateCapitalizationAiPerformance(
  { aiCapability = 1, participant, question, hintOptions }: CapitalizationAiPerformanceContext,
  rng: () => number
): CapitalizationAiPerformance {
  const skill = clamp(participant.precomputedScore / 100, 0.18, 0.96)
  const ability = clamp((0.76 + 0.44 * skill) * aiCapability, 0.5, 1.5)
  const recall = CAPITAL_RECALL_CHANCE[capitalFamiliarity(question)]
  const recallChance = 1 - (1 - recall) ** ability
  const thinkingMs = 1600 + rng() * 2600 + (1 - skill) * 2600 + (1 - recall) * 3600
  if (rng() < recallChance) {
    return { guessed: true, attempts: 1, timeMs: Math.round(thinkingMs), wrongGuesses: [] }
  }

  const regional = regionalAlternatives(question).map(({ capital }) => capital)
  const wrongOptions = [
    ...shuffleWithRng(commonWrongAnswers[question.id] ?? [], rng),
    ...shuffleWithRng(regional, rng),
  ]
  const wrongGuesses: string[] = []
  const guessBeforeHint = 0.28 + (1 - recall) * 0.46
  while (wrongGuesses.length < 2 && rng() < guessBeforeHint / (wrongGuesses.length + 1)) {
    const guess = wrongOptions[wrongGuesses.length]
    if (!guess) break
    wrongGuesses.push(guess)
  }
  const timeMs = thinkingMs + wrongGuesses.length * (1800 + rng() * 1800)
  // After a near miss, someone might remember without paying for a hint.
  if (wrongGuesses.length > 0 && rng() < recallChance * (0.25 + skill * 0.12)) {
    return {
      guessed: true,
      attempts: wrongGuesses.length + 1,
      timeMs: Math.round(timeMs + 1600),
      wrongGuesses,
    }
  }

  if (rng() >= 0.32 + (1 - recall) * 0.5) {
    return {
      guessed: false,
      attempts: Math.max(1, wrongGuesses.length),
      skipped: true,
      timeMs: Math.round(timeMs + 900),
      wrongGuesses,
    }
  }

  const options = hintOptions ?? buildCapitalizationHintOptions(question, 0)
  const ruledOut = options.filter((option) => {
    if (wrongGuesses.includes(option)) return true
    if (isCapitalAnswerAccepted(option, question)) return false
    const distractor = countryByCapital.get(option)
    const familiarity = distractor ? CAPITAL_RECALL_CHANCE[capitalFamiliarity(distractor)] : 0
    return rng() < familiarity * (0.4 + skill * 0.55)
  })
  const remaining = options.filter((option) => !ruledOut.includes(option))
  const recognized = rng() < recall * (0.27 + skill * 0.35)
  const answer = recognized
    ? question.capital
    : (remaining[Math.floor(rng() * remaining.length)] ?? question.capital)
  const guessed = isCapitalAnswerAccepted(answer, question)
  return {
    guessed,
    attempts: wrongGuesses.length + 1,
    timeMs: Math.round(timeMs + 1500 + rng() * 2400),
    hintUsed: true,
    incorrect: !guessed,
    wrongGuesses,
    hint: { ruledOut, answer },
  }
}

export function applyCapitalizationPerformance(
  standings: CapitalizationStanding[],
  performanceByParticipantId: Record<string, CapitalizationRoundPerformance>
): CapitalizationStanding[] {
  const offered = standings.filter((standing) => standing.eliminatedAfterQuestion === null).length
  return standings.map((standing) => {
    const performance = performanceByParticipantId[standing.participantId]
    if (!performance || standing.eliminatedAfterQuestion !== null) return standing
    const score = computeCapitalizationQuestionScore(performance)
    return {
      ...standing,
      cumulativeScore: standing.cumulativeScore + score,
      earnedQuestionShares:
        (standing.earnedQuestionShares ?? 0) + score / (MAX_QUESTION_SCORE * offered),
      correctAnswers: standing.correctAnswers + (performance.guessed ? 1 : 0),
      questionsPlayed: standing.questionsPlayed + 1,
      lastQuestionScore: score,
      lastQuestionAttempts: Math.max(1, performance.attempts),
      lastQuestionTimeMs: Math.max(0, performance.timeMs),
      lastQuestionGuessed: performance.guessed,
      lastQuestionHintUsed: Boolean(performance.hintUsed),
      hintsUsed: standing.hintsUsed + (performance.hintUsed ? 1 : 0),
    }
  })
}

export function playCapitalizationQuestion(
  standings: CapitalizationStanding[],
  participants: CapitalizationParticipant[],
  question: CapitalizationQuestion,
  seed: number,
  aiCapability?: number,
  human?: { id: string; performance: CapitalizationRoundPerformance },
  cuts = true
) {
  const active = new Set(
    standings.filter((s) => s.eliminatedAfterQuestion === null).map((s) => s.participantId)
  )
  const hintOptions = buildCapitalizationHintOptions(question, seed)
  const performances = Object.fromEntries(
    participants
      .filter((p) => active.has(p.id))
      .map((participant) => [
        participant.id,
        human?.id === participant.id
          ? human.performance
          : simulateCapitalizationAiPerformance(
              { aiCapability, participant, question, hintOptions },
              createCapitalizationAiRng({
                seed,
                participantId: participant.id,
                questionNumber: question.questionNumber,
              })
            ),
      ])
  )
  const scored = applyCapitalizationPerformance(standings, performances)
  return cuts &&
    question.questionNumber % CAPITALIZATION_QUESTIONS_PER_CONTINENT === 0 &&
    question.questionNumber < CAPITALIZATION_TOTAL_QUESTIONS
    ? eliminateCapitalizationField(scored, question.questionNumber)
    : { standings: scored, eliminatedIds: [] }
}

export function simulateCapitalization(
  participants: CapitalizationParticipant[],
  seed: number,
  aiCapability?: number,
  cuts = true
) {
  let standings = createCapitalizationStandings(participants)
  for (const question of buildCapitalizationQuestionSet(seed).questions) {
    standings = playCapitalizationQuestion(
      standings,
      participants,
      question,
      seed,
      aiCapability,
      undefined,
      cuts
    ).standings
  }
  return {
    rankedIds: rankCapitalizationStandings(standings).map((s) => s.participantId),
    rawResults: buildCapitalizationRawResults(standings),
    prizeEvidence: capitalizationPrizeEvidence(standings),
  }
}

export function getCapitalizationEliminationCount(activePlayerCount: number): number {
  if (activePlayerCount <= 1) return 0
  return Math.min(
    Math.ceil(activePlayerCount * CAPITALIZATION_ELIMINATION_RATE),
    activePlayerCount - 1
  )
}

export function eliminateCapitalizationField(
  standings: CapitalizationStanding[],
  questionNumber: number
): {
  standings: CapitalizationStanding[]
  eliminatedIds: string[]
} {
  // The player is a contestant, not a protected observer. Checkpoints rank
  // the whole active field so a skipped run can be eliminated like any AI.
  const activePlayers = standings.filter((standing) => standing.eliminatedAfterQuestion === null)
  const eliminationCount = getCapitalizationEliminationCount(activePlayers.length)
  if (eliminationCount <= 0) return { standings, eliminatedIds: [] }

  const eliminatedIds = activePlayers
    .slice()
    .sort(compareCapitalizationStandingsForElimination)
    .slice(0, eliminationCount)
    .map((standing) => standing.participantId)
  const eliminatedSet = new Set(eliminatedIds)

  return {
    eliminatedIds,
    standings: standings.map((standing) =>
      eliminatedSet.has(standing.participantId) && standing.eliminatedAfterQuestion === null
        ? { ...standing, eliminatedAfterQuestion: questionNumber }
        : standing
    ),
  }
}

export function compareCapitalizationStandings(
  a: CapitalizationStanding,
  b: CapitalizationStanding
): number {
  const aActive = a.eliminatedAfterQuestion === null
  const bActive = b.eliminatedAfterQuestion === null
  if (aActive !== bActive) return aActive ? -1 : 1
  if (b.cumulativeScore !== a.cumulativeScore) return b.cumulativeScore - a.cumulativeScore
  if (b.correctAnswers !== a.correctAnswers) return b.correctAnswers - a.correctAnswers
  if (a.lastQuestionTimeMs !== b.lastQuestionTimeMs)
    return a.lastQuestionTimeMs - b.lastQuestionTimeMs
  if (a.lastQuestionAttempts !== b.lastQuestionAttempts) {
    return a.lastQuestionAttempts - b.lastQuestionAttempts
  }
  return a.participantName.localeCompare(b.participantName)
}

export function rankCapitalizationStandings(
  standings: CapitalizationStanding[]
): CapitalizationStanding[] {
  return standings.slice().sort(compareCapitalizationStandings)
}

export function buildCapitalizationRawResults(
  standings: CapitalizationStanding[]
): Record<string, number> {
  return Object.fromEntries(
    standings.map((standing) => [standing.participantId, standing.cumulativeScore])
  )
}

export function formatCapitalizationTimeMs(timeMs: number): string {
  if (!Number.isFinite(timeMs) || timeMs <= 0) return '-'
  return `${(timeMs / 1000).toFixed(1)}s`
}

function compareCapitalizationStandingsForElimination(
  a: CapitalizationStanding,
  b: CapitalizationStanding
): number {
  if (a.cumulativeScore !== b.cumulativeScore) return a.cumulativeScore - b.cumulativeScore
  if (a.correctAnswers !== b.correctAnswers) return a.correctAnswers - b.correctAnswers
  if (a.lastQuestionAttempts !== b.lastQuestionAttempts) {
    return b.lastQuestionAttempts - a.lastQuestionAttempts
  }
  if (a.lastQuestionTimeMs !== b.lastQuestionTimeMs)
    return b.lastQuestionTimeMs - a.lastQuestionTimeMs
  return a.participantName.localeCompare(b.participantName)
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(rng() * (index + 1))
    ;[copy[index], copy[other]] = [copy[other], copy[index]]
  }
  return copy
}

function hashStringU32(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
