import type { BetrayalsLanguage } from '../../betrayals/localization/useBetrayalsLanguage'
import type { MajorityRulesQuestion, MajorityRulesQuestionOption } from './helpers'
import { MAJORITY_RULES_QUESTION_BANK } from './majorityRulesQuestions'
import { majorityRulesStandardBgFirst } from './majorityRulesStandardBgFirst'
import { majorityRulesStandardBgSecond } from './majorityRulesStandardBgSecond'
import { majorityRulesPollFactsBg, majorityRulesVipBg } from './majorityRulesVipBg'
import { MAJORITY_RULES_VIP_QUESTIONS } from './majorityRulesVipQuestions'

const translations: Readonly<Record<string, readonly [string, string, string, string]>> = {
  ...majorityRulesStandardBgFirst,
  ...majorityRulesStandardBgSecond,
  ...majorityRulesVipBg,
}

const questionTemplates = new Map(
  [...MAJORITY_RULES_QUESTION_BANK, ...MAJORITY_RULES_VIP_QUESTIONS].map((question) => [
    question.id,
    question,
  ])
)
const labels: Readonly<Record<string, string>> = { A: 'А', B: 'Б', C: 'В' }

export function localizeMajorityRulesQuestion(
  question: MajorityRulesQuestion | null,
  language: BetrayalsLanguage
): MajorityRulesQuestion | null {
  if (!question || language !== 'bg') return question

  const template = questionTemplates.get(question.id)
  const translation = translations[question.id]
  if (!template || !translation) return question

  const [prompt, ...answers] = translation
  const [first, second, third] = question.options
  const sourceOptions = template.options

  function localizeOption(option: MajorityRulesQuestionOption): MajorityRulesQuestionOption {
    return {
      ...option,
      label: labels[option.label] ?? option.label,
      text: answers[sourceOptions.indexOf(option.text)] ?? option.text,
    }
  }

  const fact = question.revealFact
  return {
    ...question,
    prompt,
    options: [localizeOption(first), localizeOption(second), localizeOption(third)],
    revealFact: fact
      ? {
          ...fact,
          text: majorityRulesPollFactsBg[fact.text] ?? fact.text,
          sourceLabel:
            fact.sourceLabel === 'YouGov · 2023 report'
              ? 'YouGov · доклад от 2023 г.'
              : fact.sourceLabel,
        }
      : undefined,
  }
}
