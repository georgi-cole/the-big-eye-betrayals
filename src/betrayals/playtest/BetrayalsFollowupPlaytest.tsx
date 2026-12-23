import { configureStore, type UnknownAction } from '@reduxjs/toolkit'
import { useEffect, useState } from 'react'
import { Provider, useStore } from 'react-redux'
import { useSearchParams } from 'react-router'
import { I18nProvider } from '../../i18n'
import {
  adUsageDay,
  adUsesOnDate,
  BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT as dailyLimit,
  BETRAYALS_SOCIAL_RECHARGE_PLACEMENT as rechargePlacement,
} from '../../services/ads/adDailyUsage'
import { isAdDailyLimitReached } from '../../services/ads/adsService'
import adsReducer, { recordAdShown, resetDailyUsage } from '../../store/adsSlice'
import { useAppDispatch, useAppSelector } from '../../store/hooks'
import settingsReducer from '../../store/settingsSlice'
import type { RootState } from '../../store/store'
import BetrayalsScreen, { type BetrayalsPlaytestSetup } from '../BetrayalsScreen'
import { CinematicScene, type CinematicSceneData } from '../CinematicScene'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import {
  followupRun,
  followupScenarios,
  isFollowupScenario,
  type FollowupScenario,
} from './followupScenarios'
import './betrayals-followup-playtest.css'

const previewAdsKey = 'big-eye:qa:followup:ad-usage'

const checks = [
  {
    title: 'Three Energy recharges',
    scenarios: ['energy-social', 'energy-inbox'],
    steps:
      'Watch a simulated ad in Social. Return here and launch Inbox. Tap a paid Kian reply to open Out of Energy, then recharge again. Relaunch either case for a third recharge and confirm a fourth is blocked in both places.',
  },
  {
    title: 'One Trap Auction briefing',
    scenarios: ['trap-auction'],
    steps:
      'Start the challenge from the castle TV. Read the rules and start the countdown. Bidding should open directly after the countdown. Submit a bid, then try the in-game Rules button.',
  },
  {
    title: 'Private Betrayer strategy',
    scenarios: ['betrayer-social'],
    steps:
      'In Mimi’s profile, try Plan a diversion, Arrange public cover, or Keep our distance. She can refuse. If she agrees to both cover and distance, the latest agreement takes effect. Open Kian’s profile to compare the actions.',
  },
  {
    title: 'Number Trivia keypad',
    scenarios: ['number-trivia'],
    steps:
      'At a narrow phone size, start the challenge and enter, edit, and lock in a number. The question, every key, Skip, and Lock in should fit on screen together.',
  },
  {
    title: 'Timing Bar round controls',
    scenarios: ['timing-bar'],
    steps:
      'Play a round and scroll the standings. The round controls should remain reachable. Let the timer expire and choose Skip to final results for a quick check of the final Continue.',
  },
  {
    title: 'Mimi’s two Round Table replies',
    scenarios: ['round-table'],
    steps:
      'Tap Read all if the opening dialogue is still playing. Select Ask at the table, then Mimi. Use the arrows beside Ask for a reason to find Make a case and Press hard. Compare both exchanges about Ash and Quinn, then try the reverse order in Bulgarian.',
  },
  {
    title: 'Kian’s follow-up in Inbox',
    scenarios: ['inbox-reply'],
    steps:
      'Kian has already discussed both topics with you. Try one reply, then relaunch and try the other. Each should resolve the conversation and leave your Energy at 4.',
  },
  {
    title: 'Fallout after a public vote',
    scenarios: ['conclave', 'aftermath', 'aftermath-trust'],
    steps:
      'Mimi survived your accusation and ballot. Hear her at the Conclave or answer her Inbox confrontation the next day. Relaunch to try all four replies. Compare her reaction when you already had a history of working together.',
  },
  {
    title: 'Revise a plan or suspicion once',
    scenarios: ['revisions'],
    steps:
      'Kian starts with some trust in you. Plan a vote, pick a different target once, then try a third. Repeat with Share a suspicion. Relaunch and use Build trust several times to compare the later Influence gains.',
  },
] as const satisfies readonly {
  title: string
  scenarios: readonly FollowupScenario[]
  steps: string
}[]

function conclaveCheck(t: (source: string) => string) {
  return {
    title: t('Conclave action cards'),
    launches: [
      ['conclave-cards', t('Open the Conclave alliance')],
      ['conclave-replan', t('Replan after Immunity')],
    ],
    steps: t(
      'Try public cover and a banishment plan in the same day. Use Replan after Immunity to replace a target who just became safe.'
    ),
  } satisfies { title: string; launches: [FollowupScenario, string][]; steps: string }
}

function newChecks(t: (source: string) => string) {
  return [
    {
      title: t('Alliance vote conversations'),
      launches: [['consultation', t('Consult Dex, Bea and Rey')]],
      steps: t(
        'Open your alliance and consult it. Compare each guest’s first choice and willingness to back another name. Ask a member about the vote in Social, then check their Inbox messages.'
      ),
    },
    {
      title: t('Guest-initiated conversations'),
      launches: [
        ['lunch-context', t('Ash asks about Mimi')],
        ['cocktail-context', t('Blue talks after the vote')],
      ],
      steps: t('Ask the guest what they mean. Read how the reply follows the opening topic.'),
    },
    {
      title: t('Round Table pacing'),
      launches: [['table-pace', t('Question Pax about the vote')]],
      steps: t(
        'Watch the pause between messages. Use Ask at the table, select Pax, and ask for a reason. Compare the reply about Finn and Remy.'
      ),
    },
    {
      title: t('Betrayer alliances'),
      launches: [
        ['conclave-allies', t('Teammates only')],
        ['mixed-allies', t('Mixed membership')],
      ],
      steps: t(
        'Found an alliance with Mimi and Dex, then open it to see the separate Conclave action cards. In Mixed membership, invite Mimi and Kian together and compare the available actions. Try Mimi and another guest to see how a refusal works.'
      ),
    },
    {
      title: t('Witnessed shield request'),
      launches: [['shield-witness', t('Open Ash’s request')]],
      steps: t('Read how Ash explains seeing you claim the shield.'),
    },
    {
      title: t('Conclave seating'),
      launches: [['conclave', t('Watch the Conclave')]],
      steps: t('Compare the full table and the close-up when a guest speaks.'),
    },
  ] satisfies { title: string; launches: [FollowupScenario, string][]; steps: string }[]
}

function artChecks(t: (source: string) => string) {
  return [
    {
      label: t('Ridge view at night'),
      scene: { id: 'ridge-night', kind: 'nightfall', castleNightShot: 'ridge', weather: 'mist' },
    },
    {
      label: t('Ridge view at dawn'),
      scene: {
        id: 'ridge-dawn',
        kind: 'castle-wakes',
        castleNightShot: 'ridge',
        nightWeather: 'mist',
        weather: 'clear',
      },
    },
    {
      label: t('Castle gate at night'),
      scene: { id: 'gate-night', kind: 'nightfall', castleNightShot: 'gate', weather: 'rain' },
    },
    {
      label: t('Castle gate at dawn'),
      scene: {
        id: 'gate-dawn',
        kind: 'castle-wakes',
        castleNightShot: 'gate',
        nightWeather: 'rain',
        weather: 'snow',
      },
    },
    {
      label: t('Hotel from above'),
      scene: {
        id: 'hotel-overhead',
        kind: 'death-letter',
        weather: 'mist',
        nightRoom: { angle: 'overhead', sky: 'quarter', silhouette: 'narrow' },
      },
    },
    {
      label: t('Hotel at pillow height'),
      scene: {
        id: 'hotel-pillow',
        kind: 'death-letter',
        weather: 'rain',
        nightRoom: { angle: 'pillow', sky: 'storm', silhouette: 'broad' },
      },
    },
    {
      label: t('Courtyard at night'),
      scene: {
        id: 'courtyard-night',
        kind: 'nightfall',
        castleNightShot: 'courtyard',
        weather: 'clear',
      },
    },
    {
      label: t('Courtyard at dawn'),
      scene: {
        id: 'courtyard-dawn',
        kind: 'castle-wakes',
        castleNightShot: 'courtyard',
        nightWeather: 'clear',
        weather: 'snow',
      },
    },
    {
      label: t('West tower at night'),
      scene: {
        id: 'west-night',
        kind: 'nightfall',
        castleNightShot: 'west-tower',
        weather: 'snow',
      },
    },
    {
      label: t('West tower at dawn'),
      scene: {
        id: 'west-dawn',
        kind: 'castle-wakes',
        castleNightShot: 'west-tower',
        nightWeather: 'snow',
        weather: 'mist',
      },
    },
    {
      label: t('East wing at night'),
      scene: { id: 'east-night', kind: 'nightfall', castleNightShot: 'east-wing', weather: 'rain' },
    },
    {
      label: t('East wing at dawn'),
      scene: {
        id: 'east-dawn',
        kind: 'castle-wakes',
        castleNightShot: 'east-wing',
        nightWeather: 'rain',
        weather: 'clear',
      },
    },
    {
      label: t('Hotel from the foot of the bed'),
      scene: {
        id: 'footboard',
        kind: 'death-letter',
        weather: 'rain',
        nightRoom: { angle: 'footboard', sky: 'storm', silhouette: 'narrow' },
      },
    },
    {
      label: t('Hotel from beside the bed'),
      scene: {
        id: 'bedside',
        kind: 'death-letter',
        weather: 'snow',
        nightRoom: { angle: 'bedside', sky: 'full', silhouette: 'broad' },
      },
    },
  ] satisfies { label: string; scene: CinematicSceneData }[]
}

function makePreviewStore(base: RootState) {
  const ads = adsReducer(undefined, { type: 'qa/init' })
  let used = 0
  try {
    used = Math.min(
      dailyLimit,
      adUsesOnDate(JSON.parse(sessionStorage.getItem(previewAdsKey) ?? 'null'), adUsageDay())
    )
  } catch {
    // The preview still works in browsers with session storage disabled.
  }
  const initial: RootState = {
    ...base,
    ads: { ...ads, dailyUsage: { [rechargePlacement]: { date: adUsageDay(), count: used } } },
  }
  return configureStore({
    reducer: (state: RootState = initial, action: UnknownAction) => {
      const ads = adsReducer(state.ads, action)
      const settings = settingsReducer(state.settings, action)
      return ads === state.ads && settings === state.settings ? state : { ...state, ads, settings }
    },
  })
}

function TestSeason({ scenario, take }: { scenario: FollowupScenario; take: string }) {
  const [run] = useState(() => followupRun(scenario, take))
  const store = useStore<RootState>()
  const rechargeAd: BetrayalsPlaytestSetup['rechargeAd'] = {
    pending: false,
    available: (placement) =>
      placement === rechargePlacement && !isAdDailyLimitReached(placement, store.getState()),
    dailyLimitReached: (placement) => isAdDailyLimitReached(placement, store.getState()),
    // Test the production allowance and wallet without requesting a real ad or changing privacy settings.
    async request(placement) {
      if (placement !== rechargePlacement || isAdDailyLimitReached(placement, store.getState()))
        return false
      store.dispatch(recordAdShown(placement))
      return true
    },
  }
  return (
    <BetrayalsScreen
      playtestRun={run}
      playtestSetup={{ ...followupScenarios[scenario].setup, rechargeAd }}
    />
  )
}

function TestCases() {
  const [search, setSearch] = useSearchParams()
  const { t, language, setLanguage } = useBetrayalsLanguage()
  const [film, setFilm] = useState<CinematicSceneData>()
  const dispatch = useAppDispatch()
  const usage = useAppSelector((state) => state.ads.dailyUsage[rechargePlacement])
  const scenario = search.get('scenario')
  const take = search.get('take')
  const focus = search.get('focus')
  const conclaveAndArt = focus === 'conclave-art'
  const focused = focus === 'latest' || conclaveAndArt

  useEffect(() => {
    try {
      sessionStorage.setItem(previewAdsKey, JSON.stringify(usage ?? null))
    } catch {
      // The in-memory ad counter remains usable.
    }
  }, [usage])

  if (isFollowupScenario(scenario) && take) {
    return <TestSeason key={`${scenario}:${take}`} scenario={scenario} take={take} />
  }

  function launch(scenario: FollowupScenario) {
    setSearch({ scenario, take: crypto.randomUUID(), ...(focus ? { focus } : {}) })
  }

  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body">
        <header className="followup-playtest__intro">
          <h1>Betrayals playtest</h1>
          <p>
            {conclaveAndArt
              ? t(
                  'Play a cutscene or open a ready-made Conclave alliance. Use your browser’s Back button to return here.'
                )
              : t(
                  'Each launch opens a fresh season at the point you need. Use your browser’s Back button to return here and try another case.'
                )}
          </p>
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
            {!focused && (
              <div className="followup-playtest__ads">
                <span role="status">
                  {t('Simulated recharge ads · {used}/{limit} used', {
                    used: adUsesOnDate(usage, adUsageDay()),
                    limit: dailyLimit,
                  })}
                </span>
                <button type="button" onClick={() => dispatch(resetDailyUsage())}>
                  {t('Reset test ads')}
                </button>
              </div>
            )}
          </div>
        </header>
        <div className="followup-playtest__cases">
          <section className="followup-playtest__case followup-playtest__case--wide">
            <h2>{t('Castle and hotel artwork')}</h2>
            <p>
              {t(
                'Compare the new camera angles. Watch the castle windows and weather, and the weather framed by each bedroom window.'
              )}
            </p>
            <div className="followup-playtest__launches">
              {artChecks(t).map(({ label, scene }) => (
                <button type="button" key={scene.id} onClick={() => setFilm(scene)}>
                  {label}
                </button>
              ))}
            </div>
          </section>
          {[conclaveCheck(t), ...(conclaveAndArt ? [] : newChecks(t))].map(
            ({ title, launches, steps }) => (
              <section key={title} className="followup-playtest__case">
                <h2>{title}</h2>
                <p>{steps}</p>
                <div className="followup-playtest__launches">
                  {launches.map(([id, label]) => (
                    <button type="button" key={id} onClick={() => launch(id)}>
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            )
          )}
          {!focused &&
            checks.map(({ title, scenarios, steps }) => (
              <section key={title} className="followup-playtest__case">
                <h2>{title}</h2>
                <p>{steps}</p>
                <div className="followup-playtest__launches">
                  {scenarios.map((scenario) => (
                    <button type="button" key={scenario} onClick={() => launch(scenario)}>
                      {'title' in followupScenarios[scenario] && followupScenarios[scenario].title}
                    </button>
                  ))}
                </div>
              </section>
            ))}
        </div>
      </div>
      {film && <CinematicScene key={film.id} scene={film} onComplete={() => setFilm(undefined)} />}
    </main>
  )
}

export default function BetrayalsFollowupPlaytest() {
  const app = useStore<RootState>()
  const [store] = useState(() => makePreviewStore(app.getState()))
  return (
    <Provider store={store}>
      <I18nProvider betrayals>
        <TestCases />
      </I18nProvider>
    </Provider>
  )
}
