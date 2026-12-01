import { useState } from 'react'
import { useSearchParams } from 'react-router'
import BetrayalsScreen from './BetrayalsScreen'
import { recruitmentPlaytestNight } from './recruitmentPlaytest'
import type { RecruitmentKind } from './recruitment'
import './BetrayalsRecruitmentPlaytest.css'

function PlaytestSeason({ kind, take }: { kind: RecruitmentKind; take: string }) {
  const [run] = useState(() => recruitmentPlaytestNight(kind, take))
  return <BetrayalsScreen playtestRun={run} />
}

export default function BetrayalsRecruitmentPlaytest() {
  const [search, setSearch] = useSearchParams()
  const kind = search.get('scenario')
  const take = search.get('take')
  if ((kind === 'invitation' || kind === 'ultimatum') && take) {
    return <PlaytestSeason key={kind + take} kind={kind} take={take} />
  }

  function open(scenario: RecruitmentKind) {
    setSearch({ scenario, take: crypto.randomUUID() })
  }

  return (
    <main className="betrayals-recruitment-playtest">
      <section>
        <h1>Recruitment playtest</h1>
        <p>
          Start at Night and choose <strong>Go to sleep</strong>. After the knock, answer the offer.
          Use your browser’s Back button to return here and try the other choice.
        </p>
        <button
          type="button"
          className="betrayals-ceremony-action--primary"
          onClick={() => open('invitation')}
        >
          Anonymous invitation
        </button>
        <button
          type="button"
          className="betrayals-ceremony-action--secondary"
          onClick={() => open('ultimatum')}
        >
          Lone Betrayer ultimatum
        </button>
      </section>
    </main>
  )
}
