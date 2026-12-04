import Head from "next/head";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import {
  HiOutlineArrowRight,
  HiOutlineArrowTrendingDown,
  HiOutlineArrowTrendingUp,
  HiOutlineBanknotes,
  HiOutlineBriefcase,
  HiOutlineCalendarDays,
  HiOutlineClock,
  HiOutlineFunnel,
  HiOutlinePlus,
} from "react-icons/hi2";
import BirthdayCard from "@/components/base/BirthdayCard";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import ListHeader from "@/components/ui/ListHeader";
import OwnerFilter from "@/components/tools/OwnerFilter";
import { useAuth } from "@/contexts/AuthContext";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { projectsApi, type Project } from "@/lib/projects";
import { useValuesHidden } from "@/lib/privacy";
import { resources, type DashboardData } from "@/lib/resources";
import type { Task } from "@/types";
import { formatCurrencyBRL } from "@/utils/format";

const DEFAULT_WELCOME_TITLE = "{nome}, tenha o controle do seu negócio para crescer a sua produtora.";

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthShort(month: string) {
  const [year, index] = month.split("-").map(Number);
  return new Date(year, index - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
}

/* -------------------------------------------------------------------------- */
/* Peças                                                                        */
/* -------------------------------------------------------------------------- */

function SectionCard({
  eyebrow,
  title,
  icon,
  href,
  linkLabel,
  children,
  className = "",
}: {
  eyebrow: string;
  title: string;
  icon: ReactNode;
  href?: string;
  linkLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex h-full min-w-0 flex-col p-4 sm:p-5 ${className}`} aria-label={title}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-beige text-tan">{icon}</span>
          <div className="min-w-0">
            <p className="label-caps">{eyebrow}</p>
            <h2 className="truncate text-[15px] font-semibold text-charcoal">{title}</h2>
          </div>
        </div>
        {href ? (
          <Link href={href} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-charcoal/55 transition hover:bg-beige hover:text-charcoal">
            {linkLabel || "Abrir"} <HiOutlineArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
    </section>
  );
}

function Stat({ label, value, money, tone = "text-charcoal", hint }: { label: string; value: ReactNode; money?: boolean; tone?: string; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11.5px] text-charcoal/50">{label}</dt>
      <dd data-money={money ? "" : undefined} className={`mt-0.5 truncate text-[18px] font-semibold leading-tight tabular-nums tracking-tight sm:text-[20px] ${tone}`}>
        {value}
      </dd>
      {hint ? <div className="mt-0.5 text-[11px] text-charcoal/45">{hint}</div> : null}
    </div>
  );
}

/** Variação contra o mês anterior; `goodWhenUp` diz se subir é bom (receita) ou ruim (despesa). */
function Delta({ current, previous, goodWhenUp = true, label }: { current: number; previous: number; goodWhenUp?: boolean; label: string }) {
  if (!previous) return current ? <span>sem base em {label}</span> : null;
  const change = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (!change) return <span>igual a {label}</span>;
  const good = change > 0 === goodWhenUp;
  const Icon = change > 0 ? HiOutlineArrowTrendingUp : HiOutlineArrowTrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 ${good ? "text-sage" : "text-burgundy"}`}>
      <Icon className="h-3.5 w-3.5" />
      {change > 0 ? "+" : ""}
      {change}% <span className="text-charcoal/45">vs {label}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* "Foco agora": o próximo compromisso                                          */
/* -------------------------------------------------------------------------- */

function FocusCard({ todayTasks, pending }: { todayTasks: Task[]; pending: Task[] }) {
  const today = localDate();
  const now = new Date();
  const nowTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const next =
    todayTasks.find((task) => !task.done && task.time && task.time >= nowTime) ||
    todayTasks.find((task) => !task.done) ||
    pending.find((task) => !task.done);
  const late = Boolean(next?.dueDate && next.dueDate < today);
  const meta = next
    ? [next.dueDate === today ? "Hoje" : next.dueDate ? next.dueDate.split("-").reverse().join("/") : "", next.time].filter(Boolean).join(" · ")
    : "";
  const href = next ? (next.leadId && !next.orgName ? `/crm/${next.leadId}` : `/agenda?view=dia&data=${next.dueDate || today}`) : "/agenda?view=dia";

  return (
    <Link
      href={href}
      className="group relative flex h-full min-h-[148px] flex-col justify-between overflow-hidden rounded-2xl border border-charcoal/[0.07] bg-beige p-4 transition hover:shadow-lift sm:p-5"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full opacity-70 blur-2xl transition duration-700 group-hover:scale-110"
        style={{ background: "radial-gradient(circle at 40% 40%, hsl(var(--c-tan) / 0.28), transparent 65%)" }}
      />
      <div className="relative">
        <p className="eyebrow">{next ? (late ? "Atrasado" : "Foco agora") : "Foco agora"}</p>
        <h2 className="mt-1.5 line-clamp-2 text-xl font-semibold leading-tight tracking-tight text-charcoal sm:text-[22px]">
          {next ? next.title : "Tudo em dia"}
        </h2>
        <p className="mt-1 line-clamp-1 text-[12.5px] text-charcoal/55">
          {next
            ? next.leadName
              ? `Negociação: ${next.leadName}`
              : next.orgName
                ? `Empresa: ${next.orgName}`
                : next.notes?.slice(0, 120) || "Atividade da sua rotina."
            : "Nenhuma atividade pendente. Bom momento para prospectar ou revisar o funil."}
        </p>
      </div>
      {meta ? (
        <p className="relative mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-surface/80 px-2.5 py-1 text-[12px] font-medium text-charcoal/70">
          <HiOutlineClock className="h-3.5 w-3.5 text-tan" /> {meta}
        </p>
      ) : null}
    </Link>
  );
}

/* -------------------------------------------------------------------------- */
/* Seções                                                                       */
/* -------------------------------------------------------------------------- */

function FinanceSection({ finance }: { finance: NonNullable<DashboardData["finance"]> }) {
  const [hidden] = useValuesHidden();
  const series = finance.series || [];
  const previous = series.length > 1 ? series[series.length - 2] : null;
  const previousLabel = previous ? monthShort(previous.month) : "";
  const max = Math.max(1, ...series.flatMap((item) => [item.received, item.expenses]));
  const expected = finance.monthReceived + finance.monthPending;
  const receivedPercent = expected ? Math.round((finance.monthReceived / expected) * 100) : 0;

  return (
    <SectionCard eyebrow="Financeiro do mês" title="Faturamento, despesas e lucro" icon={<HiOutlineBanknotes className="h-4 w-4" />} href="/financeiro" linkLabel="Financeiro">
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-3 gap-3">
            <Stat
              label="Recebido"
              money
              value={formatCurrencyBRL(finance.monthReceived)}
              hint={previous ? <Delta current={finance.monthReceived} previous={previous.received} label={previousLabel} /> : null}
            />
            <Stat
              label="Despesas"
              money
              value={formatCurrencyBRL(finance.monthExpenses)}
              hint={previous ? <Delta current={finance.monthExpenses} previous={previous.expenses} goodWhenUp={false} label={previousLabel} /> : null}
            />
            <Stat
              label="Lucro"
              money
              tone={finance.monthResult < 0 ? "text-burgundy" : "text-charcoal"}
              value={formatCurrencyBRL(finance.monthResult)}
              hint={previous ? <Delta current={finance.monthResult} previous={previous.result} label={previousLabel} /> : null}
            />
          </dl>
          <div className="mt-auto">
            <div className="flex items-baseline justify-between gap-2 text-[12px] text-charcoal/50">
              <span>
                Recebido do previsto: <span data-money>{formatCurrencyBRL(finance.monthReceived)}</span> de <span data-money>{formatCurrencyBRL(expected)}</span>
              </span>
              <span className="font-semibold text-charcoal">{receivedPercent}%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-charcoal/[0.08]">
              <div className="h-full rounded-full bg-sage transition-all duration-700" style={{ width: `${Math.min(receivedPercent, 100)}%` }} />
            </div>
          </div>
        </div>

        {series.length ? (
          <figure className="flex min-w-0 flex-col">
            <figcaption className="mb-2 flex items-center justify-between gap-2 text-[11px] text-charcoal/50">
              <span>Últimos {series.length} meses</span>
              <span className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-sage" aria-hidden /> Recebido
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-sm bg-charcoal/25" aria-hidden /> Despesas
                </span>
              </span>
            </figcaption>
            <div className="flex h-28 items-end gap-2 border-b border-charcoal/[0.08] sm:gap-3" role="img" aria-label="Recebido e despesas nos últimos meses">
              {series.map((item, index) => {
                const current = index === series.length - 1;
                const tip = hidden ? monthShort(item.month) : `${monthShort(item.month)}: recebido ${formatCurrencyBRL(item.received)} · despesas ${formatCurrencyBRL(item.expenses)}`;
                return (
                  <div key={item.month} className="flex h-full flex-1 items-end justify-center gap-0.5" title={tip}>
                    <span
                      className={`w-full max-w-[14px] rounded-t-sm bg-sage transition-all duration-700 ${current ? "" : "opacity-60"}`}
                      style={{ height: `${Math.max((item.received / max) * 100, item.received ? 3 : 1)}%` }}
                    />
                    <span
                      className={`w-full max-w-[14px] rounded-t-sm bg-charcoal/25 transition-all duration-700 ${current ? "" : "opacity-70"}`}
                      style={{ height: `${Math.max((item.expenses / max) * 100, item.expenses ? 3 : 1)}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex gap-2 sm:gap-3">
              {series.map((item, index) => (
                <span
                  key={item.month}
                  className={`flex-1 text-center text-[10.5px] capitalize ${index === series.length - 1 ? "font-semibold text-charcoal" : "text-charcoal/45"}`}
                >
                  {monthShort(item.month)}
                </span>
              ))}
            </div>
          </figure>
        ) : null}
      </div>
    </SectionCard>
  );
}

function CrmSection({ crm, openPipeline }: { crm?: DashboardData["crm"]; openPipeline: number }) {
  return (
    <SectionCard eyebrow="Comercial" title="Resumo do CRM" icon={<HiOutlineFunnel className="h-4 w-4" />} href="/crm" linkLabel="CRM">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
        <Stat label="Potencial em aberto" money value={formatCurrencyBRL(crm?.openValue ?? openPipeline)} hint={`${crm?.openCount ?? 0} negociações abertas`} />
        <Stat
          label="Ganhas no mês"
          money
          tone="text-sage"
          value={formatCurrencyBRL(crm?.wonMonthValue || 0)}
          hint={`${crm?.wonMonthCount || 0} ${crm?.wonMonthCount === 1 ? "venda" : "vendas"}`}
        />
        <Stat
          label="Conversão no mês"
          value={crm?.conversion == null ? "—" : `${crm.conversion}%`}
          hint={crm?.conversion == null ? "nenhuma fechada no mês" : `${crm.wonMonthCount} ${crm.wonMonthCount === 1 ? "ganha" : "ganhas"} · ${crm.lostMonthCount} ${crm.lostMonthCount === 1 ? "perdida" : "perdidas"}`}
        />
        <Stat
          label="Próxima ação atrasada"
          tone={crm?.overdueActions ? "text-burgundy" : "text-charcoal"}
          value={crm?.overdueActions || 0}
          hint={crm?.overdueActions ? "negociações para retomar" : "tudo em dia"}
        />
      </dl>
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <Link href="/crm?novo=1" className="btn-secondary !px-3 !py-1.5 text-[12.5px]">
          <HiOutlinePlus className="h-4 w-4" /> Nova negociação
        </Link>
      </div>
    </SectionCard>
  );
}

function OperationsSection({
  projects,
  projectsLoading,
  showProjects,
  tasks,
  todayCount,
  showTasks,
}: {
  projects: Project[];
  projectsLoading: boolean;
  showProjects: boolean;
  tasks?: DashboardData["tasks"];
  /** Atividades abertas de hoje (as mesmas que a agenda mostra). */
  todayCount: number;
  showTasks: boolean;
}) {
  const average = projects.length ? Math.round(projects.reduce((total, project) => total + (project.progress?.percent || 0), 0) / projects.length) : 0;
  const late = projects.filter((project) => project.late).sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));

  return (
    <SectionCard
      eyebrow="Operacional"
      title="Resumo do operacional"
      icon={<HiOutlineBriefcase className="h-4 w-4" />}
      href={showProjects ? "/projetos" : "/atividades"}
      linkLabel={showProjects ? "Projetos" : "Atividades"}
    >
      {showProjects ? (
        <>
          <dl className="grid grid-cols-3 gap-3">
            <Stat label="Projetos ativos" value={projectsLoading && !projects.length ? "…" : projects.length} />
            <Stat label="Progresso médio" value={`${average}%`} />
            <Stat label="Atrasados" tone={late.length ? "text-burgundy" : "text-charcoal"} value={late.length} />
          </dl>
          {late.length ? (
            <ul className="mt-4 space-y-2.5">
              {late.slice(0, 3).map((project) => (
                <li key={project._id}>
                  <Link href={`/projetos/${project._id}`} className="block rounded-lg px-2 py-1.5 transition hover:bg-beige">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-charcoal">{project.name}</span>
                      <span className="shrink-0 text-[11.5px] tabular-nums text-charcoal/55">
                        {project.progress?.percent || 0}% · prazo {project.dueDate.split("-").reverse().slice(0, 2).join("/")}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-charcoal/[0.08]">
                      <div className="h-full rounded-full bg-burgundy/70" style={{ width: `${project.progress?.percent || 0}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : projects.length ? (
            <p className="mt-4 rounded-lg bg-beige/60 px-3 py-2.5 text-[12.5px] text-charcoal/55">Nenhum projeto atrasado.</p>
          ) : !projectsLoading ? (
            <p className="mt-4 rounded-lg bg-beige/60 px-3 py-2.5 text-[12.5px] text-charcoal/55">Nenhum projeto ativo.</p>
          ) : null}
        </>
      ) : null}

      {showTasks ? (
        <div className={`mt-auto ${showProjects ? "border-t border-charcoal/[0.06] pt-4" : ""} ${showProjects ? "mt-4" : ""}`}>
          <div className="flex items-center justify-between gap-3">
            <dl className="flex gap-6">
              <Stat label="Atividades hoje" value={todayCount} />
              <Stat label="Atrasadas" tone={tasks?.overdue ? "text-burgundy" : "text-charcoal"} value={tasks?.overdue || 0} />
              <Stat label="Pendentes" value={tasks?.pending || 0} />
            </dl>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/agenda?view=dia" className="btn-secondary !px-3 !py-1.5 text-[12.5px]">
              <HiOutlineCalendarDays className="h-4 w-4" /> Ver o dia na agenda
            </Link>
            <Link href="/atividades" className="btn-secondary !px-3 !py-1.5 text-[12.5px]">
              Atividades <HiOutlineArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </SectionCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Página                                                                       */
/* -------------------------------------------------------------------------- */

export default function HomePage() {
  const { user, can } = useAuth();
  const { settings } = useWorkspace();
  const [ownerId, setOwnerId] = useState("");
  const canCrm = can("crm");
  const canAgenda = can("agenda") || can("atividades");
  const canProjects = can("projetos");

  const { data } = useAsyncData(() => resources.dashboard({ ownerId }), [ownerId]);
  const { data: todayTasks } = useAsyncData(
    () => (canAgenda ? resources.tasks.list({ ownerId, from: localDate(), to: localDate() }) : Promise.resolve([] as Task[])),
    [ownerId, canAgenda],
  );
  const { data: projectData, isLoading: projectsLoading } = useAsyncData(
    () => (canProjects ? projectsApi.list({ status: "active", ownerId: ownerId || undefined }).catch(() => [] as Project[]) : Promise.resolve([] as Project[])),
    [ownerId, canProjects],
  );
  const todaySorted = useMemo(() => [...(todayTasks || [])].sort((a, b) => (a.time || "99").localeCompare(b.time || "99")), [todayTasks]);

  const firstName = user?.name?.split(" ")[0] || "";
  // Título curto por padrão; um título próprio escrito em Configurações → Geral continua valendo.
  const customTitle = settings?.welcomeTitle?.trim() && settings.welcomeTitle.trim() !== DEFAULT_WELCOME_TITLE ? settings.welcomeTitle.trim() : "";
  const title = customTitle ? customTitle.replace(/\{nome\}/gi, firstName || "Olá") : firstName ? `Olá, ${firstName}` : "Início";
  const finance = data?.finance;
  const showOperations = canProjects || canAgenda;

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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {canAgenda ? (
          <div className={finance ? "lg:col-span-4" : "lg:col-span-12"}>
            <FocusCard todayTasks={todaySorted} pending={data?.tasks.preview || []} />
          </div>
        ) : null}
        {finance ? (
          <div className={canAgenda ? "lg:col-span-8" : "lg:col-span-12"}>
            <FinanceSection finance={finance} />
          </div>
        ) : null}

        {canCrm ? (
          <div className={showOperations ? "lg:col-span-6" : "lg:col-span-12"}>
            <CrmSection crm={data?.crm} openPipeline={data?.openPipeline || 0} />
          </div>
        ) : null}
        {showOperations ? (
          <div className={canCrm ? "lg:col-span-6" : "lg:col-span-12"}>
            <OperationsSection
              projects={projectData || []}
              projectsLoading={projectsLoading}
              showProjects={canProjects}
              tasks={data?.tasks}
              todayCount={todaySorted.filter((task) => !task.done).length}
              showTasks={canAgenda}
            />
          </div>
        ) : null}

        {data?.birthdays?.length ? (
          <div className="lg:col-span-12 [&>section]:mb-0">
            <BirthdayCard birthdays={data.birthdays} />
          </div>
        ) : null}
      </div>
    </>
  );
}
