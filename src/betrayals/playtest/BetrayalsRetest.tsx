import { configureStore, type UnknownAction } from '@reduxjs/toolkit'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Provider, useStore } from 'react-redux'
import { useSearchParams } from 'react-router'
import { I18nProvider } from '../../i18n'
import settingsReducer, { setLocalization } from '../../store/settingsSlice'
import type { RootState } from '../../store/store'
import { BetrayalsAdBreak } from '../BetrayalsAdBreak'
import BetrayalsScreen from '../BetrayalsScreen'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import { ULTIMATUM_MIN_CAST } from '../recruitment'
import { BETRAYALS_AD_BREAK_LEAD_MS } from '../useBetrayalsAdBreak'
import { challengeRetests, retestRun, type RetestScenario } from './retestScenarios'
import { fixCaseNote, fixRetestChecks, type FixRetestId } from './fixRetestScenarios'
import {
  dec9RetestChecks,
  dec9RetestDetails,
  isDec9Retest,
  type Dec9RetestId,
} from './dec9RetestChecks'
import './betrayals-followup-playtest.css'

const FixCase = lazy(() => import('./BetrayalsFixRetest'))
const Dec9Case = lazy(() => import('./Dec9RetestCase'))
const RolePlaytest = lazy(() => import('./BetrayalsRolePlaytest'))
const fixCaseTitles = new Map<string, string>(
  fixRetestChecks.flatMap<readonly [FixRetestId, string]>(({ cases }) => cases)
)
const isFix = (value: string | null): value is FixRetestId =>
  value !== null && fixCaseTitles.has(value)

const checks: readonly {
  title: string
  steps: string
  cases: readonly (readonly [RetestScenario, string])[]
}[] = [
  {
    title: 'Castle social playtest',
    steps:
      'Tap a guest portrait to read their profile. Open Social and choose Gallery Circle to consult the group or make a separate vote pitch. The Betrayer case also starts with teammates you already know, so you can hold a Secret meeting before the vote.',
    cases: [
      ['social-alliance', 'Play as a Loyal'],
      ['social-betrayer', 'Play as a Betrayer'],
    ],
  },
  {
    title: 'Finale videos',
    steps:
      'Choose The End on the winner reveal. Let the credits finish, then watch the promo and check that the game returns to the hub. Replay on a fresh run.',
    cases: [['finale', 'Play the finale']],
  },
  {
    title: 'Spinning Eye',
    steps:
      'Watch the gold Eye spin in the castle. A short break lasts two seconds. Use Replay short break to watch it again.',
    cases: [['short-break', 'Show the short break']],
  },
  {
    title: 'Percentage Panic',
    steps:
      'Lock a guess on the compact phone. Check that the reveal question is smaller and that Next Round is visible above the score details.',
    cases: [['percentage', 'Play Percentage Panic']],
  },
  {
    title: 'Deck of Darkness',
    steps:
      'Choose Depth Run, pick a charm, and play a memory round. Review the opponents’ mistakes and remaining life in the round results.',
    cases: [['darkness', 'Play Deck of Darkness']],
  },
  {
    title: 'Mystic Chamber',
    steps:
      'Start Grid of Luck and follow the First turn tips. Turn on Auto-advance rivals and check that the game still waits for your choices and gives you time to read the reveal.',
    cases: [['chamber', 'Play Mystic Chamber']],
  },
  {
    title: 'Lone Betrayer ultimatum',
    steps: `Receive the ultimatum with ${ULTIMATUM_MIN_CAST} guests and choose to join or leave. After accepting, open the Conclave ballot on the same night. In the send case, choose Ivy to see an acceptance or Dex to see a refusal.`,
    cases: [
      ['receive-ultimatum', 'Receive the ultimatum'],
      ['send-ultimatum', 'Send the ultimatum'],
    ],
  },
  {
    title: 'Round Table replies',
    steps:
      'Read through the opening exchanges. Listen for Remy answering Nico about Jax and Mimi explaining her two votes. Listen to more to see another exchange.',
    cases: [['round-table', 'Open Round Table']],
  },
  {
    title: 'Conclave closing lines',
    steps: `Continue through the discussion to the last line before Open ballot. Compare the shared decision to the solo decision with ${ULTIMATUM_MIN_CAST - 1} guests, when recruitment has closed.`,
    cases: [
      ['shared-conclave', 'Shared Conclave'],
      ['solo-conclave', 'Solo Conclave'],
    ],
  },
]

const caseTitles = new Map(checks.flatMap(({ cases }) => cases))
const isScenario = (value: string | null): value is RetestScenario =>
  value !== null && caseTitles.has(value as RetestScenario)

function ShortBreakCase() {
  const [active, setActive] = useState(true)
  useEffect(() => {
    if (!active) return
    const timer = window.setTimeout(() => setActive(false), BETRAYALS_AD_BREAK_LEAD_MS)
    return () => window.clearTimeout(timer)
  }, [active])

  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body followup-playtest__intro">
        <h1>Ad break</h1>
        <p>Break finished. The season can continue.</p>
        <div className="followup-playtest__launches">
          <button type="button" onClick={() => setActive(true)}>
            Replay short break
          </button>
        </div>
      </div>
      <BetrayalsAdBreak active={active} />
    </main>
  )
}

function SeasonCase({
  scenario,
  take,
}: {
  scenario: Exclude<RetestScenario, 'short-break'>
  take: string
}) {
  const [run] = useState(() => retestRun(scenario, take))
  const challengeKey = challengeRetests[scenario as keyof typeof challengeRetests]
  return <BetrayalsScreen playtestRun={run} playtestSetup={{ challengeKey }} />
}

function RetestCases() {
  const [search, setSearch] = useSearchParams()
  const { language, setLanguage } = useBetrayalsLanguage()
  const [compact, setCompact] = useState(false)
  const scenario = search.get('scenario')
  const take = search.get('take')

  if (search.get('view') === 'roles')
    return (
      <Suspense fallback={<p role="status">Loading preview.</p>}>
        <RolePlaytest />
      </Suspense>
    )

  const currentDec9 = isDec9Retest(scenario)
  if ((currentDec9 || isFix(scenario)) && take) {
    const scenarioLanguage = search.get('language') === 'bg' ? 'bg' : 'en'
    if (search.get('preview') === '1') {
      return (
        <Suspense fallback={<p role="status">Loading preview…</p>}>
          {currentDec9 ? (
            <Dec9Case key={scenario + ':' + take} scenario={scenario} take={take} />
          ) : (
            <FixCase key={scenario + ':' + take} scenario={scenario} take={take} />
          )}
        </Suspense>
      )
    }
    const child = new URLSearchParams({ scenario, take, language: scenarioLanguage, preview: '1' })
    const compactPhone = search.get('phone') === 'compact'
    const lab = scenario === 'capitalization-ai'
    const details = dec9RetestDetails(scenario)
    const label = details?.label ?? fixCaseTitles.get(scenario)
    const note = currentDec9 ? details?.steps : fixCaseNote(scenario, take)

    function setCaseOption(key: string, value: string) {
      setSearch(
        (current) => {
          const next = new URLSearchParams(current)
          next.set(key, value)
          return next
        },
        { replace: true }
      )
    }
    return (
      <main className="followup-playtest followup-playtest--fix">
        <header className="followup-playtest__fix-toolbar">
          <div className="followup-playtest__launches">
            <button type="button" onClick={() => setSearch({}, { replace: true })}>
              All test cases
            </button>
            <button type="button" onClick={() => setCaseOption('take', crypto.randomUUID())}>
              Restart case
            </button>
            {currentDec9 && (
              <>
                <select
                  aria-label="Game language"
                  value={scenarioLanguage}
                  onChange={(event) => setCaseOption('language', event.target.value)}
                >
                  <option value="en">English</option>
                  <option value="bg">Български</option>
                </select>
                <select
                  aria-label="Phone size"
                  value={compactPhone ? 'compact' : 'standard'}
                  onChange={(event) => setCaseOption('phone', event.target.value)}
                >
                  <option value="standard">390 × 844</option>
                  <option value="compact">320 × 568</option>
                </select>
              </>
            )}
          </div>
          <h1>{label}</h1>
          {note && <p>{note}</p>}
        </header>
        <iframe
          key={take + ':' + scenarioLanguage}
          title={label}
          src={'#/qa/retest?' + child.toString()}
          allow="autoplay; web-share; clipboard-write"
          width={lab ? 960 : compactPhone ? 320 : 390}
          height={lab ? 740 : compactPhone ? 568 : 844}
        />
      </main>
    )
  }

  if (isScenario(scenario) && take) {
    if (search.get('phone') === 'compact') {
      const child = new URLSearchParams({ scenario, take, language })
      return (
        <main className="followup-playtest followup-playtest--phone">
          <div className="followup-playtest__phone-toolbar">
            <button type="button" onClick={() => setSearch({}, { replace: true })}>
              All test cases
            </button>
            <span>320 × 568</span>
          </div>
          <iframe
            title={caseTitles.get(scenario)}
            src={`#/qa/retest?${child}`}
            allow="autoplay"
            width={320}
            height={568}
          />
        </main>
      )
    }

    return scenario === 'short-break' ? (
      <ShortBreakCase key={take} />
    ) : (
      <SeasonCase key={`${scenario}:${take}`} scenario={scenario} take={take} />
    )
  }

  function launch(next: RetestScenario | FixRetestId | Dec9RetestId) {
    const params = new URLSearchParams({
      scenario: next,
      take: crypto.randomUUID(),
      language: dec9RetestDetails(next)?.language ?? language,
    })
    if (compact) params.set('phone', 'compact')
    setSearch(params)
  }

  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body">
        <header className="followup-playtest__intro">
          <h1>Betrayals retest</h1>
          <p>
            Open any case to start a fresh test season. Use your browser’s Back button to return
            here.
          </p>
          <div className="followup-playtest__launches">
            <button
              type="button"
              onClick={() =>
                setSearch({ view: 'roles', language, ...(compact && { phone: 'compact' }) })
              }
            >
              Explore Castle Roles
            </button>
          </div>
          <div className="followup-playtest__settings">
            <label>
              Game language
              <select
                value={language}
                onChange={(event) => setLanguage(event.target.value === 'bg' ? 'bg' : 'en')}
              >
                <option value="en">English</option>
                <option value="bg">Български</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={compact}
                onChange={(event) => setCompact(event.target.checked)}
              />
              Compact phone preview (320 × 568)
            </label>
          </div>
        </header>
        {(
          [
            ['December 9 feedback', dec9RetestChecks],
            ['Previous fixes', fixRetestChecks],
            ['Earlier playtests', checks],
          ] as const
        ).map(([section, items]) => (
          <section className="followup-playtest__group" key={section}>
            <h2>{section}</h2>
            <div className="followup-playtest__cases">
              {items.map(({ title, steps, cases }) => (
                <article key={title} className="followup-playtest__case">
                  <h3>{title}</h3>
                  <p>{steps}</p>
                  <div className="followup-playtest__launches">
                    {cases.map(([id, label]) => (
                      <button type="button" key={id} onClick={() => launch(id)}>
                        {label}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}

export default function BetrayalsRetest() {
  const app = useStore<RootState>()
  const [search] = useSearchParams()
  const requestedLanguage = search.get('language')
  const rolePreview = search.get('view') === 'roles' && search.get('preview') === '1'
  const [store] = useState(() => {
    const base = app.getState()
    const initial = {
      ...base,
      settings: {
        ...base.settings,
        localization: {
          ...base.settings.localization,
          language: requestedLanguage === 'bg' ? 'bg-BG' : 'en-US',
        },
      },
    } satisfies RootState
    return configureStore({
      reducer: (state: RootState = initial, action: UnknownAction) => {
        const settings = settingsReducer(state.settings, action)
        return settings === state.settings ? state : { ...state, settings }
      },
    })
  })
  useEffect(() => {
    if (rolePreview && (requestedLanguage === 'en' || requestedLanguage === 'bg'))
      store.dispatch(setLocalization({ language: requestedLanguage === 'bg' ? 'bg-BG' : 'en-US' }))
  }, [store, requestedLanguage, rolePreview])

  return (
    <Provider store={store}>
      <I18nProvider betrayals>
        <RetestCases />
      </I18nProvider>
    </Provider>
  )
}
