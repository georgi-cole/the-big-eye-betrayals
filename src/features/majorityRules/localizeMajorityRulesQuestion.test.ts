import { describe, expect, it } from 'vitest'
import { MAJORITY_RULES_QUESTIONS, MAJORITY_RULES_VIP_QUESTION_SET } from './helpers'
import { localizeMajorityRulesQuestion } from './localizeMajorityRulesQuestion'

describe('Majority Rules Bulgarian question localization', () => {
  it('translates every prompt, shuffled option and poll fact without changing ballot ids', () => {
    for (const question of [...MAJORITY_RULES_QUESTIONS, ...MAJORITY_RULES_VIP_QUESTION_SET]) {
      const localized = localizeMajorityRulesQuestion(question, 'bg')!
      expect(localized.prompt, question.id).toMatch(/\p{Script=Cyrillic}/u)
      for (const option of localized.options) {
        expect(option.text, question.id).toMatch(/\p{Script=Cyrillic}|^YouTube$/u)
      }
      if (question.revealFact) {
        expect(localized.revealFact?.text, question.id).toMatch(/\p{Script=Cyrillic}/u)
        expect(localized.revealFact?.sourceUrl).toBe(question.revealFact.sourceUrl)
      }

      const [first, second, third] = question.options
      const shuffled = { ...question, options: [third, first, second] as typeof question.options }
      const translatedShuffle = localizeMajorityRulesQuestion(shuffled, 'bg')!
      expect(translatedShuffle.options.map(({ id }) => id)).toEqual(
        shuffled.options.map(({ id }) => id)
      )
      expect(translatedShuffle.options.map(({ text }) => text)).toEqual(
        [localized.options[2], localized.options[0], localized.options[1]].map(({ text }) => text)
      )
      expect(localizeMajorityRulesQuestion(question, 'en')).toBe(question)
    }
  })
})
