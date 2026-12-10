import { errors, expect, test, type Locator, type Page } from '@playwright/test'

async function clickUntilTransition(target: Locator) {
  try {
    await target.click({ timeout: 3000 })
  } catch (error) {
    if (!(error instanceof errors.TimeoutError) || (await target.isVisible())) throw error
  }
}

async function createBetrayalsProfile(page: Page) {
  await page.getByRole('button', { name: 'Create profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Choose your look' })).toBeVisible()
  await page.getByRole('button', { name: 'Next look' }).click()
  await expect(page.getByText('The Heiress', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Choose this look' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Display Name').fill('Georgi')
  await page.getByLabel(/^Age/).fill('38')
  await page.getByLabel(/^Location/).fill('Sofia')
  await page.getByLabel('Sex (Reality storylines)').selectOption('Male')
  await page.getByRole('button', { name: 'Save Profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible()
  await page.getByRole('button', { name: 'Go back', exact: true }).click()
}

async function startGuestSeason(page: Page) {
  await expect(page.getByText(/Sign in before starting/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Start season', exact: true }).click()
  const offer = page.getByRole('dialog', { name: 'Your free first-season upgrade' })
  const intro = page.getByRole('main', { name: 'Season intro' })
  await expect(offer.or(intro)).toBeVisible()
  if (!(await offer.isVisible())) return
  await expect(offer).toContainText('this season starts without the free upgrade')
  await expect(offer.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  await offer.getByRole('button', { name: 'Cancel', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: 'Start without the free upgrade?' })
  await confirm.getByRole('button', { name: 'Start standard season' }).click()
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test(`A returning season opens with a five-column cast at ${viewport.width}px`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await page.setViewportSize(viewport)
    await page.goto('./#/betrayals')
    await expect(page.getByRole('button', { name: 'Music' })).toBeVisible()
    await page.getByRole('button', { name: 'Settings' }).click()
    const homeSettings = page.getByRole('dialog', { name: 'Settings' })
    await expect(homeSettings.getByRole('switch', { name: 'Public Mode' })).toHaveCount(0)
    await expect(
      homeSettings.getByRole('button', { name: 'Explore Reality Mode in the Store' })
    ).toBeVisible()
    await page.getByRole('button', { name: 'Close settings' }).click()
    await expect(page.getByRole('button', { name: 'Start season' })).toHaveCount(0)
    await createBetrayalsProfile(page)
    await startGuestSeason(page)
    await page.getByRole('button', { name: 'Skip season intro' }).click()
    await page.getByRole('button', { name: 'Skip welcome conversations' }).click()
    await expect(page.getByRole('heading', { name: 'Your role' })).toBeVisible({ timeout: 26000 })
    await page.getByRole('button', { name: 'Skip tutorial', exact: true }).click()
    const leaveCastle = page.getByRole('dialog', { name: 'Leave the castle?' })
    await page
      .getByRole('navigation', { name: 'Season actions' })
      .getByRole('button', { name: 'Home' })
      .click()
    await leaveCastle.getByRole('button', { name: 'Abandon the castle' }).click()
    await page.getByRole('button', { name: 'Start season' }).click()
    await page.getByRole('button', { name: 'Skip season intro' }).click()
    const television = page.getByRole('region', { name: 'Faux TV' })
    const dock = page.getByRole('navigation', { name: 'Season actions' })
    await expect(television.getByRole('heading', { name: 'Your role' })).toBeVisible()
    await expect(dock.getByRole('button', { name: 'Music' })).toHaveCount(0)
    await expect(dock.getByRole('button', { name: 'Store' })).toHaveCount(0)
    const inboxButton = dock.getByRole('button', { name: /^Inbox/ })
    const incoming = page.getByRole('dialog', { name: 'Incoming interactions' })
    await expect(
      dock.locator('[data-target="social"] + .betrayals-dock__play + [data-target="incoming"]')
    ).toBeVisible()
    await expect(inboxButton).toHaveAccessibleName('Inbox')
    await inboxButton.click()
    await expect(incoming.getByText('No incoming interactions.')).toBeVisible()
    await incoming.getByRole('button', { name: 'Close inbox' }).click()
    await dock.getByRole('button', { name: 'Settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await expect(settings.getByRole('switch', { name: 'Music' })).toBeVisible()
    await settings.getByRole('button', { name: 'Close settings' }).click()

    await dock.getByRole('button', { name: 'Home' }).click()
    await leaveCastle.getByRole('button', { name: 'Save for later' }).click()
    await expect(page.getByRole('heading', { name: 'Betrayals' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start season' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Profile', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Continue season' }).click()
    await expect(television.getByRole('heading', { name: 'Your role' })).toBeVisible()

    const social = page.getByRole('dialog', { name: 'Social', exact: true })
    const guestCards = social.getByRole('region', { name: 'Player roster' }).getByRole('button')
    const socialButton = dock.getByRole('button', { name: /^Social/ })
    await socialButton.click()
    const socialSurface = social.locator('.sp2-modal')
    await expect(socialSurface).toBeVisible()
    expect(await socialSurface.boundingBox()).toEqual({ x: 0, y: 0, ...viewport })
    await expect(social.getByRole('button', { name: /Incoming interactions/ })).toHaveCount(0)
    await expect(guestCards).toHaveCount(24)
    await expect(guestCards.first()).toBeVisible()
    await guestCards.first().click()
    await expect(social.getByRole('heading', { level: 2 })).toBeVisible()
    await social.getByRole('button', { name: /Introduce yourself/ }).click()
    await expect(social.getByRole('button', { name: /Plan a vote/ })).toHaveCount(0)
    await social.getByRole('button', { name: 'Execute' }).click()
    await expect(social.getByLabel('Energy: 4')).toBeVisible()
    await expect(social.getByLabel('Influence: 3')).toBeVisible()
    await page.keyboard.press('Escape')
    await socialButton.click()
    await expect(guestCards).toHaveCount(24)
    await page.keyboard.press('Escape')

    const roster = page.getByRole('list', { name: 'Contestant roster' })
    const tiles = roster.getByRole('button')
    await expect(tiles).toHaveCount(25)
    const firstSeat = await tiles.first().boundingBox()

    const layout = await tiles.evaluateAll((elements) => {
      const rects = elements.map((element) => element.getBoundingClientRect())
      const dock = document.querySelector('.betrayals-dock')?.getBoundingClientRect()
      const play = document.querySelector('.betrayals-dock__play')?.getBoundingClientRect()
      const status = document.querySelector('.betrayals-status')?.getBoundingClientRect()
      const top = Math.min(...rects.map(({ top }) => top))
      const bottom = Math.max(...rects.map(({ bottom }) => bottom))
      return {
        columns: new Set(rects.map(({ left }) => Math.round(left))).size,
        rows: new Set(rects.map(({ top }) => Math.round(top))).size,
        minWidth: Math.min(...rects.map(({ width }) => width)),
        minHeight: Math.min(...rects.map(({ height }) => height)),
        bottom,
        topGap: top - (status?.bottom ?? 0),
        bottomGap: (dock?.top ?? 0) - bottom,
        playCenter: play && play.left + play.width / 2,
        dockTop: dock?.top ?? 0,
        pageHeight: document.documentElement.scrollHeight,
        windowHeight: window.innerHeight,
        width: document.documentElement.scrollWidth,
        windowWidth: window.innerWidth,
      }
    })
    expect(layout.columns).toBe(5)
    expect(layout.rows).toBe(5)
    expect(layout.minWidth).toBeGreaterThanOrEqual(44)
    expect(layout.minHeight).toBeGreaterThanOrEqual(44)
    expect(layout.width).toBeLessThanOrEqual(layout.windowWidth)
    expect(layout.pageHeight).toBeLessThanOrEqual(layout.windowHeight)
    expect(layout.bottom).toBeLessThanOrEqual(layout.dockTop)
    expect(Math.abs(layout.topGap - layout.bottomGap)).toBeLessThan(1)
    expect(layout.playCenter).toBeCloseTo(viewport.width / 2, 0)
    await expect(tiles.first()).toHaveCSS('border-top-color', 'rgb(69, 70, 72)')
    await tiles.nth(1).click()
    await expect(tiles.nth(1)).toHaveCSS('border-top-color', 'rgb(242, 194, 147)')
    await expect
      .poll(async () =>
        roster
          .locator('img')
          .evaluateAll(
            (images) =>
              images.filter((image) => image instanceof HTMLImageElement && image.naturalWidth > 0)
                .length
          )
      )
      .toBe(25)

    await dock.getByRole('button', { name: 'Play: open Day 1' }).click()
    await expect(page.locator('.betrayals-broadcast__glass .betrayals-dawn')).toBeVisible()
    await page.reload()
    await expect(page.locator('.betrayals-broadcast__glass .betrayals-dawn')).toBeVisible()
    await expect(page.locator('.betrayals-dawn')).toHaveCount(0)
    await expect(television.getByRole('heading', { name: 'Breakfast' })).toBeVisible()
    expect(await tiles.first().boundingBox()).toEqual(firstSeat)
    await expect(television.getByRole('button')).toHaveCount(0)
    await socialButton.click()
    await expect(social.getByText('At breakfast', { exact: true })).toHaveCount(0)
    await expect(social.getByLabel('Energy: 4')).toBeVisible()
    await guestCards.first().click()
    await social.getByRole('button', { name: /Check in at dawn/ }).click()
    await social.getByRole('button', { name: 'Execute' }).click()
    await expect(social.getByLabel('Energy: 3')).toBeVisible()
    await expect(social.getByRole('status')).toContainText('You built trust')
    await page.keyboard.press('Escape')
    await expect(social).toHaveCount(0)
    await expect(inboxButton).toHaveAccessibleName('Inbox (1)')
    await inboxButton.click()
    await expect(incoming.getByText('At breakfast')).toBeVisible()
    await incoming.getByRole('button', { name: 'Close inbox' }).click()
    await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
    await socialButton.click()
    await guestCards.first().click()
    const votePlan = social.getByRole('button', { name: /Plan a vote/ })
    await expect(votePlan).toBeDisabled()
    await expect(votePlan.getByLabel('Influence cost: 12')).toBeVisible()
    await expect(votePlan.getByLabel('Info cost: 50')).toBeVisible()
    await expect(social.getByRole('button', { name: /Propose Personal Pact/ })).toBeVisible()
    await social.getByRole('button', { name: /Talk about the challenge/ }).click()
    await social.getByRole('button', { name: 'Execute' }).click()
    await expect(social.getByLabel('Energy: 2')).toBeVisible()
    await social.getByRole('button', { name: /Hear a suspicion/ }).click()
    await social.getByRole('button', { name: 'Execute' }).click()
    await expect(social.getByLabel('Energy: 1')).toBeVisible()
    await expect(social.getByLabel('Info: 100')).toBeVisible()
    await social.getByRole('button', { name: /Ask about a player/ }).click()
    const store = page.getByRole('dialog', { name: 'Store' })
    await expect(
      store.getByRole('button', { name: 'Explore Reality Mode', exact: true })
    ).toBeVisible()
    await store.getByRole('button', { name: 'Close store' }).click()
    await socialButton.click()
    await expect(social.getByLabel('Energy: 1')).toBeVisible()
    await expect(social.getByLabel('Info: 100')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(tiles).toHaveCount(25)
  })
}

test('skipping the welcome conversations keeps the murder score, role guide and Kian pact', async ({
  page,
}) => {
  test.setTimeout(80000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const audio: HTMLMediaElement[] = []
    ;(window as typeof window & { __openingAudio: HTMLMediaElement[] }).__openingAudio = audio
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      if (!audio.includes(this)) audio.push(this)
      return play.call(this)
    }
  })
  async function expectPlayingScore(file: string) {
    await expect
      .poll(() =>
        page.evaluate((name) => {
          const audio = (window as typeof window & { __openingAudio: HTMLMediaElement[] })
            .__openingAudio
          return audio.some(
            (element) =>
              element.currentSrc.endsWith('/music/offline/' + name) &&
              !element.paused &&
              !element.muted &&
              element.volume > 0 &&
              element.currentTime > 0.1
          )
        }, file)
      )
      .toBe(true)
  }
  await page.goto('./#/betrayals')
  await createBetrayalsProfile(page)
  const music = page.getByRole('button', { name: 'Music', exact: true })
  await music.click()
  await expect(music).toHaveAttribute('aria-pressed', 'true')
  await startGuestSeason(page)
  await page.getByRole('button', { name: 'Skip season intro' }).click()

  const opening = page.locator('main[data-opening-beat]')
  await page.getByRole('button', { name: 'Skip welcome conversations' }).click()
  await expect(opening).toHaveAttribute('data-opening-beat', 'blackout')
  await expectPlayingScore('the-conclave-the-hollow-withdrawal.mp3')
  await expect(opening).toHaveAttribute('data-opening-beat', 'incident', { timeout: 10000 })
  await expectPlayingScore('the-murder-the-castles-final-bell.mp3')
  await expect(page.getByRole('heading', { name: 'Your role' })).toBeVisible({ timeout: 20000 })
  const guide = page.getByLabel('Season tutorial', { exact: true })
  await expect(guide.getByRole('heading', { name: 'The Big Eye TV' })).toBeVisible()
  await page.reload()
  await expect(guide.getByRole('heading', { name: 'The Big Eye TV' })).toBeVisible()
  // Skipping tutorial tips is independent of the actual pact decision.
  await guide.getByRole('button', { name: 'Skip tutorial', exact: true }).click()
  const dock = page.getByRole('navigation', { name: 'Season actions' })
  await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
  await expect(opening).toHaveAttribute('data-picture', 'pact-kian')
  await page.reload()
  await expect(opening).toHaveAttribute('data-picture', 'pact-kian')
  await opening.getByRole('button', { name: 'Accept the pact' }).click()
  const social = page.getByRole('dialog', { name: 'Social', exact: true })
  await expect(social.getByRole('heading', { name: 'Kian', exact: true })).toBeVisible()
  await expect(social.locator('[data-social-pact="true"]')).toBeVisible()
  await social.getByRole('button', { name: 'Close social panel' }).click()
  await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
  await expect(page.getByText(/Full Immunity keeps its holder safe/)).toBeVisible()
})

test('plays the original intro, Great Hall murder, first challenge and lunch at 320px', async ({
  page,
}) => {
  test.setTimeout(210000)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.route('**/season-intro/great-hall-greeting.webp', (route) => route.abort())
  await page.goto('./#/betrayals')
  await createBetrayalsProfile(page)
  await startGuestSeason(page)
  const film = page.getByRole('main', { name: 'Season intro' })
  await expect(film).toHaveAttribute('data-cut', 'compact')
  await film.getByRole('button', { name: 'Skip season intro' }).click()

  const opening = page.locator('main[data-opening-beat]')
  await expect(opening).toHaveAttribute('data-motion', 'off')
  await expect(opening.getByRole('heading', { name: 'The Great Hall' })).toBeVisible()
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall\.webp$/
  )
  await expect(opening).toHaveAttribute('data-picture', 'invitation')
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall-invitation\.webp$/
  )
  await expect(opening.getByText('Come join us. I saved you a seat.')).toBeVisible()
  await page.unroute('**/season-intro/great-hall-greeting.webp')
  await expect(opening).toHaveAttribute('data-picture', 'nova')
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall-nova\.webp$/
  )
  await expect(opening).toHaveAttribute('data-picture', 'ivy')
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall-ivy\.webp$/
  )
  const replies = opening.getByRole('region', { name: 'Incoming interactions' })
  await expect(replies).toHaveCount(0)
  await expect(replies.locator('img[src*="Ivy_avatar"]')).toBeVisible({ timeout: 12500 })
  await expect(replies.locator('.inbox-action')).toHaveCount(3)
  for (const button of await replies.getByRole('button').all()) {
    await expect(button).toBeInViewport({ ratio: 1 })
  }
  await expect(opening.getByRole('button', { name: 'Skip welcome conversations' })).toHaveClass(
    /betrayals-skip-button/
  )
  await page.reload()
  await expect(opening).toHaveAttribute('data-opening-beat', 'greeting')
  await replies.getByRole('button', { name: 'What makes you say that, Nova?' }).click()
  await expect(opening.getByRole('button', { name: 'Continue' })).toHaveCount(0)
  await expect(opening).toHaveAttribute('data-opening-beat', 'contact')
  await expect(opening).toHaveAttribute('data-picture', 'regroup')
  await replies.getByRole('button', { name: 'Nova', exact: true }).click()
  await expect(opening).toHaveAttribute('data-opening-beat', 'proposal')
  await expect(opening).toHaveAttribute('data-picture', 'talk-nova')
  await replies.getByRole('button', { name: /talk again after the ceremony/ }).click()
  await expect(opening).toHaveAttribute('data-opening-beat', 'answer')
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall-talk-nova\.webp$/
  )
  await expect(opening).toHaveAttribute('data-opening-beat', 'blackout')
  await expect(replies).toHaveCount(0)
  await expect(opening.getByText('What happened to the lights? I can’t see a thing.')).toBeVisible()
  await expect(opening).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveCount(0)
  await expect(opening.getByText('Quiet. Someone just moved.')).toBeVisible()
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveAttribute(
    'src',
    /great-hall-aisle\.webp$/
  )
  await expect(opening.getByText('A chair scrapes, then crashes to the floor.')).toBeVisible()
  await expect(opening.locator('.betrayals-welcome__shot img')).toHaveCount(0)
  await expect(opening.locator('.betrayals-welcome__projection')).toHaveCount(0)
  await expect(opening).toHaveAttribute('data-opening-beat', 'incident', { timeout: 7000 })
  await expect(opening).toHaveAttribute('data-light', 'returning')
  await expect(opening).toHaveAttribute('data-picture', 'overturned')
  const verdict = page.getByRole('dialog', { name: 'Murdered in the Great Hall' })
  await expect(verdict).toHaveCount(0)
  await expect(opening.getByText(/The game has just begun/)).toBeVisible({ timeout: 11500 })
  await expect(verdict).toHaveCount(0)
  await expect(verdict.getByRole('img', { name: 'Murdered' })).toBeVisible({ timeout: 9000 })
  await expect(verdict).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Your role' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('button', { name: 'Skip the opening guide' })).toHaveCount(0)

  const dock = page.getByRole('navigation', { name: 'Season actions' })
  await expect(page.getByRole('button', { name: 'Ivy, Murdered in the Great Hall' })).toBeVisible()
  const guide = page.getByLabel('Season tutorial', { exact: true })
  const nextGuide = guide.getByRole('button', { name: 'Next', exact: true })
  await expect(guide.getByRole('heading', { name: 'The Big Eye TV' })).toBeVisible()
  await expect(nextGuide).toBeInViewport({ ratio: 1 })
  await nextGuide.click()
  await expect(guide.getByRole('heading', { name: 'Review your role' })).toBeVisible()
  await page.getByRole('button', { name: 'View your Castle Role' }).click()
  await page.getByRole('button', { name: 'Close Castle Role' }).click()
  await expect(guide.getByRole('heading', { name: 'Move the season forward' })).toBeVisible()
  await nextGuide.click()
  await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
  await expect(opening).toHaveAttribute('data-picture', 'pact-kian')
  await expect(opening.getByText('A personal pact')).toBeVisible()
  await page.reload()
  await expect(opening).toHaveAttribute('data-picture', 'pact-kian')
  await replies.getByRole('button', { name: 'Accept the pact' }).click()
  const pactSocial = page.getByRole('dialog', { name: 'Social', exact: true })
  await expect(pactSocial.getByRole('heading', { name: 'Kian', exact: true })).toBeVisible()
  await expect(pactSocial.locator('[data-social-pact="true"]')).toBeVisible()
  await expect(pactSocial.getByRole('heading', { name: 'Your personal pact' })).toBeVisible()
  await expect(nextGuide).toBeInViewport({ ratio: 1 })
  await nextGuide.click()
  await expect(pactSocial.getByRole('heading', { name: 'Read the relationship' })).toBeVisible()
  await nextGuide.click()
  await expect(pactSocial.getByRole('heading', { name: 'Manage your resources' })).toBeVisible()
  await expect(nextGuide).toBeInViewport({ ratio: 1 })
  await nextGuide.click()
  await expect(pactSocial.getByRole('heading', { name: 'Choose and execute a move' })).toBeVisible()
  await expect(nextGuide).toBeInViewport({ ratio: 1 })
  await nextGuide.click()
  await pactSocial.getByRole('button', { name: 'Deselect Kian and show roster' }).click()
  await expect(pactSocial.getByRole('heading', { name: 'Choose someone to talk to' })).toBeVisible()
  await nextGuide.click()
  await pactSocial.getByRole('button', { name: 'Close social panel' }).click()
  await expect(page.getByRole('button', { name: 'Read your breakfast message' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Skip the opening guide' })).toHaveCount(0)
  await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
  await expect(page.getByText(/Full Immunity keeps its holder safe/)).toBeVisible()
  await dock.getByRole('button', { name: 'Play Majority Rules' }).click()
  await page.getByRole('button', { name: 'Start competition' }).click()
  const game = page.locator('.majority-rules-shell')
  const question = game.and(page.locator('[data-phase="question"]'))
  const option = question.locator('.majority-rules-option:enabled').first()
  const lock = question.getByRole('button', { name: 'Lock in answer' })
  await option.click()
  await lock.click()

  const prize = dock.getByRole('button', { name: 'Play: bank the challenge prize' })
  // The final dice duel can need several attempts before either player wins.
  for (let turn = 0; turn < 120 && !(await prize.isVisible()); turn++) {
    const proceed = page
      .getByRole('button', { name: /^(Skip to results|Continue|Finish|Keep this result)$/ })
      .first()
    const dice = game.getByRole('button', { name: 'Roll die', exact: true })
    const diceNumber = game.locator('.majority-rules-number-button:enabled').first()
    await expect
      .poll(
        async () =>
          (await proceed.isVisible()) ||
          (await lock.isVisible()) ||
          (await option.isVisible()) ||
          (await diceNumber.isVisible()) ||
          ((await dice.isVisible()) && (await dice.isEnabled())) ||
          (await prize.isVisible()),
        { timeout: 16000 }
      )
      .toBe(true)
    if (await prize.isVisible()) break
    // Outgoing phase controls can disappear while Playwright waits for a stable target.
    if (await proceed.isVisible()) await clickUntilTransition(proceed)
    else if (await lock.isVisible()) await clickUntilTransition(lock)
    else if (await option.isVisible()) await clickUntilTransition(option)
    else if (await diceNumber.isVisible()) await clickUntilTransition(diceNumber)
    else if ((await dice.isVisible()) && (await dice.isEnabled())) await clickUntilTransition(dice)
  }

  await expect(prize).toBeVisible()
  await prize.click()
  await expect(page.getByRole('heading', { name: 'Lunch' })).toBeVisible()
  await expect(page.getByText(/Kian heard a chair scrape in the dark/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hear what Nova remembers' })).toHaveCount(0)
  await dock.getByRole('button', { name: /^Inbox/ }).click()
  const inbox = page.getByRole('dialog', { name: 'Incoming interactions' })
  await expect(inbox.getByText(/I could see the candles/)).toBeVisible()
  await inbox.getByRole('button', { name: 'Close inbox' }).click()
  await dock.getByRole('button', { name: 'Continue', exact: true }).click()
  await dock.getByRole('button', { name: 'Enter the castle afternoon' }).click()
  await expect(page.getByRole('heading', { name: 'Around the Castle' })).toBeVisible()
})
