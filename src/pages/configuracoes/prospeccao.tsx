import { useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import CopyEditor, { type CopyTab } from "@/components/prospecting/CopyEditor";
import CopyItemList from "@/components/prospecting/CopyItemList";
import SettingsHeader from "@/components/settings/SettingsHeader";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";

const TABS: { value: CopyTab; slug: string; label: string; noun: string; add: string; placeholder: string; description: string }[] = [
  {
    value: "prospectSegment",
    slug: "areas",
    label: "Áreas e nichos",
    noun: "área",
    add: "Nova área",
    placeholder: "Ex.: Casamentos",
    description: "Para quem você vende. Cada área tem seus próprios argumentos.",
  },
  {
    value: "prospectOpportunity",
    slug: "oportunidades",
    label: "Oportunidades",
    noun: "oportunidade",
    add: "Nova oportunidade",
    placeholder: "Ex.: Lançamento",
    description: "O que você oferece, escrito em três estilos.",
  },
  {
    value: "prospectGoal",
    slug: "objetivos",
    label: "Objetivos",
    noun: "opção de objetivo",
    add: "Novo objetivo",
    placeholder: "Ex.: Marcar um café",
    description: "A frase que fecha a mensagem.",
  },
];

export default function ProspectingSettingsPage() {
  const router = useRouter();
  const { can } = useAuth();
  const { optionsOf } = useWorkspace();
  const info = TABS.find((item) => item.slug === router.query.aba) || TABS[0];
  const items = optionsOf(info.value);
  const [selected, setSelected] = useState<Partial<Record<CopyTab, string>>>({});
  const current = items.find((item) => item._id === selected[info.value]) || items[0];

  // Nichos já cadastrados na base que ainda não são áreas da prospecção.
  const suggestions = useMemo(() => {
    const used = new Set(optionsOf("prospectSegment").map((item) => item.label.toLowerCase()));
    return optionsOf("niche")
      .map((item) => item.label)
      .filter((label) => !used.has(label.toLowerCase()));
  }, [optionsOf]);

  return (
    <>
      <Head>
        <title>Mensagens da prospecção | Configurações | Noma</title>
      </Head>
      <SettingsHeader
        title="Mensagens da prospecção"
        actions={
          can("prospeccao") ? (
            <Link href="/prospeccao" className="btn-secondary">
              Abrir gerador
            </Link>
          ) : undefined
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="tablist" aria-label="O que editar" className="seg max-sm:grid max-sm:w-full max-sm:grid-cols-3">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={info.value === item.value}
              onClick={() => void router.replace({ pathname: router.pathname, query: { aba: item.slug } }, undefined, { shallow: true })}
              className="seg-item px-4 max-sm:!px-1 max-sm:text-center max-sm:!text-[12.5px]"
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-charcoal/55">{info.description}</p>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
        <CopyItemList
          key={info.value}
          list={info.value}
          noun={info.noun}
          addLabel={info.add}
          placeholder={info.placeholder}
          items={items}
          selectedId={current?._id}
          onSelect={(id) => setSelected((state) => ({ ...state, [info.value]: id }))}
          suggestions={info.value === "prospectSegment" ? suggestions : []}
        />
        {current ? <CopyEditor key={current._id} item={current} tab={info.value} /> : null}
      </div>
    </>
  );
}
