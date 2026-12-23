import { dialogueText } from './dialogue.mjs'

const rooms = ['private', 'table', 'conclave', 'alliance']
const identifier = /^[a-z\d._:-]+$/i
export const maxRequestBytes = 16_384

function activeGuestCount(value) {
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : 8
}

function validId(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength && identifier.test(value)
}

export function parseBetrayalsDialogueRequest(input) {
  if (!input || typeof input !== 'object') return null
  const { seasonId, requestId, day, room, locale, initiative, afterVote } = input
  if (
    !validId(seasonId, 128) ||
    !validId(requestId, 128) ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 1000 ||
    !rooms.includes(room) ||
    !['en', 'bg', 'fr'].includes(locale) ||
    (initiative !== undefined &&
      (initiative !== true || (room !== 'conclave' && room !== 'table'))) ||
    (afterVote !== undefined && (afterVote !== true || room !== 'private'))
  ) {
    return null
  }
  const message = dialogueText(input.message, undefined, initiative === true)
  const context = dialogueText(input.context, 1200, true)
  if (message === null || context === null || (initiative && message !== '')) return null
  if (
    !Array.isArray(input.speakers) ||
    input.speakers.length < 1 ||
    input.speakers.length > (room === 'private' ? 1 : 3) ||
    !Array.isArray(input.history) ||
    input.history.length > 8
  ) {
    return null
  }
  const seen = new Set()
  const speakers = []
  for (const speaker of input.speakers) {
    const id = speaker?.id
    const name = dialogueText(speaker?.name, 80)
    const character = dialogueText(speaker?.context, 800, true)
    if (!validId(id, 96) || id === 'player' || !name || character === null || seen.has(id))
      return null
    seen.add(id)
    speakers.push({ id, name, context: character })
  }
  const history = []
  for (const line of input.history) {
    const speakerId = line?.speakerId
    const text = dialogueText(line?.text)
    if (
      !validId(speakerId, 96) ||
      !text ||
      (room === 'private' && speakerId !== 'player' && !seen.has(speakerId))
    ) {
      return null
    }
    history.push({ speakerId, text })
  }
  return {
    seasonId,
    requestId,
    day,
    room,
    locale,
    activeGuests: activeGuestCount(input.activeGuests),
    canSpendEnergy: typeof input.canSpendEnergy === 'boolean' ? input.canSpendEnergy : null,
    message,
    speakers,
    history,
    context,
    initiative: initiative === true,
    ...(afterVote === true && { afterVote }),
  }
}

export function parseBetrayalsUsageQuery(params) {
  const seasonId = params.get('seasonId')
  const day = Number(params.get('day'))
  const room = params.get('room')
  if (
    !validId(seasonId, 128) ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 1000 ||
    !rooms.includes(room)
  ) {
    return null
  }
  return {
    seasonId,
    day,
    room,
    activeGuests: activeGuestCount(Number(params.get('activeGuests'))),
    canSpendEnergy: params.has('canSpendEnergy') ? params.get('canSpendEnergy') === 'true' : null,
    afterVote: room === 'private' && params.get('afterVote') === 'true',
  }
}
