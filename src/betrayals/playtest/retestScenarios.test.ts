import { describe, expect, it } from 'vitest'
import { challengeGame } from '../challengeRotation'
import { getConclaveView } from '../night'
import { requiredRecruiterId } from '../recruitment'
import { betrayerSocialContacts } from '../social'
import { activeCastleAlliances } from '../allianceRecords'
import { tableDiscussion } from '../table'
import { challengeRetests, retestRun } from './retestScenarios'

describe('Betrayals retest scenarios', () => {
  it.each(Object.keys(challengeRetests) as Array<keyof typeof challengeRetests>)(
    'launches %s through the normal challenge host',
    (scenario) => {
      const run = retestRun(scenario, 'fixture')
      expect(challengeGame(run, challengeRetests[scenario])?.key).toBe(challengeRetests[scenario])
    }
  )

  it('opens the real social phase with an alliance and correctly known teammates', () => {
    const loyal = retestRun('social-alliance', 'fixture')
    const betrayer = retestRun('social-betrayer', 'fixture')
    expect(loyal.phase).toBe('social')
    expect(betrayerSocialContacts(loyal)).toEqual([])
    expect(betrayerSocialContacts(betrayer)).toEqual(expect.arrayContaining(['echo', 'dex']))
    expect(
      activeCastleAlliances(loyal.social, new Set(loyal.seats.map(({ id }) => id)))[0]?.name
    ).toBe('Gallery Circle')
  })

  it('queues the real finale and both videos', () => {
    const run = retestRun('finale', 'fixture')
    expect(run.result?.winningRole).toBe('betrayer')
    expect(run.presentation).toEqual(['finale', 'credits', 'promo'])
  })

  it('starts on either side of the ultimatum and at both Conclave closings', () => {
    const receiver = retestRun('receive-ultimatum', 'fixture')
    const sender = retestRun('send-ultimatum', 'fixture')
    expect(requiredRecruiterId(receiver)).toBe('echo')
    expect(requiredRecruiterId(sender)).toBe(sender.humanId)

    const shared = retestRun('shared-conclave', 'fixture')
    const solo = retestRun('solo-conclave', 'fixture')
    expect(getConclaveView(shared, shared.humanId)?.discussion.at(-1)?.argument).toMatch(
      /we|us|together/i
    )
    expect(getConclaveView(solo, solo.humanId)?.discussion.at(-1)?.argument).toContain('I have to')
    expect(requiredRecruiterId(solo)).toBeUndefined()
  })

  it('gives Nico a response from Remy and Rae a response from Mimi', () => {
    const speeches = tableDiscussion(retestRun('round-table', 'fixture'))
    expect(speeches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ speakerId: 'remy', targetId: 'nico', verb: 'replies to' }),
        expect.objectContaining({ speakerId: 'mimi', targetId: 'rae', verb: 'replies to' }),
      ])
    )
  })
})
