import { useEffect, useState } from "react";
import { HiOutlineArrowDown, HiOutlineArrowUp, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import {
  OVERVIEW_BUILTINS,
  OVERVIEW_DUE,
  OVERVIEW_RULES,
  OVERVIEW_STATUS,
  boardApi,
  type OverviewColumnDef,
  type OverviewColumnPayload,
  type OverviewColumnsResult,
  type OverviewRuleKind,
} from "@/lib/projectBoard";

type Option = { value: string; label: string };

/** Valor inicial de cada regra (a primeira opção da lista). */
function firstValue(kind: OverviewRuleKind, lists: Record<string, Option[]>) {
  if (kind === "manual" || kind === "phase") return "";
  return lists[kind]?.[0]?.value || "";
}

/**
 * Colunas (etapas) da visão geral: nome, regra e ordem. Regras: padrão, situação, prazo, etiqueta,
 * etapa do projeto (pelo nome), projeto, pessoa ou manual (as demandas entram arrastando).
 */
export default function OverviewColumnsModal({
  open,
  columns,
  custom,
  labels,
  projects,
  people,
  onClose,
  onSaved,
}: {
  open: boolean;
  columns: OverviewColumnDef[];
  custom: boolean;
  labels: Option[];
  projects: Option[];
  people: Option[];
  onClose: () => void;
  onSaved: (result: OverviewColumnsResult) => void;
}) {
  const [items, setItems] = useState<OverviewColumnPayload[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const lists: Record<string, Option[]> = { builtin: OVERVIEW_BUILTINS, due: OVERVIEW_DUE, status: OVERVIEW_STATUS, label: labels, project: projects, person: people };

  useEffect(() => {
    if (!open) return;
    // Colunas padrão ainda não salvas: sem _id (o servidor cria).
    setItems(columns.map((column) => ({ ...column, _id: custom ? column._id : undefined })));
    setError("");
  }, [open, columns, custom]);

  function set(index: number, patch: Partial<OverviewColumnPayload>) {
    setItems((current) => current.map((item, position) => (position === index ? { ...item, ...patch } : item)));
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
  }

  async function save(reset = false) {
    const clean = reset ? [] : items.filter((item) => item.name.trim());
    if (!reset) {
      if (!clean.length) {
        setError("Deixe ao menos uma coluna.");
        return;
      }
      const missing = clean.find((item) => item.kind !== "manual" && !item.value.trim());
      if (missing) {
        setError(`Escolha a regra da coluna “${missing.name}”.`);
        return;
      }
    }
    setSaving(true);
    try {
      onSaved(await boardApi.saveOverviewColumns(clean.map((item) => ({ ...item, name: item.name.trim(), value: item.value.trim() }))));
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar as colunas."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Colunas da visão geral"
      description="Cada coluna mostra as demandas que seguem a regra escolhida (uma demanda pode aparecer em mais de uma). Nas colunas manuais, as demandas entram arrastando."
      footer={
        <>
          {custom ? (
            <button type="button" className="btn-ghost mr-auto w-auto whitespace-nowrap !px-3 text-[13px]" disabled={saving} onClick={() => void save(true)}>
              Restaurar padrão
            </button>
          ) : null}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={saving} onClick={() => void save()}>
            {saving ? "Salvando..." : "Salvar colunas"}
          </button>
        </>
      }
    >
      <div className="space-y-2">
        {items.map((item, index) => {
          const options = lists[item.kind];
          return (
            <div key={item._id || `new-${index}`} className="card-muted flex flex-wrap items-center gap-2 p-2">
              <span className="w-5 shrink-0 text-center text-xs font-semibold text-charcoal/45">{index + 1}</span>
              <input
                className="input-search min-w-[140px] flex-1"
                value={item.name}
                maxLength={40}
                placeholder="Nome da coluna"
                aria-label="Nome da coluna"
                onChange={(event) => set(index, { name: event.target.value })}
              />
              <div className="flex shrink-0">
                <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Subir" onClick={() => move(index, -1)} disabled={index === 0}>
                  <HiOutlineArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className="btn-ghost !h-8 !w-8" aria-label="Descer" onClick={() => move(index, 1)} disabled={index === items.length - 1}>
                  <HiOutlineArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="btn-ghost !h-8 !w-8 hover:!text-burgundy"
                  aria-label="Remover coluna"
                  onClick={() => setItems((current) => current.filter((_, position) => position !== index))}
                >
                  <HiOutlineTrash className="h-4 w-4" />
                </button>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 pl-7">
                <div className="min-w-[180px] flex-1" aria-label="Regra">
                  <Select
                    value={item.kind}
                    onChange={(value) => {
                      const kind = value as OverviewRuleKind;
                      set(index, { kind, value: firstValue(kind, lists), taskIds: [] });
                    }}
                    options={OVERVIEW_RULES}
                  />
                </div>
                {item.kind === "phase" ? (
                  <input
                    className="input-search min-w-[160px] flex-1"
                    value={item.value}
                    maxLength={60}
                    placeholder="Nome da etapa (ex.: Edição)"
                    aria-label="Nome da etapa do projeto"
                    onChange={(event) => set(index, { value: event.target.value })}
                  />
                ) : item.kind === "manual" ? (
                  <p className="min-w-[160px] flex-1 text-[12px] text-charcoal/55">Arraste demandas para esta coluna.</p>
                ) : (
                  <div className="min-w-[160px] flex-1" aria-label="Valor da regra">
                    <Select value={item.value} placeholder="Escolha" onChange={(value) => set(index, { value })} options={options || []} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {items.length < 12 ? (
          <button
            type="button"
            className="btn-secondary !py-1.5"
            onClick={() => setItems((current) => [...current, { name: "", kind: "status", value: "open", taskIds: [] }])}
          >
            <HiOutlinePlus className="h-4 w-4" /> Adicionar coluna
          </button>
        ) : null}
        {error ? <p className="text-sm text-burgundy">{error}</p> : null}
      </div>
    </Modal>
  );
}
