import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { LAST_PROJECT_KEY } from "@/lib/projectBoard";

const TAB = "shrink-0 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-tan/40";

type Current = "crm" | "projeto" | "visao" | "entregas";

/**
 * Abas das telas de projetos (CRM de quadros · Quadro · Visão geral · Entregas). Também servem de
 * título da tela (o nome da aba atual), deixando o cabeçalho numa linha só.
 */
export default function ProjectsNav({ current, projectId = "" }: { current: Current; projectId?: string }) {
  const { seesAll } = useAuth();
  const [last, setLast] = useState(projectId);

  useEffect(() => {
    if (projectId) {
      setLast(projectId);
      return;
    }
    try {
      setLast(localStorage.getItem(LAST_PROJECT_KEY) || "");
    } catch {
      /* sem armazenamento local */
    }
  }, [projectId]);

  // Telas mais estreitas: nomes curtos (o cabeçalho cabe numa linha).
  const text = (label: string, short: string) => (
    <>
      <span className="min-[1700px]:hidden">{short}</span>
      <span className="hidden min-[1700px]:inline">{label}</span>
    </>
  );
  const tab = (key: Current, label: string, short: string, href: string) =>
    current === key ? (
      <h1 key={key} className={`${TAB} bg-charcoal/[0.08] text-charcoal`} role="tab" aria-selected="true" aria-current="page" aria-label={label} title={label}>
        {text(label, short)}
      </h1>
    ) : href ? (
      <Link key={key} href={href} className={`${TAB} text-charcoal/60 hover:bg-charcoal/[0.05] hover:text-charcoal`} role="tab" aria-selected="false" aria-label={label} title={label}>
        {text(label, short)}
      </Link>
    ) : (
      <span key={key} className={`${TAB} cursor-not-allowed text-charcoal/35`} role="tab" aria-selected="false" aria-disabled="true" aria-label={label} title="Abra um quadro primeiro">
        {text(label, short)}
      </span>
    );

  return (
    <nav className="flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto [scrollbar-width:none]" aria-label="Projetos" role="tablist">
      {tab("crm", "CRM de quadros", "CRM", "/projetos")}
      {tab("projeto", "Quadro", "Quadro", last ? `/projetos/${last}` : "")}
      {seesAll("projetos") ? tab("visao", "Visão geral", "Visão geral", "/projetos/visao-geral") : null}
      {/* No quadro, a aba só aparece em tela larga: em notebook o espaço é do nome do quadro (e Entregas está no menu lateral). */}
      {seesAll("projetos") ? <span className={current === "projeto" ? "hidden min-[1700px]:contents" : "contents"}>{tab("entregas", "Entregas", "Entregas", "/projetos/entregas")}</span> : null}
    </nav>
  );
}
