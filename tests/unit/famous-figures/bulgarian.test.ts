import { expect, it } from 'vitest'
import famousFiguresReducer, {
  FAMOUS_FIGURES,
  startFamousFigures,
  submitPlayerGuess,
} from '../../../src/features/famousFigures/famousFiguresSlice'
import {
  famousFiguresBg,
  famousFiguresCluesBg,
  getFamousFiguresBgClue,
  getFamousFiguresBgFinalHint,
  getFamousFiguresBgHint,
  getFamousFiguresBgName,
  isAcceptedFamousFiguresBgGuess,
} from '../../../src/games/famous-figures/bulgarian'
import { VISIBLE_HINT_INDICES } from '../../../src/games/famous-figures/model'

it('localizes every figure, base clue and visible hint without changing the deck', () => {
  expect(Object.keys(famousFiguresBg)).toHaveLength(FAMOUS_FIGURES.length)
  const clueKeys = new Set(FAMOUS_FIGURES.map(({ baseClueFact }) => baseClueFact))
  expect(new Set(Object.keys(famousFiguresCluesBg))).toEqual(clueKeys)
  for (const figure of FAMOUS_FIGURES) {
    expect(famousFiguresBg[figure.normalizedName]).toHaveLength(5)
    expect(isAcceptedFamousFiguresBgGuess(getFamousFiguresBgName(figure), figure)).toBe(true)
    expect(getFamousFiguresBgClue(figure)).toMatch(/\p{Script=Cyrillic}/u)
    for (const index of VISIBLE_HINT_INDICES) {
      expect(getFamousFiguresBgHint(figure, index)).toMatch(/\p{Script=Cyrillic}/u)
    }
    expect(getFamousFiguresBgFinalHint(figure)).toMatch(/\p{Script=Cyrillic}/u)
  }
})

it('scores Cyrillic answers, keeps different wrong Cyrillic guesses, and preserves English aliases', () => {
  const figureIndex = FAMOUS_FIGURES.findIndex(({ normalizedName }) => normalizedName === 'moana')
  const figure = FAMOUS_FIGURES[figureIndex]
  expect(isAcceptedFamousFiguresBgGuess('Moana', figure)).toBe(true)
  expect(isAcceptedFamousFiguresBgGuess('Моана', figure)).toBe(true)
  expect(getFamousFiguresBgFinalHint(figure)).toBe('Името започва с „Ва“.')

  const playerId = 'player'
  const started = famousFiguresReducer(
    undefined,
    startFamousFigures({ participantIds: [playerId], competitionType: 'LOH', seed: 1 })
  )
  let state = { ...started, matchFigureOrder: [figureIndex, ...started.matchFigureOrder.slice(1)] }
  for (const guess of ['Аладин', 'Пепеляшка', 'пепеляшка', 'Ваяна']) {
    state = famousFiguresReducer(state, submitPlayerGuess({ playerId, guess, language: 'bg' }))
  }
  expect(state.playerGuesses[playerId]).toEqual(['Аладин', 'Пепеляшка', 'Ваяна'])
  expect(state.playerCorrect[playerId]).toBe(true)
  expect(state.playerScores[playerId]).toBe(10)
})
