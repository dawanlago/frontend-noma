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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const { user } = useAuth();
  const userId = user?._id;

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
      <TopBar onMenuClick={() => setMobileNavOpen(true)} />
      <main className="flex min-w-0 flex-1 flex-col sm:px-4 sm:pb-4 lg:px-6 lg:pb-6">
        <div className="noma-panel flex min-w-0 flex-1 lg:p-3">
          <Sidebar open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
          <div className={`min-w-0 flex-1 overflow-x-clip ${isBoard ? "px-3 pb-2 pt-2 sm:px-4" : "px-3 py-4 sm:px-6 sm:py-6 lg:px-7"}`}>
            {/* Remonta ao trocar de página, mas não quando só a query muda (ex.: /crm?novo=1 abre o modal e limpa a URL). */}
            <div key={router.pathname} className={`noma-page-enter mx-auto w-full min-w-0 ${isBoard ? "" : "max-w-[1360px]"}`}>
              {children}
            </div>
          </div>
        </div>
      </main>
      <NotesLauncher />
    </div>
    </TimerProvider>
  );
}
