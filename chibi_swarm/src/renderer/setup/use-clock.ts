import { useEffect, useState } from 'react';

/** The time, told anew every second, or every so often, while `counts`. */
export function useClock(counts: boolean, every = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!counts) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [counts, every]);
  return now;
}
