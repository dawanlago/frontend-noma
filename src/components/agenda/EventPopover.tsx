import { useEffect, useRef, type ReactNode } from "react";
import Drawer from "@mui/material/Drawer";
import Popover, { type PopoverActions } from "@mui/material/Popover";
import useMediaQuery from "@mui/material/useMediaQuery";

const WIDTH = 392;
const GAP = 10;

const PAPER = { backgroundColor: "hsl(var(--c-surface))", backgroundImage: "none" } as const;

/** Cartão ao lado do dia clicado; no celular, uma folha que sobe de baixo. */
export default function EventPopover({ open, anchor, onClose, children }: { open: boolean; anchor: DOMRect | null; onClose: () => void; children: ReactNode }) {
  const phone = useMediaQuery("(max-width: 639px)", { noSsr: true });
  const action = useRef<PopoverActions>(null);
  const body = useRef<HTMLDivElement>(null);

  // O cartão cresce (agenda do dia, membros...): reposiciona para não passar da tela.
  useEffect(() => {
    if (!open || phone) return;
    let observer: ResizeObserver | null = null;
    const frame = requestAnimationFrame(() => {
      if (!body.current) return;
      observer = new ResizeObserver(() => action.current?.updatePosition());
      observer.observe(body.current);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [open, phone]);

  if (phone) {
    return (
      <Drawer
        anchor="bottom"
        open={open}
        onClose={onClose}
        slotProps={{ paper: { sx: { ...PAPER, borderRadius: "24px 24px 0 0", maxHeight: "92dvh", pb: "env(safe-area-inset-bottom)" } } }}
      >
        {children}
      </Drawer>
    );
  }

  const toRight = anchor ? anchor.right + GAP + WIDTH < window.innerWidth - 16 : true;
  return (
    <Popover
      open={open}
      onClose={onClose}
      action={action}
      anchorReference="anchorPosition"
      anchorPosition={anchor ? { top: anchor.top, left: toRight ? anchor.right + GAP : anchor.left - GAP } : { top: 120, left: 320 }}
      transformOrigin={{ vertical: "top", horizontal: toRight ? "left" : "right" }}
      slotProps={{
        paper: {
          sx: { ...PAPER, width: WIDTH, maxHeight: "calc(100vh - 32px)", borderRadius: "22px", border: "1px solid hsl(var(--c-ink) / 0.12)", boxShadow: "0 24px 60px -12px rgb(0 0 0 / 0.45)" },
        },
      }}
    >
      <div ref={body}>{children}</div>
    </Popover>
  );
}
