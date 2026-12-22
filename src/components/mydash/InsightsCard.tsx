import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { HiOutlineArrowUp, HiOutlineSparkles } from "react-icons/hi2";
import { useAuth } from "@/contexts/AuthContext";
import { giveAssistantQuestion } from "@/lib/assistantHandoff";
import type { MyDashboard } from "@/lib/myDashboard";
import { localDay } from "@/lib/time";
import { formatCurrencyBRL } from "@/utils/format";

interface Insight {
  text: string;
  href: string;
  alert?: boolean;
  money?: boolean;
}

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

/** O que merece atenção agora, a partir dos números do próprio painel. */
function insightsOf(data: MyDashboard): Insight[] {
  const today = localDay();
  const list: Insight[] = [];
  const dueToday = (data.upcoming?.items || []).filter((task) => task.dueDate === today).length;
  if (data.stats.overdueTasks) list.push({ text: `${count(data.stats.overdueTasks, "atividade atrasada", "atividades atrasadas")}`, href: "/atividades", alert: true });
  if (dueToday) list.push({ text: `${count(dueToday, "atividade vence", "atividades vencem")} hoje`, href: "/atividades" });
  const mine = data.projectsOverview?.mine;
  if (mine?.inChange) list.push({ text: `${count(mine.inChange, "demanda sua está", "demandas suas estão")} em alteração`, href: "/projetos" });
  const lateIncome = (data.finance?.upcoming || []).filter((entry) => entry.late && entry.type === "income");
  if (lateIncome.length) list.push({ text: `${count(lateIncome.length, "recebimento atrasado", "recebimentos atrasados")} neste mês`, href: "/financeiro", alert: true });
  if (data.finance?.goal) {
    list.push(
      data.finance.missing
        ? { text: `Faltam ${formatCurrencyBRL(data.finance.missing)} para a meta do mês`, href: "/financeiro", money: true }
        : { text: "Meta do mês batida", href: "/financeiro" },
    );
  }
  return list.slice(0, 4);
}

/** Insights: o que pede atenção e uma pergunta direta ao Assistente. */
export default function InsightsCard({ data, greeting }: { data: MyDashboard; greeting: string }) {
  const router = useRouter();
  const { can } = useAuth();
  const [question, setQuestion] = useState("");
  const insights = insightsOf(data);
  const suggestions = [
    "O que tem de urgente para hoje?",
    can("financeiro") ? "O que tenho para pagar?" : "",
    can("crm") ? "Quais negociações estão paradas?" : "",
    "Como está a minha agenda da semana?",
  ].filter(Boolean);

  function ask(text: string) {
    if (!text.trim()) return;
    giveAssistantQuestion(text.trim());
    void router.push("/assistente");
  }

  return (
    <section className="panel-glass flex min-w-0 flex-1 flex-col p-5 sm:p-7" aria-label="Insights">
      <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-charcoal sm:text-[30px]">
        {greeting}
        <span className="block text-charcoal/50">O que vamos analisar?</span>
      </h1>
      {insights.length ? (
        <ul className="mt-5 flex flex-wrap gap-2">
          {insights.map((item) => (
            <li key={item.text}>
              <Link href={item.href} data-money={item.money || undefined} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition hover:opacity-80 ${item.alert ? "bg-burgundy/[0.12] text-burgundy" : "bg-charcoal/[0.06] text-charcoal/80"}`}>
                {item.text}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-[13px] text-charcoal/60">Nada atrasado e nada vencendo hoje.</p>
      )}
      <div className="mt-auto pt-6">
        <div className="mb-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
          {suggestions.map((text) => (
            <button key={text} type="button" className="text-left text-[12.5px] text-charcoal/60 underline decoration-charcoal/20 underline-offset-4 transition hover:text-tan hover:decoration-tan" onClick={() => ask(text)}>
              {text}
            </button>
          ))}
        </div>
        <form
          className="flex items-center gap-2 rounded-2xl border border-charcoal/10 bg-surface p-1.5 pl-4 transition focus-within:border-tan/50"
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <HiOutlineSparkles className="h-5 w-5 shrink-0 text-tan" aria-hidden />
          <input className="min-w-0 flex-1 bg-transparent py-2 text-[14px] text-charcoal outline-none placeholder:text-charcoal/45" placeholder="Pergunte ao Assistente" aria-label="Pergunta para o Assistente" value={question} maxLength={2000} onChange={(event) => setQuestion(event.target.value)} />
          <button type="submit" className="btn-primary !h-10 !w-10 shrink-0 !p-0" disabled={!question.trim()} aria-label="Perguntar">
            <HiOutlineArrowUp className="h-5 w-5" />
          </button>
        </form>
      </div>
    </section>
  );
}
