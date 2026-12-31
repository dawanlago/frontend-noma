import { useEffect, useState } from "react";
import Link from "next/link";
import { HiOutlineBell } from "react-icons/hi2";
import { Toggle } from "@/components/notes/noteUi";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { showToast } from "@/components/ui/Toast";
import { apiError } from "@/lib/errors";
import { diaryApi, type DiaryArea, type DiaryGoal, type DiarySettings } from "@/lib/diary";
import { AreaSwitch } from "./ui";

/* Avisos do diário: por área, quais etapas de cada tipo de demanda avisam o espaço, e as metas do dia no comercial. */

const GOALS: { key: DiaryGoal["key"]; label: string }[] = [
  { key: "contacts", label: "Contatos novos" },
  { key: "followups", label: "Follow-ups" },
  { key: "meetings", label: "Reuniões" },
  { key: "proposals", label: "Propostas enviadas" },
];

export default function DiaryNotices({ open, area: initial, areas, onClose, onSaved }: { open: boolean; area: DiaryArea; areas: DiaryArea[]; onClose: () => void; onSaved: () => void }) {
  const [area, setArea] = useState(initial);
  const [draft, setDraft] = useState<DiarySettings | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setArea(initial);
  }, [open, initial]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setDraft(null);
    setError("");
    diaryApi
      .settings(area)
      .then((data) => alive && setDraft(data))
      .catch((err) => alive && setError(apiError(err, "Não foi possível carregar os avisos.")));
    return () => {
      alive = false;
    };
  }, [open, area]);

  // Sem escolha salva: na Produção todas avisam; no Comercial, nenhuma.
  const chosen = (type: string) => draft?.stages.find((item) => item.type === type)?.names ?? (area === "producao" ? draft?.options.find((item) => item.type === type)?.names || [] : []);
  const canEdit = Boolean(draft?.canEdit);

  function toggleStage(type: string, name: string) {
    if (!draft) return;
    const names = chosen(type);
    const next = names.includes(name) ? names.filter((item) => item !== name) : [...names, name];
    setDraft({ ...draft, stages: [...draft.stages.filter((item) => item.type !== type), { type, names: next }] });
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError("");
    try {
      await diaryApi.saveSettings(area, { spaceId: draft.spaceId, onStart: draft.onStart, onDone: draft.onDone, onEnd: draft.onEnd, stages: draft.stages, goals: draft.goals });
      showToast({ message: "Avisos salvos." });
      onSaved();
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar os avisos."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      variant="drawer"
      onClose={onClose}
      title="Avisos"
      footer={
        draft && canEdit ? (
          <div className="flex w-full justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        ) : undefined
      }
    >
      <AreaSwitch areas={areas} area={area} onChange={setArea} />
      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
      {!draft ? (
        error ? null : <div className="skeleton mt-4 h-48 rounded-2xl" />
      ) : (
        <div className="mt-4 space-y-5">
          {canEdit ? null : <p className="rounded-xl bg-charcoal/[0.05] px-3 py-2 text-[12.5px] text-charcoal/60">Só o administrador ou o gestor muda os avisos.</p>}
          {draft.options.map((option) => {
            const names = chosen(option.type);
            const count = option.names.filter((name) => names.includes(name)).length;
            return (
              <section key={option.type || "sem-tipo"}>
                <p className="mb-2 flex justify-between text-[13.5px]">
                  <span className="font-semibold text-charcoal">{option.type || "Sem tipo de entrega"}</span>
                  <span className="text-charcoal/50">{count === 1 ? "1 aviso" : `${count} avisos`}</span>
                </p>
                <div className="flex flex-wrap gap-x-2 gap-y-3">
                  {option.names.map((name) => {
                    const on = names.includes(name);
                    return (
                      <button key={name} type="button" aria-pressed={on} disabled={!canEdit} className="flex w-[76px] flex-col items-center gap-1" onClick={() => toggleStage(option.type, name)}>
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${on ? "border-tan bg-tan text-on-accent" : "border-charcoal/30 text-transparent hover:border-tan"}`}>
                          <HiOutlineBell className="h-4 w-4" />
                        </span>
                        <span className={`line-clamp-2 text-center text-[11px] leading-tight ${on ? "font-semibold text-charcoal" : "text-charcoal/50"}`}>{name}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {draft.options.length ? null : <p className="text-[13px] text-charcoal/50">Nenhuma etapa encontrada ainda.</p>}
          <p className="text-[12.5px] text-charcoal/55">
            {area === "producao" ? "Etapas vindas de Projetos" : "Etapas vindas do CRM"} ·{" "}
            <Link href={area === "producao" ? "/projetos" : "/crm"} className="font-semibold text-tan hover:underline">
              editar
            </Link>
          </p>
          <div className="space-y-3 border-t border-charcoal/[0.08] pt-4">
            {(
              [
                ["onStart", "Quando alguém começar o dia"],
                ...(area === "producao" ? ([["onDone", "Quando concluir uma demanda"]] as const) : []),
                ["onEnd", "Resumo ao encerrar o dia"],
              ] as ["onStart" | "onDone" | "onEnd", string][]
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-[13.5px] text-charcoal">
                {label}
                <Toggle checked={draft[key]} disabled={!canEdit} label={label} onChange={(value) => setDraft({ ...draft, [key]: value })} />
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-charcoal/[0.05] px-3.5 py-3">
            <p className="label-caps">Como chega no espaço</p>
            <p className="mt-1 text-[13px] text-charcoal">
              {area === "producao" ? (
                <>
                  <b>Editor</b> concluiu Corte · <b>Vídeo 01</b> → Cor e áudio
                </>
              ) : (
                <>
                  <b>Vendedor</b> · <b>Negociação</b> → Proposta
                </>
              )}
            </p>
          </div>
          <div>
            <p className="label-caps mb-1.5">Espaço</p>
            {canEdit ? <Select value={draft.spaceId} placeholder="Escolha o espaço" onChange={(spaceId) => setDraft({ ...draft, spaceId })} options={draft.spaces.map((space) => ({ value: space._id, label: space.name }))} /> : <p className="text-[13.5px] text-charcoal">{draft.spaces.find((space) => space._id === draft.spaceId)?.name || "—"}</p>}
          </div>
          {area === "comercial" ? (
            <div>
              <p className="label-caps mb-1.5">Metas do dia, por pessoa</p>
              <div className="grid grid-cols-2 gap-3">
                {GOALS.map(({ key, label }) => (
                  <label key={key} className="block text-[12.5px] text-charcoal/65">
                    {label}
                    <input className="input-search mt-1" inputMode="numeric" disabled={!canEdit} value={String(draft.goals[key])} onChange={(event) => setDraft({ ...draft, goals: { ...draft.goals, [key]: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) || 0 } })} />
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
