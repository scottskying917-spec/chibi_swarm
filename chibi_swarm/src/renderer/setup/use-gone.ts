import { useEffect, useRef } from 'react';
import type { SetupRow } from '../../contracts/app-api.ts';

/** Tells of each row that is there no more: what went on in it is done, or was given up. */
export function useGone(setups: readonly SetupRow[], told: (row: SetupRow) => void): void {
  const before = useRef(setups);
  useEffect(() => {
    const gone = before.current.filter((was) => !setups.some((row) => row.vendor === was.vendor));
    before.current = setups;
    gone.forEach(told);
  }, [setups]);
}
