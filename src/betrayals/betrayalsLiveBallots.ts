import type { BetrayalsLiveRoom } from './betrayalsLiveClient'
import {
  isLiveClarification,
  previousLiveQuestion,
  type LiveHistory,
} from './betrayalsLiveQuestions'
import type { Ballot, Run } from './run'

type PublicTally = {
  day: number
  blind: boolean
  ballots?: readonly Ballot[]
  tally?: Readonly<Record<string, number>>
  anonymousBonus?: boolean
}

export type LiveBallotMemory = {
  humanId: string
  guests: { id: string; name: string; originalName: string }[]
  tables: PublicTally[]
}

export function buildLiveBallotMemory(run: Run, castName: (id: string, name: string) => string) {
  const anonymousMayor = run.ruleset === 'balanced-v2'
  function publicBallots(ballots: readonly Ballot[] | undefined) {
    return anonymousMayor
      ? ballots?.map(({ voterId, targetId }) => ({ voterId, targetId }))
      : ballots
  }
  function publicTally(ballots: readonly Ballot[]) {
    const tally: Record<string, number> = {}
    for (const { targetId, weight } of ballots)
      tally[targetId] = (tally[targetId] ?? 0) + (weight ?? 1)
    return tally
  }
  const tables = new Map<number, PublicTally>(
    (run.investigation?.votes ?? []).map(({ day, ballots }) => [
      day,
      {
        day,
        blind: false,
        ballots: publicBallots(ballots),
        ...(anonymousMayor && {
          tally: publicTally(ballots),
          anonymousBonus: ballots.some(({ weight }) => weight === 2),
        }),
      },
    ])
  )
  const receipt = run.lastTable
  const exit = run.seats.find(({ id }) => id === receipt?.banishedId)?.exit
  if (receipt && exit?.cause === 'banished') {
    const { day } = exit
    if (receipt.blind) tables.set(day, { day, blind: true })
    else {
      tables.set(day, {
        day,
        blind: false,
        ballots: publicBallots(receipt.revealedBallots) ?? tables.get(day)?.ballots,
        tally: receipt.tally,
        ...(anonymousMayor && {
          anonymousBonus:
            receipt.revealedBallots?.some(({ weight }) => weight === 2) ??
            tables.get(day)?.anonymousBonus,
        }),
      })
    }
  }

  return {
    humanId: run.humanId,
    guests: run.seats.map(({ id, name }) => ({ id, name: castName(id, name), originalName: name })),
    tables: [...tables.values()].filter(({ day }) => day <= run.day).sort((a, b) => a.day - b.day),
  } satisfies LiveBallotMemory
}

const ballotTopic = /\b(?:vot(?:e[ds]?|ing)|ballots?|scrutin|voix)\b|voté|глас|вот|бюлетин/iu
const otherBallot =
  /\b(?:(?:at|in|during) (?:the )?conclave|conclave (?:vote|ballot)|(?:night|fire) (?:vote|ballot)|vote to (?:end|keep playing)|au conclave)\b|(?:на|в) конклава|нощ(?:ен|ния) вот/iu
const voterQuestion =
  /\bwho\s+(?:(?:else|actually)\s+)?voted\b|\bqui\s+(?:a|avait)\s+voté|ко[йи]\s+(?:е\s+|са\s+)?гласува/iu
const tallyQuestion =
  /\bhow\s+many\s+votes\s+(?:did|were|went|for|against?)\b|\bcombien\s+de\s+voix\b|колко\s+(?:гласа|гласове)/iu
const speakerVoteQuestion =
  /\b(?:who(?:m)? did you (?:vote|end up voting) (?:for|against)|did you vote (?:for|against))\b|за кого (?:гласува|си гласувал)|(?:pour qui|contre qui) as-tu voté|as-tu voté (?:pour|contre)/iu
const ballotTarget =
  /(?:\bvot(?:ed|es?)\s+(?:(?:were|went|cast)\s+)*(?:for|against?|out|to\s+banish)|voté\s+(?:pour|contre)|voix\s+(?:pour|contre)|(?:гласува\p{L}*|гласа|гласове)\s+(?:за|срещу))\s+([^.!?,;\n]+)/giu
const targetPronoun = /^(?:him|her|them|него|нея|тях|lui|elle|eux)(?![\p{L}\p{M}])/iu
type BallotQuestion = 'voters' | 'tally' | 'speaker-vote'

function asksDirectly(message: string, pattern: RegExp) {
  const question = pattern.exec(message)
  if (!question) return false
  const lead =
    message
      .slice(0, question.index)
      .split(/[.!?,;:\n]/u)
      .at(-1)
      ?.trim() ?? ''
  return (
    !lead ||
    /^(?:(?:so|and|yesterday|today|hier|вчера|днес)\s*)+$/iu.test(lead) ||
    /(?:remember|recall|know|tell me|remind me|souviens|sais|rappelle|помниш|знаеш|кажи|припомни)\s*$/iu.test(
      lead
    )
  )
}

function ballotQuestion(message: string): BallotQuestion | undefined {
  if (otherBallot.test(message)) return
  if (asksDirectly(message, voterQuestion)) return 'voters'
  if (asksDirectly(message, tallyQuestion)) return 'tally'
  if (asksDirectly(message, speakerVoteQuestion)) return 'speaker-vote'
}

function namedGuest(memory: LiveBallotMemory, text: string, prefixOnly = false) {
  const prefix = prefixOnly ? '^' : '(?:^|[^\\p{L}\\p{M}\\p{N}_])'
  const matches = memory.guests.flatMap((guest) =>
    [guest.name, guest.originalName].flatMap((alias) => {
      if (!alias) return []
      const escaped = alias.normalize().replace(/[.*+?^{}()|[\]\\$]/g, '\\$&')
      const match = new RegExp(prefix + escaped + '(?![\\p{L}\\p{M}\\p{N}_])', 'iu').exec(text)
      return match ? [{ guest, index: match.index, length: alias.length }] : []
    })
  )
  return matches.sort((a, b) => a.index - b.index || b.length - a.length)[0]?.guest
}

function statedDay(message: string, today: number) {
  const explicit = /(?:\bday|\bjour|ден)\s+(\d{1,2})\b/iu.exec(message)
  if (explicit) return Number(explicit[1])
  if (/\b(?:yesterday|last night|hier)\b|вчера/iu.test(message)) return today - 1
  if (/\b(?:today|tonight)\b|aujourd['’]hui|ce soir|днес|тази вечер/iu.test(message)) return today
  if (/\b(?:last|latest|most recent)\s+(?:round table|vote|ballot)\b/iu.test(message))
    return 'latest'
}

function findTable(memory: LiveBallotMemory, day?: number | 'latest') {
  const { tables } = memory
  return typeof day === 'number' ? tables.find((table) => table.day === day) : tables.at(-1)
}

export function liveBallotContext(room: BetrayalsLiveRoom, history: LiveHistory, message: string) {
  const memory = room.ballotMemory
  if (!memory) return ''
  const rule =
    'Use official Round Table records for claims about past banishment votes. Earlier dialogue, plans and guesses are unconfirmed.'
  if (otherBallot.test(message)) return rule
  const previous = previousLiveQuestion(history, room.day)
  const direct = ballotTopic.test(message)
  const followsBallot = isLiveClarification(message) && ballotQuestion(previous)
  if (!direct && !followsBallot) return rule
  const day =
    statedDay(message, room.day) ??
    (ballotQuestion(previous) ? statedDay(previous, room.day) : undefined)
  const table = findTable(memory, day)
  if (!table || table.blind || (!table.ballots && !table.tally))
    return rule + ' No public voter names are available for the requested ballot.'

  const names = new Map(memory.guests.map(({ id, name }) => [id, name]))
  const votes = new Map<string, string[]>()
  for (const { voterId, targetId, weight } of table.ballots ?? []) {
    const voter = names.get(voterId)
    if (!voter) continue
    const list = votes.get(targetId) ?? []
    list.push(voter + (weight === 2 ? ' (2 votes)' : ''))
    votes.set(targetId, list)
  }
  const tally = Object.entries(table.tally ?? {})
    .map(([id, count]) => `${names.get(id)} ${count}`)
    .join(', ')
  const record = [...votes]
    .map(([target, voters]) => `${names.get(target)} <- ${voters.join(', ')}`)
    .join(' | ')
  return [
    rule,
    `Official Round Table ballot for Day ${table.day}.`,
    record && `Target <- recorded voters: ${record}.`,
    tally && `Totals: ${tally}.`,
    table.anonymousBonus &&
      'The extra vote is anonymous. Never identify its owner from these records.',
  ]
    .filter(Boolean)
    .join(' ')
}

const ballotReplyCopy = {
  en: {
    secret: 'That was a secret ballot. The names stayed private.',
    unavailable: "I don't have a public record with those vote details.",
    clarify: 'Whose votes do you want me to check?',
    anonymous: 'The extra vote was anonymous.',
    player: 'you',
    speaker: 'me',
    count: (day: number, name: string, count: number) =>
      `On Day ${day}, ${name} got ${count} ${count === 1 ? 'vote' : 'votes'}.`,
    voters: (day: number, name: string, voters: string) =>
      `On Day ${day}, the votes for ${name} came from ${voters}.`,
    speakerVote: (day: number, name: string) => `On Day ${day}, I voted for ${name}.`,
  },
  bg: {
    anonymous: 'Допълнителният глас беше анонимен.',
    secret: 'Това гласуване беше тайно. Имената останаха скрити.',
    unavailable: 'Мога да се опра само на обявените гласове. За това гласуване нямам запис.',
    clarify: 'За кого да проверя гласовете?',
    player: 'теб',
    speaker: 'мен',
    count: (day: number, name: string, count: number) =>
      `На ден ${day} за ${name} имаше ${count} ${count === 1 ? 'глас' : 'гласа'}.`,
    voters: (day: number, name: string, voters: string) =>
      `На ден ${day} гласовете за ${name} дойдоха от ${voters}.`,
    speakerVote: (day: number, name: string) => `На ден ${day} гласувах за ${name}.`,
  },
  fr: {
    anonymous: 'La voix supplémentaire était anonyme.',
    secret: 'Le scrutin était secret. Les noms sont restés confidentiels.',
    unavailable: 'Je me fie aux votes révélés. Je n’ai pas le relevé de ce scrutin.',
    clarify: 'Pour qui dois-je vérifier les votes ?',
    player: 'toi',
    speaker: 'moi',
    count: (day: number, name: string, count: number) =>
      `Au jour ${day}, ${name} a reçu ${count} voix.`,
    voters: (day: number, name: string, voters: string) =>
      `Au jour ${day}, les voix contre ${name} venaient de ${voters}.`,
    speakerVote: (day: number, name: string) => `Au jour ${day}, j’ai voté contre ${name}.`,
  },
} as const

export function answerLiveSpeakerBallot(
  room: BetrayalsLiveRoom,
  speakerId: string,
  day?: number | 'latest'
) {
  const memory = room.ballotMemory
  if (!memory) return
  const table = findTable(memory, day)
  if (!table) return
  const copy = ballotReplyCopy[room.locale]
  if (table.blind) return copy.secret
  const vote = table.ballots?.find(({ voterId }) => voterId === speakerId)
  const target = memory.guests.find(({ id }) => id === vote?.targetId)
  return target ? copy.speakerVote(table.day, target.name) : copy.unavailable
}

export function answerLiveBallotQuestion(
  room: BetrayalsLiveRoom,
  history: LiveHistory,
  message: string,
  speakerId: string
) {
  const memory = room.ballotMemory
  if (!memory) return
  const previous = previousLiveQuestion(history, room.day)
  const direct = ballotQuestion(message)
  const earlier = ballotQuestion(previous)
  if (!direct && (!earlier || !isLiveClarification(message))) return

  const question = direct ? message : previous
  const day = statedDay(message, room.day) ?? (earlier ? statedDay(previous, room.day) : undefined)
  const copy = ballotReplyCopy[room.locale]
  if ((direct ?? earlier) === 'speaker-vote') {
    return answerLiveSpeakerBallot(room, speakerId, day) ?? copy.unavailable
  }
  const asksForVoters =
    direct === 'voters' ||
    (!direct &&
      (/\b(?:who|names|qui|noms)\b|ко[йи]|кого|имената/iu.test(message) ||
        (earlier === 'voters' && !/\b(?:how many|combien)\b|колко/iu.test(message))))

  const table = findTable(memory, day)
  if (!table) return copy.unavailable
  if (table.blind) return copy.secret

  const refs = [...question.normalize().matchAll(ballotTarget)].map((match) => match[1])
  const latestRef = refs.at(-1)
  const pronoun = latestRef?.split(/\s+/)[0].toLowerCase()
  const guestId =
    pronoun && ['me', 'мен', 'moi'].includes(pronoun)
      ? memory.humanId
      : pronoun && ['you', 'теб', 'toi'].includes(pronoun)
        ? speakerId
        : undefined
  const target =
    (guestId ? memory.guests.find(({ id }) => id === guestId) : undefined) ??
    refs
      .reverse()
      .map((ref) => namedGuest(memory, ref, true))
      .find(Boolean) ??
    (!latestRef && (direct ?? earlier) === 'tally'
      ? namedGuest(memory, question.slice(tallyQuestion.exec(question)?.index ?? 0).normalize())
      : undefined) ??
    (latestRef && targetPronoun.test(latestRef)
      ? [...previous.normalize().matchAll(ballotTarget)]
          .reverse()
          .map((match) => namedGuest(memory, match[1], true))
          .find(Boolean)
      : undefined)
  if (!target) return copy.clarify

  const ballots = table.ballots?.filter(({ targetId }) => targetId === target.id) ?? []
  const ballotCount = ballots.reduce((sum, { weight }) => sum + (weight ?? 1), 0)
  const count = table.tally?.[target.id] ?? ballotCount
  if (
    (!table.ballots && !table.tally) ||
    (asksForVoters &&
      (!table.ballots ||
        (count !== ballotCount && !(table.anonymousBonus && count === ballotCount + 1))))
  )
    return copy.unavailable
  if (!asksForVoters || !count) return copy.count(table.day, target.name, count)

  const names = new Map(memory.guests.map(({ id, name }) => [id, name]))
  names.set(memory.humanId, copy.player)
  names.set(speakerId, copy.speaker)
  const voters = new Intl.ListFormat(room.locale).format(
    ballots.flatMap(({ voterId }) => {
      const name = names.get(voterId)
      return name ? [name] : []
    })
  )
  if (!voters) return copy.unavailable
  return (
    copy.voters(table.day, target.name, voters) +
    (table.anonymousBonus && count > ballotCount ? ' ' + copy.anonymous : '')
  )
}
