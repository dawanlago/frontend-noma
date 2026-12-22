import { useMemo, useState } from "react";
import Head from "next/head";
import AddRounded from "@mui/icons-material/AddRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import WorkToolForm from "@/components/baselib/WorkToolForm";
import FileLink from "@/components/base/FileLink";
import OptionSelect from "@/components/options/OptionSelect";
import FilterBar, { type FilterChip } from "@/components/ui/FilterBar";
import HideValuesToggle from "@/components/ui/HideValuesToggle";
import ListHeader from "@/components/ui/ListHeader";
import MetricCard from "@/components/ui/MetricCard";
import Select from "@/components/ui/Select";
import { useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { baseLibraryApi, daysUntil, hostOf, hrefOf, monthlyTotal, WORK_TOOL_STATUS_LABELS, type WorkTool } from "@/lib/baseLibrary";
import { resources } from "@/lib/resources";
import { formatCurrencyBRL, formatDateOnly } from "@/utils/format";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Duas primeiras letras/números do nome (ignora colchetes, pontos...). */
function initialsOf(name: string) {
  return (name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2) || "?").toUpperCase();
}

function renewalLabel(date: string) {
  const days = daysUntil(date);
  if (days === null) return { text: "—", tone: "" };
  const text = formatDateOnly(date);
  if (days < 0) return { text, tone: "text-burgundy", hint: "vencida" };
  if (days <= 7) return { text, tone: "text-gold", hint: days === 0 ? "hoje" : `em ${days} dia${days === 1 ? "" : "s"}` };
  return { text, tone: "text-charcoal/70" };
}

function StatusChip({ status }: { status: WorkTool["status"] }) {
  return (
    <span className={`chip shrink-0 whitespace-nowrap ${status === "active" ? "bg-sage/[0.12] text-sage" : status === "wishlist" ? "bg-gold/10 text-gold" : "bg-charcoal/[0.06] text-charcoal/50"}`}>
      {WORK_TOOL_STATUS_LABELS[status]}
    </span>
  );
}

/** Base de dados → Ferramentas de uso: contas e assinaturas da equipe, com o custo mensal. */
export default function WorkToolsPage() {
  const { labelOf } = useWorkspace();
  const list = useAsyncData(() => baseLibraryApi.tools.list());
  const users = useAsyncData(() => resources.users.list());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [member, setMember] = useState("");
  const [editing, setEditing] = useState<WorkTool | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const tools = useMemo(() => list.data?.data || [], [list.data]);
  const members = useMemo(
    () =>
      (users.data || [])
        .filter((user) => user.isActive !== false)
        .map((user) => ({ id: user._id, name: user.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users.data],
  );
  const memberNames = useMemo(() => new Map((users.data || []).map((user) => [user._id, user.name])), [users.data]);

  const filtered = useMemo(() => {
    const term = normalize(search.trim());
    return tools.filter((tool) => {
      if (status && tool.status !== status) return false;
      if (category && tool.category !== category) return false;
      if (member && !tool.userIds.includes(member)) return false;
      if (term && !normalize(`${tool.name} ${tool.purpose || ""} ${tool.account} ${tool.plan} ${tool.notes} ${hostOf(tool.url)}`).includes(term)) return false;
      return true;
    });
  }, [tools, search, status, category, member]);

  const active = tools.filter((tool) => tool.status === "active");
  const wishlist = tools.filter((tool) => tool.status === "wishlist");
  const wishlistCost = wishlist.reduce((sum, tool) => sum + (tool.monthlyCost || 0), 0);
  const total = monthlyTotal(tools);
  const nextRenewal = active
    .filter((tool) => (daysUntil(tool.renewalDate) ?? -1) >= 0)
    .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate))[0];

  const chips: FilterChip[] = [
    search ? { key: "search", label: `Busca: ${search}`, onRemove: () => setSearch("") } : null,
    status ? { key: "status", label: WORK_TOOL_STATUS_LABELS[status as WorkTool["status"]], onRemove: () => setStatus("") } : null,
    category ? { key: "category", label: labelOf("toolCategory", category), onRemove: () => setCategory("") } : null,
    member ? { key: "member", label: memberNames.get(member) || "Membro", onRemove: () => setMember("") } : null,
  ].filter((chip): chip is FilterChip => Boolean(chip));

  function openForm(tool: WorkTool | null) {
    setEditing(tool);
    setFormOpen(true);
  }

  function usersOf(tool: WorkTool) {
    return tool.userIds.map((id) => memberNames.get(id)).filter(Boolean) as string[];
  }

  const createButton = (
    <button type="button" className="btn-primary gap-1" onClick={() => openForm(null)}>
      <AddRounded sx={{ fontSize: 18 }} />
      Nova ferramenta
    </button>
  );
  const description = "A base de programas da equipe, assinados ou não: para que serve, valor, plano, quem usa e renovação.";

  return (
    <>
      <Head>
        <title>Ferramentas de uso | Noma</title>
      </Head>
      <ListHeader
        title="Ferramentas de uso"
        description={description}
        mobile={{
          below: <p className="text-[13px] leading-snug text-charcoal/60">{description}</p>,
          actions: (
            <>
              <HideValuesToggle />
              <button type="button" className="btn-primary h-10 gap-1 px-4" onClick={() => openForm(null)}>
                <AddRounded sx={{ fontSize: 18 }} />
                Criar
              </button>
            </>
          ),
        }}
        actions={
          <>
            <HideValuesToggle />
            {createButton}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Custo mensal" value={formatCurrencyBRL(total)} hint="Só as assinadas" tone="gold" money />
        <MetricCard
          label="Assinadas"
          value={String(active.length)}
          hint={tools.length ? `${tools.length} na base` : undefined}
        />
        <MetricCard label="Não assinadas" value={String(wishlist.length)} hint={wishlistCost ? `+ ${formatCurrencyBRL(wishlistCost)}/mês se assinar` : undefined} money={Boolean(wishlistCost)} />
        <div>
          <MetricCard
            label="Próxima renovação"
            value={nextRenewal ? nextRenewal.name : "—"}
            hint={nextRenewal ? `${formatDateOnly(nextRenewal.renewalDate)} · ${formatCurrencyBRL(nextRenewal.monthlyCost)}/mês` : undefined}
            money
          />
        </div>
      </div>

      <FilterBar
        mobileSheet
        search={{ value: search, onChange: setSearch, placeholder: "Buscar por nome, para que serve ou conta" }}
        count={`${filtered.length} ferramenta${filtered.length === 1 ? "" : "s"}`}
        chips={chips}
        onClear={() => {
          setCategory("");
          setStatus("");
          setMember("");
        }}
      >
        <Select
          value={status}
          onChange={setStatus}
          placeholder="Assinadas ou não"
          options={[
            { value: "", label: "Assinadas ou não" },
            { value: "active", label: "Assinadas" },
            { value: "wishlist", label: "Não assinadas" },
            { value: "cancelled", label: "Canceladas" },
          ]}
        />
        <OptionSelect list="toolCategory" noAdd value={category} onChange={setCategory} emptyLabel="Todas as categorias" />
        <Select
          value={member}
          onChange={setMember}
          placeholder="Quem usa"
          options={[{ value: "", label: "Toda a equipe" }, ...members.map((item) => ({ value: item.id, label: item.name }))]}
        />
      </FilterBar>

      {list.error ? <p className="card mb-4 p-4 text-sm text-burgundy">{list.error}</p> : null}

      {/* Celular: cartões. */}
      <ul className="card divide-y divide-charcoal/[0.06] overflow-hidden sm:hidden">
        {list.isLoading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <li key={index} className="p-3">
              <div className="skeleton h-10" />
            </li>
          ))
        ) : filtered.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-charcoal/50">
            {tools.length ? "Nenhuma ferramenta encontrada." : "Nenhuma ferramenta cadastrada ainda."}
          </li>
        ) : (
          filtered.map((tool) => {
            const renewal = renewalLabel(tool.renewalDate);
            const people = usersOf(tool);
            return (
              <li key={tool._id}>
                <button type="button" className="flex w-full min-w-0 items-start gap-3 px-3.5 py-3 text-left transition active:bg-charcoal/[0.04]" onClick={() => openForm(tool)}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tan/10 text-sm font-semibold text-tan">
                    {initialsOf(tool.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-charcoal">{tool.name}</p>
                      <span className="shrink-0 text-[13px] font-semibold text-charcoal" data-money>
                        {tool.monthlyCost ? `${formatCurrencyBRL(tool.monthlyCost)}/mês` : "Grátis"}
                      </span>
                    </div>
                    {tool.purpose ? <p className="line-clamp-2 text-xs text-charcoal/70">{tool.purpose}</p> : null}
                    <p className="truncate text-xs text-charcoal/55">
                      {[tool.category ? labelOf("toolCategory", tool.category) : "", tool.plan, tool.account].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs">
                      {tool.status !== "active" ? <StatusChip status={tool.status} /> : null}
                      {tool.renewalDate ? (
                        <span className={`shrink-0 ${renewal.tone}`}>
                          Renova {renewal.text}
                          {renewal.hint ? ` (${renewal.hint})` : ""}
                        </span>
                      ) : null}
                      {people.length ? <span className="min-w-0 truncate text-charcoal/55">· {people.join(", ")}</span> : null}
                    </div>
                  </div>
                </button>
              </li>
            );
          })
        )}
      </ul>

      <div className="card hidden overflow-hidden sm:block">
        <div className="overflow-x-auto [scrollbar-width:thin]">
          <table className="data-table min-w-[1040px] text-sm">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left">Ferramenta</th>
                <th className="px-4 py-3 text-left">Para que serve</th>
                <th className="px-4 py-3 text-left">Categoria</th>
                <th className="px-4 py-3 text-left">Conta</th>
                <th className="px-4 py-3 text-left">Quem usa</th>
                <th className="px-4 py-3 text-right">Custo/mês</th>
                <th className="px-4 py-3 text-left">Renovação</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <tr key={index}>
                    <td colSpan={8} className="px-4 py-3">
                      <div className="skeleton h-6" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-charcoal/50">
                    {tools.length ? "Nenhuma ferramenta encontrada." : "Nenhuma ferramenta cadastrada ainda. Cadastre a primeira em \"Nova ferramenta\"."}
                  </td>
                </tr>
              ) : (
                filtered.map((tool) => {
                  const renewal = renewalLabel(tool.renewalDate);
                  const people = usersOf(tool);
                  return (
                    <tr key={tool._id} className="cursor-pointer" onClick={() => openForm(tool)}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tan/10 text-xs font-semibold text-tan">
                            {initialsOf(tool.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-charcoal">{tool.name}</p>
                            <div className="flex items-center gap-2 text-xs text-charcoal/50">
                              {tool.url ? (
                                <a
                                  href={hrefOf(tool.url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 hover:text-tan"
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {hostOf(tool.url)}
                                  <OpenInNewRounded sx={{ fontSize: 12 }} />
                                </a>
                              ) : null}
                              {tool.links.length ? (
                                <FileLink href={tool.links[0].url} className="hover:text-tan" onClick={(event) => event.stopPropagation()}>
                                  {tool.links.length} anexo{tool.links.length === 1 ? "" : "s"}
                                </FileLink>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[280px] px-4 py-3 text-charcoal/70">
                        <p className="line-clamp-2" title={tool.purpose || undefined}>{tool.purpose || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-charcoal/70">{tool.category ? labelOf("toolCategory", tool.category) : "—"}</td>
                      <td className="max-w-[220px] px-4 py-3 text-charcoal/70">
                        <p className="truncate">{tool.account || "—"}</p>
                        {tool.plan ? <p className="truncate text-xs text-charcoal/50">{tool.plan}</p> : null}
                      </td>
                      <td className="max-w-[200px] px-4 py-3 text-charcoal/70">
                        <p className="truncate">{people.length ? people.join(", ") : "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-charcoal [font-variant-numeric:tabular-nums]" data-money>
                        {tool.monthlyCost ? formatCurrencyBRL(tool.monthlyCost) : <span className="font-normal text-charcoal/40">Grátis</span>}
                      </td>
                      <td className={`px-4 py-3 ${renewal.tone}`}>
                        {renewal.text}
                        {renewal.hint ? <span className="block text-xs">{renewal.hint}</span> : null}
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip status={tool.status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WorkToolForm
        open={formOpen}
        tool={editing}
        members={members}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          void list.reload();
        }}
        onDeleted={() => {
          setFormOpen(false);
          void list.reload();
        }}
      />
    </>
  );
}
