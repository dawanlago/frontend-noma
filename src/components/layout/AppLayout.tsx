import { usePresence } from "@/hooks/usePresence";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";
import { useAuth } from "@/contexts/AuthContext";
import { countVisit } from "@/lib/usage";
import { findNavContext } from "./navigation";
import NotesLauncher from "@/components/notes/NotesLauncher";
import { TimerProvider } from "@/contexts/TimerContext";

/** Quadros: usam a largura toda e menos margem em cima (mais espaço para as etapas). */
const BOARD_PAGES = new Set(["/projetos", "/projetos/[id]", "/projetos/visao-geral", "/projetos/entregas"]);

/** Telas de trabalho: sem o menu lateral, que abre pelo ícone ☰ do topo, e com a largura toda. */
const FOCUS_PAGES = new Set(["/quadros", "/quadros/[id]", "/anotacoes", "/anotacoes/[id]", "/diario", "/diario/historico", "/orcamento"]);
/** Tela inteira, sem margem nenhuma em volta (o quadro ocupa tudo). */
const BLEED_PAGES = new Set(["/quadros/[id]"]);

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * Estrutura do app: barra do topo sobre o fundo (marca, Comercial | Produção, busca e Criar) e,
 * abaixo, um painel grande de vidro com o menu lateral e o conteúdo da página. No celular o painel
 * ocupa a tela toda e o menu vira gaveta.
 */
export default function AppLayout({ children }: AppLayoutProps) {
  const router = useRouter();
  const isBoard = BOARD_PAGES.has(router.pathname);
  const isFocus = FOCUS_PAGES.has(router.pathname);
  const isBleed = BLEED_PAGES.has(router.pathname);
  const isHome = router.pathname === "/";
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { user } = useAuth();
  const userId = user?._id;
  usePresence(userId);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [router.pathname]);

  // Conta a página do menu visitada (sugestões do Acesso rápido no Meu painel).
  useEffect(() => {
    const href = findNavContext(router.pathname)?.item.href;
    if (userId && href && href !== "/" && href !== "/meu-painel") countVisit(userId, href);
  }, [router.pathname, userId]);

  return (
    <TimerProvider>
    <div className="noma-backdrop flex min-h-screen flex-col overflow-x-clip">
      <TopBar menuAlways={isFocus} onMenuClick={() => setMobileNavOpen(true)} />
      <main className="flex min-w-0 flex-1 flex-col sm:px-4 sm:pb-4 lg:px-6 lg:pb-6">
        <div className={`noma-panel flex min-w-0 flex-1 ${isBleed ? "overflow-clip" : "lg:p-3"}`}>
          <Sidebar drawerOnly={isFocus} open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
          <div className={`min-w-0 flex-1 overflow-x-clip ${
              isBleed ? "" : isBoard ? "px-3 pb-2 pt-2 sm:px-4" : isFocus ? "px-3 py-3 sm:px-4 lg:py-1.5" : isHome ? "px-3 py-4 sm:px-6 xl:px-4" : "px-3 py-4 sm:px-6 sm:py-6 lg:px-7"
            }`}>
            {/* Remonta ao trocar de página, mas não quando só a query muda (ex.: /crm?novo=1 abre o modal e limpa a URL). */}
            <div key={router.pathname} className={`noma-page-enter mx-auto w-full min-w-0 ${isBoard || isFocus ? "" : isHome ? "max-w-[1560px]" : "max-w-[1360px]"}`}>
              {children}
            </div>
          </div>
        </div>
      </main>
      {isBleed ? null : <NotesLauncher />}
    </div>
    </TimerProvider>
  );
}
