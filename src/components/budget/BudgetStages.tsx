import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { HiMinus, HiOutlineBookmark, HiPlus, HiXMark } from "react-icons/hi2";
import { showToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { usePointerSort } from "@/hooks/usePointerSort";
import { itemTotal, type BudgetResult } from "@/lib/budget/calc";
import { BUDGET_ITEM_LIST, catalogDefaults } from "@/lib/budget/catalog";
import { BUDGET_UNITS, moveItem, moveStage, newItem, newStage, type BudgetItem, type BudgetStage } from "@/lib/budget/model";
import { apiError } from "@/lib/errors";
import { resources } from "@/lib/resources";
import { formatCurrencyBRL } from "@/utils/format";
import { PlainNumber } from "./NumberInput";

/** Item · quantidade · unidade · valor · total · remover: as mesmas colunas no cabeçalho e nas linhas. */
const GRID = "sm:grid sm:grid-cols-[18px_minmax(0,1fr)_104px_104px_116px_104px_28px] sm:items-center sm:gap-2";
const CATALOG_ID = "budget-catalog";

/** Alça ⠿: arrasta com mouse ou dedo; com o teclado, as setas ↑ e ↓. */
function Grip({ label, onStart, onStep }: { label: string; onStart: (event: React.PointerEvent) => void; onStep: (delta: number) => void }) {
  return (
    <button
      type="button"
      className="flex h-8 w-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded text-[13px] leading-none text-charcoal/35 hover:text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40 active:cursor-grabbing"
      aria-label={`Mover ${label}. Use as setas para cima e para baixo.`}
      title="Arraste para mudar a ordem"
      onPointerDown={onStart}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        onStep(event.key === "ArrowUp" ? -1 : 1);
      }}
    >
      ⠿
    </button>
  );
}

const DropLine = () => <div className="pointer-events-none h-0.5 rounded-full bg-tan" aria-hidden />;

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn-ghost h-7 w-7 shrink-0 hover:text-burgundy" aria-label={`Remover ${label}`} title="Remover" onClick={onClick}>
      <HiXMark className="h-4 w-4" />
    </button>
  );
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg bg-charcoal/[0.07] text-charcoal/70 hover:bg-charcoal/[0.13]" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

export default function BudgetStages({ stages, result, onChange }: { stages: BudgetStage[]; result: BudgetResult; onChange: (stages: BudgetStage[]) => void }) {
  const { can } = useAuth();
  const { optionsOf, upsertOption } = useWorkspace();
  const canManage = can("configuracoes");
  const catalog = optionsOf(BUDGET_ITEM_LIST);
  const [focusId, setFocusId] = useState("");
  const latest = useRef(stages);
  latest.current = stages;

  /** Muda e oferece "Desfazer" (volta ao que estava antes). */
  function changeWithUndo(next: BudgetStage[], message: string) {
    const before = latest.current;
    if (next === before) return;
    onChange(next);
    showToast({ message, action: { label: "Desfazer", onClick: () => onChange(before) } });
  }

  const sort = usePointerSort((kind, id, to) => {
    const current = latest.current;
    if (kind === "stage") {
      const next = moveStage(current, id, to.before);
      if (next.some((stage, index) => stage.id !== current[index].id)) changeWithUndo(next, "Etapa mudou de lugar");
      return;
    }
    const next = moveItem(current, id, to.list, to.before);
    const order = (list: BudgetStage[]) => list.map((stage) => stage.items.map((item) => item.id).join()).join("|");
    if (order(next) !== order(current)) changeWithUndo(next, "Item mudou de lugar");
  });

  const patchStage = (id: string, changes: Partial<BudgetStage>) => onChange(stages.map((stage) => (stage.id === id ? { ...stage, ...changes } : stage)));
  const patchItem = (stage: BudgetStage, id: string, changes: Partial<BudgetItem>) =>
    patchStage(stage.id, { items: stage.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) });

  function stepStage(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= stages.length) return;
    const next = [...stages];
    [next[index], next[to]] = [next[to], next[index]];
    onChange(next);
  }

  /** Setas na alça: sobe ou desce na etapa e, na ponta, passa para a etapa vizinha. */
  function stepItem(stageIndex: number, itemIndex: number, delta: number) {
    const stage = stages[stageIndex];
    const item = stage.items[itemIndex];
    const to = itemIndex + delta;
    if (to >= 0 && to < stage.items.length) {
      const items = [...stage.items];
      [items[itemIndex], items[to]] = [items[to], items[itemIndex]];
      patchStage(stage.id, { items });
      return;
    }
    const neighbor = stages[stageIndex + delta];
    if (neighbor) onChange(moveItem(stages, item.id, neighbor.id, delta > 0 ? neighbor.items[0]?.id : undefined));
  }

  function addItem(stage: BudgetStage) {
    const item = newItem();
    setFocusId(item.id);
    patchStage(stage.id, { items: [...stage.items, item] });
  }

  function addStage() {
    const stage = newStage("");
    setFocusId(stage.id);
    onChange([...stages, stage]);
  }

  /** Nome igual ao de um item do catálogo traz a unidade e o valor dele (se a linha ainda não tem valor). */
  function rename(stage: BudgetStage, item: BudgetItem, name: string) {
    const option = item.unitValue ? undefined : catalog.find((entry) => entry.label.toLowerCase() === name.trim().toLowerCase());
    const defaults = option ? catalogDefaults(option) : null;
    patchItem(stage, item.id, { name, ...(defaults ? { unit: defaults.unit, unitValue: defaults.value } : {}) });
  }

  async function saveToCatalog(item: BudgetItem) {
    try {
      const option = await resources.options.create({ list: BUDGET_ITEM_LIST, label: item.name.trim(), meta: { unit: item.unit, value: item.unitValue } });
      upsertOption(option);
      showToast({ message: `“${option.label}” salvo no catálogo` });
    } catch (error) {
      showToast({ message: apiError(error, "Não foi possível salvar no catálogo.") });
    }
  }

  const { drag, target } = sort;

  return (
    <div className="min-w-0">
      <datalist id={CATALOG_ID}>
        {catalog.map((option) => (
          <option key={option._id} value={option.label} />
        ))}
      </datalist>
      <div className={`${GRID} hidden px-3 pb-2 text-[11.5px] font-medium text-charcoal/50`} aria-hidden>
        <span />
        <span className="pl-3">Item</span>
        <span className="text-center">Quantidade</span>
        <span className="text-center">Unidade</span>
        <span className="pr-3 text-right">Valor</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      <div className="space-y-2.5" data-sort-list="stage:all">
        {stages.map((stage, stageIndex) => {
          const stageLabel = stage.name.trim() || `etapa ${stageIndex + 1}`;
          const dropHere = drag?.kind === "item" && target?.list === stage.id;
          return (
            <div key={stage.id} data-sort-item={`stage:${stage.id}`} className={drag?.id === stage.id ? "opacity-40" : ""}>
              {drag?.kind === "stage" && target?.before === stage.id ? <DropLine /> : null}
              <section data-sort-list={`item:${stage.id}`} aria-label={stageLabel} className={`rounded-2xl bg-charcoal/[0.045] p-3 ${dropHere ? "ring-1 ring-tan/50" : ""}`}>
                <header className="flex items-center gap-2">
                  <Grip label={stageLabel} onStart={(event) => sort.start(event, "stage", stage.id)} onStep={(delta) => stepStage(stageIndex, delta)} />
                  <span className="text-[13px] font-semibold tabular-nums text-tan">{String(stageIndex + 1).padStart(2, "0")}</span>
                  <input
                    className="min-w-0 flex-1 rounded-lg bg-transparent px-1.5 py-1 text-[14px] font-semibold text-charcoal placeholder:text-charcoal/40 hover:bg-charcoal/[0.05] focus:bg-charcoal/[0.07] focus:outline-none"
                    value={stage.name}
                    placeholder="Nome da etapa"
                    aria-label={`Nome da etapa ${stageIndex + 1}`}
                    autoFocus={focusId === stage.id}
                    onChange={(event) => patchStage(stage.id, { name: event.target.value })}
                  />
                  <button type="button" className="shrink-0 rounded-full bg-tan/15 px-3 py-1 text-[12px] font-semibold text-tan transition hover:bg-tan/25" onClick={() => addItem(stage)}>
                    +<span className="max-sm:sr-only"> Item</span>
                  </button>
                  <span data-money className="shrink-0 text-right text-[13.5px] font-semibold tabular-nums text-charcoal sm:w-[104px]">
                    {formatCurrencyBRL(result.stageTotals[stageIndex]?.total || 0)}
                  </span>
                  <RemoveButton label={stageLabel} onClick={() => changeWithUndo(stages.filter((entry) => entry.id !== stage.id), "Etapa removida")} />
                </header>

                <div className="mt-1.5 space-y-1.5">
                  {stage.items.map((item, itemIndex) => {
                    const itemLabel = item.name.trim() || `item ${itemIndex + 1}`;
                    const units = (BUDGET_UNITS as readonly string[]).includes(item.unit) ? BUDGET_UNITS : [...BUDGET_UNITS, item.unit];
                    const canSave = canManage && item.name.trim() && item.unitValue > 0 && !catalog.some((option) => option.label.toLowerCase() === item.name.trim().toLowerCase());
                    return (
                      <div key={item.id} data-sort-item={`item:${item.id}`} className={drag?.id === item.id ? "opacity-40" : ""}>
                        {dropHere && target?.before === item.id ? <DropLine /> : null}
                        <div className={`${GRID} max-sm:grid max-sm:grid-cols-[18px_minmax(0,1fr)_auto] max-sm:gap-2 max-sm:border-t max-sm:border-charcoal/[0.06] max-sm:pt-2`}>
                          <Grip label={itemLabel} onStart={(event) => sort.start(event, "item", item.id)} onStep={(delta) => stepItem(stageIndex, itemIndex, delta)} />
                          <div className="group/name relative min-w-0">
                            <input
                              className="h-9 w-full rounded-lg bg-charcoal/[0.06] px-3 text-[13px] font-medium text-charcoal placeholder:text-charcoal/40 focus:outline-none focus:ring-2 focus:ring-tan/40"
                              value={item.name}
                              list={CATALOG_ID}
                              placeholder="Nome do item"
                              aria-label={`Nome do ${itemLabel}`}
                              autoFocus={focusId === item.id}
                              onChange={(event) => rename(stage, item, event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") addItem(stage);
                              }}
                            />
                            {canSave ? (
                              <button
                                type="button"
                                className="absolute right-1 top-1 hidden h-7 w-7 items-center justify-center rounded-md bg-surface text-charcoal/55 hover:text-charcoal group-focus-within/name:flex group-hover/name:flex"
                                title="Salvar no catálogo de itens"
                                aria-label={`Salvar ${itemLabel} no catálogo de itens`}
                                onClick={() => void saveToCatalog(item)}
                              >
                                <HiOutlineBookmark className="h-4 w-4" />
                              </button>
                            ) : null}
                          </div>
                          <div className="sm:hidden">
                            <RemoveButton label={itemLabel} onClick={() => changeWithUndo(stages.map((entry) => (entry.id === stage.id ? { ...entry, items: entry.items.filter((other) => other.id !== item.id) } : entry)), "Item removido")} />
                          </div>
                          <div className="contents max-sm:col-start-2 max-sm:col-end-4 max-sm:grid max-sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1.2fr)] max-sm:items-center max-sm:gap-1.5">
                            <div className="flex items-center gap-1">
                              <StepButton label={`Diminuir quantidade de ${itemLabel}`} onClick={() => patchItem(stage, item.id, { quantity: Math.max(0, item.quantity - 1) })}>
                                <HiMinus className="h-3 w-3" />
                              </StepButton>
                              <PlainNumber
                                className="h-8 w-full min-w-0 rounded-lg bg-transparent text-center text-[13px] font-semibold tabular-nums text-charcoal focus:outline-none focus:ring-2 focus:ring-tan/40"
                                value={item.quantity}
                                label={`Quantidade de ${itemLabel}`}
                                onChange={(quantity) => patchItem(stage, item.id, { quantity })}
                              />
                              <StepButton label={`Aumentar quantidade de ${itemLabel}`} onClick={() => patchItem(stage, item.id, { quantity: item.quantity + 1 })}>
                                <HiPlus className="h-3 w-3" />
                              </StepButton>
                            </div>
                            <select
                              className="h-8 w-full min-w-0 cursor-pointer appearance-none rounded-full bg-charcoal/[0.07] px-2 text-center text-[12.5px] font-semibold text-charcoal [text-align-last:center] focus:outline-none focus:ring-2 focus:ring-tan/40"
                              value={item.unit}
                              aria-label={`Unidade de ${itemLabel}`}
                              onChange={(event) => patchItem(stage, item.id, { unit: event.target.value })}
                            >
                              {units.map((unit) => (
                                <option key={unit} value={unit} className="bg-surface text-charcoal">
                                  {unit}
                                </option>
                              ))}
                            </select>
                            <label className="flex h-8 items-center gap-1 rounded-lg bg-charcoal/[0.06] px-2.5 text-[12px] text-charcoal/50 focus-within:ring-2 focus-within:ring-tan/40">
                              R$
                              <PlainNumber
                                className="w-full min-w-0 bg-transparent text-right text-[13px] font-semibold tabular-nums text-charcoal focus:outline-none"
                                value={item.unitValue}
                                label={`Valor por ${item.unit} de ${itemLabel}`}
                                onChange={(unitValue) => patchItem(stage, item.id, { unitValue })}
                              />
                            </label>
                          </div>
                          <span data-money className="text-right text-[13px] font-semibold tabular-nums text-charcoal max-sm:col-span-3">
                            {formatCurrencyBRL(itemTotal(item))}
                          </span>
                          <div className="max-sm:hidden">
                            <RemoveButton label={itemLabel} onClick={() => changeWithUndo(stages.map((entry) => (entry.id === stage.id ? { ...entry, items: entry.items.filter((other) => other.id !== item.id) } : entry)), "Item removido")} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {dropHere && !target?.before ? <DropLine /> : null}
                  {stage.items.length ? null : <p className="px-7 py-1.5 text-[12.5px] text-charcoal/45">Sem itens nesta etapa. Use “+ Item” ou arraste um para cá.</p>}
                </div>
              </section>
            </div>
          );
        })}
        {drag?.kind === "stage" && target && !target.before ? <DropLine /> : null}
      </div>

      <button type="button" className="mt-2.5 w-full rounded-2xl bg-charcoal/[0.045] py-2.5 text-[13px] font-semibold text-tan transition hover:bg-charcoal/[0.08]" onClick={addStage}>
        + Nova etapa
      </button>
    </div>
  );
}
