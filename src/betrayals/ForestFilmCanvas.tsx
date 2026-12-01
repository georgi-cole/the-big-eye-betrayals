import { useEffect, useEffectEvent, useRef } from 'react'
import { FOREST_HEIGHT, FOREST_WIDTH } from './darkForestCamera'
import type { FinaleFilmImages } from './finaleFilmMedia'

type ForestCanvasScene = {
  draw: (context: CanvasRenderingContext2D, now: number, elapsed: number) => void
  dispose?: () => void
}

export function ForestFilmCanvas({
  images,
  sceneKey,
  createScene,
}: {
  images: FinaleFilmImages
  sceneKey: string | number
  createScene: () => ForestCanvasScene
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const initialize = useEffectEvent(createScene)

  useEffect(() => {
    const element = canvas.current
    if (!element || typeof CanvasRenderingContext2D === 'undefined') return
    const context = element.getContext('2d', { alpha: false })
    if (!context) return
    const scene = initialize()
    const start = performance.now()
    let lastFrame = -Infinity
    let frame = 0

    function render(now: number) {
      if (!element || !context || document.hidden) return
      const pixelBudget = 1_240_000
      const ratio = Math.min(
        2,
        window.devicePixelRatio || 1,
        Math.sqrt(pixelBudget / (element.clientWidth * element.clientHeight))
      )
      const pixelWidth = Math.round(element.clientWidth * ratio)
      const pixelHeight = Math.round(element.clientHeight * ratio)
      if (!pixelWidth || !pixelHeight) return
      if (element.width !== pixelWidth) element.width = pixelWidth
      if (element.height !== pixelHeight) element.height = pixelHeight
      context.imageSmoothingQuality = 'high'
      const scale = Math.max(pixelWidth / FOREST_WIDTH, pixelHeight / FOREST_HEIGHT)
      context.setTransform(
        scale,
        0,
        0,
        scale,
        (pixelWidth - FOREST_WIDTH * scale) / 2,
        (pixelHeight - FOREST_HEIGHT * scale) / 2
      )
      scene.draw(context, now, now - start)
    }

    function animate(now: number) {
      if (now - lastFrame >= 1000 / 60 - 1) {
        lastFrame = now
        render(now)
      }
      frame = window.requestAnimationFrame(animate)
    }

    render(start)
    frame = window.requestAnimationFrame(animate)
    return () => {
      window.cancelAnimationFrame(frame)
      scene.dispose?.()
    }
  }, [images, sceneKey])

  return (
    <div className="dark-forest__picture" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  )
}
