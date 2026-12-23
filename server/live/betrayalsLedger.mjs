import { createHash } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  isBetrayalsConnectionOutcome,
  validTableReaction,
} from '../../supabase/functions/betrayals-live/dialogue.mjs'

export const defaultLimits = Object.freeze({
  daily: 30,
  season: 300,
  openingUnlock: 18,
  unlockPerDay: 12,
  tableReserve: 2,
  afterVoteReserve: 2,
  dailyInitiatives: 1,
  minute: 15,
})

const groupRooms = ['table', 'conclave', 'alliance']
const validRooms = new Set(['private', ...groupRooms])

export function openBetrayalsLedger(file, limits = defaultLimits) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const entries = new Map()
  let contents
  try {
    contents = readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    contents = ''
  }
  if (contents && !contents.endsWith('\n')) throw new Error('Incomplete Live Mode ledger event')
  for (const line of contents.split('\n').filter(Boolean)) {
    const event = JSON.parse(line)
    if (
      event?.type === 'admit' &&
      typeof event.key === 'string' &&
      typeof event.seasonId === 'string' &&
      /^[a-f0-9]{64}$/.test(event.digest) &&
      Number.isInteger(event.day) &&
      Number.isInteger(event.at) &&
      validRooms.has(event.room) &&
      (event.afterVote === undefined || (event.room === 'private' && event.afterVote === true)) &&
      (event.initiative === undefined || typeof event.initiative === 'boolean') &&
      !entries.has(event.key)
    ) {
      entries.set(event.key, event)
    } else if (
      event?.type === 'settle' &&
      Array.isArray(event.lines) &&
      entries.has(event.key) &&
      !entries.get(event.key).lines &&
      (event.tableReaction === undefined ||
        (entries.get(event.key).room === 'table' && validTableReaction(event.tableReaction))) &&
      (event.relationship === undefined ||
        (entries.get(event.key).room === 'private' &&
          isBetrayalsConnectionOutcome(event.relationship)))
    ) {
      const entry = entries.get(event.key)
      entry.lines = event.lines
      entry.relationship = event.relationship
      entry.tableReaction = event.tableReaction
    } else {
      throw new Error('Invalid Live Mode ledger event')
    }
  }

  function write(event) {
    appendFileSync(file, `${JSON.stringify(event)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
      flush: true,
    })
  }

  function usage({ seasonId, day, room, afterVote }, now) {
    const all = [...entries.values()]
    const season = all.filter((entry) => entry.seasonId === seasonId)
    const today = season.filter((entry) => entry.day === day)
    const recent = all.filter((entry) => now - entry.at < 60_000)
    const seasonLeft = Math.max(0, limits.season - season.length)
    const dayLeft = Math.max(0, limits.daily - today.length)
    const unlocked = Math.min(limits.season, limits.openingUnlock + (day - 1) * limits.unlockPerDay)
    const unlockedLeft = Math.max(0, unlocked - season.length)
    // Evening conversations and the Conclave keep their turns during the Round Table.
    const reservedTable =
      room === 'private' && !afterVote
        ? Math.max(0, limits.tableReserve - today.filter((entry) => entry.room === 'table').length)
        : 0
    const reservedAfterVote =
      room === 'table' || (room === 'private' && !afterVote)
        ? Math.max(0, limits.afterVoteReserve - today.filter((entry) => entry.afterVote).length)
        : 0
    const reservedConclave =
      room !== 'conclave' && !today.some((entry) => entry.room === 'conclave') ? 1 : 0
    const reserved = reservedTable + reservedAfterVote + reservedConclave
    const powerLimit = Math.max(0, Math.min(limits.daily, unlockedLeft + today.length) - reserved)
    const turnsLeft = Math.max(0, Math.min(dayLeft, unlockedLeft) - reserved)
    const reason =
      seasonLeft === 0
        ? 'season'
        : dayLeft === 0
          ? 'day'
          : unlockedLeft === 0
            ? 'pace'
            : turnsLeft === 0
              ? 'room-reserve'
              : recent.length >= limits.minute
                ? 'rate'
                : undefined
    const retryAfterMs =
      reason === 'rate'
        ? Math.max(1, Math.min(...recent.map((entry) => entry.at)) + 60_000 - now)
        : undefined
    return {
      turnsLeft,
      powerLimit,
      seasonLeft,
      seasonLimit: limits.season,
      initiativeAvailable:
        room !== 'private' &&
        today.filter((entry) => entry.initiative === true).length < limits.dailyInitiatives,
      reason,
      retryAfterMs,
    }
  }

  return {
    usage,
    admit(input, now) {
      const { seasonId, requestId, day, room, initiative, afterVote } = input
      const key = JSON.stringify([seasonId, requestId])
      const digest = createHash('sha256').update(JSON.stringify(input)).digest('hex')
      const existing = entries.get(key)
      if (existing) {
        return digest === existing.digest
          ? {
              key,
              kind: 'existing',
              lines: existing.lines,
              relationship: existing.relationship,
              tableReaction: existing.tableReaction,
            }
          : { kind: 'invalid' }
      }
      const allowance = usage(input, now)
      if (allowance.reason || (initiative && !allowance.initiativeAvailable))
        return { kind: 'limit', usage: allowance }
      return {
        kind: 'new',
        key,
        commit() {
          const event = {
            type: 'admit',
            key,
            digest,
            seasonId,
            day,
            room,
            initiative,
            afterVote,
            at: now,
          }
          write(event)
          entries.set(key, event)
        },
      }
    },
    settle(key, reply) {
      write({ type: 'settle', key, ...reply })
      Object.assign(entries.get(key), reply)
    },
  }
}
