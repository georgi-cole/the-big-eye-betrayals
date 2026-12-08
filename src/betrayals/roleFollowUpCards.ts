import type { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { RoleCoordinationMove, roleFollowUpFor } from './roleCoordination'
import type { RoleStrategyId, RoleStrategyIdea } from './roleStrategyRules'

type FollowUp = NonNullable<ReturnType<typeof roleFollowUpFor>>
type Translate = ReturnType<typeof useBetrayalsLanguage>['t']
export type RoleActionId =
  | 'answer-extrasense-question'
  | 'share-extrasense-reading'
  | 'request-doctor-ward'
  | `role-strategy:${RoleStrategyId}`
type RoleCard = {
  id: RoleActionId
  title: string
  description: string
  category: 'strategic'
  icon: string
  strategy?: RoleStrategyIdea
}

export function isRoleFollowUpAction(id: string | undefined): id is RoleActionId {
  return (
    id === 'answer-extrasense-question' ||
    id === 'share-extrasense-reading' ||
    id === 'request-doctor-ward' ||
    id?.startsWith('role-strategy:') === true
  )
}

export function roleFollowUpCards(
  followUp: FollowUp,
  contact: string,
  name: (id: string) => string,
  t: Translate
): RoleCard[] {
  const { question, readings, wardTargets, strategies } = followUp
  const cards: RoleCard[] = []
  if (question)
    cards.push({
      id: 'answer-extrasense-question',
      title: 'Answer Extrasense question',
      description: t(
        question.suggestsCheck
          ? '{contact} suggests checking {guest} next Night.'
          : '{contact} asks whether you have checked {guest}.',
        { contact, guest: name(question.targetId) }
      ),
      category: 'strategic',
      icon: '✧',
    })
  if (readings.length)
    cards.push({
      id: 'share-extrasense-reading',
      title: 'Share Extrasense reading',
      description: 'Choose a guest you checked and tell this contact what you found.',
      category: 'strategic',
      icon: '🔎',
    })
  if (wardTargets.length)
    cards.push({
      id: 'request-doctor-ward',
      title: 'Ask for protection',
      description: t('{contact} claimed to be the Doctor. They decide whom to protect.', {
        contact,
      }),
      category: 'strategic',
      icon: '🛡️',
    })
  return [
    ...cards,
    ...strategies.map(
      (strategy): RoleCard => ({
        id: `role-strategy:${strategy.id}`,
        title: strategy.title,
        description: strategy.description,
        category: 'strategic',
        icon: '✧',
        strategy,
      })
    ),
  ]
}

type RoleChoice = { label: string; move: RoleCoordinationMove }

function readingResult(hasRole: boolean) {
  return hasRole ? 'Has a Castle Role' : 'No Castle Role detected'
}

export function roleReplyChoices(question: NonNullable<FollowUp['question']>): RoleChoice[] {
  const reply: RoleChoice = question.latest
    ? {
        label: readingResult(question.latest.hasRole),
        move: { kind: 'answer-reading', answer: 'share' },
      }
    : question.suggestsCheck
      ? { label: 'Keep it in mind', move: { kind: 'answer-reading', answer: 'consider' } }
      : { label: "I haven't checked", move: { kind: 'answer-reading', answer: 'unchecked' } }
  return [reply, { label: 'Pass', move: { kind: 'answer-reading', answer: 'pass' } }]
}

export function roleReadingChoices(
  readings: FollowUp['readings'],
  target: string | undefined
): RoleChoice[] {
  const byResult = new Map<boolean, RoleChoice>()
  for (const { day, targetId, hasRole } of readings) {
    if (targetId !== target || byResult.has(hasRole)) continue
    byResult.set(hasRole, {
      label: readingResult(hasRole),
      move: { kind: 'share-reading', night: day },
    })
  }
  return [...byResult.values()]
}
