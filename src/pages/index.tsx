import Head from "next/head";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HiOutlineArrowRight, HiOutlineClock, HiOutlinePlus, HiOutlineSparkles } from "react-icons/hi2";
import BirthdayCard from "@/components/base/BirthdayCard";
import DayTimeline, { localDate } from "@/components/home/DayTimeline";
import { OrgBadge } from "@/components/layout/OrgSwitcher";
import TaskChecklist from "@/components/tasks/TaskChecklist";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import ListHeader from "@/components/ui/ListHeader";
import OwnerFilter from "@/components/tools/OwnerFilter";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyName, useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { LEAD_TEMPERATURES } from "@/lib/constants";
import { resources } from "@/lib/resources";
import type { Funnel, Lead, Task } from "@/types";
import { formatCurrencyBRL } from "@/utils/format";

const DEFAULT_WELCOME_TITLE = "{nome}, tenha o controle do seu negócio para crescer a sua produtora.";

/* -------------------------------------------------------------------------- */
/* Coluna da esquerda: negociações em andamento                                 */
/* -------------------------------------------------------------------------- */

/** Quanto a negociação já andou no funil (etapas em andamento até a atual). */
function stageProgress(lead: Lead, funnels: Funnel[]) {
  const funnel = funnels.find((item) => item._id === lead.funnelId);
  const open = funnel?.stages.filter((stage) => stage.kind === "open") || [];
  const index = open.findIndex((stage) => stage._id === lead.stageId);
  if (!open.length || index < 0) return { percent: 0, stage: "" };
  return { percent: Math.round(((index + 1) / (open.length + 1)) * 100), stage: open[index].name };
}

function LeadColumn({ leads, funnels, loading }: { leads: Lead[]; funnels: Funnel[]; loading: boolean }) {
  return (
    <section aria-label="Negociações ativas" className="flex min-w-0 flex-col">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="text-[11.5px] font-medium text-charcoal/45">CRM</p>
          <h2 className="text-[15px] font-semibold text-charcoal">Negociações ativas</h2>
        </div>
        <Link href="/crm?novo=1" className="btn-ghost h-8 w-8 rounded-full bg-beige" aria-label="Nova negociação" title="Nova negociação">
          <HiOutlinePlus className="h-4 w-4" />
        </Link>
      </div>

      <div className="space-y-2">
        {loading && !leads.length
          ? Array.from({ length: 4 }, (_, index) => <div key={index} className="skeleton h-[92px] rounded-2xl" />)
          : null}
        {!loading && !leads.length ? (
          <div className="card-muted px-4 py-6 text-center text-[13px] text-charcoal/50">Nenhuma negociação em andamento.</div>
        ) : null}
        {leads.map((lead) => {
          const progress = stageProgress(lead, funnels);
          const temperature = LEAD_TEMPERATURES.find((item) => item.value === lead.temperature);
          return (
            <Link
              key={lead._id}
              href={`/crm/${lead._id}`}
              className="card-muted block p-3.5 transition hover:-translate-y-0.5 hover:bg-beige/70 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-charcoal">{lead.name}</p>
                  <p className="truncate text-[11.5px] text-charcoal/45">{lead.company || lead.contactName || "Sem contato"}</p>
                </div>
                {temperature ? <span className={`chip shrink-0 !px-2 !py-0.5 !text-[10.5px] ${temperature.tone}`}>{temperature.label}</span> : null}
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p data-money className="text-[12.5px] font-semibold tabular-nums text-charcoal/70">
                  {formatCurrencyBRL(lead.value || 0)}
                </p>
                <div className="w-24 shrink-0">
                  <p className="mb-1 truncate text-right text-[10.5px] text-charcoal/45">{progress.stage || "—"}</p>
                  <div className="h-1 overflow-hidden rounded-full bg-charcoal/[0.08]">
                    <div className="h-full rounded-full bg-tan" style={{ width: `${progress.percent}%` }} />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {leads.length ? (
        <Link href="/crm" className="mt-3 inline-flex items-center gap-2 px-1 text-[13px] font-semibold text-charcoal/60 hover:text-charcoal">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-beige">
            <HiOutlineArrowRight className="h-3.5 w-3.5" />
          </span>
          Ver todas no CRM
        </Link>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* "Foco agora": o próximo compromisso, ou a negociação mais urgente            */
/* -------------------------------------------------------------------------- */

interface Focus {
  eyebrow: string;
  title: string;
  detail: string;
  meta: string;
  href: string;
}

function pickFocus(todayTasks: Task[], pending: Task[], leads: Lead[]): Focus | null {
  const now = new Date();
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const next =
    todayTasks.find((task) => !task.done && task.time && task.time >= nowTime) ||
    todayTasks.find((task) => !task.done) ||
    pending.find((task) => !task.done);
  if (next) {
    const today = localDate();
    const late = next.dueDate && next.dueDate < today;
    return {
      eyebrow: late ? "Atrasado" : "Foco agora",
      title: next.title,
      detail: next.leadName ? `Negociação: ${next.leadName}` : next.notes?.slice(0, 120) || "Atividade da sua rotina.",
      meta: [next.dueDate === today ? "Hoje" : next.dueDate ? next.dueDate.split("-").reverse().join("/") : "", next.time].filter(Boolean).join(" · "),
      href: next.leadId && !next.orgName ? `/crm/${next.leadId}` : "/atividades",
    };
  }
  const urgent = [...leads].filter((lead) => lead.nextActionDate).sort((a, b) => (a.nextActionDate || "").localeCompare(b.nextActionDate || ""))[0];
  if (urgent) {
    return {
      eyebrow: "Próxima ação",
      title: urgent.name,
      detail: urgent.company || urgent.contactName || "Negociação em andamento.",
      meta: (urgent.nextActionDate || "").slice(0, 10).split("-").reverse().join("/"),
      href: `/crm/${urgent._id}`,
    };
  }
  return null;
}

function FocusCard({ focus }: { focus: Focus | null }) {
  const content = focus || {
    eyebrow: "Foco agora",
    title: "Tudo em dia",
    detail: "Nenhuma atividade pendente. Bom momento para prospectar ou revisar o funil.",
    meta: "",
    href: "/crm",
  };
  return (
    <Link
      href={content.href}
      className="group relative block overflow-hidden rounded-3xl border border-charcoal/[0.07] bg-beige p-5 transition hover:shadow-lift sm:p-6"
    >
      {/* Forma decorativa na cor de destaque. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full opacity-70 blur-2xl transition duration-700 group-hover:scale-110"
        style={{ background: "radial-gradient(circle at 40% 40%, hsl(var(--c-tan) / 0.28), transparent 65%)" }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-8 top-1/2 hidden h-24 w-24 -translate-y-1/2 rounded-[40%] border border-tan/20 bg-surface/40 backdrop-blur-sm sm:block"
      />
      <p className="eyebrow relative">{content.eyebrow}</p>
      <h2 className="relative mt-2 max-w-[80%] text-2xl font-semibold leading-tight tracking-tight text-charcoal sm:text-[28px]">{content.title}</h2>
      <p className="relative mt-1.5 max-w-[75%] text-[13px] text-charcoal/55">{content.detail}</p>
      {content.meta ? (
        <p className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-surface/80 px-2.5 py-1 text-[12px] font-medium text-charcoal/70">
          <HiOutlineClock className="h-3.5 w-3.5 text-tan" /> {content.meta}
        </p>
      ) : null}
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Página                                                                       */
/* -------------------------------------------------------------------------- */

export default function HomePage() {
  const { user, can, switchOrg } = useAuth();
  const orgs = user?.orgs || [];
  const org = orgs.find((item) => item._id === user?.orgId);
  const { settings } = useWorkspace();
  const companyName = useCompanyName();
  const [ownerId, setOwnerId] = useState("");
  const [day, setDay] = useState(() => localDate());
  const [tab, setTab] = useState<"resumo" | "atividades">("resumo");
  const canCrm = can("crm");
  const canAgenda = can("agenda") || can("atividades");

  const { data } = useAsyncData(() => resources.dashboard({ ownerId }), [ownerId]);
  const { data: leadData, isLoading: leadsLoading } = useAsyncData(
    () => (canCrm ? resources.leads.list({ ownerId }) : Promise.resolve([] as Lead[])),
    [ownerId, canCrm],
  );
  const { data: funnels } = useAsyncData(() => (canCrm ? resources.funnels.list() : Promise.resolve([] as Funnel[])), [canCrm]);
  const { data: dayTasks, isLoading: dayLoading } = useAsyncData(
    () => (canAgenda ? resources.tasks.list({ ownerId, from: day, to: day }) : Promise.resolve([] as Task[])),
    [ownerId, day, canAgenda],
  );
  const { data: todayTasks } = useAsyncData(
    () => (canAgenda ? resources.tasks.list({ ownerId, from: localDate(), to: localDate() }) : Promise.resolve([] as Task[])),
    [ownerId, canAgenda],
  );

  const [tasks, setTasks] = useState<Task[]>([]);
  useEffect(() => {
    if (data) setTasks(data.tasks.preview);
  }, [data]);

  const openLeads = useMemo(
    () =>
      (leadData || [])
        .filter((lead) => lead.status === "open")
        .sort((a, b) => (a.nextActionDate || "9999").localeCompare(b.nextActionDate || "9999") || (b.value || 0) - (a.value || 0))
        .slice(0, 8),
    [leadData],
  );
  const focus = useMemo(() => pickFocus(todayTasks || [], tasks, openLeads), [todayTasks, tasks, openLeads]);

  const firstName = user?.name?.split(" ")[0] || "";
  // Título curto por padrão; um título próprio escrito em Configurações → Geral continua valendo.
  const customTitle = settings?.welcomeTitle?.trim() && settings.welcomeTitle.trim() !== DEFAULT_WELCOME_TITLE ? settings.welcomeTitle.trim() : "";
  const title = customTitle ? customTitle.replace(/\{nome\}/gi, firstName || "Olá") : firstName ? `Olá, ${firstName}` : "Início";
  const pendingTasks = data?.tasks.pending || 0;
  const overdueTasks = data?.tasks.overdue || 0;
  const finance = data?.finance;
  const expected = (finance?.monthReceived || 0) + (finance?.monthPending || 0);
  const receivedPercent = expected ? Math.round(((finance?.monthReceived || 0) / expected) * 100) : 0;

  return (
    <>
      <Head>
        <title>Início | Noma</title>
      </Head>

      <ListHeader
        eyebrow={settings?.welcomeEyebrow || "Central Noma"}
        title={title.charAt(0).toUpperCase() + title.slice(1)}
        actions={
          <>
            <HideValuesToggle />
            <OwnerFilter value={ownerId} onChange={setOwnerId} />
          </>
        }
      />

      <div
        className={`grid gap-6 xl:gap-0 ${canCrm ? "xl:grid-cols-[272px_minmax(0,1fr)_300px]" : "xl:grid-cols-[minmax(0,1fr)_300px]"}`}
      >
        {canCrm ? (
          <div className="order-3 min-w-0 xl:order-none xl:border-r xl:border-charcoal/[0.06] xl:pr-6">
            <LeadColumn leads={openLeads} funnels={funnels || []} loading={leadsLoading} />
          </div>
        ) : null}

        <div className="order-1 min-w-0 space-y-6 xl:order-none xl:px-6">
          <FocusCard focus={focus} />
          {canAgenda ? <DayTimeline date={day} onDateChange={setDay} tasks={dayTasks || []} loading={dayLoading} /> : null}
          <BirthdayCard birthdays={data?.birthdays || []} />
        </div>

        <aside className="order-2 flex min-w-0 flex-col gap-3 xl:order-none xl:border-l xl:border-charcoal/[0.06] xl:pl-6">
          <div className="xl:sticky xl:top-16 flex flex-col gap-3">
            <section className="flex flex-col items-center pt-1 text-center">
              {org ? <OrgBadge org={org} size={40} /> : null}
              <p className="label-caps mt-3">Operação</p>
              <p className="mt-0.5 max-w-full truncate text-[17px] font-semibold text-charcoal">{org?.name || companyName}</p>
              <p className="text-[12px] text-charcoal/45">Seu negócio no mesmo panorama</p>
              <dl className="mt-4 grid w-full grid-cols-3 gap-2">
                <div>
                  <dd className="text-xl font-semibold leading-tight text-charcoal">{data?.leadsCount || 0}</dd>
                  <dt className="text-[11px] text-charcoal/50">negociações</dt>
                </div>
                <div>
                  <dd className="text-xl font-semibold leading-tight text-charcoal">{pendingTasks}</dd>
                  <dt className="text-[11px] text-charcoal/50">pendentes</dt>
                </div>
                <div>
                  <dd className={`text-xl font-semibold leading-tight ${overdueTasks ? "text-burgundy" : "text-charcoal"}`}>{overdueTasks}</dd>
                  <dt className="text-[11px] text-charcoal/50">atrasadas</dt>
                </div>
              </dl>
            </section>

            <div role="tablist" aria-label="Painel" className="grid grid-cols-2 rounded-xl bg-beige p-1">
              {(
                [
                  ["resumo", "Resumo"],
                  ["atividades", "Atividades"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`rounded-lg py-1.5 text-[12.5px] font-semibold transition ${tab === key ? "bg-surface text-charcoal shadow-sm" : "text-charcoal/50 hover:text-charcoal"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "resumo" ? (
              <div className="flex flex-col gap-3">
                {finance ? (
                  <section className="card-muted p-4">
                    <p className="label-caps">Financeiro do mês</p>
                    <p className="mt-1.5 text-[15px] font-semibold text-charcoal">Recebido do previsto</p>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <p className="text-[12px] text-charcoal/50">
                        <span data-money>{formatCurrencyBRL(finance.monthReceived)}</span> de <span data-money>{formatCurrencyBRL(expected)}</span>
                      </p>
                      <p className="text-2xl font-semibold leading-none tracking-tight text-charcoal">{receivedPercent}%</p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]">
                      <div className="h-full rounded-full bg-tan transition-all duration-700" style={{ width: `${receivedPercent}%` }} />
                    </div>
                    <p className="mt-3 border-t border-charcoal/[0.06] pt-3 text-[12px] text-charcoal/55">
                      Resultado do mês <strong data-money className="font-semibold text-charcoal">{formatCurrencyBRL(finance.monthResult)}</strong>
                    </p>
                  </section>
                ) : null}

                {canCrm ? (
                  <section className="card-muted p-4">
                    <p className="label-caps">Comercial</p>
                    <dl className="mt-2 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="text-[12.5px] text-charcoal/55">Potencial em aberto</dt>
                        <dd data-money className="text-[14px] font-semibold tabular-nums text-charcoal">{formatCurrencyBRL(data?.openPipeline || 0)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="text-[12.5px] text-charcoal/55">Vendas feitas no mês</dt>
                        <dd data-money className="text-[14px] font-semibold tabular-nums text-sage">{formatCurrencyBRL(data?.wonValue || 0)}</dd>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="text-[12.5px] text-charcoal/55">Ações vencendo</dt>
                        <dd className={`text-[14px] font-semibold ${data?.leadsDueToday ? "text-burgundy" : "text-charcoal"}`}>{data?.leadsDueToday || 0}</dd>
                      </div>
                    </dl>
                  </section>
                ) : null}

                {orgs.length > 1 ? (
                  <section className="card-muted p-2">
                    <p className="label-caps px-2 pb-1.5 pt-1.5">Seus CRMs</p>
                    <ul className="space-y-0.5">
                      {orgs.map((item) => {
                        const active = item._id === user?.orgId;
                        return (
                          <li key={item._id}>
                            <button
                              type="button"
                              aria-current={active ? "true" : undefined}
                              onClick={() => !active && switchOrg(item._id)}
                              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition ${active ? "bg-surface" : "hover:bg-surface/70"}`}
                            >
                              <OrgBadge org={item} size={24} />
                              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-charcoal">{item.name}</span>
                              {active ? <span className="text-[11px] text-charcoal/45">Aberto</span> : <HiOutlineArrowRight className="h-3.5 w-3.5 text-charcoal/40" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : (
              <section className="card-muted p-3">
                <TaskChecklist tasks={tasks} onChange={setTasks} showLead readOnly={!can("atividades")} emptyText="Nenhuma atividade pendente." />
                {can("atividades") ? (
                  <Link href="/atividades" className="mt-2 block px-1 text-[12.5px] font-semibold text-tan hover:underline">
                    Ver todas →
                  </Link>
                ) : null}
              </section>
            )}

            {canCrm ? (
              <Link href="/crm?novo=1" className="btn-primary mt-1 w-full rounded-xl py-2.5">
                <HiOutlinePlus className="h-4 w-4" /> Nova negociação
              </Link>
            ) : (
              <Link href="/assistente" className="btn-secondary mt-1 w-full rounded-xl py-2.5">
                <HiOutlineSparkles className="h-4 w-4" /> Perguntar ao assistente
              </Link>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
