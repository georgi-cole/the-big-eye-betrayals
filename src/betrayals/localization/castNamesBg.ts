import type { Contestant } from '../run'

const namesBg: ReadonlyMap<string, string> = new Map([
  ['aria', 'Ария'],
  ['ash', 'Аш'],
  ['bea', 'Беа'],
  ['blue', 'Блу'],
  ['dex', 'Декс'],
  ['echo', 'Ехо'],
  ['finn', 'Фин'],
  ['ivy', 'Айви'],
  ['jax', 'Джакс'],
  ['kai', 'Кай'],
  ['kian', 'Киан'],
  ['lux', 'Лукс'],
  ['mimi', 'Мими'],
  ['nico', 'Нико'],
  ['noa', 'Ноа'],
  ['nova', 'Нова'],
  ['pax', 'Пакс'],
  ['quinn', 'Куин'],
  ['rae', 'Рей'],
  ['remy', 'Реми'],
  ['rey', 'Рей Сантос'],
  ['rune', 'Рун'],
  ['sol', 'Сол'],
  ['vee', 'Ви'],
  ['zed', 'Зед'],
])

export function betrayalsCastNames(seats: readonly Contestant[], humanId: string) {
  const byId = new Map<string, string>()
  const byName = new Map<string, string>()
  for (const { id, name } of seats) {
    if (id === humanId) continue
    const localized = namesBg.get(id)
    if (!localized) continue
    byId.set(id, localized)
    byName.set(name, localized)
  }
  // Saved prose has names but no IDs. Leave an ambiguous alias as it was authored.
  const human = seats.find(({ id }) => id === humanId)
  if (human) byName.delete(human.name)
  return { byId, byName }
}

export type BetrayalsCastNames = ReturnType<typeof betrayalsCastNames>
