import { useEffect, useState } from "react";

/** Heure courante en secondes, rafraîchie régulièrement. */
export function useMaintenant(intervalle = 1000): number {
  const [t, setT] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = window.setInterval(() => setT(Date.now() / 1000), intervalle);
    return () => window.clearInterval(id);
  }, [intervalle]);
  return t;
}

/** Secondes restantes avant une échéance (0 une fois passée), ou null s'il n'y en a pas. */
export function useMinuteur(fin: number | null | undefined): number | null {
  const t = useMaintenant(1000);
  if (!fin) return null;
  return Math.max(0, fin - t);
}
