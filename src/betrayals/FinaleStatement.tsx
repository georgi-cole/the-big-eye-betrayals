import { useState } from 'react'
import { canRecordFinalePosition, finaleMemory } from './dayFlow'
import type { Run } from './run'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './FinaleStatement.css'

export function FinaleStatement({
  run,
  onPosition,
}: {
  run: Run
  onPosition: (guestId: string, stance: 'trust' | 'doubt') => void
}) {
  const { t, castName } = useBetrayalsLanguage()
  const guests = run.seats.filter(({ id, exit }) => id !== run.humanId && !exit)
  const [selected, setSelected] = useState('')
  const guest = guests.find(({ id }) => id === selected) ?? guests[0]
  const position = run.dayFlow?.finale
  const recorded = position && guests.find(({ id }) => id === position.guestId)
  if (recorded && position) {
    return (
      <p className="finale-statement__record" role="status">
        {t(position.stance === 'trust' ? 'You backed {name}.' : 'You questioned {name}.', {
          name: castName(recorded.id, recorded.name),
        })}
      </p>
    )
  }
  if (!guest || !canRecordFinalePosition(run)) return null
  const name = castName(guest.id, guest.name)
  const { kept, broke, againstYou } = finaleMemory(run, guest.id)
  const pour = run.fireRounds?.at(-1)?.votes.find(({ voterId }) => voterId === guest.id)
  return (
    <details className="finale-statement">
      <summary>{t('Make a final statement')}</summary>
      <label>
        <span>{t('Choose a guest')}</span>
        <select value={guest.id} onChange={(event) => setSelected(event.target.value)}>
          {guests.map(({ id, name }) => (
            <option key={id} value={id}>
              {castName(id, name)}
            </option>
          ))}
        </select>
      </label>
      <p className="finale-statement__memory">
        {t('Promises kept: {kept} · Broken: {broke} · Votes against you: {votes}', {
          kept,
          broke,
          votes: againstYou,
        })}
        {pour && (
          <>
            {' · '}
            {t('Previous pour')}: {t(pour.choice === 'end' ? 'Water' : 'Gasoline')}
          </>
        )}
      </p>
      <div className="finale-statement__actions">
        <button
          type="button"
          className="betrayals-ceremony-action--compact"
          onClick={() => onPosition(guest.id, 'trust')}
        >
          {t('Back {name}', { name })}
        </button>
        <button
          type="button"
          className="betrayals-ceremony-action--compact"
          onClick={() => onPosition(guest.id, 'doubt')}
        >
          {t('Question {name}', { name })}
        </button>
      </div>
    </details>
  )
}
