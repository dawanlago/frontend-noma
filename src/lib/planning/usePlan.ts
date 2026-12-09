import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computePlan, type PlanInputs } from "./calc";
import { apiErrorMessage, planningApi, type PlanListItem } from "./api";

export type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

/**
 * Plano de um ano: carrega, guarda as entradas em memória, recalcula ao vivo (mesmo motor do servidor)
 * e salva sozinho 800 ms depois da última mudança. Ao trocar de ano/sair, grava o que estiver pendente.
 */
export function usePlan(year: number) {
  const [inputs, setInputs] = useState<PlanInputs | null>(null);
  const [exists, setExists] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [years, setYears] = useState<PlanListItem[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ year: number; inputs: PlanInputs } | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    setSaveState("saving");
    try {
      await planningApi.save(job.year, job.inputs);
      // Se mudou de novo enquanto salvava, o próximo salvamento já está agendado.
      if (!pending.current) setSaveState("saved");
      setSavedAt(new Date());
    } catch (saveError) {
      pending.current = pending.current || job;
      setSaveState("error");
      setError(apiErrorMessage(saveError, "Não foi possível salvar. Tentaremos de novo na próxima alteração."));
    }
  }, []);

  const loadYears = useCallback(() => planningApi.list().then(setYears).catch(() => setYears([])), []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    setInputs(null);
    setExists(null);
    setSaveState("idle");
    planningApi
      .get(year)
      .then((data) => {
        if (!alive) return;
        setExists(!!data);
        setInputs(data ? data.inputs : null);
        if (data) setSavedAt(new Date(data.updatedAt));
      })
      .catch((loadError) => alive && setError(apiErrorMessage(loadError, "Não foi possível carregar o planejamento.")))
      .finally(() => alive && setLoading(false));
    void loadYears();
    return () => {
      alive = false;
      void flush();
    };
  }, [year, flush, loadYears]);

  // Fechando a aba com algo pendente: tenta gravar.
  useEffect(() => {
    const onLeave = () => void flush();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [flush]);

  const update = useCallback(
    (change: (current: PlanInputs) => PlanInputs) => {
      setInputs((current) => {
        if (!current) return current;
        const next = change(current);
        pending.current = { year, inputs: next };
        return next;
      });
      setSaveState("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 800);
    },
    [year, flush],
  );

  const create = useCallback(
    async (from: "blank" | "previous") => {
      const data = await planningApi.create(year, from);
      setInputs(data.inputs);
      setExists(true);
      setSavedAt(new Date(data.updatedAt));
      void loadYears();
      return data;
    },
    [year, loadYears],
  );

  const remove = useCallback(async () => {
    pending.current = null;
    if (timer.current) clearTimeout(timer.current);
    await planningApi.remove(year);
    setInputs(null);
    setExists(false);
    void loadYears();
  }, [year, loadYears]);

  return { inputs, exists, loading, error, setError, saveState, savedAt, years, update, create, remove, flush };
}

export function usePlanResults(inputs: PlanInputs | null, refMonth: number | undefined) {
  return useMemo(() => (inputs ? computePlan(inputs, refMonth) : null), [inputs, refMonth]);
}
