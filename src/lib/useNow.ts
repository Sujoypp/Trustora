import { useEffect, useState } from 'react'

/** The current time in seconds, refreshed every 30 seconds so deadlines and countdowns stay correct. */
export function useNowSeconds(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}
