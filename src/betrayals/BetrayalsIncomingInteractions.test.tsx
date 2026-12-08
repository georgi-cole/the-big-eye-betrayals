import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BetrayalsIncomingInteractions } from './BetrayalsIncomingInteractions'
import type { IncomingInteraction } from './incoming'

const offer: IncomingInteraction = {
  id: 'alliance',
  kind: 'alliance',
  speaker: { id: 'sable', name: 'Sable' },
  text: 'Would you be willing to look out for each other?',
}

const vote: IncomingInteraction = {
  id: 'vote',
  kind: 'vote-plan',
  speaker: { id: 'ren', name: 'Ren' },
  target: { id: 'opal', name: 'Opal' },
  text: 'I want to vote for Opal.',
}

describe('Betrayals incoming inbox', () => {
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

  it('shows separate alliance decisions and messages with the original inbox chrome', () => {
    const onMove = vi.fn()
    function Inbox() {
      const [items, setItems] = useState([offer, vote])
      return (
        <BetrayalsIncomingInteractions
          interactions={items}
          onClose={() => {}}
          onRespond={(id, response) => {
            onMove(id, response)
            if (response !== 'engage' && response !== 'listen' && response !== 'dismiss') return
            setItems((current) =>
              current.map((item) => (item.id === id ? { ...item, response } : item))
            )
          }}
        />
      )
    }

    render(<Inbox />)
    const inbox = within(screen.getByRole('dialog', { name: 'Incoming interactions' }))
    expect(inbox.getByTestId('incoming-icon-inbox')).toBeInTheDocument()
    expect(inbox.getByText('2 to answer')).toBeVisible()
    const alliances = within(
      inbox.getByRole('region', { name: 'Alliance proposals and decisions' })
    )
    expect(alliances.getByRole('button', { name: 'Work together' })).toBeVisible()
    const messages = within(inbox.getByRole('region', { name: 'Messages' }))
    fireEvent.click(messages.getByRole('button', { name: 'Hear them out' }))
    expect(onMove).toHaveBeenCalledWith(vote.id, 'listen')
    expect(messages.getByText('Ren shared their suspicion of Opal.')).toBeVisible()
    expect(messages.queryByRole('button', { name: 'Agree to the plan' })).toBeNull()
    expect(inbox.getByText('1 to answer')).toBeVisible()
  })

  it('lets a role request record a conditional promise or leave it open to consideration', () => {
    const interaction: IncomingInteraction = {
      id: '4:castle-role-request:sable:illusionist-redirect',
      kind: 'castle-role-request',
      speaker: offer.speaker,
      text: 'Would you consider using your redirect tonight?',
      roleRequest: {
        id: 'illusionist-redirect',
        title: 'Discuss redirecting the letter',
        description: 'The castle chooses a different recipient.',
        message: 'Would you consider using your redirect tonight?',
        promise: true,
      },
    }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[interaction]} {...props} />
    )
    expect(screen.getByText('Castle Role request')).toBeVisible()
    expect(screen.queryByText('Reply required')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: "I'll keep it in mind" }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'listen')
    fireEvent.click(screen.getByRole('button', { name: 'Decline request' }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'dismiss')
    fireEvent.click(screen.getByRole('button', { name: 'Make the promise' }))
    expect(props.onRespond).toHaveBeenLastCalledWith(interaction.id, 'engage')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[{ ...interaction, response: 'engage', roleRequestReply: 'promise' }]}
        {...props}
      />
    )
    expect(screen.getByText('You made a conditional promise to Sable.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Make the promise' })).toBeNull()
  })

  it('places earlier replies in expandable history and exposes the original back control', () => {
    const onClose = vi.fn()
    const onRespond = vi.fn()
    render(
      <BetrayalsIncomingInteractions
        interactions={[{ ...offer, response: 'dismiss' }]}
        onClose={onClose}
        onRespond={onRespond}
      />
    )
    expect(screen.getByText('All caught up')).toBeVisible()
    fireEvent.click(screen.getByText('History · 1'))
    expect(screen.getByText('You let Sable go.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Close inbox' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onRespond).not.toHaveBeenCalled()
  })

  it('lets a fellow Betrayer choose one of four replies and keeps the exchange in the Inbox', () => {
    const challenge: IncomingInteraction = {
      id: 'mimi',
      kind: 'table-aftermath',
      speaker: { id: 'mimi', name: 'Mimi' },
      text: 'I need to know why you put my name down.',
      confrontation: {},
    }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[challenge]} {...props} />
    )
    const message = within(screen.getByRole('region', { name: 'Messages' }))
    expect(message.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Apologize',
      'Say it was cover',
      'Offer a truce',
      'Say you’re coming for them',
    ])
    fireEvent.click(message.getByRole('button', { name: 'Say it was cover' }))
    expect(props.onRespond).toHaveBeenCalledWith(challenge.id, 'claim-cover')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[
          {
            ...challenge,
            response: 'engage',
            confrontation: { reply: { choice: 'claim-cover', outcome: 'pretended' } },
          },
        ]}
        {...props}
      />
    )
    expect(
      message.getByText('They were watching us. I needed them to see me go against you.')
    ).toBeVisible()
    expect(
      message.getByText('All right. I can work with that. Let’s see how you handle the next vote.')
    ).toBeVisible()
    expect(message.queryByRole('button')).toBeNull()
  })

  it('lets known teammates hear a voting plan without treating it as a suspicion', () => {
    const coordinatedVote = { ...vote, coordinatedVote: true }
    const props = { onRespond: vi.fn(), onClose: vi.fn() }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[coordinatedVote]} {...props} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Hear the plan' }))
    expect(props.onRespond).toHaveBeenCalledWith(vote.id, 'listen')
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[{ ...coordinatedVote, response: 'listen' }]}
        {...props}
      />
    )
    expect(
      screen.getByText('You heard Ren’s plan for shifting the vote toward Opal.')
    ).toBeVisible()
  })

  it('shows numeric costs with matching resource symbols and places Intel by the message heading or outcome', () => {
    const onOpenIntel = vi.fn()
    const moment: IncomingInteraction = {
      id: 'castle',
      kind: 'castle-moment',
      speaker: offer.speaker,
      text: 'Someone was in the library.',
      castleMoment: {
        id: 'castle',
        required: false,
        guestId: offer.speaker.id,
        title: 'Over cocktails',
        opening: 'Someone was in the library.',
        options: [
          {
            action: 'ask-about',
            label: 'Ask who was there',
            cost: { energy: 1, influence: 2, info: 0 },
            shortfall: 'influence',
          },
        ],
        callback: undefined,
        personalDetail: undefined,
        callbackGuestId: undefined,
        reportGuestId: undefined,
        reportText: undefined,
        response: undefined,
      },
    }
    const props = { onClose: vi.fn(), onRespond: vi.fn(), onOpenIntel }
    const pending = {
      ...moment,
      castleMoment: { ...moment.castleMoment!, callbackGuestId: 'sable' },
    }
    const { rerender } = render(
      <BetrayalsIncomingInteractions interactions={[pending]} {...props} />
    )
    const pendingIntel = screen.getByRole('button', { name: /^Open Intel$/ })
    expect(pendingIntel.closest('.betrayals-inbox__card-heading')).toHaveTextContent('Sable')
    expect(screen.getByRole('button', { name: 'Pass' })).toBeVisible()
    fireEvent.click(pendingIntel)
    expect(onOpenIntel).toHaveBeenLastCalledWith('sable')
    const replyButton = screen.getByRole('button', { name: /^Ask who was there/ })
    const reply = within(replyButton)
    expect(reply.getByRole('img', { name: '1 Energy' })).toHaveTextContent('⚡ 1')
    expect(reply.getByRole('img', { name: '2 Influence' })).toHaveTextContent('🗣️ 2')
    expect(reply.queryByText(/Requires/)).not.toBeInTheDocument()
    fireEvent.click(replyButton)
    const shortageDialog = screen.getByRole('dialog', { name: 'Not enough Influence' })
    const shortage = within(shortageDialog)
    expect(shortage.getByText('This reply costs 2 Influence.')).toBeVisible()
    expect(shortageDialog).toHaveAccessibleDescription(
      'This reply costs 2 Influence. In Social, pick a guest and try a friendly action like Build trust to earn Influence.'
    )
    expect(shortage.queryByRole('button', { name: /Watch ad/ })).not.toBeInTheDocument()
    expect(props.onRespond).not.toHaveBeenCalled()
    fireEvent.click(shortage.getByRole('button', { name: 'Back to Inbox' }))
    expect(reply.getByTitle('Unlock Reality Mode')).toBeInTheDocument()
    rerender(<BetrayalsIncomingInteractions interactions={[moment]} hasRealityMode {...props} />)
    expect(screen.queryByTitle('Unlock Reality Mode')).not.toBeInTheDocument()
    rerender(
      <BetrayalsIncomingInteractions
        interactions={[
          {
            ...moment,
            response: 'engage',
            castleMoment: {
              ...moment.castleMoment!,
              options: [],
              response: 'observed',
              reportGuestId: 'opal',
              callbackGuestId: 'sable',
            },
          },
        ]}
        {...props}
      />
    )
    fireEvent.click(screen.getByText('History · 1'))
    expect(screen.queryByText(/Resolved/)).not.toBeInTheDocument()
    const intel = screen.getByRole('button', { name: 'Open in Intel' })
    expect(within(intel).getByTitle('Unlock My Pulse')).toBeInTheDocument()
    expect(intel.parentElement?.parentElement).toHaveTextContent('Your sighting is in Intel.')
    fireEvent.click(intel)
    expect(onOpenIntel).toHaveBeenCalledWith('opal')
    const followUp = screen.getByRole('button', { name: 'Continue in Intel' })
    expect(followUp.closest('.inbox-item__feedback')).toBe(intel.closest('.inbox-item__feedback'))
    fireEvent.click(followUp)
    expect(onOpenIntel).toHaveBeenLastCalledWith('sable')
  })
})
