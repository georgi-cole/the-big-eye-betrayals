import {
  CASTLE_ROLE_CATALOG,
  CHANGE_OF_HEART_CAST,
  CLAIRVOYANT_MAX_USES,
  INFLUENCE_ROLE_MAX_USES,
  MAYOR_LAST_DAY,
  MAYOR_MAX_USES,
  SECRET_BETRAYER_CAST,
  type CastleRoleId,
} from '../castleRoles'
import type { useBetrayalsLanguage } from './useBetrayalsLanguage'

export function castleRoleDescription(
  id: CastleRoleId,
  t: ReturnType<typeof useBetrayalsLanguage>['t']
) {
  switch (id) {
    case 'mayor':
      return t('Double your first ballot at up to {uses} Round Tables through Day {day}.', {
        uses: MAYOR_MAX_USES,
        day: MAYOR_LAST_DAY,
      })
    case 'alpha-betrayer':
      return t('Double your opening nomination at up to {uses} separate Conclaves.', {
        uses: INFLUENCE_ROLE_MAX_USES,
      })
    case 'politician':
      return t('Direct one other guest’s first ballot at up to {uses} separate Round Tables.', {
        uses: INFLUENCE_ROLE_MAX_USES,
      })
    case 'secret-betrayer':
      return t(
        'While hidden, choose the murder target from a sealed shortlist. Join the Conclave when {cast} guests remain.',
        { cast: SECRET_BETRAYER_CAST }
      )
    case 'change-of-heart':
      return t(
        'Receive a private offer at dawn to join the Betrayers when {cast} or fewer guests remain.',
        { cast: CHANGE_OF_HEART_CAST }
      )
    case 'clairvoyant':
      return t(
        'Privately see who won Night Shields on up to {uses} hidden Shield Trial results screens.',
        {
          uses: CLAIRVOYANT_MAX_USES,
        }
      )
    default:
      return t(CASTLE_ROLE_CATALOG[id].description)
  }
}
