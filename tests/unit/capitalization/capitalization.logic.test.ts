import { describe, expect, it } from 'vitest'
import { minigameAiRegistry } from '../../../src/ai/competition/minigameAiRegistry'
import {
  CAPITALIZATION_CONTINENTS,
  CAPITALIZATION_COUNTRIES_BY_CONTINENT,
} from '../../../src/components/Capitalization/capitalizationData'
import {
  CAPITALIZATION_QUESTIONS_PER_CONTINENT,
  CAPITALIZATION_TOTAL_QUESTIONS,
  buildCapitalizationHintOptions,
  buildCapitalizationQuestionSet,
  computeCapitalizationQuestionScore,
  capitalizationPrizeEvidence,
  applyCapitalizationPerformance,
  createCapitalizationAiRng,
  createCapitalizationStandings,
  eliminateCapitalizationField,
  isCapitalAnswerAccepted,
  rankCapitalizationStandings,
  resolveCapitalizationRunSeed,
  simulateCapitalizationAiPerformance,
} from '../../../src/components/Capitalization/capitalizationUtils'
import { capitalFamiliarity } from '../../../src/components/Capitalization/capitalizationFamiliarity'
import { getGame } from '../../../src/minigames/registry'
import reactComponents from '../../../src/minigames/reactComponents'

describe('Capitalization question set', () => {
  it('selects three non-Antarctica continents and nine total questions', () => {
    const set = buildCapitalizationQuestionSet(12345)

    expect(set.continents).toHaveLength(3)
    expect(set.questions).toHaveLength(CAPITALIZATION_TOTAL_QUESTIONS)
    expect(set.continents).not.toContain('Antarctica')
    expect(new Set(set.continents).size).toBe(3)

    for (let index = 0; index < set.continents.length; index += 1) {
      const block = set.questions.slice(
        index * CAPITALIZATION_QUESTIONS_PER_CONTINENT,
        (index + 1) * CAPITALIZATION_QUESTIONS_PER_CONTINENT
      )
      expect(block.every((question) => question.continent === set.continents[index])).toBe(true)
    }
  })

  it('is deterministic for a given seed', () => {
    expect(buildCapitalizationQuestionSet(77)).toEqual(buildCapitalizationQuestionSet(77))
    expect(buildCapitalizationQuestionSet(78)).not.toEqual(buildCapitalizationQuestionSet(77))
  })

  it('can draw every UN member and observer state without repeating a country in a game', () => {
    const countries = Object.values(CAPITALIZATION_COUNTRIES_BY_CONTINENT).flat()
    const seen = new Set<string>()
    expect(countries).toHaveLength(195)
    expect(new Set(countries.map(({ flag }) => flag)).size).toBe(195)
    expect(countries.some(({ name, capital }) => name === 'Bulgaria' && capital === 'Sofia')).toBe(
      true
    )
    for (let seed = 1; seed <= 2048; seed += 1) {
      const { questions } = buildCapitalizationQuestionSet(seed)
      const ids = new Set(questions.map(({ id }) => id))
      expect(ids.size).toBe(CAPITALIZATION_TOTAL_QUESTIONS)
      ids.forEach((id) => seen.add(id))
    }
    expect(seen).toEqual(new Set(countries.map(({ id }) => id)))
    const bulgaria = countries.find(({ name }) => name === 'Bulgaria')!
    expect(isCapitalAnswerAccepted('София', bulgaria)).toBe(true)
  })

  it('uses fresh run seeds when no non-zero seed is provided', () => {
    expect(resolveCapitalizationRunSeed(undefined, () => 1234)).toBe(1234)
    expect(resolveCapitalizationRunSeed(0, () => 5678)).toBe(5678)
    expect(resolveCapitalizationRunSeed(77, () => 9999)).toBe(77)
  })
})

describe('Capitalization answer matching and scoring', () => {
  it('accepts punctuation, accents, and common alternate forms', () => {
    const unitedStates = CAPITALIZATION_COUNTRIES_BY_CONTINENT['North America'].find(
      (country) => country.id === 'united-states'
    )
    const brazil = CAPITALIZATION_COUNTRIES_BY_CONTINENT['South America'].find(
      (country) => country.id === 'brazil'
    )

    if (!unitedStates || !brazil) throw new Error('Fixture countries missing')

    expect(isCapitalAnswerAccepted('Washington DC', unitedStates)).toBe(true)
    expect(isCapitalAnswerAccepted('Washington, D.C.', unitedStates)).toBe(true)
    expect(isCapitalAnswerAccepted('Brasília', brazil)).toBe(true)
    expect(isCapitalAnswerAccepted('brasilia', brazil)).toBe(true)
    expect(isCapitalAnswerAccepted('  Вашингтон  ', unitedStates)).toBe(true)
    expect(isCapitalAnswerAccepted('Бразилия', brazil)).toBe(true)
    expect(isCapitalAnswerAccepted('Кайро', brazil)).toBe(false)
  })

  it('rewards speed and first-try accuracy, while skips score zero', () => {
    const fastFirstTry = computeCapitalizationQuestionScore({
      guessed: true,
      attempts: 1,
      timeMs: 2_000,
    })
    const slowThirdTry = computeCapitalizationQuestionScore({
      guessed: true,
      attempts: 3,
      timeMs: 18_000,
    })
    const skipped = computeCapitalizationQuestionScore({
      guessed: false,
      skipped: true,
      attempts: 1,
      timeMs: 4_000,
    })

    expect(fastFirstTry).toBeGreaterThan(slowThirdTry)
    expect(slowThirdTry).toBeGreaterThan(0)
    expect(skipped).toBe(0)
    expect(
      computeCapitalizationQuestionScore({
        guessed: true,
        attempts: 1,
        timeMs: 2_000,
        hintUsed: true,
      })
    ).toBe(Math.floor(fastFirstTry / 2))
  })
})

describe('Capitalization AI and eliminations', () => {
  it('simulates deterministic AI performance per participant and question', () => {
    const question = buildCapitalizationQuestionSet(91).questions[0]
    const participant = {
      id: 'ai-atlas',
      name: 'Atlas Byte',
      isHuman: false,
      precomputedScore: 82,
    }
    const first = simulateCapitalizationAiPerformance(
      { participant, question },
      createCapitalizationAiRng({
        seed: 91,
        questionNumber: question.questionNumber,
        participantId: participant.id,
      })
    )
    const second = simulateCapitalizationAiPerformance(
      { participant, question },
      createCapitalizationAiRng({
        seed: 91,
        questionNumber: question.questionNumber,
        participantId: participant.id,
      })
    )

    expect(second).toEqual(first)
  })

  it('recalls familiar capitals more often and attempts more hint-assisted guesses for obscure ones', () => {
    const participant = { id: 'mimi', name: 'Mimi', isHuman: false, precomputedScore: 65 }
    const fixtures = [
      ['Europe', 'France', 'very-high'],
      ['Africa', 'Kenya', 'medium'],
      ['South America', 'Guyana', 'low'],
      ['Africa', 'Mozambique', 'very-low'],
      ['Oceania', 'Palau', 'very-low'],
    ] as const
    const scenarios = fixtures.map(([continent, name, band]) => {
      const country = CAPITALIZATION_COUNTRIES_BY_CONTINENT[continent].find(
        (country) => country.name === name
      )!
      const question = { ...country, continent, questionNumber: 1 }
      expect(capitalFamiliarity(country)).toBe(band)
      return Array.from({ length: 1_000 }, (_, index) =>
        simulateCapitalizationAiPerformance(
          { participant, question, hintOptions: buildCapitalizationHintOptions(question, index) },
          createCapitalizationAiRng({
            seed: index,
            questionNumber: 1,
            participantId: participant.id,
          })
        )
      )
    })
    const direct = (results: (typeof scenarios)[number]) =>
      results.filter(({ guessed, attempts, hintUsed }) => guessed && attempts === 1 && !hintUsed)
        .length
    const hintCount = (results: (typeof scenarios)[number]) =>
      results.filter(({ hintUsed }) => hintUsed).length

    const [france, kenya, guyana, mozambique, palau] = scenarios
    expect(direct(france)).toBeGreaterThan(920)
    expect(direct(kenya)).toBeGreaterThan(direct(guyana) + 120)
    expect(direct(guyana)).toBeGreaterThan(direct(mozambique) + 70)
    expect(direct(palau)).toBeLessThan(140)
    expect(hintCount(palau)).toBeGreaterThan(hintCount(kenya) + 170)
    expect(hintCount(kenya)).toBeGreaterThan(hintCount(france) + 150)

    expect(
      palau.some(
        ({ hintUsed, wrongGuesses, guessed }) => hintUsed && wrongGuesses.length > 0 && !guessed
      )
    ).toBe(true)
    expect(palau.some(({ hint, guessed }) => hint?.ruledOut.length && guessed)).toBe(true)
    expect(palau.some(({ hintUsed, skipped }) => !hintUsed && skipped)).toBe(true)
    for (const result of palau) {
      if (!result.hint) continue
      expect(result.attempts).toBe(result.wrongGuesses.length + 1)
      expect(result.hint.ruledOut).not.toContain(result.hint.answer)
      if (!result.guessed) expect(computeCapitalizationQuestionScore(result)).toBe(0)
    }
  })

  it('provides three distinct regional hint options with exactly one accepted answer', () => {
    const continent = 'Africa'
    const country = CAPITALIZATION_COUNTRIES_BY_CONTINENT[continent].find(
      ({ name }) => name === 'Mozambique'
    )!
    const question = { ...country, continent, questionNumber: 1 } as const
    const options = buildCapitalizationHintOptions(question, 17)
    expect(new Set(options).size).toBe(3)
    expect(options.filter((option) => isCapitalAnswerAccepted(option, question))).toEqual([
      question.capital,
    ])
    expect(
      options.every((option) =>
        CAPITALIZATION_COUNTRIES_BY_CONTINENT[continent].some(({ capital }) => capital === option)
      )
    ).toBe(true)
    expect(buildCapitalizationHintOptions(question, 17)).toEqual(options)
  })

  it('eliminates roughly thirty percent of the lowest-scoring active players, including the human', () => {
    const participants = [
      { id: 'human', name: 'You', isHuman: true, precomputedScore: 0 },
      ...Array.from({ length: 10 }, (_, index) => ({
        id: `ai-${index}`,
        name: `AI ${index}`,
        isHuman: false,
        precomputedScore: 50,
      })),
    ]
    const standings = createCapitalizationStandings(participants).map((standing) => ({
      ...standing,
      cumulativeScore: standing.isHuman ? -1 : Number(standing.participantId.replace('ai-', '')),
    }))

    const result = eliminateCapitalizationField(standings, 3)
    const ranked = rankCapitalizationStandings(result.standings)

    expect(result.eliminatedIds).toHaveLength(4)
    expect(result.eliminatedIds).toEqual(['human', 'ai-0', 'ai-1', 'ai-2'])
    expect(result.eliminatedIds).toContain('human')
    expect(ranked[ranked.length - 1].eliminatedAfterQuestion).toBe(3)
  })
})

describe('Capitalization registry wiring', () => {
  it('registers the game as an active React trivia minigame', () => {
    const entry = getGame('capitalization')

    expect(entry).toBeDefined()
    expect(entry?.retired).toBe(false)
    expect(entry?.implementation).toBe('react')
    expect(entry?.category).toBe('trivia')
    expect(entry?.reactComponentKey).toBe('Capitalization')
  })

  it('is present in the generic React component and AI registries', () => {
    expect(reactComponents.Capitalization).toBeDefined()
    expect(minigameAiRegistry.capitalization).toMatchObject({
      key: 'capitalization',
      category: 'mental',
      scoreDirection: 'higher-is-better',
    })
  })

  it('keeps Oceania as the Australia/New Zealand/Oceania bucket', () => {
    expect(CAPITALIZATION_CONTINENTS).toContain('Oceania')
    expect(CAPITALIZATION_COUNTRIES_BY_CONTINENT.Oceania.map((country) => country.name)).toEqual(
      expect.arrayContaining(['Australia', 'New Zealand'])
    )
  })
})

it('divides each question among only the offered players, including skips at zero and hints at half', () => {
  const participants = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    name: id,
    isHuman: false,
    precomputedScore: 0,
  }))
  const perfect = { guessed: true, attempts: 1, timeMs: 0 }
  let standings = applyCapitalizationPerformance(createCapitalizationStandings(participants), {
    a: perfect,
    b: { ...perfect, hintUsed: true },
    c: { ...perfect, guessed: false },
    d: { ...perfect, skipped: true },
  })
  standings = eliminateCapitalizationField(standings, 3).standings
  standings = applyCapitalizationPerformance(standings, { a: perfect, b: perfect })
  expect(capitalizationPrizeEvidence(standings).group).toBeCloseTo((1.5 / 4 + 1) / 9)
})
