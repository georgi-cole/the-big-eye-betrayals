import { useContext } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { getGame } from '../minigames/registryBase'
import { BetrayalsChallengeStage } from './BetrayalsChallengeStage'
import {
  calculateChallengePrize,
  getChallengePrizeRule,
  challengePrizeGameKeys,
} from './challengePrizes'
import { translateBetrayals } from './localization/useBetrayalsLanguage'
import type { Run } from './run'
import { BetrayalsChallengeAccessContext } from './challengeAccessContext'

vi.mock('../components/MinigameHost/MinigameReadyCountdown', () => ({
  MinigameReadyCountdown: ({ onComplete }: { onComplete: () => void }) => (
    <button onClick={onComplete}>Finish countdown</button>
  ),
}))

function Experience() {
  const access = useContext(BetrayalsChallengeAccessContext)
  return <p>{access ? 'Premium competition' : 'Standard competition'}</p>
}

describe('Betrayals premium challenge briefing', () => {
  it('opens a saved challenge result directly', () => {
    render(
      <BetrayalsChallengeStage
        title="Immunity"
        game={getGame('quickTap')!}
        recoveringResult
        onForfeit={vi.fn()}
      >
        <p>Saved result</p>
      </BetrayalsChallengeStage>
    )
    expect(screen.getByText('Saved result')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Start competition' })).toBeNull()
  })

  it.each(['majorityRules', 'percentagePanic'])(
    'gives the %s rules more room by hiding the metadata chips',
    (key) => {
      render(
        <BetrayalsChallengeStage title="Immunity" game={getGame(key)!} onForfeit={vi.fn()}>
          <Experience />
        </BetrayalsChallengeStage>
      )

      expect(screen.queryByText(/No limit/)).not.toBeInTheDocument()
      expect(screen.getByText('How to Play')).toBeVisible()
      expect(screen.getByRole('button', { name: 'Start competition' })).toBeVisible()
    }
  )

  it('keeps the concise prize visible and opens the exact conditions in both rules views', () => {
    render(
      <BetrayalsChallengeStage
        title="Immunity"
        game={getGame('holdWall')!}
        prizePhase="immunity"
        onForfeit={vi.fn()}
      >
        <Experience />
      </BetrayalsChallengeStage>
    )
    const checkPrize = () => {
      const prize = screen.getByRole('heading', { name: 'Up to 1,000 Eyeros for the pot' })
      expect(prize).toBeVisible()
      const lastInstruction = screen.getByText(/Press and HOLD the wall panel/).closest('ul')!
      expect(
        lastInstruction.compareDocumentPosition(prize) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
      const description = screen.getByText(
        'The group can earn three payments by staying on the wall.'
      )
      expect(description).not.toBeVisible()
      const toggle = screen.getByLabelText('More details about prize conditions')
      expect(toggle).toHaveTextContent('More details')
      const conditions = toggle.closest('details')!
      expect(conditions.open).toBe(false)
      fireEvent.click(toggle)
      expect(conditions.open).toBe(true)
      expect(description).toBeVisible()
      expect(screen.getByText(/Earn 400 if at least two/)).toBeVisible()
      fireEvent.click(toggle)
      expect(description).not.toBeVisible()
    }
    checkPrize()
    fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish countdown' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open minigame menu' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /rules/i }))
    checkPrize()
  })

  it('uses the actual VIP duration/instructions even if standard localization metadata is present', () => {
    const game = {
      ...getGame('quickTapSeasons')!,
      instructionKeys: ['fitMeIn.rules.freshBoard'],
    }
    render(
      <BetrayalsChallengeStage title="Night Shield" game={game} premiumGames onForfeit={vi.fn()}>
        <Experience />
      </BetrayalsChallengeStage>
    )
    expect(screen.getByText(/Play three 28-second rounds/)).toBeVisible()
    expect(screen.getByText(/Winter taps lose points/)).toBeVisible()
    expect(screen.getByText(/1m 24s/)).toBeVisible()
    expect(screen.queryByText(/40-second race/)).not.toBeInTheDocument()
  })

  it('freezes the rules accepted at Start, including reference rules and the mounted game', () => {
    const game = getGame('quickTap')!
    const view = (premiumGames: boolean) => (
      <BetrayalsChallengeStage
        title="Immunity"
        game={game}
        premiumGames={premiumGames}
        onForfeit={vi.fn()}
      >
        <Experience />
      </BetrayalsChallengeStage>
    )
    const rendered = render(view(false))
    expect(screen.queryByText(/three 25-second rounds/)).not.toBeInTheDocument()
    rendered.rerender(view(true))
    expect(screen.getByText(/three 25-second rounds/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Start competition' }))
    rendered.rerender(view(false))
    fireEvent.click(screen.getByRole('button', { name: 'Finish countdown' }))
    expect(screen.getByText('Premium competition')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Open minigame menu' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /rules/i }))
    expect(screen.getByText(/three 25-second rounds/)).toBeVisible()
  })
})

describe('Bulgarian challenge prize coverage', () => {
  it('translates the summaries, detailed conditions and receipt labels for every season variant', () => {
    for (const key of challengePrizeGameKeys) {
      for (const [phase, vip] of [
        ['safety', false],
        ['final-challenge', false],
        ['final-challenge', true],
      ] as const) {
        const run = { day: 2, phase, loyalSweep: {} } as Run
        const rule = getChallengePrizeRule(key, phase, true, vip)!
        const result = calculateChallengePrize(run, key, [], { vip })!
        const copy = [rule.description, ...rule.details, ...result.lines.map((row) => row.label)]
        for (const text of copy) {
          expect(translateBetrayals('bg', text), key + ' · ' + text).not.toBe(text)
        }
      }
    }
  })
})
