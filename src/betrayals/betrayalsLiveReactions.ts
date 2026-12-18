import type { LiveTableReaction } from './run'

// Explicit cues cover the local preview while a gateway without reaction metadata is connected.
const cues: ReadonlyArray<[LiveTableReaction, RegExp]> = [
  [
    'disruptive',
    /^(?:everyone shut up|nobody else gets to talk|all of you shut up|shut up everyone|всички млъкнете|млъквайте всички|taisez-vous tous|personne d'autre ne parle)/iu,
  ],
  [
    'hostile',
    /^(?:(?:you(?:'re| are) (?:such |an? )?)?(?:idiot|moron|piece of trash)(?!\p{L})|you(?:'re| are) (?:stupid|pathetic|useless)(?!\p{L})|shut up(?!\p{L})|млъкни|ти си (?:идиот|глупак|жалък|жалка)|t(?:'es|u es) (?:un |une )?(?:idiot|imbécile)|ferme-la)/iu,
  ],
  [
    'reconciling',
    /^(?:i(?:'m| am) sorry|i owe you an apology|i take (?:that|it) back|извинявай|съжалявам|прости ми|pardon|je suis désolé|je m'excuse)/iu,
  ],
  [
    'supportive',
    /^(?:i trust|i believe (?:you|what (?:he|she|they) said)|i(?:'ll| will) (?:back|stand by|defend)|i won't vote (?:for|against)|доверявам се|вярвам ти|ще (?:те защитя|подкрепя)|je (?:te crois|te fais confiance|vais défendre))/iu,
  ],
  [
    'challenging',
    /^(?:i suspect|i think .+ (?:is|might be) (?:a |the )?betrayer|i(?:'m going to| will) vote (?:for|against)|моите подозрения са|подозирам|мисля,? че .+ е предател|je (?:soupçonne|vais voter contre))/iu,
  ],
]

export function explicitLiveReaction(message: string, addressedName?: string) {
  let spoken = message.trim().replaceAll('’', "'")
  if (addressedName) {
    const name = addressedName.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&')
    spoken = spoken.replace(new RegExp('^@?' + name + '\\s*[,!:]\\s*', 'iu'), '')
    spoken = spoken.replace(new RegExp('^' + name + '\\s+is\\s+', 'iu'), 'you are ')
    spoken = spoken.replace(new RegExp('^' + name + '\\s+е\\s+', 'iu'), 'ти си ')
    spoken = spoken.replace(new RegExp('^' + name + '\\s+est\\s+', 'iu'), 'tu es ')
  }
  if (/\b(?:just kidding|only joking|teasing you)\b|само се шегувам|je plaisante/iu.test(spoken))
    return
  return cues.find(([, pattern]) => pattern.test(spoken))?.[0]
}
