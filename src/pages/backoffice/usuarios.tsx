import { useCallback, useEffect, useMemo, useState } from "react";
import { HiOutlineArrowDownTray, HiOutlineMagnifyingGlass } from "react-icons/hi2";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import { Empty, LoadError, useLoad } from "@/components/backoffice/parts";
import Select from "@/components/ui/Select";
import { showToast } from "@/components/ui/Toast";
import { backofficeApi, toCsv, type BoUser } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { downloadFile } from "@/utils/document";
import { formatDate, formatDateTime, getInitials, todayISO } from "@/utils/format";

const LIMIT = 50;
const STATUS = [
  { value: "", label: "Todos" },
  { value: "active", label: "Liberados" },
  { value: "blocked", label: "Bloqueados" },
  { value: "unused", label: "Sem uso registrado" },
];

const loadAccounts = () => backofficeApi.accounts();
const accountsOf = (user: BoUser) =>
  user.isSuperAdmin ? "Administrador geral" : user.accounts.map((item) => `${item.name} (${item.role})`).join(", ") || "Sem conta";

function Users() {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [accountId, setAccountId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const accounts = useLoad(loadAccounts);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const filters = useMemo(() => ({ q, accountId, status }), [q, accountId, status]);
  const { data, error, reload } = useLoad(useCallback(() => backofficeApi.users({ ...filters, page, limit: LIMIT }), [filters, page]));

  async function exportCsv() {
    setExporting(true);
    try {
      const all = await backofficeApi.users({ ...filters, limit: 5000 });
      downloadFile(
        `usuarios-noma-${todayISO()}.csv`,
        toCsv([
          ["Nome", "E-mail", "Contas", "Situação", "Último uso", "Cadastro"],
          ...all.data.map((user) => [user.name, user.email, accountsOf(user), user.isActive ? "Liberado" : "Bloqueado", user.lastSeenAt ? formatDateTime(user.lastSeenAt) : "", formatDate(user.createdAt)]),
        ]),
        "text/csv;charset=utf-8",
      );
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível exportar.") });
    } finally {
      setExporting(false);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <>
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_220px_200px_auto]">
        <label className="relative sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Buscar</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input type="search" className="input-search h-10 !pl-9" placeholder="Nome ou e-mail" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </label>
        <Select
          value={accountId}
          placeholder="Todas as contas"
          onChange={(value) => {
            setAccountId(value);
            setPage(1);
          }}
          options={[{ value: "", label: "Todas as contas" }, ...(accounts.data || []).map((org) => ({ value: org._id, label: `${org.name} (${org.users})` }))]}
        />
        <Select
          value={status}
          placeholder="Todos"
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          options={STATUS}
        />
        <button type="button" className="btn-secondary" onClick={() => void exportCsv()} disabled={exporting || !data?.total}>
          <HiOutlineArrowDownTray className="h-4 w-4" /> {exporting ? "Exportando…" : "Exportar"}
        </button>
      </div>

      {error ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div className="skeleton h-72 rounded-3xl" />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="data-table min-w-[760px] text-left text-[13px]">
              <thead>
                <tr>
                  {["Usuário", "Contas", "Situação", "Último uso", "Cadastro"].map((label) => (
                    <th key={label} className="px-4 py-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.data.map((user) => (
                  <tr key={user._id}>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tan/15 text-xs font-semibold text-tan">{getInitials(user.name)}</span>
                        <span className="min-w-0">
                          <span className="block font-semibold text-charcoal">{user.name}</span>
                          <span className="block text-xs text-charcoal/55">{user.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className="max-w-[280px] px-4 py-3 text-charcoal/75">{accountsOf(user)}</td>
                    <td className="px-4 py-3">
                      <span className={`chip ${user.isActive ? "bg-sage/15 text-sage" : "bg-burgundy/15 text-burgundy"}`}>{user.isActive ? "Liberado" : "Bloqueado"}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal/75">{user.lastSeenAt ? formatDateTime(user.lastSeenAt) : "Sem registro"}</td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal/75">{formatDate(user.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.data.length ? null : <Empty>Nenhum usuário com estes filtros.</Empty>}
          </div>
          <footer className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-charcoal/60">
            <span>
              {data.total} {data.total === 1 ? "usuário" : "usuários"}
            </span>
            {pages > 1 ? (
              <span className="flex items-center gap-2">
                <button type="button" className="btn-secondary !py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Anterior
                </button>
                Página {page} de {pages}
                <button type="button" className="btn-secondary !py-1.5" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  Próxima
                </button>
              </span>
            ) : null}
          </footer>
        </div>
      )}
      <p className="mt-3 text-xs text-charcoal/50">O último uso começou a ser registrado agora: quem não entrou desde então aparece como “Sem registro”.</p>
    </>
  );
}

export default function BackofficeUsers() {
  return (
    <BackofficeShell title="Usuários" description="Todo mundo que tem cadastro no Noma, em qualquer conta.">
      <Users />
    </BackofficeShell>
  );
}
