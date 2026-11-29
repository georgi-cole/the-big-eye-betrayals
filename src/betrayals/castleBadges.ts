import type { ComponentProps } from 'react'
import type { CastSigil } from './CastSigil'
import type { BetrayalsRewardCode, BetrayalsRewardEvent } from './economy'
import type { BetrayalsWallet } from './profileWallet'

export type BetrayalsMilestones = {
  runId: string
  dayReached: number
  won: boolean
  rewards: readonly BetrayalsRewardEvent[]
}

export type CastleBadgeIcon = ComponentProps<typeof CastSigil>['kind'] | 'trophy'
export type BadgeText = readonly [english: string, bulgarian: string]

type Badge = {
  id: string
  name: BadgeText
  requirement: BadgeText
  icon: CastleBadgeIcon
  target: number
  progress: number
}

type BadgeGroup = { name: BadgeText; badges: Badge[] }

type SeasonTotals = Map<string, number>

const rewardReceipt = /^betrayals:(.+):reward:(?:day:\d+:)?([a-z-]+)(?::\d+)?$/

export function buildCastleBadgeCase(
  milestones: BetrayalsMilestones | undefined,
  wallet: BetrayalsWallet | undefined
) {
  const receipts = new Set([
    ...(wallet?.recordedTransactionIds ?? []),
    ...(wallet?.transactions ?? [])
      .filter(({ source }) => source === 'season_reward')
      .map(({ id }) => id),
    ...(milestones?.rewards ?? []).map(({ id }) => id),
  ])
  // Older saves may hold a victory in the season result without an economy receipt.
  if (milestones?.won) receipts.add(`betrayals:${milestones.runId}:reward:season-winner`)

  const totals: SeasonTotals = new Map()
  const seasons = new Map<string, SeasonTotals>()
  for (const receipt of receipts) {
    const match = rewardReceipt.exec(receipt)
    if (!match) continue
    const [, seasonId, code] = match
    const season = seasons.get(seasonId) ?? new Map<string, number>()
    season.set(code, (season.get(code) ?? 0) + 1)
    seasons.set(seasonId, season)
    totals.set(code, (totals.get(code) ?? 0) + 1)
  }

  const count = (code: BetrayalsRewardCode) => totals.get(code) ?? 0
  const bestSeason = (code: BetrayalsRewardCode) =>
    [...seasons.values()].reduce((best, season) => Math.max(best, season.get(code) ?? 0), 0)
  const challenges =
    count('immunity-played') + count('safety-played') + count('final-challenge-played')
  const social = count('social-action')
  const nights = count('survived-night')
  const shields = count('safety-win')
  const immunities = count('immunity-win')
  const finales = count('finalist')
  const finalWins = count('final-challenge-win')
  const victories = count('season-winner')
  const bestImmunities = bestSeason('immunity-win')
  const bestNights = bestSeason('survived-night')
  const sovereignSeasons = [...seasons.values()].filter(
    (season) =>
      season.has('season-winner') &&
      season.has('final-challenge-win') &&
      (season.get('immunity-win') ?? 0) >= 4
  ).length

  const groups: BadgeGroup[] = [
    {
      name: ['First steps', 'Първи стъпки'],
      badges: [
        {
          id: 'enter',
          name: ['Enter the castle', 'Добре дошли в замъка'],
          requirement: ['Start a season.', 'Започни сезон.'],
          icon: 'banished',
          target: 1,
          progress: Number(Boolean(milestones) || seasons.size > 0),
        },
        {
          id: 'first-conversation',
          name: ['First conversation', 'Първи разговор'],
          requirement: [
            'Earn credit for one social action.',
            'Направи един ход за награда в „Общуване“.',
          ],
          icon: 'night',
          target: 1,
          progress: social,
        },
        {
          id: 'first-trial',
          name: ['First trial', 'Първо изпитание'],
          requirement: ['Complete a challenge.', 'Завърши едно изпитание.'],
          icon: 'public',
          target: 1,
          progress: challenges,
        },
        {
          id: 'first-dawn',
          name: ['First dawn', 'Първа зора'],
          requirement: ['Survive one night.', 'Преживей първата нощ.'],
          icon: 'loyal',
          target: 1,
          progress: Math.max(nights, Number((milestones?.dayReached ?? 0) >= 2)),
        },
        {
          id: 'immune',
          name: ['Immune', 'Под имунитет'],
          requirement: ['Win immunity once.', 'Спечели имунитет веднъж.'],
          icon: 'immunity',
          target: 1,
          progress: immunities,
        },
        {
          id: 'night-shield',
          name: ['Night Shield', 'Нощен щит'],
          requirement: ['Win one Night Shield.', 'Спечели един нощен щит.'],
          icon: 'shield-night',
          target: 1,
          progress: shields,
        },
      ],
    },
    {
      name: ['Castle regular', 'Обитатели на замъка'],
      badges: [
        {
          id: 'familiar-face',
          name: ['Familiar face', 'Познато лице'],
          requirement: [
            'Earn credit for 12 social actions.',
            'Направи 12 хода за награда в „Общуване“.',
          ],
          icon: 'night',
          target: 12,
          progress: social,
        },
        {
          id: 'trial-regular',
          name: ['Trial regular', 'Редовен състезател'],
          requirement: ['Complete 6 challenges.', 'Завърши 6 изпитания.'],
          icon: 'public',
          target: 6,
          progress: challenges,
        },
        {
          id: 'candlekeeper',
          name: ['Candlekeeper', 'Пазител на светлината'],
          requirement: ['Survive 5 nights.', 'Преживей 5 нощи.'],
          icon: 'loyal',
          target: 5,
          progress: nights,
        },
        {
          id: 'double-cover',
          name: ['Double cover', 'Двойна защита'],
          requirement: ['Win 2 Night Shields.', 'Спечели 2 нощни щита.'],
          icon: 'shield-night',
          target: 2,
          progress: shields,
        },
        {
          id: 'crown-collector',
          name: ['Crown collector', 'Колекционер на корони'],
          requirement: ['Win immunity 3 times.', 'Спечели имунитет 3 пъти.'],
          icon: 'immunity',
          target: 3,
          progress: immunities,
        },
        {
          id: 'finalist',
          name: ['Finalist', 'На финала'],
          requirement: ['Reach your first finale.', 'Стигни до първия си финал.'],
          icon: 'public',
          target: 1,
          progress: finales,
        },
      ],
    },
    {
      name: ['Inner circle', 'Вътрешният кръг'],
      badges: [
        {
          id: 'trusted-voice',
          name: ['Trusted voice', 'Глас на доверие'],
          requirement: [
            'Earn credit for 40 social actions.',
            'Направи 40 хода за награда в „Общуване“.',
          ],
          icon: 'night',
          target: 40,
          progress: social,
        },
        {
          id: 'three-crowns',
          name: ['Three crowns', 'Три корони'],
          requirement: [
            'Win immunity 3 times in one season.',
            'Спечели имунитет 3 пъти в един сезон.',
          ],
          icon: 'immunity',
          target: 3,
          progress: bestImmunities,
        },
        {
          id: 'outlast-the-dark',
          name: ['Outlast the dark', 'Отвъд мрака'],
          requirement: ['Survive 8 nights in one season.', 'Преживей 8 нощи в един сезон.'],
          icon: 'loyal',
          target: 8,
          progress: bestNights,
        },
        {
          id: 'final-trial-winner',
          name: ['Final trial winner', 'Победа във финалното изпитание'],
          requirement: ['Win a final challenge.', 'Спечели едно финално изпитание.'],
          icon: 'immunity',
          target: 1,
          progress: finalWins,
        },
        {
          id: 'returning-finalist',
          name: ['Returning finalist', 'Отново на финала'],
          requirement: ['Reach 3 finales.', 'Стигни до 3 финала.'],
          icon: 'public',
          target: 3,
          progress: finales,
        },
        {
          id: 'champion',
          name: ['Castle champion', 'Шампион на замъка'],
          requirement: ['Win your first season.', 'Спечели първия си сезон.'],
          icon: 'trophy',
          target: 1,
          progress: victories,
        },
      ],
    },
    {
      name: ['Castle elite', 'Елитът на замъка'],
      badges: [
        {
          id: 'confidant',
          name: ['Castle confidant', 'Довереник на замъка'],
          requirement: [
            'Earn credit for 100 social actions.',
            'Направи 100 хода за награда в „Общуване“.',
          ],
          icon: 'night',
          target: 100,
          progress: social,
        },
        {
          id: 'master-of-trials',
          name: ['Master of trials', 'Майстор на изпитанията'],
          requirement: ['Complete 30 challenges.', 'Завърши 30 изпитания.'],
          icon: 'public',
          target: 30,
          progress: challenges,
        },
        {
          id: 'unbroken-guard',
          name: ['Unbroken guard', 'Непробиваема защита'],
          requirement: [
            'Win immunity 6 times in one season.',
            'Спечели имунитет 6 пъти в един сезон.',
          ],
          icon: 'immunity',
          target: 6,
          progress: bestImmunities,
        },
        {
          id: 'midnight-veteran',
          name: ['Midnight veteran', 'Ветеран на полунощта'],
          requirement: ['Survive 30 nights.', 'Преживей 30 нощи.'],
          icon: 'loyal',
          target: 30,
          progress: nights,
        },
        {
          id: 'first-among-finalists',
          name: ['First among finalists', 'Начело на финалистите'],
          requirement: ['Win 4 final challenges.', 'Спечели 4 финални изпитания.'],
          icon: 'immunity',
          target: 4,
          progress: finalWins,
        },
        {
          id: 'crowned-again',
          name: ['Crowned again', 'С корона отново'],
          requirement: ['Win 3 seasons.', 'Спечели 3 сезона.'],
          icon: 'trophy',
          target: 3,
          progress: victories,
        },
      ],
    },
    {
      name: ['Castle legend', 'Легенди на замъка'],
      badges: [
        {
          id: 'keeper-of-night',
          name: ['Keeper of the night', 'Пазител на нощта'],
          requirement: ['Survive 75 nights.', 'Преживей 75 нощи.'],
          icon: 'loyal',
          target: 75,
          progress: nights,
        },
        {
          id: 'shieldmaster',
          name: ['Shieldmaster', 'Майстор на щитовете'],
          requirement: ['Win 20 Night Shields.', 'Спечели 20 нощни щита.'],
          icon: 'shield-night',
          target: 20,
          progress: shields,
        },
        {
          id: 'crown-regent',
          name: ['Crown regent', 'Повелител на короните'],
          requirement: ['Win immunity 30 times.', 'Спечели имунитет 30 пъти.'],
          icon: 'immunity',
          target: 30,
          progress: immunities,
        },
        {
          id: 'finale-fixture',
          name: ['Finale fixture', 'Ветеран на финалите'],
          requirement: ['Reach 12 finales.', 'Стигни до 12 финала.'],
          icon: 'public',
          target: 12,
          progress: finales,
        },
        {
          id: 'dynasty',
          name: ['Castle dynasty', 'Династия на замъка'],
          requirement: ['Win 10 seasons.', 'Спечели 10 сезона.'],
          icon: 'trophy',
          target: 10,
          progress: victories,
        },
        {
          id: 'sovereign',
          name: ['Sovereign', 'Властелин на замъка'],
          requirement: [
            'Win 2 seasons with at least 4 immunities and a final challenge win in each.',
            'Спечели 2 сезона с поне 4 имунитета и победа във финалното изпитание във всеки от тях.',
          ],
          icon: 'trophy',
          target: 2,
          progress: sovereignSeasons,
        },
      ],
    },
  ]

  return { groups, stats: { victories, nights, immunities, finales } }
}
