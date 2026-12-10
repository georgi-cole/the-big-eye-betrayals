import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { excludeBetrayalsUnusedAssets } from './lib/betrayals-unused-assets.mjs'

test('Betrayals packaging prunes legacy media and preserves shared gameplay media', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'betrayals-unused-assets-'))
  t.after(async () => {
    assert.equal(path.dirname(root), path.resolve(tmpdir()))
    assert.ok(path.basename(root).startsWith('betrayals-unused-assets-'))
    await rm(root, { recursive: true, force: true })
  })

  const source = path.join(root, 'public')
  const output = path.join(root, 'dist')
  const removed = [
    'assets/betrayals/season-intro/opening-score.mp3',
    'assets/betrayals/season-intro/great-hall-candles.webp',
    'assets/betrayals/season-intro/great-hall-empty-chair.webp',
    'assets/betrayals/season-intro/great-hall-glass.webp',
    'assets/betrayals/season-intro/great-hall-private.webp',
    'assets/betrayals/season-intro/great-hall-reaction.webp',
    'assets/betrayals/season-intro/great-hall-seat.webp',
    'assets/credits/big-eye-cinematic-background.mp4',
    'assets/music/weekend_2.mp3',
    'assets/music/move into me confessional.mp3',
    'assets/ceremonies/characters/pax/ceremony-decision-back.webp',
    'assets/ceremonies/characters/pax/ceremony-royal-standing-r2.webp',
    'minigames/twin-remastered/part2/index.html',
  ]
  const retained = [
    'assets/betrayals/season-intro/haunting-score.mp3',
    'assets/betrayals/season-intro/short-score.mp3',
    'assets/betrayals/season-intro/approach.webp',
    'assets/betrayals/season-intro/great-hall-invitation.webp',
    'assets/betrayals/season-intro/great-hall-talk-kian.webp',
    'assets/music/final_three_week.mp3',
    'assets/ceremonies/characters/pax/ceremony-front.webp',
    'assets/ceremonies/characters/pax/ceremony-exit-back.webp',
    'assets/ceremonies/walks/pax.webp',
    'assets/betrayals/final-five/finale-wall-drips.png',
    'assets/minigames/boxed-out/stage.webp',
    'assets/betrayals/hotel-night/echo-sealed.webp',
    'assets/betrayals/hotel-night/echo-open.webp',
    'assets/sounds/cinematic/HousematesBio.mp4',
  ]
  const streamed = [
    'assets/betrayals/finale-film/v1/ritual-clearing.jpg',
    'assets/betrayals/finale-film/v1/embers-motion.webp',
    'assets/betrayals/finale-film/v1/shots/pax.jpg',
    'assets/betrayals/finale-film/v1/shots/player-pov.jpg',
    'assets/betrayals/finale-film/v1/player-goblet.webp',
    'assets/betrayals/role-cinematics/v1/witch-candle.webp',
  ]
  for (const file of [...removed, ...retained, ...streamed]) {
    const target = path.join(source, file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, file)
  }
  await cp(source, output, { recursive: true })

  const audit = await excludeBetrayalsUnusedAssets(root, output)
  assert.deepEqual(audit.excludedPaths.sort(), removed.slice().sort())
  assert.equal(
    audit.excludedBytes,
    removed.reduce((bytes, file) => bytes + Buffer.byteLength(file), 0)
  )
  for (const file of [...retained, ...streamed])
    assert.equal(await readFile(path.join(output, file), 'utf8'), file)
  for (const file of removed) {
    assert.equal(await readFile(path.join(source, file), 'utf8'), file)
    await assert.rejects(readFile(path.join(output, file)), { code: 'ENOENT' })
  }
  const native = path.join(root, 'dist-native')
  await cp(source, native, { recursive: true })
  const nativeAudit = await excludeBetrayalsUnusedAssets(root, native, {
    excludeStreamedMedia: true,
  })
  assert.deepEqual(nativeAudit.excludedPaths.sort(), [...removed, ...streamed].sort())
  for (const file of streamed) {
    assert.equal(await readFile(path.join(source, file), 'utf8'), file)
    await assert.rejects(readFile(path.join(native, file)), { code: 'ENOENT' })
  }
  await assert.rejects(excludeBetrayalsUnusedAssets(root, source), /separate from public assets/)
})
