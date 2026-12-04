import { useEffect, useRef, useState, type DragEvent } from "react";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { groupByStage } from "@/lib/crm/metrics";
import type { Funnel, Lead } from "@/types";
import StickyHorizontalScroll from "@/components/ui/StickyHorizontalScroll";
import { formatCurrencyBRL } from "@/utils/format";
import LeadCard from "./LeadCard";

interface PipelineBoardProps {
  funnel: Funnel;
  leads: Lead[];
  today: string;
  showOwner: boolean;
  onOpen: (lead: Lead) => void;
  onEdit: (lead: Lead) => void;
  onDelete: (lead: Lead) => void;
  onMove: (lead: Lead, stageId: string) => void;
  onSubStage: (lead: Lead, subStageId: string) => void;
  onWon: (lead: Lead) => void;
  /** Negociação que acabou de virar venda feita. */
  celebrateId?: string | null;
}

const DRAG_TYPE = "text/plain";

const headerTone = { open: "text-charcoal/55", won: "text-sage", lost: "text-burgundy" };

export default function PipelineBoard({
  funnel,
  leads,
  today,
  showOwner,
  onOpen,
  onEdit,
  onDelete,
  onMove,
  onSubStage,
  onWon,
  celebrateId,
}: PipelineBoardProps) {
  const { labelOf } = useWorkspace();
  const columns = groupByStage(leads, funnel);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  // Celular: abas de etapa presas no topo, que acompanham a coluna visível e pulam para outra.
  const boardRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const stickyRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // A barra de abas só ganha fundo quando gruda no topo (antes ela fica sobre o fundo da página).
  useEffect(() => {
    const onScroll = () => {
      // O marcador fica logo acima da barra: quando a barra gruda, ele sobe e se separa dela.
      const bar = stickyRef.current;
      const marker = bar?.previousElementSibling;
      if (bar && marker && bar.offsetParent) setStuck(bar.getBoundingClientRect().top - marker.getBoundingClientRect().bottom > 1);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // A área que rola na horizontal é o pai do quadro (StickyHorizontalScroll).
    const area = boardRef.current?.parentElement;
    if (!area) return;
    const onScroll = () => {
      const board = boardRef.current;
      if (!board) return;
      const left = area.getBoundingClientRect().left;
      const children = Array.from(board.children) as HTMLElement[];
      let best = 0;
      let bestDistance = Infinity;
      children.forEach((child, index) => {
        const distance = Math.abs(child.getBoundingClientRect().left - left);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      });
      setActiveIndex(best);
    };
    area.addEventListener("scroll", onScroll, { passive: true });
    return () => area.removeEventListener("scroll", onScroll);
  }, []);

  // Mantém a aba ativa à vista na barra de abas.
  useEffect(() => {
    const tab = tabsRef.current?.children[activeIndex] as HTMLElement | undefined;
    const bar = tabsRef.current;
    if (!tab || !bar) return;
    bar.scrollTo({ left: tab.offsetLeft - bar.clientWidth / 2 + tab.clientWidth / 2, behavior: "smooth" });
  }, [activeIndex]);

  function jumpTo(index: number) {
    const column = boardRef.current?.children[index] as HTMLElement | undefined;
    const area = boardRef.current?.parentElement;
    if (!column || !area) return;
    setActiveIndex(index);
    area.scrollTo({ left: column.offsetLeft - (boardRef.current?.offsetLeft || 0), behavior: "smooth" });
    // Se a página já desceu além do começo do quadro, volta ao topo das colunas.
    const top = (boardRef.current?.getBoundingClientRect().top || 0) - (tabsRef.current?.offsetHeight || 0) - 8;
    if (top < 0) window.scrollBy({ top, behavior: "smooth" });
  }

  function handleDragStart(event: DragEvent<HTMLElement>, lead: Lead) {
    event.dataTransfer.setData(DRAG_TYPE, lead._id);
    event.dataTransfer.effectAllowed = "move";
    setDraggingId(lead._id);
  }

  function reset() {
    setDraggingId(null);
    setOverStage(null);
  }

  function handleDrop(event: DragEvent<HTMLElement>, stageId: string) {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE) || draggingId;
    const lead = leads.find((item) => item._id === id);
    reset();
    if (lead && lead.stageId !== stageId) onMove(lead, stageId);
  }

  return (
    <>
    <div aria-hidden className="h-0 sm:hidden" />
    <div
      ref={stickyRef}
      className={`sticky top-0 z-20 -mx-3 mb-1 px-3 py-2 transition-colors sm:hidden ${stuck ? "bg-canvas/90 shadow-soft backdrop-blur" : ""}`}
    >
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="Etapas do funil"
        className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {columns.map((column, index) => (
          <button
            key={column.stage._id}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            className="pill !px-3 !py-1 !text-[12.5px]"
            onClick={() => jumpTo(index)}
          >
            <span className="max-w-[9rem] truncate">{column.stage.name}</span>
            <span className="tabular-nums opacity-60">{column.leads.length}</span>
          </button>
        ))}
      </div>
    </div>
    {/* A barra de rolagem lateral fica presa ao rodapé da tela (e não só no fim da coluna mais comprida). */}
    <StickyHorizontalScroll className="-mx-3 scroll-px-3 px-3 pb-3 sm:mx-0 sm:scroll-px-0 sm:px-0">
      <div ref={boardRef} className="noma-stagger flex min-w-full snap-x snap-mandatory gap-2 sm:gap-3 sm:snap-none">
        {columns.map((column) => {
          const isOver = overStage === column.stage._id && draggingId !== null;
          return (
            <section
              key={column.stage._id}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (overStage !== column.stage._id) setOverStage(column.stage._id);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverStage(null);
              }}
              onDrop={(event) => handleDrop(event, column.stage._id)}
              className={`flex min-h-[calc(100vh-240px)] w-[85vw] min-w-[85vw] shrink-0 snap-start flex-col rounded-3xl border p-1 sm:p-1.5 transition duration-150 sm:w-[300px] sm:min-w-[300px] sm:flex-1 sm:snap-align-none ${
                isOver ? "border-tan/60 bg-tan/[0.06] ring-2 ring-tan/15" : "border-transparent"
              }`}
            >
              <header className="mb-2 px-1.5 sm:mb-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-semibold text-charcoal">{column.stage.name}</h3>
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-charcoal/[0.1] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/75">
                    {column.leads.length}
                  </span>
                </div>
                <p data-money className={`mt-0.5 text-[13px] font-medium ${headerTone[column.stage.kind]}`}>{formatCurrencyBRL(column.total)}</p>
              </header>
              <div className="flex min-h-[140px] flex-1 flex-col gap-2.5">
                {column.leads.map((lead) => (
                  <LeadCard
                    key={lead._id}
                    lead={lead}
                    stages={funnel.stages}
                    today={today}
                    showOwner={showOwner}
                    serviceLabel={lead.service ? labelOf("leadService", lead.service) : ""}
                    lostReasonLabel={lead.lostReason ? labelOf("lostReason", lead.lostReason) : ""}
                    isDragging={draggingId === lead._id}
                    celebrating={celebrateId === lead._id}
                    onOpen={onOpen}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onMove={onMove}
                    onSubStage={onSubStage}
                    onWon={onWon}
                    onDragStart={handleDragStart}
                    onDragEnd={reset}
                  />
                ))}
                {column.leads.length === 0 ? (
                  <div
                    className={`flex flex-1 items-center justify-center rounded-2xl border border-dashed px-3 py-6 text-center text-xs ${
                      isOver ? "border-tan/50 text-tan" : "border-charcoal/15 text-charcoal/50"
                    }`}
                  >
                    Arraste uma negociação para cá
                  </div>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </StickyHorizontalScroll>
    </>
  );
}
