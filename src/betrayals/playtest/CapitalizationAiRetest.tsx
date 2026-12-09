import { useState } from 'react'
import {
  CAPITALIZATION_CONTINENTS,
  CAPITALIZATION_COUNTRIES_BY_CONTINENT,
} from '../../components/Capitalization/capitalizationData'
import { capitalFamiliarity } from '../../components/Capitalization/capitalizationFamiliarity'
import {
  buildCapitalizationHintOptions,
  computeCapitalizationQuestionScore,
  createCapitalizationAiRng,
  simulateCapitalizationAiPerformance,
} from '../../components/Capitalization/capitalizationUtils'

const questions = CAPITALIZATION_CONTINENTS.flatMap((continent) =>
  CAPITALIZATION_COUNTRIES_BY_CONTINENT[continent].map((country) => ({
    ...country,
    continent,
    questionNumber: 1,
  }))
).sort((a, b) => a.name.localeCompare(b.name))

const examples = ['France', 'Kenya', 'Guyana', 'Mozambique', 'Fiji', 'Palau']
const rivals = [
  'Mimi',
  'Dex',
  'Quinn',
  'Nico',
  'Sol',
  'Rae',
  'Kian',
  'Ivy',
  'Echo',
  'Ash',
  'Jax',
  'Remy',
].map((name, index) => ({
  id: name.toLowerCase(),
  name,
  isHuman: false,
  precomputedScore: 36 + ((index * 17) % 55),
}))

export function CapitalizationAiRetest() {
  const [country, setCountry] = useState('France')
  const [seed, setSeed] = useState(1)
  const question = questions.find(({ name }) => name === country) ?? questions[0]
  const hintOptions = buildCapitalizationHintOptions(question, seed)
  const rows = rivals.map((participant) => ({
    name: participant.name,
    performance: simulateCapitalizationAiPerformance(
      { question, participant, hintOptions },
      createCapitalizationAiRng({ seed, participantId: participant.id, questionNumber: 1 })
    ),
  }))
  const correct = rows.filter(({ performance }) => performance.guessed).length
  const hints = rows.filter(({ performance }) => performance.hintUsed).length

  return (
    <main className="followup-playtest">
      <div className="followup-playtest__body followup-playtest__intro capitalization-retest">
        <h1>Capitalization AI</h1>
        <div className="followup-playtest__launches" aria-label="Example countries">
          {examples.map((name) => (
            <button
              type="button"
              key={name}
              onClick={() => setCountry(name)}
              aria-pressed={country === name}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="followup-playtest__settings">
          <label>
            Country
            <select value={country} onChange={(event) => setCountry(event.target.value)}>
              {questions.map(({ id, name }) => (
                <option key={id}>{name}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setSeed(seed + 1)}>
            Run again
          </button>
        </div>
        <p aria-live="polite">
          {question.flag} <strong>{question.capital}</strong> ·{' '}
          {capitalFamiliarity(question).replace('-', ' ')} familiarity · {correct}/{rivals.length}{' '}
          correct · {hints} used hints · Run {seed}
        </p>
        <p>Hint options shown to rivals who ask: {hintOptions.join(' · ')}</p>
        <div className="capitalization-retest__rivals">
          {rows.map(({ name, performance }) => (
            <article key={name} className="followup-playtest__case">
              <h2>{name}</h2>
              {performance.wrongGuesses.length > 0 && (
                <p>Missed: {performance.wrongGuesses.join(', ')}</p>
              )}
              {performance.hint && (
                <p>
                  Used a hint
                  {performance.hint.ruledOut.length > 0
                    ? ' and ruled out ' + performance.hint.ruledOut.join(', ')
                    : ''}
                  .
                </p>
              )}
              <p>
                {performance.skipped
                  ? 'Passed'
                  : performance.guessed
                    ? 'Correct: ' + question.capital
                    : 'Wrong: ' + performance.hint?.answer}
                {' · '}
                {performance.skipped ? performance.wrongGuesses.length : performance.attempts}{' '}
                {(performance.skipped ? performance.wrongGuesses.length : performance.attempts) ===
                1
                  ? 'guess'
                  : 'guesses'}{' '}
                · {computeCapitalizationQuestionScore(performance)} pts
              </p>
            </article>
          ))}
        </div>
      </div>
    </main>
  )
}
