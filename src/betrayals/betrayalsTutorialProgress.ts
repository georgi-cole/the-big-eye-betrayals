import { useState } from 'react'
import type { BetrayalsTutorialLesson } from './betrayalsTutorialLessons'

const prefix = 'betrayals.tutorial.v1:'

function seenLessons(key: string) {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    return new Set<string>(
      Array.isArray(saved) ? saved.filter((value) => typeof value === 'string') : []
    )
  } catch {
    return new Set<string>()
  }
}

export function useBetrayalsTutorialProgress(profileScope: string) {
  const key = prefix + profileScope
  const [progress, setProgress] = useState(() => ({ key, seen: seenLessons(key) }))
  const seen = progress.key === key ? progress.seen : seenLessons(key)

  function update(next: Set<string>) {
    setProgress({ key, seen: next })
    try {
      window.localStorage.setItem(key, JSON.stringify([...next]))
    } catch {
      // Keep guiding this session if browser storage is unavailable.
    }
  }

  return {
    seen,
    acknowledge: (...lessons: BetrayalsTutorialLesson[]) => update(new Set([...seen, ...lessons])),
    replay: () => update(new Set()),
  }
}
