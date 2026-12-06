import { useEffect, useState } from 'react'

type RevealTiming = {
  firstDelay: number
  stepDelay: number | ((previousIndex: number) => number)
  immediate?: boolean
  paused?: boolean
}

export function usePacedReveal(
  total: number,
  { firstDelay, stepDelay, immediate, paused }: RevealTiming
) {
  const [revealed, setRevealed] = useState(0)
  const visible = immediate ? total : Math.min(revealed, total)

  const delay =
    visible === 0 ? firstDelay : typeof stepDelay === 'number' ? stepDelay : stepDelay(visible - 1)

  useEffect(() => {
    if (paused || visible >= total) return
    const timeout = window.setTimeout(
      () => setRevealed((count) => Math.min(count + 1, total)),
      delay
    )
    return () => window.clearTimeout(timeout)
  }, [delay, paused, total, visible])

  return { visible, revealAll: () => setRevealed(total) }
}
