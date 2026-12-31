import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { HiOutlineChatBubbleBottomCenterText } from "react-icons/hi2";
import { useAuth } from "@/contexts/AuthContext";

/*
 * Botão flutuante (canto inferior direito) que abre o "Diário de bordo" em qualquer página.
 * Fica escondido no editor de nota (lá já se escreve) e para quem não usa as Anotações.
 */

const NotesDrawer = dynamic(() => import("@/components/notes/NotesDrawer"), { ssr: false });

/** Páginas com compositor fixo embaixo: o botão sobe para não cobrir o "Enviar". */
const RAISED = new Set(["/assistente", "/whatsapp"]);
const HIDDEN = new Set(["/anotacoes/[id]"]);

export default function NotesLauncher() {
  const router = useRouter();
  const { user, can } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  // Trocar de página fecha o painel só quando a página não o aceita (ex.: abriu o editor).
  useEffect(() => {
    if (HIDDEN.has(router.pathname)) setOpen(false);
  }, [router.pathname]);

  if (!user || !can("anotacoes") || HIDDEN.has(router.pathname)) return null;

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Abrir o Diário de bordo (notas e pareceres)"
          title="Diário de bordo"
          className={`fixed right-4 z-[1200] inline-flex h-12 w-12 items-center justify-center rounded-full bg-tan text-on-accent shadow-lift transition hover:scale-105 hover:brightness-110 focus:outline-none focus-visible:ring-4 focus-visible:ring-tan/30 sm:right-6 ${RAISED.has(router.pathname) ? "bottom-24" : router.pathname === "/anotacoes" ? "bottom-24 sm:bottom-6" : "bottom-4 sm:bottom-6"}`}
        >
          <HiOutlineChatBubbleBottomCenterText className="h-6 w-6" />
        </button>
      ) : null}
      <NotesDrawer open={open} onClose={close} />
    </>
  );
}
