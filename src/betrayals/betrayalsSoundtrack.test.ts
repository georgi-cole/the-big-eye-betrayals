import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { firstSeasonOpening, type OpeningBeat } from './firstSeasonOpening'
import type { Run } from './run'
import {
  BETRAYALS_SOUNDTRACKS,
  BetrayalsSoundtrackController,
  resolveBetrayalsSoundtrackScene,
} from './betrayalsSoundtrack'

const soundManager = vi.hoisted(() => ({
  claimExternalMusic: vi.fn(),
  releaseExternalMusic: vi.fn(),
  setExternalMusicVolume: vi.fn(),
  syncMusic: vi.fn(),
  unlockFromGesture: vi.fn(),
}))

vi.mock('../services/sound/SoundManager', () => ({ SoundManager: soundManager }))

const run = (phase: Run['phase'], overrides: Partial<Run> = {}): Run =>
  ({ phase, ...overrides }) as Run
const openingRun = (beat: OpeningBeat) =>
  run('role-reveal', { firstSeasonOpening: { ...firstSeasonOpening(), beat } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
})

describe('Betrayals soundtrack routing', () => {
  it('uses the intro track on the entry hub and the castle loop through gameplay', () => {
    expect(resolveBetrayalsSoundtrackScene(null, false)).toBe('intro-hub')
    expect(resolveBetrayalsSoundtrackScene(run('social'), true)).toBe('intro-hub')
    expect(resolveBetrayalsSoundtrackScene(run('role-reveal'), false)).toBe('inside-castle')
    expect(resolveBetrayalsSoundtrackScene(run('social'), false)).toBe('inside-castle')
    expect(resolveBetrayalsSoundtrackScene(run('shield-deals'), false)).toBe('inside-castle')
  })

  it('switches from suspense to the murder score with the Great Hall action', () => {
    expect(resolveBetrayalsSoundtrackScene(openingRun('answer'), false)).toBe('inside-castle')
    expect(resolveBetrayalsSoundtrackScene(openingRun('blackout'), false)).toBe('opening-blackout')
    expect(resolveBetrayalsSoundtrackScene(openingRun('incident'), false)).toBe('opening-incident')
    expect(resolveBetrayalsSoundtrackScene(openingRun('role'), false)).toBe('inside-castle')
  })

  it.each(['blackout', 'incident'] as const)(
    'leaves the %s score when returning home or continuing into normal gameplay',
    (beat) => {
      const opening = openingRun(beat)
      expect(resolveBetrayalsSoundtrackScene(opening, true)).toBe('intro-hub')
      expect(resolveBetrayalsSoundtrackScene({ ...opening, phase: 'dawn' }, false)).toBe('dawn')
      expect(resolveBetrayalsSoundtrackScene({ ...opening, phase: 'social' }, false)).toBe(
        'inside-castle'
      )
      expect(resolveBetrayalsSoundtrackScene({ ...opening, phase: 'night-resolved' }, false)).toBe(
        'conclave'
      )
      expect(
        resolveBetrayalsSoundtrackScene(
          { ...opening, phase: 'night-resolved' },
          false,
          'death-letter'
        )
      ).toBe('murder')
    }
  )

  it('uses the new beds through their gameplay and presentation handoffs', () => {
    expect(resolveBetrayalsSoundtrackScene(run('dawn'), false, 'sunrise')).toBe('dawn')
    expect(resolveBetrayalsSoundtrackScene(run('dawn'), false)).toBe('dawn')
    expect(resolveBetrayalsSoundtrackScene(run('immunity'), false)).toBe('immunity')
    expect(resolveBetrayalsSoundtrackScene(run('final-challenge'), false)).toBe('final-five')
    expect(
      resolveBetrayalsSoundtrackScene(run('final-challenge'), false, undefined, {
        challengePlaying: true,
      })
    ).toBe('immunity')
    expect(resolveBetrayalsSoundtrackScene(run('after-immunity'), false, 'shield')).toBe('immunity')
    expect(resolveBetrayalsSoundtrackScene(run('safety'), false)).toBe('safety')
    expect(resolveBetrayalsSoundtrackScene(run('shield-deals'), false, 'safety-results')).toBe(
      'safety'
    )
    expect(resolveBetrayalsSoundtrackScene(run('end-vote'), false)).toBe('end-vote')
  })

  it('keeps Round Table music through ballots and their departure cue', () => {
    expect(resolveBetrayalsSoundtrackScene(run('round-table'), false)).toBe('round-table')
    expect(resolveBetrayalsSoundtrackScene(run('table-reveal'), false)).toBe('round-table')
    expect(resolveBetrayalsSoundtrackScene(run('night'), false, 'departure')).toBe('round-table')
    expect(
      resolveBetrayalsSoundtrackScene(run('night'), false, 'departure', { departureWalking: true })
    ).toBe('walk-of-shame')
    expect(
      resolveBetrayalsSoundtrackScene(run('night'), false, 'departure', {
        departureBetrayerRevealed: true,
      })
    ).toBe('betrayer-reveal')
    expect(
      resolveBetrayalsSoundtrackScene(run('night'), false, 'departure', {
        departureBetrayerRevealed: true,
        departureWalking: true,
      })
    ).toBe('walk-of-shame')
    expect(
      resolveBetrayalsSoundtrackScene(run('night'), false, 'nightfall', { departureWalking: true })
    ).toBe('conclave')
  })

  it('uses the same Conclave bed for everyone during night', () => {
    expect(resolveBetrayalsSoundtrackScene(run('night'), false)).toBe('conclave')
    expect(resolveBetrayalsSoundtrackScene(run('night'), false, 'conclave-arrival')).toBe(
      'conclave'
    )
  })

  it('plays the murder cue for a death reveal', () => {
    const afterMurder = run('night-resolved', {
      lastDawn: { day: 2, eliminatedId: 'guest-2' },
    })
    expect(resolveBetrayalsSoundtrackScene(afterMurder, false, 'death-letter')).toBe('murder')
    expect(resolveBetrayalsSoundtrackScene(afterMurder, false, 'awakening')).toBe('dawn')
    expect(resolveBetrayalsSoundtrackScene(afterMurder, false, 'castle-wakes')).toBe('dawn')
    expect(resolveBetrayalsSoundtrackScene(afterMurder, false)).toBe('conclave')
    expect(resolveBetrayalsSoundtrackScene(run('night-resolved'), false)).toBe('conclave')
  })

  it('selects a non-looping one-shot for the winning side', () => {
    expect(
      resolveBetrayalsSoundtrackScene(
        run('settled', { result: { winningRole: 'loyal' } as NonNullable<Run['result']> }),
        false
      )
    ).toBe('loyals-win')
    expect(
      resolveBetrayalsSoundtrackScene(
        run('settled', { result: { winningRole: 'betrayer' } as NonNullable<Run['result']> }),
        false
      )
    ).toBe('betrayers-win')
    expect(BETRAYALS_SOUNDTRACKS['loyals-win'].loop).toBe(false)
    expect(BETRAYALS_SOUNDTRACKS['betrayers-win'].loop).toBe(false)
  })

  it('waits until the finale reveal to start victory music', () => {
    const result = {
      winningRole: 'loyal',
    } as NonNullable<Run['result']>
    const settled = run('settled', { result, presentation: ['departure', 'finale'] })

    expect(resolveBetrayalsSoundtrackScene(settled, false, 'departure')).toBe('round-table')
    expect(resolveBetrayalsSoundtrackScene(settled, false, 'castle-wakes')).toBe('dawn')
    expect(resolveBetrayalsSoundtrackScene(settled, false, 'finale')).toBe('end-vote')
    expect(
      resolveBetrayalsSoundtrackScene(settled, false, 'finale', { finaleRevealed: true })
    ).toBe('loyals-win')
    const betrayed = { ...settled, result: { ...result, winningRole: 'betrayer' as const } }
    expect(resolveBetrayalsSoundtrackScene(betrayed, false, 'finale')).toBe('end-vote')
    expect(
      resolveBetrayalsSoundtrackScene(betrayed, false, 'finale', { finaleRevealed: true })
    ).toBe('betrayers-win')
    expect(resolveBetrayalsSoundtrackScene(settled, false)).toBe('loyals-win')
  })

  it('seeks the marked cues and loops the scene tracks', () => {
    expect(BETRAYALS_SOUNDTRACKS.murder.startAtSec).toBe(210)
    expect(BETRAYALS_SOUNDTRACKS['loyals-win'].source).toContain('/offline/loyals-win-')
    expect(BETRAYALS_SOUNDTRACKS['betrayers-win'].source).toContain('/offline/the-betrayers-win-')
    expect(BETRAYALS_SOUNDTRACKS['intro-hub'].startAtSec).toBe(0)
    expect(BETRAYALS_SOUNDTRACKS['inside-castle'].loop).toBe(true)
    expect(BETRAYALS_SOUNDTRACKS['round-table'].loop).toBe(true)
    expect(BETRAYALS_SOUNDTRACKS.conclave.loop).toBe(true)
    expect(BETRAYALS_SOUNDTRACKS.murder.loop).toBe(true)
    expect(BETRAYALS_SOUNDTRACKS.murder.fallbackSource).toContain('/offline/')
    expect(BETRAYALS_SOUNDTRACKS.murder.source).toContain('/streamed/')
    expect(BETRAYALS_SOUNDTRACKS.murder.remoteSource).toContain(
      'https://georgi-cole.github.io/the-big-eye-betrayals/'
    )
  })

  it('keeps the outgoing bed until the next cue plays and seeks before murder', async () => {
    const audioElements: HTMLAudioElement[] = []
    let startMurder!: () => void
    const murderPlayback = new Promise<void>((resolve) => {
      startMurder = resolve
    })
    vi.spyOn(performance, 'now').mockReturnValue(0)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      queueMicrotask(() => callback(1000))
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.stubGlobal('Audio', function MockAudio(this: unknown, source: string) {
      const audio = document.createElement('audio')
      audio.src = source
      Object.defineProperty(audio, 'readyState', { value: 1 })
      vi.spyOn(audio, 'play').mockReturnValue(
        audioElements.length ? murderPlayback : Promise.resolve()
      )
      vi.spyOn(audio, 'pause').mockImplementation(() => {})
      audioElements.push(audio)
      return audio
    })

    const controller = new BetrayalsSoundtrackController()
    await controller.transition('intro-hub')
    expect(audioElements[0].loop).toBe(true)

    const transition = controller.transition('murder')
    await Promise.resolve()
    expect(audioElements[1].currentTime).toBe(210)
    expect(audioElements[0].pause).not.toHaveBeenCalled()
    expect(soundManager.claimExternalMusic).toHaveBeenLastCalledWith(
      'betrayals:scene-soundtrack',
      audioElements[1],
      0,
      true
    )
    startMurder()
    await transition
    expect(soundManager.setExternalMusicVolume).toHaveBeenCalledWith(
      'betrayals:scene-soundtrack',
      audioElements[0],
      0
    )
    expect(soundManager.releaseExternalMusic).toHaveBeenCalledWith(
      'betrayals:scene-soundtrack',
      audioElements[0],
      false
    )
    expect(audioElements[1].currentTime).toBe(210)
    expect(audioElements[1].loop).toBe(false)
    expect(audioElements[1].play).toHaveBeenCalledOnce()

    await controller.dispose()
    expect(soundManager.releaseExternalMusic).toHaveBeenLastCalledWith(
      'betrayals:scene-soundtrack',
      audioElements[1],
      false
    )
  })

  it('uses the bundled loop when a native game starts offline', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const audioElements: HTMLAudioElement[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      queueMicrotask(() => callback(performance.now() + 1000))
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.stubGlobal('Audio', function MockAudio(this: unknown, source: string) {
      const audio = document.createElement('audio')
      audio.src = source
      Object.defineProperty(audio, 'readyState', { value: 1 })
      vi.spyOn(audio, 'play').mockResolvedValue()
      vi.spyOn(audio, 'pause').mockImplementation(() => {})
      audioElements.push(audio)
      return audio
    })

    const controller = new BetrayalsSoundtrackController()
    await controller.transition('murder')
    expect(audioElements).toHaveLength(1)
    expect(audioElements[0].src).toContain('/assets/betrayals/music/offline/')
    expect(audioElements[0].currentTime).toBe(0)
    expect(audioElements[0].loop).toBe(true)
    await controller.dispose()
  })

  it.each([
    ['immunity', 'the-immunity-trial.mp3', true],
    ['opening-blackout', 'the-conclave-the-hollow-withdrawal.mp3', true],
    ['opening-incident', 'the-murder-the-castles-final-bell.mp3', true],
    ['walk-of-shame', 'walk-of-shame.mp3', false],
    ['betrayer-reveal', 'the-betrayers-win-the-hollow-withdrawal.mp3', false],
  ] as const)(
    'plays %s directly from the bundle on an online native game',
    async (scene, file, loop) => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
      const audioElements: HTMLAudioElement[] = []
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
        queueMicrotask(() => callback(performance.now() + 1000))
        return 1
      })
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
      vi.stubGlobal('Audio', function MockAudio(this: unknown, source: string) {
        const audio = document.createElement('audio')
        audio.src = source
        // Opening cues must play immediately, even before seekable metadata arrives.
        Object.defineProperty(audio, 'readyState', {
          value: scene.startsWith('opening-') ? 0 : 1,
        })
        vi.spyOn(audio, 'play').mockResolvedValue()
        vi.spyOn(audio, 'pause').mockImplementation(() => {})
        vi.spyOn(audio, 'load').mockImplementation(() => {})
        audioElements.push(audio)
        return audio
      })

      const controller = new BetrayalsSoundtrackController()
      const departure = scene === 'walk-of-shame' || scene === 'betrayer-reveal'
      if (departure) {
        controller.prepareWalk()
        expect(audioElements.map((audio) => audio.preload)).toEqual(['auto', 'auto'])
        expect(audioElements.every((audio) => !vi.mocked(audio.play).mock.calls.length)).toBe(true)
      }
      await controller.transition(scene)
      expect(audioElements).toHaveLength(departure ? 2 : 1)
      const playing = audioElements[scene === 'betrayer-reveal' ? 1 : 0]
      expect(playing.src).toBe(
        new URL(BETRAYALS_SOUNDTRACKS[scene].source, document.baseURI).toString()
      )
      expect(playing.src).toContain('/assets/betrayals/music/offline/' + file)
      expect(playing.loop).toBe(loop)
      expect(playing.currentTime).toBe(scene === 'betrayer-reveal' ? 2.9 : 0)
      expect(playing.play).toHaveBeenCalledTimes(1)
      expect(playing.load).not.toHaveBeenCalled()

      vi.mocked(window.requestAnimationFrame).mockClear()
      await controller.transition(null)
      expect(playing.pause).toHaveBeenCalled()
      expect(window.requestAnimationFrame).not.toHaveBeenCalled()
    }
  )

  it('falls back to the bundled excerpt after a streamed track errors', async () => {
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    const audioElements: HTMLAudioElement[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      queueMicrotask(() => callback(performance.now() + 1000))
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.stubGlobal('Audio', function MockAudio(this: unknown, source: string) {
      const audio = document.createElement('audio')
      audio.src = source
      Object.defineProperty(audio, 'readyState', { value: 1 })
      vi.spyOn(audio, 'play').mockResolvedValue()
      vi.spyOn(audio, 'pause').mockImplementation(() => {})
      audioElements.push(audio)
      return audio
    })

    const controller = new BetrayalsSoundtrackController()
    await controller.transition('inside-castle')
    expect(audioElements[0].src).toContain('https://georgi-cole.github.io/the-big-eye-betrayals/')
    audioElements[0].dispatchEvent(new Event('error'))
    await vi.waitFor(() => expect(audioElements).toHaveLength(2))
    expect(audioElements[1].src).toContain('/assets/betrayals/music/offline/')
    expect(audioElements[1].loop).toBe(true)
    await controller.dispose()
  })
})
