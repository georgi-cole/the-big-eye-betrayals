import type { CSSProperties } from 'react'
import { appearanceFromAssetUrl } from '../appearance/catalog'
import { isBetrayalsLook } from './betrayalsAppearance'
import { BETRAYALS_AI_POOL } from './cast'

type CinematicIdentity = { id: string; portrait?: string; human?: boolean }

const assets = import.meta.env.BASE_URL + 'assets/'
const rosterPortraits = new Map(BETRAYALS_AI_POOL.map(({ id, portrait }) => [id, portrait]))
const rosterBustCrops = {
  pax: { left: '-75%', top: '-18.3%', width: '250%' },
  kian: { left: '-56%', top: '-13.2%', width: '212%' },
} satisfies Record<string, CSSProperties>

export function cinematicLookId({ id, portrait, human }: CinematicIdentity) {
  const look = appearanceFromAssetUrl(portrait)
  if (look?.kind === 'catalog' && isBetrayalsLook(look.lookId)) return look.lookId

  const rosterPortrait = rosterPortraits.get(id)
  if (!human && rosterPortrait && (!portrait || portrait === rosterPortrait)) return id
}

export function seatedCutout(id: string): { src: string; crop?: CSSProperties } {
  // Use the canonical portraits where the old seated artwork differs from the roster.
  if (id === 'pax' || id === 'kian') {
    return {
      src: assets + 'ceremonies/characters/' + id + '/ceremony-front.webp',
      crop: rosterBustCrops[id],
    }
  }
  return { src: assets + 'betrayals/round-table/' + id + '.webp' }
}
