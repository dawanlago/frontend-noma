import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HiOutlineEye, HiOutlineEyeSlash, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import InlineTitle from "@/components/projects/InlineTitle";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { boardApi, recurrenceLabel, type CardTemplate } from "@/lib/projectBoard";
import { projectsApi, type DemandTemplate } from "@/lib/projects";
import { formatDate } from "@/utils/format";

type Tab = "cards" | "demands";

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s*(\(\d+\)|-?\s*c[oó]pia)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Mesma estrutura (etapas e demandas) = mesmo modelo, mesmo com outro nome. */
function structure(template: CardTemplate) {
  return JSON.stringify(template.phases.map((phase) => [fold(phase.name), phase.demands.map((demand) => fold(demand.title))]));
}

/** Ids repetidos: mesmo nome ou mesma estrutura de um modelo mais antigo (o mais antigo fica). */
export function duplicateTemplateIds(templates: CardTemplate[]) {
  const byAge = [...templates].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  const names = new Set<string>();
  const shapes = new Set<string>();
  const duplicates = new Set<string>();
  for (const template of byAge) {
    const name = fold(template.name);
    const shape = template.phases.some((phase) => phase.demands.length) ? structure(template) : "";
    if (names.has(name) || (shape && shapes.has(shape))) duplicates.add(template._id);
    names.add(name);
    if (shape) shapes.add(shape);
  }
  return duplicates;
}

function duplicateDemandIds(items: DemandTemplate[]) {
  const byAge = [...items].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of byAge) {
    const key = fold(item.title);
    if (seen.has(key)) duplicates.add(item._id);
    seen.add(key);
  }
  return duplicates;
}

interface TemplateManagerProps {
  open: boolean;
  onClose: () => void;
  /** Lista de modelos de cartão depois de renomear/ocultar/excluir. */
  onChanged?: (templates: CardTemplate[]) => void;
}

/**
 * "Gerenciar modelos": renomear, ocultar/mostrar e excluir modelos de cartão (um a um ou vários),
 * e tirar demandas da lista "Usar modelo". "Selecionar repetidos" marca as cópias (fica o mais antigo).
 */
export default function TemplateManager({ open, onClose, onChanged }: TemplateManagerProps) {
  const [tab, setTab] = useState<Tab>("cards");
  const [cards, setCards] = useState<CardTemplate[] | null>(null);
  const [demands, setDemands] = useState<DemandTemplate[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    setChecked(new Set());
    setError("");
    setNotice("");
    setCards(null);
    setDemands(null);
    boardApi
      .templates()
      .then(setCards)
      .catch((err) => {
        setCards([]);
        setError(apiError(err, "Não foi possível carregar os modelos."));
      });
    projectsApi
      .demandTemplates()
      .then(setDemands)
      .catch(() => setDemands([]));
  }, [open]);

  useEffect(() => setChecked(new Set()), [tab]);

  function changeCards(next: CardTemplate[]) {
    setCards(next);
    onChanged?.(next);
  }

  const cardList = useMemo(() => [...(cards || [])].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })), [cards]);
  const demandList = useMemo(() => [...(demands || [])].sort((a, b) => a.title.localeCompare(b.title, "pt-BR", { numeric: true })), [demands]);
  const repeatedCards = useMemo(() => duplicateTemplateIds(cards || []), [cards]);
  const repeatedDemands = useMemo(() => duplicateDemandIds(demands || []), [demands]);
  const repeated = tab === "cards" ? repeatedCards : repeatedDemands;
  const ids = tab === "cards" ? cardList.map((item) => item._id) : demandList.map((item) => item._id);
  const allChecked = ids.length > 0 && ids.every((id) => checked.has(id));

  function toggle(id: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function rename(template: CardTemplate, name: string) {
    try {
      const saved = await boardApi.renameTemplate(template._id, name);
      changeCards((cards || []).map((item) => (item._id === template._id ? { ...item, name: saved.name } : item)));
      setError("");
    } catch (err) {
      setError(apiError(err, "Não foi possível renomear o modelo."));
      throw err;
    }
  }

  async function setHidden(template: CardTemplate, hidden: boolean) {
    try {
      const saved = await boardApi.setTemplateHidden(template._id, hidden);
      changeCards((cards || []).map((item) => (item._id === template._id ? { ...item, hidden: saved.hidden } : item)));
    } catch (err) {
      setError(apiError(err, "Não foi possível atualizar o modelo."));
    }
  }

  async function removeCards(list: string[]) {
    if (!list.length) return;
    const names = (cards || []).filter((item) => list.includes(item._id)).map((item) => item.name);
    const ok = await confirmDialog({
      title: list.length === 1 ? `Excluir o modelo "${names[0]}"?` : `Excluir ${list.length} modelos?`,
      message: "Os cartões já criados com eles não mudam. Não dá para desfazer.",
      confirmLabel: list.length === 1 ? "Excluir modelo" : `Excluir ${list.length} modelos`,
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      if (list.length === 1) await boardApi.removeTemplate(list[0]);
      else await boardApi.removeTemplates(list);
      changeCards((cards || []).filter((item) => !list.includes(item._id)));
      setChecked(new Set());
      setNotice(list.length === 1 ? "Modelo excluído." : `${list.length} modelos excluídos.`);
    } catch (err) {
      setError(apiError(err, "Não foi possível excluir os modelos."));
    } finally {
      setBusy(false);
    }
  }

  async function unmarkDemands(list: string[]) {
    if (!list.length) return;
    const ok = await confirmDialog({
      title: list.length === 1 ? "Tirar esta demanda dos modelos?" : `Tirar ${list.length} demandas dos modelos?`,
      message: "As demandas continuam nos projetos; só deixam de aparecer em “Usar modelo” e na importação.",
      confirmLabel: "Tirar dos modelos",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await projectsApi.unmarkDemandTemplates(list);
      setDemands((current) => (current || []).filter((item) => !list.includes(item._id)));
      setChecked(new Set());
      setNotice(list.length === 1 ? "Demanda tirada dos modelos." : `${list.length} demandas tiradas dos modelos.`);
    } catch (err) {
      setError(apiError(err, "Não foi possível atualizar os modelos de demanda."));
    } finally {
      setBusy(false);
    }
  }

  const selectedCount = [...checked].filter((id) => ids.includes(id)).length;
  const loading = tab === "cards" ? cards === null : demands === null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Gerenciar modelos"
      description="Renomeie, oculte ou exclua modelos. Modelos só são criados quando você pede (“Salvar como modelo” ou “Novo modelo”)."
      footer={
        <>
          <Link href="/projetos/novo?modelo=1" className="btn-secondary mr-auto">
            <HiOutlinePlus className="h-4 w-4" /> Novo modelo
          </Link>
          <button type="button" className="btn-primary" onClick={onClose}>
            Concluir
          </button>
        </>
      }
    >
      <div className="seg mb-4" role="tablist" aria-label="Tipo de modelo">
        <button type="button" role="tab" aria-selected={tab === "cards"} className="seg-item" onClick={() => setTab("cards")}>
          Modelos de cartão{cards ? ` (${cards.length})` : ""}
        </button>
        <button type="button" role="tab" aria-selected={tab === "demands"} className="seg-item" onClick={() => setTab("demands")}>
          Modelos de demanda{demands ? ` (${demands.length})` : ""}
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12.5px]">
        <label className="flex cursor-pointer items-center gap-2 text-charcoal/70">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[hsl(var(--c-tan))]"
            checked={allChecked}
            disabled={!ids.length}
            onChange={() => setChecked(allChecked ? new Set() : new Set(ids))}
          />
          Selecionar todos
        </label>
        {repeated.size ? (
          <button type="button" className="font-semibold text-tan hover:underline" onClick={() => setChecked(new Set(repeated))}>
            Selecionar repetidos ({repeated.size})
          </button>
        ) : null}
        {selectedCount ? (
          <button
            type="button"
            className="btn-secondary ml-auto !py-1.5 text-burgundy"
            disabled={busy}
            onClick={() => void (tab === "cards" ? removeCards([...checked].filter((id) => ids.includes(id))) : unmarkDemands([...checked].filter((id) => ids.includes(id))))}
          >
            <HiOutlineTrash className="h-4 w-4" />
            {tab === "cards" ? `Excluir ${selectedCount} selecionado${selectedCount === 1 ? "" : "s"}` : `Tirar ${selectedCount} dos modelos`}
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="space-y-2">
          <div className="skeleton h-12" />
          <div className="skeleton h-12" />
        </div>
      ) : tab === "cards" ? (
        cardList.length ? (
          <ul className="divide-y divide-charcoal/[0.07] rounded-xl border border-charcoal/[0.08]">
            {cardList.map((template) => (
              <li key={template._id} className={`flex items-center gap-2.5 px-3 py-2.5 ${checked.has(template._id) ? "bg-tan/[0.06]" : ""}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 shrink-0 accent-[hsl(var(--c-tan))]"
                  aria-label={`Selecionar ${template.name}`}
                  checked={checked.has(template._id)}
                  onChange={() => toggle(template._id)}
                />
                <div className="min-w-0 flex-1">
                  <InlineTitle
                    value={template.name}
                    label="Renomear modelo"
                    maxLength={120}
                    onSave={(name) => rename(template, name)}
                    className="block truncate text-[13.5px] font-semibold text-charcoal"
                    inputClassName="w-full text-[13.5px]"
                  />
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-charcoal/50">
                    <span className="truncate">{template.summary || recurrenceLabel(template.recurrence)}</span>
                    {template.createdAt ? <span>· criado em {formatDate(template.createdAt)}</span> : null}
                    {template.hidden ? <span className="chip !px-1.5 !py-0 bg-charcoal/[0.06] text-charcoal/60">oculto</span> : null}
                    {repeatedCards.has(template._id) ? <span className="chip !px-1.5 !py-0 bg-gold/15 text-charcoal/75">repetido</span> : null}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8 shrink-0"
                  aria-label={template.hidden ? `Mostrar modelo ${template.name}` : `Ocultar modelo ${template.name}`}
                  title={template.hidden ? "Mostrar na lista de modelos" : "Ocultar da lista de modelos"}
                  onClick={() => void setHidden(template, !template.hidden)}
                >
                  {template.hidden ? <HiOutlineEye className="h-4 w-4" /> : <HiOutlineEyeSlash className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8 shrink-0 hover:!text-burgundy"
                  aria-label={`Excluir modelo ${template.name}`}
                  title="Excluir modelo"
                  onClick={() => void removeCards([template._id])}
                >
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-[13px] text-charcoal/55">Nenhum modelo de cartão. Use “Novo modelo” ou “Salvar como modelo” num cartão.</p>
        )
      ) : demandList.length ? (
        <ul className="divide-y divide-charcoal/[0.07] rounded-xl border border-charcoal/[0.08]">
          {demandList.map((item) => (
            <li key={item._id} className={`flex items-center gap-2.5 px-3 py-2.5 ${checked.has(item._id) ? "bg-tan/[0.06]" : ""}`}>
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-[hsl(var(--c-tan))]"
                aria-label={`Selecionar ${item.title}`}
                checked={checked.has(item._id)}
                onChange={() => toggle(item._id)}
              />
              <div className="min-w-0 flex-1">
                <Link href={`/projetos/${item.projectId}/demandas/${item._id}`} className="block truncate text-[13.5px] font-semibold text-charcoal hover:text-tan">
                  {item.title}
                </Link>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-charcoal/50">
                  <span className="truncate">{item.projectName || "—"}</span>
                  <span>
                    · {item.stepsCount} etapa{item.stepsCount === 1 ? "" : "s"}
                  </span>
                  {repeatedDemands.has(item._id) ? <span className="chip !px-1.5 !py-0 bg-gold/15 text-charcoal/75">repetido</span> : null}
                </span>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0 !px-2.5 !py-1 text-[12px]"
                title="A demanda continua no projeto; só sai da lista de modelos"
                onClick={() => void unmarkDemands([item._id])}
              >
                Tirar dos modelos
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-[13px] text-charcoal/55">Nenhuma demanda salva como modelo.</p>
      )}

      {notice ? (
        <p className="mt-3 text-[12.5px] text-sage" role="status">
          {notice}
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-burgundy">{error}</p> : null}
    </Modal>
  );
}
