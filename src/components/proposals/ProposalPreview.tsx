import { useEffect, useMemo, useRef, useState } from "react";
import DesktopWindowsOutlined from "@mui/icons-material/DesktopWindowsOutlined";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import SmartphoneOutlined from "@mui/icons-material/SmartphoneOutlined";
import { TEMPLATE_NAMES, type ProposalData } from "@/lib/proposals/model";
import { PAGE_LABELS, type ProposalPage } from "@/lib/proposals/pages";
import { renderProposalHtml } from "@/lib/proposals/render";

interface ProposalPreviewProps {
  data: ProposalData;
  pages: ProposalPage[];
  slide: number;
  onSlideChange: (index: number) => void;
  onOpenFull: () => void;
}

export const PAGE_BG: Record<ProposalData["identity"]["template"], string> = {
  dark: "#0A0A0B",
  light: "#FBFAF8",
  editorial: "#F1EBE0",
  studio: "#ECEDEF",
  bold: "#FFFFFF",
};

/** Largura "de verdade" da prévia: a landing é desenhada nessa largura e reduzida para caber no painel. */
const DEVICES = {
  desktop: { width: 1280, ratio: 16 / 10, label: "Computador" },
  mobile: { width: 390, ratio: 390 / 760, label: "Celular" },
} as const;
type Device = keyof typeof DEVICES;

function useDebounced<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function pageLabel(page: ProposalPage | undefined) {
  if (!page) return "";
  if (page.kind === "custom") return page.block.title || page.block.kicker || PAGE_LABELS.custom;
  return PAGE_LABELS[page.kind];
}

/** Prévia ao vivo: a mesma landing page do link do cliente, dentro de um iframe reduzido. */
export default function ProposalPreview({ data, pages, slide, onSlideChange, onOpenFull }: ProposalPreviewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const slideRef = useRef(slide);
  slideRef.current = slide;
  /** Rolagem atual dentro da prévia: ao refazer o HTML a página volta para o mesmo ponto. */
  const scrollRef = useRef<number | null>(null);
  const onChangeRef = useRef(onSlideChange);
  onChangeRef.current = onSlideChange;
  const [device, setDevice] = useState<Device>("desktop");
  const [boxWidth, setBoxWidth] = useState(0);
  const debounced = useDebounced(data, 350);
  const total = pages.length;
  const spec = DEVICES[device];

  // O HTML só é refeito quando o conteúdo (ou o aparelho) muda; trocar de seção usa postMessage.
  const html = useMemo(
    () => renderProposalHtml(debounced, { embed: true, cta: true, start: slideRef.current, scrollY: scrollRef.current ?? undefined }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [debounced, device],
  );

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setBoxWidth(box.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    scrollRef.current = null;
  }, [device]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = event.data as { type?: string; index?: number; y?: number };
      if (message?.type === "noma-proposal-slide" && typeof message.index === "number") {
        if (typeof message.y === "number") scrollRef.current = message.y;
        if (message.index !== slideRef.current) onChangeRef.current(message.index);
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  function post(index: number) {
    frameRef.current?.contentWindow?.postMessage({ type: "noma-proposal-goto", index }, "*");
  }

  useEffect(() => {
    post(slide);
  }, [slide]);

  useEffect(() => {
    if (slide > total - 1) onChangeRef.current(Math.max(0, total - 1));
  }, [slide, total]);

  const go = (index: number) => onSlideChange(Math.max(0, Math.min(total - 1, index)));
  const current = pages[Math.min(slide, total - 1)];

  // Celular: a tela do aparelho ocupa no máximo ~280px de largura no painel.
  const frameWidth = device === "mobile" ? Math.min(boxWidth, 280) : boxWidth;
  const scale = frameWidth ? frameWidth / spec.width : 0;
  const frameHeight = frameWidth / spec.ratio;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-charcoal/[0.08] px-4 py-3">
        <div className="min-w-0">
          <p className="eyebrow">Prévia ao vivo</p>
          <p className="truncate text-sm font-semibold text-charcoal">
            {pageLabel(current)}
            <span className="font-normal text-charcoal/45"> · {TEMPLATE_NAMES[data.identity.template]}</span>
          </p>
        </div>
        <div className="flex flex-none items-center gap-1">
          <div className="flex rounded-lg border border-charcoal/10 p-0.5" role="radiogroup" aria-label="Tamanho da prévia">
            {(Object.keys(DEVICES) as Device[]).map((key) => {
              const Icon = key === "desktop" ? DesktopWindowsOutlined : SmartphoneOutlined;
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={device === key}
                  title={`Ver como no ${DEVICES[key].label.toLowerCase()}`}
                  aria-label={DEVICES[key].label}
                  onClick={() => setDevice(key)}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition ${
                    device === key ? "bg-tan text-on-accent" : "text-charcoal/50 hover:text-charcoal"
                  }`}
                >
                  <Icon sx={{ fontSize: 17 }} />
                </button>
              );
            })}
          </div>
          <button type="button" className="btn-ghost" title="Abrir em tela cheia" aria-label="Abrir em tela cheia" onClick={onOpenFull}>
            <OpenInNewRounded sx={{ fontSize: 19 }} />
          </button>
        </div>
      </div>
      <div ref={boxRef} className={device === "mobile" ? "bg-charcoal/[0.04] py-4" : ""}>
        <div
          className={`relative mx-auto overflow-hidden ${device === "mobile" ? "rounded-[22px] border-[6px] border-charcoal/80 shadow-lg" : ""}`}
          style={{
            width: frameWidth ? frameWidth + (device === "mobile" ? 12 : 0) : "100%",
            height: frameHeight ? frameHeight + (device === "mobile" ? 12 : 0) : undefined,
            aspectRatio: frameHeight ? undefined : "16 / 10",
            background: PAGE_BG[data.identity.template],
          }}
        >
          {scale ? (
            <iframe
              key={device}
              ref={frameRef}
              title="Prévia da proposta"
              srcDoc={html}
              onLoad={() => post(slideRef.current)}
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
              allow="autoplay; fullscreen"
              className="absolute left-0 top-0 origin-top-left border-0"
              style={{ width: spec.width, height: frameHeight / scale, transform: `scale(${scale})` }}
            />
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-charcoal/[0.08] px-3 py-2.5">
        <button type="button" className="btn-secondary !px-3 !py-1.5" disabled={slide <= 0} onClick={() => go(slide - 1)}>
          ↑ Seção anterior
        </button>
        <span className="text-sm font-semibold tabular-nums tracking-wider text-charcoal/70">
          {String(Math.min(slide, total - 1) + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
        <button type="button" className="btn-secondary !px-3 !py-1.5" disabled={slide >= total - 1} onClick={() => go(slide + 1)}>
          Próxima ↓
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto border-t border-charcoal/[0.08] px-3 py-2.5">
        {pages.map((page, index) => (
          <button
            key={index}
            type="button"
            onClick={() => go(index)}
            title={pageLabel(page)}
            className={`flex-none whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition ${
              index === slide ? "bg-tan text-on-accent" : "bg-beige text-charcoal/55 hover:text-charcoal"
            }`}
          >
            {pageLabel(page)}
          </button>
        ))}
      </div>
    </div>
  );
}
