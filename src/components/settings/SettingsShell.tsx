import { useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useAuth } from "@/contexts/AuthContext";
import { visibleSettings } from "@/lib/settingsMap";

/** Rola até a seção do link (#juros, #zapi...). A seção pode aparecer só depois de carregar. */
function useHashScroll(path: string) {
  useEffect(() => {
    const id = decodeURIComponent(path.split("#")[1] || "");
    if (!id) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const target = document.getElementById(id);
      tries += 1;
      if (target) target.scrollIntoView({ block: "start", behavior: "smooth" });
      if (target || tries > 25) window.clearInterval(timer);
    }, 120);
    return () => window.clearInterval(timer);
  }, [path]);
}

const FIRST_SECTION: Record<string, string> = { "/configuracoes/geral": "produtora", "/configuracoes/integracoes": "zapi" };

/** Moldura das páginas de configuração: em tela larga, o menu dos ajustes fica sempre à esquerda. */
export default function SettingsShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { isAdmin, user, can } = useAuth();
  const groups = useMemo(() => visibleSettings({ isAdmin, isSuper: Boolean(user?.isSuperAdmin), can }), [isAdmin, user?.isSuperAdmin, can]);
  useHashScroll(router.asPath);

  const [path, hash = ""] = router.asPath.split("#");
  const page = path.split("?")[0];

  return (
    <div className="xl:grid xl:grid-cols-[200px_minmax(0,1fr)] xl:gap-8">
      <nav aria-label="Configurações" className="hidden self-start xl:sticky xl:top-4 xl:block xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:[scrollbar-width:thin]">
        {groups.map((group) => {
          // Só o que abre dentro de Configurações; o que fica em outra tela está na página inicial.
          const items = group.items.filter((item) => item.href.startsWith("/configuracoes"));
          if (!items.length) return null;
          return (
            <div key={group.id} className="mb-4 last:mb-0">
              <p className="mb-1 px-2.5 text-[11.5px] font-medium text-charcoal/45">{group.title}</p>
              {items.map((item) => {
                const [itemPage, itemHash = ""] = item.href.split("#");
                // Página com mais de um ajuste (#seção): sem seção no endereço, vale a primeira dela.
                const active = itemPage === page && (!itemHash || itemHash === (hash || FIRST_SECTION[itemPage]));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`block truncate rounded-xl px-2.5 py-1.5 text-[13px] transition ${
                      active ? "bg-charcoal/[0.1] font-semibold text-charcoal" : "text-charcoal/65 hover:bg-charcoal/[0.05] hover:text-charcoal"
                    }`}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
