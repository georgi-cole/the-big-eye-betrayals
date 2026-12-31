import { useState } from 'react'
import { useSearchParams } from 'react-router'
import BetrayalsScreen from '../BetrayalsScreen'
import { CASTLE_ROLE_CATALOG } from '../castleRoles'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import { roleStrategyTitle } from '../roleStrategyRules'
import { retestRun } from './retestScenarios'
import {
  isRolePlaytestCase,
  isRolePlaytestSituation,
  prepareRolePlaytest,
  rolePlaytestCases,
  rolePlaytestIds,
  rolePlaytestSituations,
  type RolePlaytestCase,
  type RolePlaytestSituation,
} from './rolePlaytestScenarios'

const roles = [...new Set(rolePlaytestIds.map((id) => rolePlaytestCases[id].role))].sort((a, b) =>
  CASTLE_ROLE_CATALOG[a].title.localeCompare(CASTLE_ROLE_CATALOG[b].title)
)

function RolePreview({
  id,
  take,
  situation,
}: {
  id: RolePlaytestCase
  take: string
  situation: RolePlaytestSituation
}) {
  const [preview] = useState(() =>
    prepareRolePlaytest(
      { ...retestRun('darkness', 'role-' + take), ruleset: 'balanced-v2' },
      id,
      situation
    )
  )
  return <BetrayalsScreen playtestRun={preview.run} playtestSetup={preview.setup} />
}

export default function BetrayalsRolePlaytest() {
  const [search, setSearch] = useSearchParams()
  const { language, setLanguage, t } = useBetrayalsLanguage()
  const [initialTake] = useState(() => crypto.randomUUID())
  const requested = search.get('roleCase')
  const id = isRolePlaytestCase(requested) ? requested : 'medium-record'
  const { role, action, panel, context, instructions: privateInstructions } = rolePlaytestCases[id]
  const requestedSituation = search.get('situation')
  const situation = isRolePlaytestSituation(requestedSituation) ? requestedSituation : 'standard'
  const take = search.get('take') ?? initialTake
  const compact = search.get('phone') === 'compact'
  const title = t(CASTLE_ROLE_CATALOG[role].title)
  const roleCases = rolePlaytestIds.filter(
    (candidate) => rolePlaytestCases[candidate].role === role
  )

  if (search.get('preview') === '1')
    return <RolePreview key={id + ':' + take} id={id} take={take} situation={situation} />

  function openCase(next: RolePlaytestCase, replace = false, setup = situation) {
    const params = new URLSearchParams({
      view: 'roles',
      roleCase: next,
      take: crypto.randomUUID(),
      situation: setup,
      language,
    })
    if (compact) params.set('phone', 'compact')
    setSearch(params, { replace })
  }

  const child = new URLSearchParams({
    view: 'roles',
    roleCase: id,
    take,
    preview: '1',
    language,
    situation,
  })
  const instructions = privateInstructions
    ? t(privateInstructions)
    : panel === 'social' && action
      ? t('Choose “{action}” in Social and press Execute. Read the result in Castle Wire.', {
          action: t(roleStrategyTitle(action)),
        })
      : t('Read Mimi’s request in the Inbox and choose a reply.')

  return (
    <main className="followup-playtest role-playtest">
      <div className="followup-playtest__body">
        <header className="followup-playtest__intro">
          <h1>{t('Castle Role playtest')}</h1>
          <div className="followup-playtest__launches">
            <button type="button" onClick={() => setSearch({})}>
              {t('All test cases')}
            </button>
          </div>
        </header>
        <div className="role-playtest__layout">
          <section className="role-playtest__controls" aria-label={t('Case setup')}>
            <div className="followup-playtest__settings">
              <label>
                {t('Castle Role')}
                <select
                  value={role}
                  onChange={(event) => {
                    const next = rolePlaytestIds.find(
                      (candidate) => rolePlaytestCases[candidate].role === event.target.value
                    )
                    if (next) openCase(next)
                  }}
                >
                  {roles.map((roleId) => (
                    <option key={roleId} value={roleId}>
                      {t(CASTLE_ROLE_CATALOG[roleId].title)}
                    </option>
                  ))}
                </select>
              </label>
              {panel !== 'game' && (
                <label>
                  {t('Relationship and evidence')}
                  <select
                    value={situation}
                    onChange={(event) => {
                      const value = event.target.value
                      if (isRolePlaytestSituation(value)) openCase(id, false, value)
                    }}
                  >
                    {Object.entries(rolePlaytestSituations).map(([key, { title }]) => (
                      <option key={key} value={key}>
                        {t(title)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {t('Game language')}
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
                  onChange={(event) => {
                    const next = new URLSearchParams(search)
                    next.set('take', take)
                    if (event.target.checked) next.set('phone', 'compact')
                    else next.delete('phone')
                    setSearch(next, { replace: true })
                  }}
                />
                {t('Compact phone preview')}
              </label>
            </div>
            <div className="followup-playtest__case">
              <h2>{title}</h2>
              {roleCases.length > 1 && (
                <div className="role-playtest__situations" role="group" aria-label={t('Situation')}>
                  {roleCases.map((candidate) => (
                    <button
                      type="button"
                      key={candidate}
                      aria-pressed={candidate === id}
                      onClick={() => openCase(candidate)}
                    >
                      {t(rolePlaytestCases[candidate].title)}
                    </button>
                  ))}
                </div>
              )}
              {context && <p>{t(context)}</p>}
              {panel !== 'game' && situation !== 'standard' && (
                <p>{t(rolePlaytestSituations[situation].context)}</p>
              )}
              <p>{instructions}</p>
              <div className="followup-playtest__launches">
                <button type="button" onClick={() => openCase(id, true)}>
                  {t('Restart case')}
                </button>
              </div>
            </div>
          </section>
          <iframe
            key={id + ':' + take}
            title={t('{role} preview', { role: title })}
            src={'#/qa/retest?' + child.toString()}
            width={compact ? 320 : 390}
            height={compact ? 568 : 844}
          />
        </div>
      </div>
    </main>
  )
}
