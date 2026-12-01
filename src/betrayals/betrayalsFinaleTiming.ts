const creditsLeadSeconds = 2
// The bundled cut lasts 22 seconds. Use its edit length if autoplay or decoding is blocked.
const bundledScoreSeconds = 22
const stalledScoreGraceMs = 4500

export function watchBetrayerCredits(audio: HTMLAudioElement, onCue: (playing: boolean) => void) {
  const start = performance.now()
  let advancedAt = start
  let position = audio.currentTime
  let done = false

  function check() {
    if (done || document.hidden) return
    const now = performance.now()
    const duration =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : bundledScoreSeconds
    if (position !== audio.currentTime) {
      position = audio.currentTime
      advancedAt = now
    }
    const atCue = duration - position <= creditsLeadSeconds || audio.ended
    const stalled = now - advancedAt >= stalledScoreGraceMs
    const reachedFallback = now - start >= (duration - creditsLeadSeconds) * 1000
    if (!atCue && (!stalled || !reachedFallback)) return

    stop()
    onCue(atCue && !audio.paused && !audio.ended)
  }

  const timer = window.setInterval(check, 40)
  audio.addEventListener('timeupdate', check)
  audio.addEventListener('ended', check)
  document.addEventListener('visibilitychange', check)

  function stop() {
    done = true
    window.clearInterval(timer)
    audio.removeEventListener('timeupdate', check)
    audio.removeEventListener('ended', check)
    document.removeEventListener('visibilitychange', check)
  }
  return stop
}
