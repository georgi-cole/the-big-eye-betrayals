import { useEffect, useState } from 'react'

export const christmasCandleExitMs = 720

function isChristmas(date: Date) {
  const month = date.getMonth()
  return month === 11 || (month === 0 && date.getDate() <= 6)
}

export function useBetrayalsChristmas() {
  const [active, setActive] = useState(() => isChristmas(new Date()))

  useEffect(() => {
    let timer: number
    function update() {
      window.clearTimeout(timer)
      const now = new Date()
      setActive(isChristmas(now))
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(update, tomorrow.getTime() - now.getTime())
    }

    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return active
}
