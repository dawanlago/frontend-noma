import { useEffect, useState } from "react";
import { timeApi } from "./time";

/** Tempo acumulado de uma demanda (todas as pessoas, todo o período) — GET /time/summary?range=all&taskId=. */
export interface DemandTime {
  totalSec: number;
  byUser: { userId: string; name: string; sec: number }[];
}

export async function fetchDemandTime(taskId: string): Promise<DemandTime> {
  const summary = await timeApi.summary({ range: "all", taskId });
  return { totalSec: Number(summary.totalSec) || 0, byUser: summary.byUser || [] };
}

/** Carrega (e recarrega a cada minuto) o tempo acumulado da demanda. `null` enquanto carrega. */
export function useDemandTime(taskId: string | null | undefined, refreshKey = 0) {
  const [time, setTime] = useState<DemandTime | null>(null);
  useEffect(() => {
    if (!taskId) {
      setTime(null);
      return;
    }
    let alive = true;
    const load = () =>
      fetchDemandTime(taskId)
        .then((data) => alive && setTime(data))
        .catch(() => alive && setTime({ totalSec: 0, byUser: [] }));
    setTime(null);
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [taskId, refreshKey]);
  return time;
}
