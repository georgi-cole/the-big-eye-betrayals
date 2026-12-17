import { buildLiveBallotMemory } from './betrayalsLiveBallots'
import type { BetrayalsLiveRoom } from './betrayalsLiveClient'
import { describeBetrayalsLiveSpeaker } from './betrayalsLivePrivate'
import type { CinematicCastMember } from './CinematicScene'
import type { formatInvestigationMessage } from './investigationRecords'
import type { ConclaveView } from './night'
import { relationship } from './perception'
import type { Run } from './run'
import { tableDiscussion, tableDiscussionOpen } from './table'

type CastName = (id: string, fallback: string) => string
type LiveLocale = BetrayalsLiveRoom['locale']

const speakerLimit = 3

export function buildBetrayalsLiveTableRoom(
  run: Run,
  locale: LiveLocale,
  t: typeof formatInvestigationMessage,
  castName: CastName
): BetrayalsLiveRoom | undefined {
  if (!tableDiscussionOpen(run)) return
  const living = run.seats.filter(({ exit }) => !exit)
  const human = living.find(({ id }) => id === run.humanId)
  if (!human) return

  const cast = new Map(living.map(({ id, name }) => [id, castName(id, name)]))
  const publicRelations = run.social.filter(
    ({ kind }) => kind === 'table-pressure' || kind === 'live-table'
  )
  const tableGuests = living
    .filter(({ id }) => id !== human.id)
    .map(({ id, name }) => {
      const displayName = cast.get(id) ?? name
      const { bond } = relationship(publicRelations, id, human.id)
      const stance =
        bond >= 0.1
          ? 'You have some public rapport with the player.'
          : bond <= -0.1
            ? 'Your public exchanges with the player have been tense.'
            : ''
      return {
        id,
        name: displayName,
        context: [stance, describeBetrayalsLiveSpeaker(id)].filter(Boolean).join(' '),
        ...(displayName !== name && { aliases: [name] }),
      }
    })
  const guestsById = new Map(tableGuests.map((guest) => [guest.id, guest]))
  const discussion = tableDiscussion(run, t)
  const speakers = Array.from(
    new Set([...discussion.map(({ speakerId }) => speakerId), ...cast.keys()])
  )
    .flatMap((id) => {
      const guest = guestsById.get(id)
      return guest ? [guest] : []
    })
    .slice(0, speakerLimit)
  if (!speakers.length) return

  const openingSpeakers = new Set(speakers.map(({ id }) => id))
  const opening = discussion
    .filter(({ speakerId }) => openingSpeakers.has(speakerId))
    .slice(0, 2)
    .map(({ speakerId, argument }) => ({ speakerId, text: argument.slice(0, 280).trim() }))
  return {
    seasonId: run.id,
    day: run.day,
    room: 'table',
    scope: `round-table:${run.day}`,
    locale,
    speakers,
    tableGuests,
    opening,
    ballotMemory: buildLiveBallotMemory(run, castName),
    context: [
      `The living guests are debating who to banish. The player is ${cast.get(human.id)}.`,
      `Guests still in the castle: ${[...cast.values()].join(', ')}.`,
      'Guests may question or dispute each other. Treat opinions and accusations as uncertain. The ballot is separate from the discussion.',
    ].join('\n'),
  }
}

export function buildBetrayalsLiveConclaveRoom(
  run: Run,
  conclave: ConclaveView | null,
  visibleGuests: readonly CinematicCastMember[],
  locale: LiveLocale,
  castName: CastName
): BetrayalsLiveRoom | undefined {
  if (run.phase !== 'night' || !conclave?.discussion.length || conclave.sealed || conclave.runoff)
    return
  const human = visibleGuests.find(({ id, concealed }) => id === run.humanId && !concealed)
  if (!human) return

  const speakers = visibleGuests
    .filter(({ id }) => id !== human.id)
    .slice(0, speakerLimit)
    .map(({ id, name, concealed }) => ({
      id,
      name,
      context: concealed
        ? 'A guarded hooded guest. Keep your identity concealed and speak cautiously.'
        : describeBetrayalsLiveSpeaker(id),
    }))
  if (!speakers.length) return

  const allowedIds = new Set(speakers.map(({ id }) => id))
  const briefing = conclave.discussion
    .filter(({ speakerId }) => allowedIds.has(speakerId))
    .slice(0, 4)
    .map(({ speakerName, argument }) => `${speakerName}: ${argument}`)
  const targets = new Set(conclave.targetIds)
  const shortlist = run.seats
    .filter(({ id, exit }) => targets.has(id) && !exit)
    .map(({ id, name }) => castName(id, name))
  return {
    seasonId: run.id,
    day: run.day,
    room: 'conclave',
    scope: `conclave:${run.day}`,
    locale,
    speakers,
    context: [
      `The private Conclave is weighing its Night nomination. The player is ${human.name}.`,
      `Eligible nominees: ${shortlist.join(', ')}.`,
      'Betrayers can debate nominees and the risk of a Night Shield. Keep guesses and secondhand reports uncertain. Hooded identities are unknown. The actual choice is made on the ballot.',
      ...briefing,
    ].join('\n'),
  }
}
