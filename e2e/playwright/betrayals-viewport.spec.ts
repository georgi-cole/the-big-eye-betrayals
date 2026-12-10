import { expect, test, type Page } from '@playwright/test'
import { getAllGames } from '../../src/minigames/registryBase'
import type { Run } from '../../src/betrayals/run'
import { readDurableItem, writeDurableItem } from './support/test'

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
})

test('Betrayals loads its own icon and matches the observatory roof to the window', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 1, 23))
  await page.goto('./#/betrayals')

  const icon = page.locator('link[rel="icon"]')
  await expect(icon).toHaveAttribute('href', /\/assets\/betrayals\/app-icon-192\.png$/)
  const iconUrl = await icon.evaluate((element: HTMLLinkElement) => element.href)
  const iconResponse = await page.request.get(iconUrl)
  expect(iconResponse.ok()).toBe(true)
  expect(iconResponse.headers()['content-type']).toContain('image/png')

  const roof = page.locator('[data-observatory-aperture="roof"]')
  const window = page.locator('[data-observatory-aperture="window"]')
  await expect(roof).toHaveAttribute('data-window-time', 'night')
  await expect(window).toHaveAttribute('data-window-time', 'night')
  await expect(roof).toHaveAttribute(
    'data-window-weather',
    (await window.getAttribute('data-window-weather'))!
  )
  // The roof samples the top of the night plate, above the moon visible in the window.
  await expect(roof.locator('[data-period="night"]')).toHaveCSS('background-size', /338% 550%$/)
  const maskUrl = await roof.evaluate((element) => getComputedStyle(element).maskImage)
  expect(maskUrl).toContain('observatory-roof-mask.png')
  const mask = await page.request.get(maskUrl.slice(5, -2))
  expect(mask.ok()).toBe(true)
  expect(mask.headers()['content-type']).toContain('image/png')
})

async function activeProfileId(page: Page): Promise<string> {
  const profileId = await page.evaluate(() => {
    const profiles = localStorage.getItem('bbmobilenew:profiles:v1')
    return profiles ? JSON.parse(profiles).activeProfileId : null
  })
  if (!profileId) throw new Error('Betrayals profile could not be opened')
  return profileId
}

async function openSeasonIntro(page: Page, returning = false) {
  await page.goto('./#/betrayals')
  await page.getByRole('button', { name: 'Create profile', exact: true }).click()
  await page.getByRole('button', { name: 'Choose this look' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Display Name').fill('Georgi')
  await page.getByLabel(/^Age/).fill('38')
  await page.getByLabel(/^Location/).fill('Sofia')
  await page.getByLabel('Sex (Reality storylines)').selectOption('Male')
  await page.getByRole('button', { name: 'Save Profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible()
  await page.getByRole('button', { name: 'Go back', exact: true }).click()
  if (returning) {
    // These layout checks use a regular 25-guest season; opening.spec covers the first season.
    const profileId = await activeProfileId(page)
    await writeDurableItem(
      page,
      `big-eye:betrayals:welcome-opening:v1:profile-${profileId}`,
      'previous-viewport-season'
    )
    await page.reload()
  }
  await page.getByRole('button', { name: 'Start season' }).click()
  const intro = page.getByRole('main', { name: 'Season intro' })
  const offer = page.getByRole('dialog', { name: 'Your free first-season upgrade' })
  await expect(intro.or(offer)).toBeVisible()
  if (await offer.isVisible()) {
    await offer.getByRole('button', { name: 'Cancel', exact: true }).click()
    await page.getByRole('button', { name: 'Start standard season' }).click()
  }
  return intro
}

async function startReturningSeason(page: Page) {
  const intro = await openSeasonIntro(page, true)
  await expect(intro).toHaveAttribute('data-cut', 'compact')
  await intro.getByRole('button', { name: 'Skip season intro' }).click()
  await expect(page.getByRole('heading', { name: 'Your role' })).toBeVisible()
  await page.getByRole('button', { name: 'Skip tutorial', exact: true }).click()
  const saveKey = `big-eye:betrayals:season:profile-${await activeProfileId(page)}`
  const saved = await readDurableItem(page, saveKey)
  if (!saved) throw new Error('Betrayals season could not be restored')
  const run = JSON.parse(saved) as Run
  expect(run.seats).toHaveLength(25)
  expect(run.firstSeasonOpening).toBeUndefined()
  return { saveKey, run }
}

test('keeps the Great Hall artwork visible behind the animated portrait layer', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const intro = await openSeasonIntro(page)
  const hall = intro.locator('.betrayals-intro-shot--great-hall')
  const backdrop = hall.locator('.betrayals-intro-live-backdrop')
  await expect(backdrop).toBeVisible({ timeout: 15_000 })
  await expect(backdrop).toHaveJSProperty('complete', true)
  expect(await backdrop.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(
    0
  )
  const opacity = await hall.locator('canvas').evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('2d')
    return context?.getImageData(element.width / 2, 20, 1, 1).data[3]
  })
  expect(opacity).toBeLessThan(255)
})

async function startWallChallenge(page: Page) {
  const { saveKey, run: returningRun } = await startReturningSeason(page)
  const run: Run = {
    ...returningRun,
    day: 4,
    phase: 'immunity',
    dayFlow: { day: 4, castleDay: true },
  }
  run.challengeHistory = getAllGames()
    .map(({ key }) => key)
    .filter((key) => key !== 'holdWall')
  await writeDurableItem(page, saveKey, JSON.stringify(run))
  await page.reload()
  const continueSeason = page.getByRole('button', { name: 'Continue season' })
  const playWall = page.getByRole('button', { name: 'Play Hold the Wall' })
  await expect(continueSeason.or(playWall)).toBeVisible()
  if (await continueSeason.isVisible()) await continueSeason.click()
  const skipTutorial = page.getByRole('button', { name: 'Skip tutorial' })
  if (await skipTutorial.isVisible()) await skipTutorial.click()
  await playWall.click()
}

for (const { width, height, topInset, bottomInset } of [
  { width: 320, height: 568, topInset: 20, bottomInset: 0 },
  { width: 390, height: 844, topInset: 47, bottomInset: 34 },
  { width: 402, height: 874, topInset: 59, bottomInset: 34 },
  { width: 500, height: 900, topInset: 59, bottomInset: 34 },
  { width: 844, height: 390, topInset: 0, bottomInset: 21 },
]) {
  test(`Betrayals intro fills the viewport at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./#/betrayals')
    await page.addStyleTag({
      content: `:root { --safe-area-inset-top: ${topInset}px; --safe-area-inset-bottom: ${bottomInset}px; }`,
    })

    const home = page.locator('.betrayals-home')
    const primary = home.getByRole('button', { name: 'Create profile', exact: true })
    const shortcuts = home.getByRole('navigation', { name: 'Game controls' })
    await expect(primary).toBeVisible()
    await expect(primary).toHaveCSS(
      'background-image',
      /^url\("[^"]+entrance-primary-plaque\.png"\)$/
    )
    await expect(shortcuts).toBeInViewport({ ratio: 1 })

    for (const layer of [home, home.locator('.betrayals-home__scene')]) {
      const bounds = await layer.evaluate((element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect()
        return [left, top, right, bottom].map(Math.round)
      })
      expect(bounds).toEqual([0, 0, width, height])
    }
    const bottomGap = await shortcuts.evaluate((element) => {
      return innerHeight - element.getBoundingClientRect().bottom
    })
    expect(bottomGap).toBeGreaterThanOrEqual(bottomInset)
    expect(bottomGap).toBeLessThanOrEqual(bottomInset + 12)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height)
  })
}

test('Betrayals saves Bulgarian and fits the translated title on a narrow phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./#/betrayals')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('bg')
  await expect(page).toHaveTitle('The Big Eye: Предателства')

  await page.reload()
  const title = page.getByRole('heading', { name: 'Предателства', exact: true })
  await expect(title).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'bg-BG')
  await expect(title).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('Betrayals keeps the season controls reachable on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await startReturningSeason(page)

  const game = page.locator('.betrayals-layout--game')
  const board = game.locator('.betrayals-board')
  const dock = page.getByRole('navigation', { name: 'Season actions' })
  const lastSeat = page.getByRole('list', { name: 'Contestant roster' }).getByRole('button').last()
  await expect(dock).toBeVisible()

  await page.setViewportSize({ width: 320, height: 500 })
  await page.addStyleTag({
    content: ':root { --app-safe-area-top-fallback: 47px; --safe-area-inset-bottom: 34px; }',
  })
  await expect(game).toHaveCSS('padding-top', '47px')
  await expect(dock).toBeInViewport({ ratio: 1 })
  const dockBottom = await dock.evaluate((element) => element.getBoundingClientRect().bottom)
  expect(dockBottom).toBeLessThanOrEqual(500 - 34)
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(500)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  expect(await board.evaluate((element) => element.scrollHeight)).toBeGreaterThan(
    await board.evaluate((element) => element.clientHeight)
  )

  await board.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  await expect(lastSeat).toBeInViewport({ ratio: 1 })
  const seat = (await lastSeat.boundingBox())!
  const actions = (await dock.boundingBox())!
  expect(seat.height).toBeGreaterThanOrEqual(44)
  expect(seat.y + seat.height).toBeLessThanOrEqual(actions.y)

  const phase = await game.getAttribute('data-phase')
  const rotate = page.getByRole('heading', { name: 'Rotate your device' })
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(rotate).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(rotate).toBeHidden()
  await expect(game).toHaveAttribute('data-phase', phase!)
  await expect(dock).toBeInViewport({ ratio: 1 })
})

test('Betrayals starts a new store route at the top inside the safe area', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 500 })
  await page.goto('./#/store/features')
  await page.addStyleTag({
    content:
      ':root { --app-safe-area-top-fallback: 47px; --safe-area-inset-left: 24px; --safe-area-inset-right: 16px; }',
  })

  const shell = page.locator('.betrayals-profile-shell')
  const shop = page.locator('.betrayals-shop-page')
  await expect(page.getByRole('heading', { name: 'Betrayals Store' })).toBeVisible()
  await expect(shop).toHaveCSS('padding-top', '47px')
  await expect(shell).toHaveCSS('padding-left', '24px')
  await expect(shell).toHaveCSS('padding-right', '16px')
  const previousOffset = await shell.evaluate((element) => {
    element.scrollTop = element.scrollHeight
    return element.scrollTop
  })
  expect(previousOffset).toBeGreaterThan(0)

  await page.evaluate(() => {
    location.hash = '#/store/features?view=features'
  })
  await expect(page).toHaveURL(/view=features$/)
  await expect.poll(() => shell.evaluate((element) => element.scrollTop)).toBe(0)
  await expect(page.getByRole('button', { name: 'Back to game' })).toBeInViewport({ ratio: 1 })
})

test('Betrayals fits Inbox replies and starts Majority Rules on a short phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await startReturningSeason(page)
  await page.addStyleTag({
    content: ':root { --app-safe-area-top-fallback: 47px; --safe-area-inset-bottom: 34px; }',
  })
  const dock = page.getByRole('navigation', { name: 'Season actions' })
  await dock.getByRole('button', { name: 'Play: open Day 1' }).click()
  await dock.getByRole('button', { name: /^Inbox/ }).click()
  const inbox = page.getByRole('dialog', { name: 'Incoming interactions' })
  await expect(inbox.getByRole('group', { name: 'Social resources' })).toBeVisible()
  const replies = inbox.locator('.inbox-item__actions').first()
  await expect(replies).toBeVisible()
  const replyBounds = await replies.evaluate((element) => {
    const grid = element.getBoundingClientRect()
    const buttons = Array.from(element.querySelectorAll('button'))
    return {
      width: grid.width,
      buttons: buttons.map((button) => {
        const box = button.getBoundingClientRect()
        return {
          top: box.top,
          width: box.width,
          height: box.height,
          textFits: button.scrollWidth <= button.clientWidth,
        }
      }),
    }
  })
  expect(replyBounds.buttons.length).toBeGreaterThanOrEqual(2)
  for (const [index, button] of replyBounds.buttons.entries()) {
    expect(button.width).toBeCloseTo(replyBounds.width, 0)
    expect(button.height).toBeGreaterThanOrEqual(44)
    expect(button.textFits).toBe(true)
    if (index > 0) expect(button.top).toBeGreaterThan(replyBounds.buttons[index - 1].top)
  }
  const requiredMessage = inbox.getByRole('listitem').filter({
    has: page.getByText('Reply required', { exact: true }),
  })
  if (await requiredMessage.count()) {
    await requiredMessage.getByRole('button', { name: 'Pass', exact: true }).click()
    await expect(requiredMessage).toHaveCount(0)
  }
  await inbox.getByRole('button', { name: 'Close inbox' }).click()
  await dock.getByRole('button', { name: 'Go to Immunity Challenge' }).click()
  await page.getByRole('button', { name: 'Play Majority Rules' }).click()
  await page.getByRole('button', { name: 'Start competition' }).click()
  await expect(page.getByText('25 in', { exact: true })).toBeVisible({ timeout: 15_000 })
  const options = page.locator('.majority-rules-option')
  await expect(options).toHaveCount(3)
  await options.first().click()
  await expect(page.getByRole('button', { name: 'Lock in answer' })).toBeEnabled()
})

test('Betrayals fits the full playable Wall from Day 4 on a short phone', async ({ page }) => {
  await startWallChallenge(page)
  await page.setViewportSize({ width: 320, height: 500 })
  await page.addStyleTag({
    content: ':root { --app-safe-area-top-fallback: 47px; --safe-area-inset-bottom: 34px; }',
  })
  await page.getByRole('button', { name: 'Start competition' }).click()

  const wall = page.getByTestId('htw-wall')
  const control = wall.locator('.htw-wall__hold-zone')
  await expect(wall).toHaveAttribute('aria-pressed', 'false')
  const handle = (await control.boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  try {
    await expect(wall).toHaveAttribute('aria-pressed', 'true')
    await expect(wall).toHaveCSS('touch-action', 'none')
    await expect(page.getByTestId('htw-participants').locator('.htw-participant')).toHaveCount(25)
    const bounds = await wall.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const pressure = element.querySelector('.htw-wall__pressure')!.getBoundingClientRect()
      const grip = element.querySelector('.htw-wall__hold-zone')!.getBoundingClientRect()
      const host = element.closest('.betrayals-challenge-game')!
      return {
        wallTop: rect.top,
        wallBottom: rect.bottom,
        wallHeight: rect.height,
        pressureBottom: pressure.bottom,
        gripTop: grip.top,
        gripBottom: grip.bottom,
        hostScroll: host.scrollHeight - host.clientHeight,
      }
    })
    expect(bounds.wallTop).toBeGreaterThanOrEqual(47)
    expect(bounds.wallBottom).toBeLessThanOrEqual(500 - 34)
    expect(bounds.wallHeight).toBeGreaterThan(160)
    expect(bounds.gripTop).toBeGreaterThan(bounds.pressureBottom)
    expect(bounds.gripBottom).toBeLessThan(bounds.wallBottom)
    expect(bounds.hostScroll).toBeLessThanOrEqual(1)
  } finally {
    await page.mouse.up()
  }
  await expect(page.getByTestId('htw-spectating')).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Fast-forward 5x' })).toBeInViewport()
})

test('shows the Wall results before the prize and banks exactly once across reloads', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await startWallChallenge(page)
  const dock = page.getByRole('navigation', { name: 'Season actions' })
  const brief = page.getByRole('region', { name: 'Challenge prize' })
  const description = brief.getByText('The group can earn three payments by staying on the wall.')
  const toggle = brief.getByLabel('More details about prize conditions')
  await expect(brief.getByRole('heading', { name: 'Up to 1,000 Eyeros for the pot' })).toBeVisible()
  await expect(toggle).toBeVisible()
  await expect(description).toBeHidden()
  await toggle.click()
  await expect(description).toBeVisible()
  await expect(brief.getByText(/35 seconds/)).toBeVisible()
  await toggle.click()
  await expect(description).toBeHidden()
  await page.getByRole('button', { name: 'Start competition' }).click()
  const wall = page.getByTestId('htw-wall')
  await expect(wall).toBeVisible({ timeout: 12_000 })
  // Release after taking an active grip and watch the field complete its real timers.
  const handle = (await wall.locator('.htw-wall__hold-zone').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await expect(wall).toHaveAttribute('aria-pressed', 'true')
  await page.mouse.up()
  await page.getByRole('button', { name: 'Fast-forward 5x' }).click()
  const lastPlace = page.getByRole('dialog', { name: 'Last place', exact: true })
  await expect(lastPlace).toBeVisible({ timeout: 45_000 })
  await lastPlace.getByRole('button', { name: 'Keep this result', exact: true }).click()
  const tv = page.getByRole('region', { name: 'Faux TV' })
  const earned = tv.getByRole('status').filter({ hasText: /Eyeros earned for the season pot/ })
  const results = page.getByRole('dialog', { name: 'Full Immunity' })
  await expect(results).toBeVisible({ timeout: 45_000 })
  await expect(earned).toHaveCount(0)
  await page.reload()
  await expect(results).toBeVisible()
  await expect(earned).toHaveCount(0)
  await results.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(earned).toBeVisible()
  await expect(results).toHaveCount(0)
  await expect(tv.getByText('More details')).toHaveCount(0)
  await expect(tv.getByText('Opening hold')).toHaveCount(0)
  const message = await earned.innerText()
  const amount = Number(message.replace(/[^0-9]/g, ''))
  expect(amount).toBeGreaterThan(0)

  const pot = page.locator('.betrayals-status__pot strong')
  const readPot = async () => Number((await pot.innerText()).replace(/[^0-9]/g, ''))
  const before = await readPot()
  await page.reload()
  await expect(earned).toHaveText(message)
  expect(await readPot()).toBe(before)
  const bank = dock.getByRole('button', { name: 'Play: bank the challenge prize' })
  await bank.dblclick()
  await expect(bank).toHaveCount(0, { timeout: 10_000 })
  await expect.poll(readPot).toBe(before + amount)
  await page.reload()
  await expect(bank).toHaveCount(0)
  await expect.poll(readPot).toBe(before + amount)
  await expect(page.getByRole('region', { name: 'Faux TV' })).toContainText(/won Immunity/)
})
