import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type RefObject } from "react";
import { HiOutlinePlus } from "react-icons/hi2";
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
  /** "+ Nova negociação" de uma coluna: cria a negociação já naquela etapa. */
  onCreate?: (stageId: string) => void;
}

const DRAG_TYPE = "text/plain";

/** A partir desta largura o quadro é fixo: ocupa a altura que sobra na janela e cada coluna rola por dentro. */
const FIXED_BOARD_QUERY = "(min-width: 701px)";
/** Altura mínima do quadro fixo (janelas muito baixas: a página volta a rolar em vez de esmagar as colunas). */
const MIN_BOARD_HEIGHT = 280;
/** Faixa perto da borda que faz o quadro/coluna rolar sozinho ao arrastar um cartão. */
const EDGE = 64;

// useLayoutEffect avisa no servidor; lá não há o que medir.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Soma do espaço que fica abaixo do elemento até o fim da página (paddings e bordas dos pais). */
function spaceBelow(element: HTMLElement) {
  let total = parseFloat(getComputedStyle(element).marginBottom) || 0;
  let node = element.parentElement;
  while (node && node !== document.documentElement) {
    const style = getComputedStyle(node);
    total += (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    node = node.parentElement;
  }
  return total;
}

/**
 * Altura do quadro fixo (telas a partir de 701 px): o que sobra na janela abaixo do topo do quadro.
 * Com o menu lateral à vista, o fim do quadro fica alinhado ao fim dele (o quadro avança sobre o
 * respiro inferior da página com uma margem negativa, para não empurrar o painel para baixo).
 * Abaixo de 701 px devolve undefined e o quadro mantém o comportamento do celular.
 */
function useFixedBoardHeight(rootRef: RefObject<HTMLDivElement>, boardRef: RefObject<HTMLDivElement>) {
  const [layout, setLayout] = useState<{ height: number; pull: number } | undefined>(undefined);

  const measure = useCallback(() => {
    const root = rootRef.current;
    const board = boardRef.current;
    if (!root || !board || !window.matchMedia(FIXED_BOARD_QUERY).matches) {
      setLayout(undefined);
      return;
    }
    const rootRect = root.getBoundingClientRect();
    const boardRect = board.getBoundingClientRect();
    const top = boardRect.top + window.scrollY;
    // O que vem abaixo do quadro dentro dele (a barra de rolagem lateral presa ao rodapé).
    const below = Math.max(0, rootRect.bottom - boardRect.bottom);
    const currentPull = -(parseFloat(getComputedStyle(root).marginBottom) || 0);
    let bottom = window.innerHeight - (spaceBelow(root) + currentPull);
    let pull = 0;
    const aside = document.querySelector<HTMLElement>("aside.noma-sidepanel");
    const panel = aside?.parentElement;
    if (aside && panel && aside.offsetParent && panel.contains(root)) {
      // Respiro entre o quadro e o fundo do painel: o quadro avança sobre ele para alinhar com o menu.
      for (let node = root.parentElement; node && node !== panel; node = node.parentElement) {
        pull += parseFloat(getComputedStyle(node).paddingBottom) || 0;
      }
      // O painel já vai até o fim do menu, então alinhar com ele não faz a página crescer.
      bottom = aside.getBoundingClientRect().bottom + window.scrollY;
    }
    const height = Math.max(MIN_BOARD_HEIGHT, Math.floor(bottom - top - below));
    setLayout((current) => (current && current.height === height && current.pull === pull ? current : { height, pull }));
  }, [rootRef, boardRef]);

  useIsoLayoutEffect(() => {
    measure();
    const onChange = () => measure();
    window.addEventListener("resize", onChange);
    // As animações de entrada deslocam o quadro enquanto rodam: mede de novo quando terminam.
    document.addEventListener("animationend", onChange, true);
    // Filtros, avisos e o resumo acima do quadro mudam de altura: mede de novo.
    const observer = new ResizeObserver(onChange);
    const page = rootRef.current?.parentElement;
    if (page) observer.observe(page);
    const aside = document.querySelector<HTMLElement>("aside.noma-sidepanel");
    if (aside) observer.observe(aside);
    return () => {
      window.removeEventListener("resize", onChange);
      document.removeEventListener("animationend", onChange, true);
      observer.disconnect();
    };
  }, [measure]);

  return layout;
}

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
  onCreate,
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
  const rootRef = useRef<HTMLDivElement>(null);
  const fixedLayout = useFixedBoardHeight(rootRef, boardRef);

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

  // Arrastando um cartão perto da borda: o quadro rola na horizontal e a coluna sob o ponteiro, na vertical.
  function autoScroll(event: DragEvent<HTMLElement>) {
    if (!draggingId) return;
    const area = boardRef.current?.parentElement;
    if (area) {
      const rect = area.getBoundingClientRect();
      if (event.clientX < rect.left + EDGE) area.scrollLeft -= Math.ceil(((rect.left + EDGE - event.clientX) / EDGE) * 18);
      else if (event.clientX > rect.right - EDGE) area.scrollLeft += Math.ceil(((event.clientX - (rect.right - EDGE)) / EDGE) * 18);
    }
    const list = (event.target as HTMLElement).closest<HTMLElement>("[data-column-scroll]");
    if (list && list.scrollHeight > list.clientHeight) {
      const rect = list.getBoundingClientRect();
      if (event.clientY < rect.top + EDGE) list.scrollTop -= Math.ceil(((rect.top + EDGE - event.clientY) / EDGE) * 14);
      else if (event.clientY > rect.bottom - EDGE) list.scrollTop += Math.ceil(((event.clientY - (rect.bottom - EDGE)) / EDGE) * 14);
    }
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
    <div ref={rootRef} style={fixedLayout?.pull ? { marginBottom: -fixedLayout.pull } : undefined}>
    <div aria-hidden className="h-0 min-[701px]:hidden" />
    <div
      ref={stickyRef}
      className={`sticky top-0 z-20 -mx-3 mb-1 px-3 py-2 transition-colors min-[701px]:hidden ${stuck ? "bg-canvas/90 shadow-soft backdrop-blur" : ""}`}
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
    <StickyHorizontalScroll className="-mx-3 scroll-px-3 px-3 pb-3 sm:mx-0 sm:scroll-px-0 sm:px-0 min-[701px]:pb-0">
      <div
        ref={boardRef}
        onDragOver={autoScroll}
        style={fixedLayout ? { height: fixedLayout.height } : undefined}
        className="noma-stagger flex min-w-full snap-x snap-mandatory gap-2 min-[701px]:snap-none min-[701px]:gap-3"
      >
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
              // Celular: colunas de 85vw com encaixe. Telas largas: todas com a mesma largura e a altura do quadro.
              className={`flex min-h-[calc(100vh-240px)] w-[85vw] min-w-[85vw] shrink-0 snap-start flex-col rounded-3xl border p-1 transition duration-150 min-[701px]:h-full min-[701px]:min-h-0 min-[701px]:w-[288px] min-[701px]:min-w-[288px] min-[701px]:flex-1 min-[701px]:basis-0 min-[701px]:p-1.5 ${
                isOver ? "border-tan/60 bg-tan/[0.06] ring-2 ring-tan/15" : "border-transparent"
              }`}
            >
              <header className="mb-2 shrink-0 px-1.5 min-[701px]:mb-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="truncate text-sm font-semibold text-charcoal">{column.stage.name}</h3>
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-charcoal/[0.1] px-1.5 text-[11px] font-semibold tabular-nums text-charcoal/75">
                    {column.leads.length}
                  </span>
                </div>
                <p data-money className={`mt-0.5 text-[13px] font-medium ${headerTone[column.stage.kind]}`}>{formatCurrencyBRL(column.total)}</p>
              </header>
              <div
                data-column-scroll
                className="-mx-1 flex min-h-[140px] flex-none flex-col gap-2.5 px-1 min-[701px]:flex-1 min-[701px]:min-h-0 min-[701px]:overflow-y-auto min-[701px]:overscroll-contain min-[701px]:pb-1 [scrollbar-width:thin]"
              >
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
              {onCreate && column.stage.kind === "open" ? (
                <button
                  type="button"
                  onClick={() => onCreate(column.stage._id)}
                  className="mt-2 flex w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-charcoal/15 px-3 py-2 text-[12.5px] font-medium text-charcoal/60 transition hover:border-tan/50 hover:bg-tan/[0.06] hover:text-charcoal"
                >
                  <HiOutlinePlus className="h-4 w-4" /> Nova negociação
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    </StickyHorizontalScroll>
    </div>
  );
}
