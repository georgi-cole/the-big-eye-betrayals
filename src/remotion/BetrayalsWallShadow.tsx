import { useLayoutEffect, useRef } from 'react'
import type { PortraitFractureCue } from './betrayalsIntroHaunting'
import { SEASON_INTRO_HEIGHT, SEASON_INTRO_WIDTH } from './betrayalsSeasonIntroTiming'
import { paintWallShadow } from './betrayalsWallShadowPaint'

export function BetrayalsWallShadow({
  room,
  cues,
  progress,
}: {
  room: number
  cues: readonly PortraitFractureCue[]
  progress: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, SEASON_INTRO_WIDTH, SEASON_INTRO_HEIGHT)
    paintWallShadow(ctx, room, cues, progress, 24)
  }, [cues, progress, room])

  return (
    <canvas
      ref={canvas}
      className="betrayals-intro-wall-shadow"
      width={SEASON_INTRO_WIDTH}
      height={SEASON_INTRO_HEIGHT}
      aria-hidden="true"
    />
  )
}
