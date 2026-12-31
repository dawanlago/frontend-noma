import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type RefObject } from "react";
import { HiOutlinePlus } from "react-icons/hi2";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { groupByStage } from "@/lib/crm/metrics";
import type { Funnel, Lead } from "@/types";
import StickyHorizontalScroll from "@/components/ui/StickyHorizontalScroll";
import { formatCurrencyBRL } from "@/utils/format";
import type { CardField } from "@/lib/crm/cardFields";
import LeadCard from "./LeadCard";

interface PipelineBoardProps {
  funnel: Funnel;
  leads: Lead[];
  today: string;
  showOwner: boolean;
  cardFields: CardField[];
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

/**
 * A partir desta largura o quadro segue o Trello: cada coluna tem a altura do próprio conteúdo e cresce
 * até a altura da tela; daí em diante a lista de cartões rola por dentro.
 */
const FIXED_BOARD_QUERY = "(min-width: 701px)";
/** Altura mínima do quadro (janelas muito baixas: a página volta a rolar em vez de esmagar as colunas). */
const MIN_BOARD_HEIGHT = 280;
/** Folga entre a barra do topo (fixa no desktop) e o topo das colunas quando o quadro ocupa a tela. */
const TOP_GAP = 12;
/** Faixa perto da borda que faz o quadro/coluna rolar sozinho ao arrastar um cartão. */
const EDGE = 64;

// useLayoutEffect avisa no servidor; lá não há o que medir.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Soma do espaço que fica abaixo do elemento até o fim da página (paddings e bordas dos pais). */
function spaceBelow(element: HTMLElement, includeOwnPadding = false) {
  const own = getComputedStyle(element);
  let total = parseFloat(own.marginBottom) || 0;
  if (includeOwnPadding) total += (parseFloat(own.paddingBottom) || 0) + (parseFloat(own.borderBottomWidth) || 0);
  let node = element.parentElement;
  while (node && node !== document.documentElement) {
    const style = getComputedStyle(node);
    total += (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    node = node.parentElement;
  }
  return total;
}

/** Altura da barra do topo quando ela fica presa (desktop); 0 quando ela rola junto com a página. */
function appTopOffset() {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-top"));
  return Number.isFinite(value) ? value : 0;
}

interface BoardLayout {
  /** Altura mínima do quadro: o que sobra na janela abaixo dele (as colunas viram alvo de soltura até o fim). */
  minHeight: number;
  /** Altura máxima de cada coluna: a tela inteira abaixo da barra do topo. */
  columnMax: number;
  /** Margem negativa que alinha o fim do quadro ao fim do menu lateral. */
  pull: number;
}

/**
 * Medidas do quadro (telas a partir de 701 px). Não depende da rolagem: usa a posição do quadro no
 * documento, então medir de novo com a página rolada dá o mesmo resultado.
 * Abaixo de 701 px devolve undefined e o quadro mantém o comportamento do celular.
 */
function useBoardLayout(rootRef: RefObject<HTMLDivElement>, boardRef: RefObject<HTMLDivElement>) {
  const [layout, setLayout] = useState<BoardLayout | undefined>(undefined);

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
    let gapBelow = spaceBelow(root);
    let pull = 0;
    const aside = document.querySelector<HTMLElement>("aside.noma-sidepanel");
    const panel = aside?.parentElement;
    if (aside && panel && aside.offsetParent && panel.contains(root)) {
      // Com o menu lateral à vista o quadro avança sobre o respiro inferior da página para terminar
      // junto com o menu (que vai até o fim do painel).
      for (let node = root.parentElement; node && node !== panel; node = node.parentElement) {
        pull += parseFloat(getComputedStyle(node).paddingBottom) || 0;
      }
      gapBelow = spaceBelow(panel, true);
    }
    const viewport = window.innerHeight;
    const minHeight = Math.max(MIN_BOARD_HEIGHT, Math.floor(viewport - gapBelow - top - below));
    const columnMax = Math.max(minHeight, Math.floor(viewport - appTopOffset() - TOP_GAP - gapBelow - below));
    setLayout((current) =>
      current && current.minHeight === minHeight && current.columnMax === columnMax && current.pull === pull ? current : { minHeight, columnMax, pull },
    );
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
  cardFields,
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
  const fixedLayout = useBoardLayout(rootRef, boardRef);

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

  // Rodinha sobre uma coluna comprida enquanto o quadro ainda não chegou ao topo da tela: primeiro a
  // página desce até o quadro ficar inteiro à vista, só depois a lista da coluna rola por dentro.
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY <= 0 || event.ctrlKey || !window.matchMedia(FIXED_BOARD_QUERY).matches) return;
      const list = (event.target as HTMLElement).closest<HTMLElement>("[data-column-scroll]");
      if (!list || list.scrollHeight <= list.clientHeight) return;
      const room = board.getBoundingClientRect().top - (appTopOffset() + TOP_GAP);
      const pageCanScroll = window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 1;
      if (room <= 1 || !pageCanScroll) return;
      event.preventDefault();
      window.scrollBy({ top: Math.min(room, event.deltaY) });
    };
    board.addEventListener("wheel", onWheel, { passive: false });
    return () => board.removeEventListener("wheel", onWheel);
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
        style={fixedLayout ? { minHeight: fixedLayout.minHeight } : undefined}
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
              // A faixa da coluna vai até o fim do quadro (dá para soltar abaixo da caixa); a caixa tem a
              // altura do conteúdo e cresce até a tela, como no Trello.
              // Celular: colunas de 85vw com encaixe. Telas largas: todas com a mesma largura.
              className="flex w-[85vw] min-w-[85vw] shrink-0 snap-start flex-col min-[701px]:w-[288px] min-[701px]:min-w-[288px] min-[701px]:flex-1 min-[701px]:basis-0"
            >
              <div
                style={fixedLayout ? { maxHeight: fixedLayout.columnMax } : undefined}
                className={`flex min-h-0 flex-col rounded-3xl border bg-charcoal/[0.035] p-1.5 transition duration-150 min-[701px]:p-2 ${
                  isOver ? "border-tan/60 bg-tan/[0.06] ring-2 ring-tan/15" : "border-charcoal/[0.05]"
                }`}
              >
              <header className="mb-2 shrink-0 px-1.5 pt-1 min-[701px]:mb-2.5">
                <div className="flex items-baseline gap-2">
                  <h3 className="min-w-0 truncate text-sm font-semibold text-charcoal">{column.stage.name}</h3>
                  <span className="shrink-0 text-xs tabular-nums text-charcoal/45">{column.leads.length}</span>
                  {column.total ? (
                    <span data-money className={`ml-auto shrink-0 text-[12.5px] font-medium tabular-nums ${headerTone[column.stage.kind]}`}>{formatCurrencyBRL(column.total)}</span>
                  ) : null}
                </div>
              </header>
              <div
                data-column-scroll
                className="-mx-1 flex min-h-0 flex-col gap-2.5 px-1 min-[701px]:flex-initial min-[701px]:overflow-y-auto min-[701px]:pb-1 [scrollbar-width:thin]"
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
                    fields={cardFields}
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
                    className={`flex min-h-[56px] items-center justify-center rounded-2xl text-center text-xs ${
                      isOver ? "border border-dashed border-tan/50 text-tan" : "text-charcoal/35"
                    }`}
                  >
                    {isOver ? "Solte aqui" : "Vazio"}
                  </div>
                ) : null}
              </div>
              {onCreate && column.stage.kind === "open" ? (
                <button
                  type="button"
                  onClick={() => onCreate(column.stage._id)}
                  className="mt-2 flex w-full shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-[12.5px] font-medium text-charcoal/60 transition hover:bg-charcoal/[0.07] hover:text-charcoal"
                >
                  <HiOutlinePlus className="h-4 w-4" /> Nova negociação
                </button>
              ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </StickyHorizontalScroll>
    </div>
  );
}
