export const BETRAYALS_SOCIAL_RECHARGE_PLACEMENT = 'betrayals_social_energy_recharge'
export const BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT = 3

export type DailyAdUsage = string | { date: string; count: number }

export function adUsageDay() {
  return new Date().toISOString().slice(0, 10)
}

export function adUsesOnDate(usage: DailyAdUsage | undefined, date: string) {
  if (typeof usage === 'string') return usage === date ? 1 : 0
  if (usage?.date !== date || !Number.isSafeInteger(usage.count)) return 0
  return Math.max(0, usage.count)
}
