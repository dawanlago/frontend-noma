import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { LAST_PROJECT_KEY } from "@/lib/projectBoard";

type Current = "crm" | "projeto" | "visao";

/**
 * Abas das telas de projetos (CRM de projetos · Página do projeto · Visão geral). Também servem de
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
      <span className="2xl:hidden">{short}</span>
      <span className="hidden 2xl:inline">{label}</span>
    </>
  );
  const tab = (key: Current, label: string, short: string, href: string) =>
    current === key ? (
      <h1 key={key} className="seg-item !text-[13px]" role="tab" aria-selected="true" aria-current="page" aria-label={label} title={label}>
        {text(label, short)}
      </h1>
    ) : href ? (
      <Link key={key} href={href} className="seg-item" role="tab" aria-selected="false" aria-label={label} title={label}>
        {text(label, short)}
      </Link>
    ) : (
      <span key={key} className="seg-item cursor-not-allowed opacity-50" role="tab" aria-selected="false" aria-disabled="true" aria-label={label} title="Abra um projeto primeiro">
        {text(label, short)}
      </span>
    );

  return (
    <nav className="seg max-w-full shrink-0 overflow-x-auto" aria-label="Projetos" role="tablist">
      {tab("crm", "CRM de projetos", "CRM", "/projetos")}
      {tab("projeto", "Página do projeto", "Projeto", last ? `/projetos/${last}` : "")}
      {seesAll("projetos") ? tab("visao", "Visão geral", "Visão geral", "/projetos/visao-geral") : null}
    </nav>
  );
}
