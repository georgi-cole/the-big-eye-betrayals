import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BetrayalsSocialPanel } from './BetrayalsSocialPanel'
import type { SocialEntry } from './run'

const prospects = [
  { id: 'human', name: 'Georgi' },
  { id: 'ren', name: 'Ren' },
  { id: 'sable', name: 'Sable' },
  { id: 'opal', name: 'Opal' },
]
const resources = { energy: 5, influence: 20, info: 100 }
const formedAlliance: SocialEntry = {
  actorId: 'human',
  recipientId: 'human',
  day: 1,
  kind: 'found-alliance',
  accepted: true,
  alliance: {
    id: 'lanterns',
    name: 'The Lanterns',
    leaderId: 'human',
    memberIds: ['human', 'ren', 'sable'],
  },
}

describe('Betrayals private conversations', () => {
  beforeEach(() => {
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = true
    })
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement
    ) {
      this.open = false
    })
  })

  afterEach(() => vi.restoreAllMocks())

  it('keeps the guest profile and castle actions alongside the Live composer', () => {
    const panel = (canAct: boolean) => (
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        resources={resources}
        initialContact="ren"
        renderLiveChat={(id) => <p>Message {id}</p>}
        canAct={canAct}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )
    const { rerender } = render(panel(true))
    expect(screen.getByText('Message ren')).toBeVisible()
    expect(screen.getByRole('region', { name: 'Social actions' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Deselect Ren and show roster' }))
    const roster = screen.getByRole('region', { name: 'Player roster' })
    fireEvent.click(within(roster).getByRole('button', { name: /Sable/ }))
    expect(screen.getByText('Message sable')).toBeVisible()
    expect(screen.queryByText('Message ren')).toBeNull()
    expect(screen.getByRole('region', { name: 'Social actions' })).toBeVisible()

    rerender(panel(false))
    expect(screen.queryByText('Message sable')).toBeNull()
  })

  it('asks an eligible guest privately only in Drama Mode and labels their reply as a claim', () => {
    const onMove = vi.fn()
    const panel = (enabled: boolean, answered = false) => (
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        phase="social"
        initialContact="ren"
        resources={resources}
        moveKinds={['rapport', 'ask-special-role']}
        roleQuestionGuests={answered ? [] : ['ren']}
        hasDramaMode={enabled}
        onClose={vi.fn()}
        onMove={onMove}
        conversation={
          answered
            ? [
                {
                  kind: 'ask-special-role',
                  roleClaim: 'doctor',
                  day: 1,
                  actorId: 'human',
                  recipientId: 'ren',
                },
              ]
            : []
        }
      />
    )
    const { rerender } = render(panel(false))
    const ask = () => screen.queryByRole('button', { name: /Ask about their special role/ })
    expect(ask()).toBeNull()
    rerender(panel(true))
    fireEvent.click(ask()!)
    fireEvent.click(screen.getByRole('button', { name: 'Execute' }))
    expect(onMove).toHaveBeenCalledWith('ask-special-role', undefined, 'ren')
    rerender(panel(true, true))
    expect(ask()).toBeNull()
    expect(screen.getByText(/Doctor.*Unverified claim/)).toBeVisible()
  })

  it('shares an Extrasense result through a Social action card and guest chips', () => {
    const onRoleFollowUp = vi.fn()
    const reading = { day: 3, roleId: 'extrasense', targetId: 'sable', hasRole: false } as const
    render(
      <BetrayalsSocialPanel
        hasDramaMode
        actorId="human"
        prospects={prospects}
        initialContact="ren"
        resources={resources}
        roleFollowUp={() => ({
          readings: [reading, { ...reading, day: 2, hasRole: true }],
          question: undefined,
          wardTargets: [],
          requestedWardFor: undefined,
          strategies: [],
        })}
        onRoleFollowUp={onRoleFollowUp}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )

    const actions = within(screen.getByRole('region', { name: 'Social actions' }))
    const card = actions.getByRole('button', { name: /Share Extrasense reading/ })
    expect(card).toHaveClass('ac-card')
    expect(card).not.toHaveClass('ac-card--premium-locked')
    expect(screen.queryByRole('region', { name: 'Private Castle Role conversation' })).toBeNull()
    fireEvent.click(card)

    const guests = within(actions.getByRole('group', { name: 'Guest to discuss' }))
    const execute = actions.getByRole('button', { name: 'Execute' })
    expect(execute).toBeDisabled()
    expect(guests.queryByRole('button', { name: 'Opal' })).toBeNull()
    fireEvent.click(guests.getByRole('button', { name: 'Sable' }))
    const options = within(actions.getByRole('group', { name: 'Reading to share' }))
    expect(options.queryByText(/Night \d/)).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(options.getByRole('button', { name: /Has a Castle Role/ }))
    expect(onRoleFollowUp).not.toHaveBeenCalled()
    fireEvent.click(execute)
    expect(onRoleFollowUp).toHaveBeenCalledWith('ren', { kind: 'share-reading', night: 2 })
  })

  it('answers an Extrasense question with reply pills and the Social execute button', () => {
    const onRoleFollowUp = vi.fn()
    const reading = { day: 3, roleId: 'extrasense', targetId: 'sable', hasRole: false } as const
    render(
      <BetrayalsSocialPanel
        hasDramaMode
        actorId="human"
        prospects={prospects}
        initialContact="ren"
        resources={resources}
        roleFollowUp={() => ({
          readings: [],
          question: { targetId: 'sable', latest: reading, suggestsCheck: false },
          wardTargets: [],
          requestedWardFor: undefined,
          strategies: [],
        })}
        onRoleFollowUp={onRoleFollowUp}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )

    const actions = within(screen.getByRole('region', { name: 'Social actions' }))
    const card = actions.getByRole('button', { name: /Answer Extrasense question/ })
    expect(card).toHaveClass('ac-card')
    fireEvent.click(card)
    const reply = within(actions.getByRole('group', { name: 'Reply' }))
    expect(actions.getAllByText('Ren asks whether you have checked Sable.')).toHaveLength(1)
    expect(reply.queryByText('Ren asks whether you have checked Sable.')).toBeNull()
    expect(reply.getByRole('button', { name: 'Pass' })).toBeVisible()
    fireEvent.click(reply.getByRole('button', { name: /No Castle Role detected/ }))
    expect(onRoleFollowUp).not.toHaveBeenCalled()
    fireEvent.click(actions.getByRole('button', { name: 'Execute' }))
    expect(onRoleFollowUp).toHaveBeenCalledWith('ren', { kind: 'answer-reading', answer: 'share' })
  })

  it('requests Doctor protection through the Social target picker', () => {
    const onRoleFollowUp = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasDramaMode
        actorId="human"
        prospects={prospects}
        initialContact="ren"
        resources={resources}
        roleFollowUp={() => ({
          readings: [],
          question: undefined,
          wardTargets: [prospects[0], prospects[2]],
          requestedWardFor: undefined,
          strategies: [],
        })}
        onRoleFollowUp={onRoleFollowUp}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )

    const actions = within(screen.getByRole('region', { name: 'Social actions' }))
    const card = actions.getByRole('button', { name: /Ask for protection/ })
    expect(card).toHaveClass('ac-card')
    fireEvent.click(card)
    const targets = within(actions.getByRole('group', { name: 'Protection target' }))
    expect(targets.getByRole('button', { name: 'You' })).toHaveClass('hubmate-choice-chip')
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(targets.getByRole('button', { name: 'Sable' }))
    expect(onRoleFollowUp).not.toHaveBeenCalled()
    fireEvent.click(actions.getByRole('button', { name: 'Execute' }))
    expect(onRoleFollowUp).toHaveBeenCalledWith('ren', { kind: 'request-ward', targetId: 'sable' })
  })

  it('uses the Social card grid and eligible guest chips to discuss a role strategy', () => {
    const onRoleFollowUp = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasDramaMode
        actorId="human"
        prospects={prospects}
        initialContact="ren"
        resources={resources}
        roleFollowUp={() => ({
          readings: [],
          question: undefined,
          wardTargets: [],
          requestedWardFor: undefined,
          strategies: [
            {
              id: 'doctor-ward',
              title: 'Discuss tonight’s ward',
              description: 'Ask who needs protection most.',
              targetPrompt: 'Who needs a ward?',
              targetIds: ['sable'],
            },
          ],
        })}
        onRoleFollowUp={onRoleFollowUp}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )

    const actions = within(screen.getByRole('region', { name: 'Social actions' }))
    fireEvent.click(actions.getByRole('tab', { name: 'Strategic' }))
    const card = actions.getByRole('button', { name: /Discuss tonight’s ward/ })
    expect(card).toHaveClass('ac-card')
    expect(card).not.toHaveClass('ac-card--premium-locked')
    fireEvent.click(card)

    const guests = within(actions.getByRole('group', { name: 'Who needs a ward?' }))
    expect(guests.queryByText('Ask who needs protection most.')).toBeNull()
    expect(actions.getAllByText('Ask who needs protection most.')).toHaveLength(1)
    const execute = actions.getByRole('button', { name: 'Execute' })
    expect(execute).toBeDisabled()
    expect(guests.queryByRole('button', { name: 'Opal' })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(guests.getByRole('button', { name: 'Sable' }))
    expect(onRoleFollowUp).not.toHaveBeenCalled()
    fireEvent.click(execute)
    expect(onRoleFollowUp).toHaveBeenCalledWith('ren', {
      kind: 'role-strategy',
      id: 'doctor-ward',
      targetId: 'sable',
    })
  })

  it('keeps the fixed Medium pledge and its fulfillment in the Castle Wire', () => {
    const onRoleFollowUp = vi.fn()
    const panel = (conversation: SocialEntry[]) => (
      <BetrayalsSocialPanel
        hasDramaMode
        actorId="human"
        prospects={prospects}
        initialContact="ren"
        resources={resources}
        conversation={conversation}
        roleFollowUp={() => ({
          readings: [],
          question: undefined,
          wardTargets: [],
          requestedWardFor: undefined,
          strategies: [
            {
              id: 'medium-promise',
              title: 'Promise to bring them back',
              description: 'Promise to bring this guest back if they are murdered.',
              suggestedId: 'ren',
              promise: true,
            },
          ],
        })}
        onRoleFollowUp={onRoleFollowUp}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )
    const { rerender } = render(panel([]))
    const actions = within(screen.getByRole('region', { name: 'Social actions' }))
    fireEvent.click(actions.getByRole('button', { name: /Promise to bring them back/ }))
    expect(actions.queryByText('For Ren')).toBeNull()
    expect(
      actions.getAllByText('Promise to bring this guest back if they are murdered.')
    ).toHaveLength(1)
    expect(actions.queryByRole('group')).toBeNull()
    fireEvent.click(actions.getByRole('button', { name: 'Execute' }))
    expect(onRoleFollowUp).toHaveBeenCalledWith('ren', {
      kind: 'role-strategy',
      id: 'medium-promise',
    })

    rerender(
      panel([
        {
          kind: 'castle-role-strategy',
          day: 2,
          actorId: 'human',
          recipientId: 'ren',
          roleStrategyId: 'medium-promise',
          roleStrategyReply: 'promise',
          roleStrategyFulfilledDay: 3,
        },
      ])
    )
    const wire = within(screen.getByRole('region', { name: 'Private notes' }))
    expect(wire.getByText('Promise to bring them back')).toBeVisible()
    expect(wire.getByText('Pledge made to Ren. Pledge kept on Day 3.')).toBeVisible()
  })

  it('only offers private coordination with a Betrayer the player has met', () => {
    const onMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        resources={resources}
        phase="social"
        initialContact="ren"
        betrayerContactIds={['ren', 'sable']}
        onClose={vi.fn()}
        onMove={onMove}
      />
    )
    expect(screen.getByRole('button', { name: /Keep our distance/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Arrange public cover/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Coordinate a daytime ballot/ })).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: /Share a suspicion|Hear a suspicion|Ask about a player|Defend a player/,
      })
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Plan a diversion/ }))
    const subjects = within(screen.getByRole('group', { name: 'Guest to discuss' }))
    expect(subjects.queryByRole('button', { name: 'Sable' })).toBeNull()
    fireEvent.click(subjects.getByRole('button', { name: 'Opal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Execute' }))
    expect(onMove).toHaveBeenCalledWith('plan-diversion', 'opal', 'ren')
    fireEvent.click(screen.getByRole('button', { name: 'Deselect Ren and show roster' }))
    const roster = within(screen.getByRole('region', { name: 'Player roster' }))
    fireEvent.click(roster.getByRole('button', { name: /Opal/ }))
    expect(screen.queryByRole('button', { name: /Plan a diversion/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Keep our distance/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Arrange public cover/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Share a suspicion/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /Hear a suspicion/ })).toBeVisible()
  })

  it('shows general moves and keeps a personal pact on the guest profile', () => {
    const onGeneralMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        hasMyPulse
        actorId="human"
        prospects={prospects}
        resources={resources}
        phase="social"
        onClose={vi.fn()}
        onMove={vi.fn()}
        onGeneralMove={onGeneralMove}
        conversation={[
          { actorId: 'human', recipientId: 'opal', kind: 'alliance', day: 1, accepted: true },
        ]}
      />
    )
    const general = within(screen.getByRole('region', { name: 'General actions' }))
    const roster = screen.getByRole('region', { name: 'Player roster' })
    expect(
      roster.compareDocumentPosition(screen.getByRole('region', { name: 'General actions' })) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(general.getByRole('button', { name: /Lay Low/ })).toBeVisible()
    expect(general.getByRole('button', { name: /Explore the Castle/ })).toBeVisible()
    expect(general.getByRole('button', { name: /Eavesdrop/ })).toBeVisible()
    expect(general.getByRole('button', { name: /Found an alliance/ })).toBeVisible()
    fireEvent.click(general.getByRole('button', { name: /Group Chat/ }))
    const chooser = general.getByRole('group', { name: 'Group Chat guests' })
    expect(chooser).toHaveFocus()
    const picker = within(chooser)
    const execute = general.getByRole('button', { name: 'Execute general action' })
    fireEvent.click(picker.getByRole('button', { name: /Ren/ }))
    expect(execute).toBeDisabled()
    fireEvent.click(picker.getByRole('button', { name: /Sable/ }))
    expect(picker.getByRole('button', { name: /Ren/ })).toHaveAttribute('aria-pressed', 'true')
    expect(picker.getByRole('button', { name: /Sable/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(picker.getByRole('button', { name: /Opal/ }))
    const groupCard = within(general.getByRole('button', { name: /Group Chat/ }))
    expect(groupCard.getByLabelText('Energy cost: 3')).toBeVisible()
    expect(groupCard.queryByText(/Earn|\+\d+/)).toBeNull()
    fireEvent.click(execute)
    expect(onGeneralMove).toHaveBeenCalledWith('group-chat', ['ren', 'sable', 'opal'])
    expect(screen.queryByRole('region', { name: 'Your alliances' })).toBeNull()
    fireEvent.click(within(roster).getByRole('button', { name: /Opal/ }))
    expect(screen.queryByRole('region', { name: 'General actions' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Opal' })).toBeVisible()
    expect(screen.getByText('Personal pact')).toBeVisible()
    expect(screen.getByRole('button', { name: /Propose Personal Pact/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
  })

  it('shows matching resource symbols for costs without forecasting rewards', () => {
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        actorId="human"
        prospects={prospects}
        resources={resources}
        phase="social"
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /Ren/ }))
    const ask = within(screen.getByRole('button', { name: /Ask about a player/ }))
    const share = within(screen.getByRole('button', { name: /Share a suspicion/ }))
    for (const [cost, balance, card] of [
      ['Energy cost: 1', 'Energy: 5', ask],
      ['Influence cost: 2', 'Influence: 20', ask],
      ['Info cost: 25', 'Info: 100', share],
    ] as const) {
      const symbol = screen.getByLabelText(balance).textContent?.split(' ')[0]
      expect(card.getByLabelText(cost).textContent?.split(' ')[0]).toBe(symbol)
    }
    expect(ask.queryByText(/Earn|\+\d+/)).toBeNull()
    expect(share.queryByText(/Earn|\+\d+/)).toBeNull()
  })

  it('offers Conclave plans only for a private teammate alliance', () => {
    const onGeneralMove = vi.fn()
    const { alliance } = formedAlliance
    const ordinaryAlliance = {
      ...formedAlliance,
      alliance: {
        ...alliance!,
        id: 'gallery',
        name: 'The Gallery',
        memberIds: ['human', 'ren', 'opal'],
      },
    }
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        phase="social"
        betrayerContactIds={['ren', 'sable']}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onGeneralMove={onGeneralMove}
        onAllianceChange={vi.fn()}
        conversation={[
          { ...formedAlliance, alliance: { ...alliance!, conclave: true } },
          ordinaryAlliance,
        ]}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'The Lanterns' }))
    const privateActions = within(screen.getByRole('region', { name: 'Conclave alliance actions' }))
    expect(privateActions.queryByRole('button', { name: /Consult Alliance/ })).toBeNull()
    expect(privateActions.queryByRole('button', { name: /Conclave planning/ })).toBeNull()
    for (const action of [
      'Plan a banishment',
      'Share a warning',
      'Coordinate cover',
      'Compare night options',
      'Sound out support against a teammate',
    ]) {
      expect(privateActions.getByRole('button', { name: new RegExp(action) })).toBeVisible()
    }
    fireEvent.click(privateActions.getByRole('button', { name: /Share a warning/ }))
    expect(privateActions.queryByRole('group', { name: 'Choose a vote target' })).toBeNull()
    fireEvent.click(privateActions.getByRole('button', { name: 'Meet in secret' }))
    expect(onGeneralMove).toHaveBeenLastCalledWith('secret-meeting', [], {
      agenda: 'warn',
      allianceId: 'lanterns',
      subjectId: undefined,
    })
    fireEvent.click(privateActions.getByRole('button', { name: /Plan a banishment/ }))
    const targets = within(privateActions.getByRole('group', { name: 'Choose a vote target' }))
    expect(targets.queryByRole('button', { name: 'Ren' })).toBeNull()
    fireEvent.click(targets.getByRole('button', { name: 'Opal' }))
    fireEvent.click(privateActions.getByRole('button', { name: 'Meet in secret' }))
    expect(onGeneralMove).toHaveBeenCalledWith('secret-meeting', [], {
      agenda: 'banish',
      allianceId: 'lanterns',
      subjectId: 'opal',
    })
    fireEvent.click(screen.getByRole('button', { name: 'The Gallery' }))
    const regularActions = within(screen.getByRole('region', { name: 'Alliance actions' }))
    expect(
      regularActions.queryByRole('button', { name: /Plan a banishment|Share a warning/ })
    ).toBeNull()
    expect(regularActions.getByRole('button', { name: /Consult Alliance/ })).toBeVisible()
    expect(regularActions.getByRole('button', { name: /Sway the vote/ })).toBeVisible()
  })

  it('chooses a consultation group without requiring a target and gives sway its own flow', () => {
    const onGeneralMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onGeneralMove={onGeneralMove}
        conversation={[
          formedAlliance,
          { actorId: 'human', recipientId: 'ren', kind: 'alliance', day: 1, accepted: true },
        ]}
      />
    )
    const actions = within(screen.getByRole('region', { name: 'General actions' }))
    fireEvent.click(actions.getByRole('tab', { name: 'Alliances' }))
    fireEvent.click(actions.getByRole('button', { name: /Consult Alliance/ }))
    const alliances = within(actions.getByRole('group', { name: 'Choose an alliance' }))
    const execute = actions.getByRole('button', { name: 'Execute general action' })
    expect(actions.queryByRole('combobox')).toBeNull()
    expect(execute).toBeDisabled()

    fireEvent.click(alliances.getByRole('button', { name: 'The Lanterns' }))
    expect(actions.queryByRole('group', { name: 'Choose a vote target' })).toBeNull()
    expect(execute).toBeEnabled()
    fireEvent.click(execute)
    expect(onGeneralMove).toHaveBeenCalledExactlyOnceWith('consult-alliance', [], {
      allianceId: 'lanterns',
    })

    fireEvent.click(actions.getByRole('button', { name: /Sway the vote/ }))
    fireEvent.click(actions.getByRole('button', { name: 'Pact with Ren' }))
    const targets = within(actions.getByRole('group', { name: 'Choose a vote target' }))
    expect(targets.queryByRole('button', { name: 'Ren' })).toBeNull()
    expect(execute).toBeDisabled()
    fireEvent.click(targets.getByRole('button', { name: 'Sable' }))
    fireEvent.click(execute)
    expect(onGeneralMove).toHaveBeenLastCalledWith('sway-alliance', [], {
      allianceId: 'pact:ren',
      subjectId: 'sable',
    })
  })

  it('shows every consultation reply together in the latest result and history', () => {
    const meeting = { id: 'meeting:6', participantIds: ['human', 'ren', 'sable'] }
    const replies: SocialEntry[] = [
      {
        day: 2,
        actorId: 'human',
        recipientId: 'ren',
        kind: 'consult-alliance',
        consultation: 'banishment',
        reaction: 'wary',
        suspectId: 'opal',
        meeting,
      },
      {
        day: 2,
        actorId: 'human',
        recipientId: 'sable',
        kind: 'consult-alliance',
        consultation: 'banishment',
        reaction: 'uncertain',
        meeting,
      },
    ]
    render(
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        conversation={[formedAlliance, ...replies]}
        onClose={vi.fn()}
        onMove={vi.fn()}
      />
    )
    const wire = within(screen.getByRole('region', { name: 'Private notes' }))
    const expectBothReplies = () => {
      expect(
        wire.getByText('Ren would raise what they know about Opal at the Round Table.')
      ).toBeVisible()
      expect(
        wire.getByText('Sable is still listening before putting a name forward.')
      ).toBeVisible()
      expect(wire.getByText('Consult Alliance')).toBeVisible()
    }
    expectBothReplies()
    fireEvent.click(wire.getByRole('button', { name: /History/ }))
    expectBothReplies()
  })

  it('shows group and member cards with the original action-specific confirmations', () => {
    const onAllianceChange = vi.fn()
    const onGeneralMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onGeneralMove={onGeneralMove}
        onAllianceChange={onAllianceChange}
        conversation={[formedAlliance]}
      />
    )
    const alliances = within(screen.getByRole('region', { name: 'Your alliances' }))
    const group = alliances.getByRole('button', { name: 'The Lanterns' })
    fireEvent.click(group)
    expect(group).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('region', { name: 'Player roster' })).toBeNull()
    const summary = within(screen.getByRole('region', { name: 'The Lanterns' }))
    expect(summary.getByText('3 active')).toBeVisible()
    expect(summary.getByRole('button', { name: 'Ren' })).toBeVisible()

    const getActions = () => within(screen.getByRole('region', { name: 'Alliance actions' }))
    const actions = getActions()
    expect(actions.queryByRole('button', { name: /^Remove / })).toBeNull()
    fireEvent.click(actions.getByRole('button', { name: /^Invite a guest/ }))
    const invitees = within(actions.getByRole('group', { name: 'Choose a guest' }))
    expect(invitees.queryByRole('button', { name: 'Ren' })).toBeNull()
    expect(actions.getByRole('button', { name: 'Start vote' })).toBeDisabled()
    fireEvent.click(invitees.getByRole('button', { name: 'Opal' }))
    expect(onAllianceChange).not.toHaveBeenCalled()
    fireEvent.click(actions.getByRole('button', { name: 'Start vote' }))
    expect(onAllianceChange).toHaveBeenLastCalledWith('lanterns', 'invite', 'opal')

    fireEvent.click(actions.getByRole('button', { name: /^Rename The Lanterns/ }))
    const rename = actions.getByRole('button', { name: 'Rename alliance' })
    expect(rename).toBeDisabled()
    fireEvent.change(actions.getByRole('textbox', { name: 'New alliance name' }), {
      target: { value: '  Candle Room  ' },
    })
    fireEvent.click(rename)
    expect(onAllianceChange).toHaveBeenLastCalledWith('lanterns', 'rename', 'Candle Room')

    const sable = summary.getByRole('button', { name: 'Sable' })
    fireEvent.click(sable)
    expect(sable).toHaveAttribute('aria-pressed', 'true')
    const memberActions = getActions()
    expect(memberActions.getByRole('button', { name: /^Offer leadership to Sable/ })).toBeVisible()
    expect(memberActions.queryByRole('button', { name: /^Dissolve / })).toBeNull()
    fireEvent.click(memberActions.getByRole('button', { name: /^Offer co-leader to Sable/ }))
    fireEvent.click(memberActions.getByRole('button', { name: 'Offer role' }))
    expect(onAllianceChange).toHaveBeenLastCalledWith('lanterns', 'appoint', 'sable')
    fireEvent.click(memberActions.getByRole('button', { name: /^Remove Sable/ }))
    fireEvent.click(memberActions.getByRole('button', { name: 'Remove member' }))
    expect(onAllianceChange).toHaveBeenLastCalledWith('lanterns', 'remove', 'sable')

    fireEvent.click(sable)
    const groupActions = getActions()
    fireEvent.click(groupActions.getByRole('button', { name: /Consult Alliance/ }))
    expect(groupActions.queryByRole('group', { name: 'Choose an alliance' })).toBeNull()
    expect(groupActions.queryByRole('group', { name: 'Choose a vote target' })).toBeNull()
    fireEvent.click(groupActions.getByRole('button', { name: 'Consult' }))
    expect(onGeneralMove).toHaveBeenCalledExactlyOnceWith('consult-alliance', [], {
      allianceId: 'lanterns',
    })

    fireEvent.click(group)
    expect(screen.getByRole('region', { name: 'Player roster' })).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Alliance actions' })).toBeNull()
  })

  it('lets regular members suggest changes without offering officer powers', () => {
    const onAllianceChange = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onAllianceChange={onAllianceChange}
        conversation={[
          {
            ...formedAlliance,
            actorId: 'ren',
            recipientId: 'ren',
            alliance: {
              id: 'lanterns',
              name: 'The Lanterns',
              leaderId: 'ren',
              memberIds: ['ren', 'human', 'sable'],
            },
          },
        ]}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'The Lanterns' }))
    const actions = within(screen.getByRole('region', { name: 'Alliance actions' }))
    expect(actions.getByRole('button', { name: /^Invite a guest/ })).toBeVisible()
    expect(actions.getByRole('button', { name: /^Suggest a new name/ })).toBeVisible()
    expect(actions.queryByRole('button', { name: /^(Rename|Remove|Dissolve) / })).toBeNull()
    const members = within(screen.getByRole('group', { name: 'Alliance members' }))
    fireEvent.click(members.getByRole('button', { name: 'Sable' }))
    const singleMember = within(screen.getByRole('region', { name: 'Alliance actions' }))
    expect(singleMember.getByRole('button', { name: /^Suggest removing Sable/ })).toBeVisible()
    expect(singleMember.queryByRole('button', { name: /^Offer / })).toBeNull()
    fireEvent.click(members.getByRole('button', { name: 'Sable' }))
    const general = within(screen.getByRole('region', { name: 'Alliance actions' }))
    fireEvent.click(general.getByRole('button', { name: /^Leave The Lanterns/ }))
    expect(onAllianceChange).not.toHaveBeenCalled()
    fireEvent.click(general.getByRole('button', { name: 'Leave group' }))
    expect(onAllianceChange).toHaveBeenCalledExactlyOnceWith('lanterns', 'leave', undefined)
  })

  it('chooses a contact independently and sends a vote plan to that contact', () => {
    const onMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        hasMyPulse
        actorId="human"
        prospects={prospects}
        resources={resources}
        day={2}
        onClose={vi.fn()}
        onMove={onMove}
      />
    )

    const roster = screen.getByRole('region', { name: 'Player roster' })
    expect(within(roster).queryByRole('button', { name: /Georgi/ })).toBeNull()
    fireEvent.click(within(roster).getByRole('button', { name: /Ren/ }))
    expect(screen.getByRole('heading', { name: 'Ren' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Deselect Ren and show roster' }))
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: /Sable/,
      })
    )
    expect(screen.queryByRole('group', { name: 'Vote target' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Strategic' }))
    expect(screen.queryByRole('button', { name: /Build trust/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Hear a suspicion/ }))
    expect(onMove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Execute' }))
    expect(onMove).toHaveBeenLastCalledWith('question', undefined, 'sable')

    fireEvent.click(screen.getByRole('button', { name: /Plan a vote/ }))
    const target = screen.getByRole('group', { name: 'Vote target' })
    expect(target).toHaveFocus()
    expect(within(target).getByText('Vote target')).toBeVisible()
    expect(within(target).queryByRole('button', { name: /Sable/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Execute' })).toBeDisabled()
    fireEvent.click(within(target).getByRole('button', { name: /Opal/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Execute' }))
    expect(onMove).toHaveBeenLastCalledWith('vote-plan', 'opal', 'sable')
    expect(screen.queryByRole('group', { name: 'Vote target' })).toBeNull()
  })

  it('lets the player browse guests and their own private notes after the season', () => {
    const onMove = vi.fn()
    const conversation: SocialEntry[] = [
      { actorId: 'human', recipientId: 'ren', day: 2, kind: 'question', suspectId: 'ivy' },
      { actorId: 'opal', recipientId: 'sable', day: 2, kind: 'question', suspectId: 'human' },
    ]
    render(
      <BetrayalsSocialPanel
        hasRealityMode
        hasMyPulse
        actorId="human"
        prospects={prospects}
        cast={[...prospects, { id: 'ivy', name: 'Ivy' }]}
        resources={resources}
        day={2}
        phase="settled"
        conversation={conversation}
        recent={conversation[1]}
        onClose={vi.fn()}
        onMove={onMove}
      />
    )

    const roster = screen.getByRole('region', { name: 'Player roster' })
    expect(within(roster).getAllByRole('button')).toHaveLength(3)
    expect(within(roster).queryByRole('button', { name: /Ivy/ })).toBeNull()
    fireEvent.click(within(roster).getByRole('button', { name: /Ren/ }))
    expect(screen.getByRole('heading', { name: 'Ren' })).toBeInTheDocument()
    expect(
      screen.getByText('The season has ended. You can still browse your relationships.')
    ).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Social actions' })).toBeNull()
    fireEvent.keyDown(
      screen.getByRole('group', { name: 'Browse guests with left and right arrows' }),
      {
        key: 'ArrowRight',
      }
    )
    expect(screen.getByRole('heading', { name: 'Sable' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Deselect Sable and show roster' }))
    expect(screen.getByRole('region', { name: 'Player roster' })).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent('Ren wanted to compare notes about Ivy.')
    expect(screen.queryByText('Opal wanted to compare notes about Georgi.')).toBeNull()
    const history = screen.getByRole('region', { name: 'Private notes' })
    fireEvent.click(within(history).getByRole('button', { name: 'Dismiss current result' }))
    expect(within(history).queryByText('Ren wanted to compare notes about Ivy.')).toBeNull()
    fireEvent.click(within(history).getByRole('button', { name: /^History/ }))
    expect(within(history).getByText('Ren wanted to compare notes about Ivy.')).toBeInTheDocument()
    expect(within(history).queryByText('Opal wanted to compare notes about Georgi.')).toBeNull()
    expect(onMove).not.toHaveBeenCalled()
  })

  it('keeps Inbox in the dock and closes on Escape or the back control', () => {
    const onClose = vi.fn()
    render(
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        resources={resources}
        onClose={onClose}
        onMove={vi.fn()}
      />
    )
    expect(screen.queryByRole('button', { name: /Incoming interactions/ })).not.toBeInTheDocument()
    fireEvent(
      screen.getByRole('dialog', { name: 'Social' }),
      new Event('cancel', { cancelable: true })
    )
    expect(onClose).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Close social panel' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('offers locked advanced moves while a free player can still have a basic conversation', () => {
    const onMove = vi.fn()
    const onUpgrade = vi.fn()
    const onGeneralMove = vi.fn()
    render(
      <BetrayalsSocialPanel
        actorId="human"
        prospects={prospects}
        resources={resources}
        onClose={vi.fn()}
        onMove={onMove}
        onGeneralMove={onGeneralMove}
        onUpgrade={onUpgrade}
      />
    )
    const general = within(screen.getByRole('region', { name: 'General actions' }))
    fireEvent.click(general.getByRole('button', { name: /Group Chat/ }))
    expect(onUpgrade).toHaveBeenLastCalledWith('realityMode')
    expect(onGeneralMove).not.toHaveBeenCalled()
    expect(general.queryByRole('group', { name: 'Group Chat guests' })).not.toBeInTheDocument()
    fireEvent.click(general.getByRole('button', { name: /Lay Low/ }))
    fireEvent.click(general.getByRole('button', { name: 'Execute general action' }))
    expect(onGeneralMove).toHaveBeenCalledWith('lay-low', [])

    fireEvent.click(
      within(screen.getByRole('region', { name: 'Player roster' })).getByRole('button', {
        name: /Ren/,
      })
    )
    fireEvent.click(screen.getByRole('button', { name: /Build trust/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Execute' }))
    expect(onMove).toHaveBeenCalledWith('rapport', undefined, 'ren')
    onMove.mockClear()
    fireEvent.click(screen.getByRole('tab', { name: 'Strategic' }))
    fireEvent.click(screen.getByRole('button', { name: /Plan a vote/ }))
    expect(onUpgrade).toHaveBeenLastCalledWith('realityMode')
    expect(screen.getByRole('button', { name: 'Execute' })).toBeDisabled()
    expect(onMove).not.toHaveBeenCalled()
  })
})
