import { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import CommercialDiary from "@/components/diary/CommercialDiary";
import DiaryNotices from "@/components/diary/DiaryNotices";
import ProductionDiary from "@/components/diary/ProductionDiary";
import { AreaSwitch, DiaryHeader, PersonPicker, clock, localDay, longDate } from "@/components/diary/ui";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspaceMode } from "@/contexts/WorkspaceModeContext";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { apiError } from "@/lib/errors";
import { diaryApi, type Diary, type DiaryArea } from "@/lib/diary";

/** Diário de bordo de hoje. ?area=producao|comercial, ?pessoa=<id> (administrador e gestor), ?iniciar=1 começa o dia. */
export default function DiaryPage() {
  const router = useRouter();
  const { user, can } = useAuth();
  const { spaceMode } = useWorkspaceMode();
  const areas: DiaryArea[] = [...(can("projetos") ? (["producao"] as const) : []), ...(can("crm") ? (["comercial"] as const) : [])];
  const asked = router.query.area === "comercial" || router.query.area === "producao" ? router.query.area : spaceMode === "comercial" ? "comercial" : "producao";
  const area: DiaryArea = areas.includes(asked) ? asked : areas[0] || "producao";
  const userId = typeof router.query.pessoa === "string" && router.query.pessoa !== user?._id ? router.query.pessoa : "";

  const [data, setData] = useState<Diary | null>(null);
  const [error, setError] = useState("");
  const [notices, setNotices] = useState(false);
  const [ending, setEnding] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const request = useRef(0);
  const started = useRef(false);

  const load = useCallback(async () => {
    const id = ++request.current;
    const next = await diaryApi.get(area, userId);
    if (id === request.current) setData(next);
  }, [area, userId]);

  useEffect(() => {
    if (!router.isReady || !user) return;
    setData(null);
    setError("");
    const begin = router.query.iniciar === "1" && !userId && !started.current;
    started.current = started.current || begin;
    (begin ? diaryApi.start(area) : Promise.resolve())
      .then(load)
      .catch((err) => setError(apiError(err, "Não foi possível abrir o diário.")));
    if (router.query.iniciar) void router.replace({ pathname: "/diario", query: { area } }, undefined, { shallow: true });
  }, [router.isReady, user, load]); // eslint-disable-line react-hooks/exhaustive-deps

  useLiveRefresh(Boolean(data), (stillFree) => {
    const id = ++request.current;
    diaryApi
      .get(area, userId)
      .then((next) => {
        if (id === request.current && stillFree()) setData(next);
      })
      .catch(() => undefined);
  });

  const go = (query: { area?: DiaryArea; pessoa?: string }) => {
    const next = { area: query.area || area, pessoa: query.pessoa ?? userId };
    void router.push({ pathname: "/diario", query: next.pessoa ? next : { area: next.area } }, undefined, { shallow: true });
  };

  async function act(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    setError("");
    try {
      await action();
      await load();
      setEnding(false);
      showToast({ message });
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setSaving(false);
    }
  }

  const day = data?.day;
  const summary = (() => {
    if (!data) return null;
    const items = data.area === "producao" ? data.demands : data.activities;
    const isDone = (item: (typeof items)[number]) => item.done;
    return {
      done: items.filter(isDone),
      pending: data.area === "producao" ? data.demands.filter((item) => !item.done && (!item.dueDate || item.dueDate > data.today)) : data.week.slice(1).flatMap((item) => item.items.filter((entry) => !entry.done)),
      notDone: items.filter((item) => !item.done && item.dueDate && item.dueDate <= data.today),
    };
  })();

  return (
    <>
      <Head>
        <title>Diário de bordo | Noma</title>
      </Head>
      <DiaryHeader
        area={area}
        title={longDate(data?.today || localDay(new Date().toISOString()))}
        status={
          day?.startedAt ? (
            <span className="flex items-center gap-1.5 text-[12.5px] text-charcoal/60">
              <span className={`h-2 w-2 rounded-full ${day.endedAt ? "bg-charcoal/30" : "bg-sage"}`} />
              {day.endedAt ? `encerrado às ${clock(day.endedAt)}` : `${area === "producao" ? "editando" : "em atividade"} desde ${clock(day.startedAt)}`}
            </span>
          ) : null
        }
      >
        <AreaSwitch areas={areas} area={area} onChange={(next) => go({ area: next })} />
        {data ? <PersonPicker people={data.people} person={data.person} currentUserId={user?._id || ""} onChange={(pessoa) => go({ pessoa })} /> : null}
        <Link href={{ pathname: "/diario/historico", query: { area, ...(userId ? { pessoa: userId } : {}) } }} className="btn-secondary h-9 rounded-full px-3 text-[12.5px]">
          Histórico
        </Link>
        <button type="button" className="btn-secondary h-9 rounded-full px-3 text-[12.5px]" onClick={() => setNotices(true)}>
          Avisos
        </button>
        {data?.own ? (
          day?.startedAt && !day.endedAt ? (
            <button
              type="button"
              className="btn-secondary h-9 rounded-full px-3 text-[12.5px]"
              onClick={() => {
                setNote(day.note);
                setEnding(true);
              }}
            >
              Encerrar dia
            </button>
          ) : (
            <button type="button" className="btn-primary h-9 rounded-full px-4 text-[12.5px]" disabled={saving} onClick={() => void act(() => diaryApi.start(area), day?.endedAt ? "Dia reaberto." : "Bom trabalho! O dia começou.")}>
              {day?.endedAt ? "Reabrir o dia" : area === "producao" ? "▶ Iniciar edição" : "▶ Iniciar o dia"}
            </button>
          )
        ) : null}
      </DiaryHeader>

      {error ? <p className="mb-3 text-sm text-burgundy">{error}</p> : null}
      {!data ? error ? null : <div className="skeleton h-[420px] rounded-3xl" /> : data.area === "producao" ? <ProductionDiary key={data.person._id} data={data} reload={load} /> : <CommercialDiary key={data.person._id} data={data} reload={load} />}

      <DiaryNotices open={notices} area={area} areas={areas} onClose={() => setNotices(false)} onSaved={() => void load().catch(() => undefined)} />
      <Modal
        open={ending}
        onClose={() => setEnding(false)}
        title="Encerrar o dia"
        description="Se você não encerrar, o sistema encerra sozinho às 23h59. O que ficou aberto continua amanhã."
        footer={
          <div className="flex w-full justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEnding(false)}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={() => void act(() => diaryApi.end(area, note), "Dia encerrado.")}>
              {saving ? "Encerrando..." : "Encerrar dia"}
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Feito", summary?.done.length, "text-sage"],
              ["Pendente", summary?.pending.length, "text-charcoal"],
              ["Não feito", summary?.notDone.length, "text-burgundy"],
            ] as const
          ).map(([label, count, tone]) => (
            <div key={label} className="rounded-2xl bg-charcoal/[0.05] py-3">
              <p className={`text-[22px] font-semibold ${tone}`}>{count || 0}</p>
              <p className="text-[12px] text-charcoal/60">{label}</p>
            </div>
          ))}
        </div>
        {summary?.notDone.length ? <p className="mt-3 text-[12.5px] text-charcoal/60">Não feito: {summary.notDone.map((item) => item.title).join(", ")}.</p> : null}
        <label className="mt-4 block">
          <span className="label-caps mb-1.5 block">Observação do dia (opcional)</span>
          <textarea className="input-search min-h-[90px] resize-y" value={note} maxLength={4000} onChange={(event) => setNote(event.target.value)} />
        </label>
      </Modal>
    </>
  );
}
