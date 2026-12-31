import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import Link from "next/link";
import { HiOutlineBell, HiOutlineChevronRight, HiOutlineSwatch } from "react-icons/hi2";
import AppearancePicker from "@/components/layout/AppearancePicker";
import SettingsSearch from "@/components/settings/SettingsSearch";
import PageHeader from "@/components/ui/PageHeader";
import { useAuth } from "@/contexts/AuthContext";
import { visibleSettings, type SettingsGroup } from "@/lib/settingsMap";

const NotificationPrefsDialog = dynamic(() => import("@/components/layout/NotificationPrefsDialog"), { ssr: false });

const rowClass = "group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-charcoal/[0.05]";

function GroupCard({ group }: { group: SettingsGroup }) {
  return (
    <section className="card p-3 sm:p-4" aria-labelledby={`ajustes-${group.id}`}>
      <h2 id={`ajustes-${group.id}`} className="px-3 pb-1.5 pt-1 text-[15px] font-semibold text-charcoal">
        {group.title}
      </h2>
      <ul>
        {group.items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.title}>
              <Link href={item.href} className={rowClass}>
                <Icon className="h-5 w-5 shrink-0 text-charcoal/55" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-charcoal">{item.title}</span>
                  <span className="block text-[12.5px] leading-5 text-charcoal/55">{item.hint}</span>
                </span>
                {item.place ? <span className="shrink-0 text-[11.5px] text-charcoal/45">em {item.place}</span> : null}
                <HiOutlineChevronRight className="h-4 w-4 shrink-0 text-charcoal/30 transition group-hover:text-charcoal/60" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      {group.lists.length ? (
        <div className="mt-2 border-t border-charcoal/[0.07] px-3 pb-1 pt-3">
          <p className="mb-2 text-[12px] text-charcoal/50">Opções dos campos</p>
          <div className="flex flex-wrap gap-1.5">
            {group.lists.map((list) => (
              <Link
                key={list.key}
                href={list.href}
                title={list.description}
                className="rounded-full border border-charcoal/10 px-3 py-1 text-[12.5px] text-charcoal/75 transition hover:border-charcoal/25 hover:text-charcoal"
              >
                {list.title}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default function SettingsPage() {
  const { isAdmin, user, can } = useAuth();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const groups = useMemo(() => visibleSettings({ isAdmin, isSuper: Boolean(user?.isSuperAdmin), can }), [isAdmin, user?.isSuperAdmin, can]);
  // Duas colunas independentes: cada cartão tem a altura do seu conteúdo, sem buracos.
  const columns = [groups.filter((_, index) => index % 2 === 0), groups.filter((_, index) => index % 2 === 1)];

  return (
    <>
      <Head>
        <title>Configurações | Noma</title>
      </Head>
      <PageHeader title="Configurações" />
      <SettingsSearch groups={groups}>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {columns.map((column, index) => (
            <div key={index} className="grid min-w-0 gap-4">
              {column.map((group) => (
                <GroupCard key={group.id} group={group} />
              ))}
            </div>
          ))}
          <section className="card p-3 sm:p-4 lg:col-span-2" aria-labelledby="ajustes-pessoais">
            <h2 id="ajustes-pessoais" className="px-3 pb-1.5 pt-1 text-[15px] font-semibold text-charcoal">
              Só para você
            </h2>
            <div className="grid gap-x-4 lg:grid-cols-2">
              <button type="button" className={rowClass} onClick={() => setPrefsOpen(true)}>
                <HiOutlineBell className="h-5 w-5 shrink-0 text-charcoal/55" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-charcoal">Meus avisos</span>
                  <span className="block text-[12.5px] leading-5 text-charcoal/55">O que chega no sino, som e lembretes</span>
                </span>
                <HiOutlineChevronRight className="h-4 w-4 shrink-0 text-charcoal/30" aria-hidden />
              </button>
              <button type="button" className={rowClass} aria-expanded={lookOpen} onClick={() => setLookOpen((open) => !open)}>
                <HiOutlineSwatch className="h-5 w-5 shrink-0 text-charcoal/55" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-charcoal">Aparência</span>
                  <span className="block text-[12.5px] leading-5 text-charcoal/55">Tema claro ou escuro e cor de destaque</span>
                </span>
                <HiOutlineChevronRight className={`h-4 w-4 shrink-0 text-charcoal/30 transition ${lookOpen ? "rotate-90" : ""}`} aria-hidden />
              </button>
            </div>
            {lookOpen ? (
              <div className="max-w-sm">
                <AppearancePicker />
              </div>
            ) : null}
          </section>
        </div>
      </SettingsSearch>
      {prefsOpen ? <NotificationPrefsDialog open onClose={() => setPrefsOpen(false)} /> : null}
    </>
  );
}
