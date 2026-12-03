import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/router";
import Sidebar from "./Sidebar";
import TopBar from "./TopBar";

interface AppLayoutProps {
  children: ReactNode;
}

/**
 * Estrutura do app: moldura (menu de ícones + barra fina no topo) e o conteúdo num painel
 * arredondado. No celular o painel ocupa a tela toda, sem moldura nas laterais.
 */
export default function AppLayout({ children }: AppLayoutProps) {
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [router.pathname]);

  return (
    <div className="noma-frame flex min-h-screen overflow-x-clip">
      <Sidebar open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <TopBar onMenuClick={() => setMobileNavOpen(true)} />
        <main className="flex min-w-0 flex-1 flex-col sm:px-3 sm:pb-3 lg:pl-1">
          <div className="noma-panel min-w-0 flex-1 overflow-x-clip px-3 py-4 sm:px-6 sm:py-5 lg:px-7">
            {/* Remonta ao trocar de página, mas não quando só a query muda (ex.: /crm?novo=1 abre o modal e limpa a URL). */}
            <div key={router.pathname} className="noma-page-enter mx-auto w-full min-w-0 max-w-[1360px]">
              {children}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
