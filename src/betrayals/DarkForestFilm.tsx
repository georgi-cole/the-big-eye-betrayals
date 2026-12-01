import { drawDarkForestFilm, type ForestShot } from './darkForestCamera'
import type { FinaleFilmImages } from './finaleFilmMedia'
import { ForestFilmCanvas } from './ForestFilmCanvas'

export function DarkForestFilm({
  images,
  shot,
  shotKey,
  onFeatured,
}: {
  images: FinaleFilmImages
  shot: ForestShot
  shotKey: string | number
  onFeatured?: (id: string) => void
}) {
  return (
    <ForestFilmCanvas
      images={images}
      sceneKey={shotKey}
      createScene={() => {
        let previous: string | undefined
        const performance = shot.kind === 'ceremony' ? shot.performance : undefined
        if (performance) void performance.play().catch(() => undefined)
        return {
          draw(context, now, elapsed) {
            const featured = drawDarkForestFilm(context, images, shot, now / 1000, elapsed)
            if (featured && featured !== previous) onFeatured?.(featured)
            previous = featured
          },
          dispose: performance ? () => performance.pause() : undefined,
        }
      }}
    />
  )
}
