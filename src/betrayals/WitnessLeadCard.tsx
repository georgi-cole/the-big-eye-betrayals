import type { leadForPlayer } from './intel'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

type Props = {
  lead: NonNullable<ReturnType<typeof leadForPlayer>>
  onAsk?: () => void
}

export function WitnessLeadCard({ lead, onAsk }: Props) {
  const { t } = useBetrayalsLanguage()
  return (
    <section className="betrayals-witness-lead" aria-label={t('Voting intel')}>
      <strong>
        {t('{suspect} floated a vote against {pitch}', {
          suspect: lead.suspect,
          pitch: lead.pitch,
        })}
      </strong>
      <p>
        {t('{source} heard the pitch firsthand and asked you to keep it private.', {
          source: lead.source,
        })}{' '}
        {t('{relay} got the story from {source}.', { relay: lead.relay, source: lead.source })}{' '}
        {t('{witness} was there too.', { witness: lead.witness })}
      </p>
      {lead.promised ? (
        <p role="status">
          {t('{witness} will confirm the pitch if you call on them at the table.', {
            witness: lead.witness,
          })}
        </p>
      ) : onAsk ? (
        <button type="button" disabled={!lead.canAsk} onClick={onAsk}>
          {t('Ask {witness} privately', { witness: lead.witness })} <span>{t('· 1 energy')}</span>
        </button>
      ) : null}
    </section>
  )
}
