import type { BetrayalsLiveLine } from './betrayalsLiveClient'

export type LiveHistory = readonly (BetrayalsLiveLine & { day?: number })[]

export function isLiveClarification(message: string) {
  return /^(?:(?:and|but|so|et|mais|alors|а|и|но)[,\s]+)*(?:who(?: exactly| were they)?|which (?:one|guest|names)|names(?: please)?|how many(?: votes)?|still|are you sure|what(?: exactly| do you mean)?|huh|кой(?: точно)?|кои(?: точно)?|кого(?: точно)?|имената|колко(?: гласа)?|още ли|какво(?: точно)?|qui(?: exactement)?|quels noms|combien(?: de voix)?|toujours|quoi)[\s?.!…]*$/iu.test(
    message.trim()
  )
}

export function previousLiveQuestion(history: LiveHistory, day: number) {
  let turns = 0
  for (const line of [...history].reverse()) {
    if (line.fromOpener || (line.day !== undefined && line.day !== day)) break
    if (line.speakerId !== 'player') continue
    if (++turns > 5) break
    if (!isLiveClarification(line.text)) return line.text
  }
  return ''
}
