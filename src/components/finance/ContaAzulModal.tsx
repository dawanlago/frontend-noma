import { useEffect, useState } from "react";
import { HiOutlineArrowPath, HiOutlineCheckCircle, HiOutlineDocumentArrowUp, HiOutlineExclamationTriangle, HiOutlineLink } from "react-icons/hi2";
import OptionSelect from "@/components/options/OptionSelect";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { contaAzulApi, type ContaAzulOptions, type ContaAzulStatus } from "@/lib/finance/contaAzul";
import { formatDateTime } from "@/utils/format";

interface ContaAzulModalProps {
  open: boolean;
  onClose: () => void;
  /** Abre o importador no modo "planilha da Conta Azul". */
  onImportSheet: () => void;
  /** Lançamentos mudaram (sincronização): a página recarrega. */
  onSynced: () => void;
}

function Toggle({ checked, label, hint, onChange, disabled }: { checked: boolean; label: string; hint?: string; onChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 rounded-xl border border-charcoal/10 p-3 transition ${disabled ? "opacity-60" : "cursor-pointer hover:border-charcoal/25"}`}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-tan" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>
        <span className="block text-sm font-semibold text-charcoal">{label}</span>
        {hint ? <span className="mt-0.5 block text-[12.5px] text-charcoal/55">{hint}</span> : null}
      </span>
    </label>
  );
}

/** Integração com a Conta Azul: conectar (OAuth), o que sincronizar, sincronizar agora e importar planilha. */
export default function ContaAzulModal({ open, onClose, onImportSheet, onSynced }: ContaAzulModalProps) {
  const [status, setStatus] = useState<ContaAzulStatus | null>(null);
  const [accounts, setAccounts] = useState<{ id: string; name: string; isDefault: boolean }[]>([]);
  const [busy, setBusy] = useState<"" | "connect" | "sync" | "options" | "disconnect">("");
  const [error, setError] = useState("");

  async function load() {
    try {
      const data = await contaAzulApi.status();
      setStatus(data);
      if (data.connected) void contaAzulApi.accounts().then(setAccounts).catch(() => setAccounts([]));
    } catch (err) {
      setError(apiError(err, "Não foi possível carregar a integração."));
    }
  }

  useEffect(() => {
    if (!open) return;
    setError("");
    void load();
  }, [open]);

  async function connect() {
    setBusy("connect");
    setError("");
    try {
      window.location.href = await contaAzulApi.connectUrl();
    } catch (err) {
      setError(apiError(err, "Não foi possível iniciar a conexão."));
      setBusy("");
    }
  }

  async function sync() {
    setBusy("sync");
    setError("");
    try {
      await contaAzulApi.sync();
      onSynced();
    } catch (err) {
      setError(apiError(err, "A sincronização falhou."));
    } finally {
      await load();
      setBusy("");
    }
  }

  async function saveOption(patch: Partial<ContaAzulOptions>) {
    if (!status) return;
    setStatus({ ...status, options: { ...status.options, ...patch } });
    setBusy("options");
    try {
      const options = await contaAzulApi.saveOptions(patch);
      setStatus((current) => (current ? { ...current, options } : current));
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setBusy("");
    }
  }

  async function disconnect() {
    const ok = await confirmDialog({
      title: "Desconectar a Conta Azul?",
      message: "O acesso é revogado e a sincronização para. Os lançamentos já importados continuam no financeiro.",
      confirmLabel: "Desconectar",
      danger: true,
    });
    if (!ok) return;
    setBusy("disconnect");
    try {
      await contaAzulApi.disconnect();
      await load();
    } catch (err) {
      setError(apiError(err, "Não foi possível desconectar."));
    } finally {
      setBusy("");
    }
  }

  const last = status?.lastSync;
  const options = status?.options;

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Conta Azul" description="Traga contas a receber e a pagar da Conta Azul para o financeiro.">
      <div className="grid gap-5">
        {error ? <div className="rounded-lg border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm font-medium text-burgundy">{error}</div> : null}

        {!status ? (
          <div className="grid gap-3">
            <div className="skeleton h-16" />
            <div className="skeleton h-24" />
          </div>
        ) : !status.configured ? (
          <div className="card-muted grid gap-2 p-4 text-[13px] text-charcoal/70" data-testid="contaazul-not-configured">
            <p className="flex items-center gap-2 font-semibold text-charcoal">
              <HiOutlineExclamationTriangle className="h-4 w-4 text-gold" /> Integração não configurada
            </p>
            <p>
              Para conectar direto com a Conta Azul, o responsável pelo sistema precisa registrar o aplicativo no Portal do Desenvolvedor da Conta Azul e
              preencher no servidor as variáveis <code>CONTAAZUL_CLIENT_ID</code>, <code>CONTAAZUL_CLIENT_SECRET</code> e <code>CONTAAZUL_REDIRECT_URI</code>.
            </p>
            <p>Enquanto isso, dá para trazer os dados pela planilha exportada da Conta Azul.</p>
          </div>
        ) : !status.connected ? (
          <div className="card-muted flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-[13px] text-charcoal/70">
              <p className="font-semibold text-charcoal">Conecte a conta da sua empresa</p>
              <p className="mt-0.5">Você vai entrar na Conta Azul e autorizar o acesso. Depois, importamos as contas a receber e a pagar.</p>
              {last && !last.ok ? <p className="mt-1 text-burgundy">{last.message}</p> : null}
            </div>
            <button type="button" className="btn-primary shrink-0" onClick={() => void connect()} disabled={busy === "connect"}>
              <HiOutlineLink className="h-4 w-4" /> {busy === "connect" ? "Abrindo..." : "Conectar Conta Azul"}
            </button>
          </div>
        ) : (
          <>
            <div className="card-muted grid gap-3 p-4 text-[13px] text-charcoal/70 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-semibold text-charcoal">
                  <HiOutlineCheckCircle className="h-4 w-4 text-sage" /> Conectado{status.companyName ? ` · ${status.companyName}` : ""}
                </p>
                <p className="mt-0.5">
                  {status.connectedAt ? `Desde ${formatDateTime(status.connectedAt)}` : ""}
                  {status.connectedBy ? ` · por ${status.connectedBy}` : ""}
                </p>
                <p className={`mt-1 ${last && !last.ok ? "text-burgundy" : ""}`} data-testid="contaazul-last-sync">
                  {last ? `Última sincronização: ${formatDateTime(last.at)} — ${last.ok ? last.message : `falhou: ${last.message}`}` : "Ainda não sincronizado."}
                </p>
                {last?.errors?.length ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs font-semibold text-charcoal">{last.errors.length} aviso(s) no envio</summary>
                    <ul className="mt-1 list-disc pl-5 text-xs">
                      {last.errors.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
              <button type="button" className="btn-primary" onClick={() => void sync()} disabled={Boolean(busy)}>
                <HiOutlineArrowPath className={`h-4 w-4 ${busy === "sync" ? "animate-spin" : ""}`} /> {busy === "sync" ? "Sincronizando..." : "Sincronizar agora"}
              </button>
            </div>

            {options ? (
              <div className="grid gap-3">
                <p className="label-caps">O que sincronizar</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Toggle checked={options.importReceivables} label="Contas a receber" hint="Viram entradas no Noma." onChange={(value) => void saveOption({ importReceivables: value })} />
                  <Toggle checked={options.importPayables} label="Contas a pagar" hint="Viram despesas no Noma." onChange={(value) => void saveOption({ importPayables: value })} />
                  <Toggle checked={options.autoSync} label="Sincronizar automaticamente" hint="A cada 6 horas, pelo agendador." onChange={(value) => void saveOption({ autoSync: value })} />
                  <Toggle
                    checked={options.pushNew}
                    label="Enviar lançamentos novos"
                    hint="Em aberto, criados no Noma depois da conexão (cliente/fornecedor e categoria precisam existir na Conta Azul)."
                    onChange={(value) => void saveOption({ pushNew: value })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="text-[12.5px] font-semibold text-charcoal">Caixa dos lançamentos importados</span>
                    <OptionSelect list="financeCashbox" value={options.cashbox} onChange={(value) => void saveOption({ cashbox: value })} emptyLabel="Sem caixa" />
                  </label>
                  {options.pushNew ? (
                    <label className="grid gap-1">
                      <span className="text-[12.5px] font-semibold text-charcoal">Conta financeira na Conta Azul (envio)</span>
                      <Select
                        value={options.accountId}
                        onChange={(value) => void saveOption({ accountId: value })}
                        options={[{ value: "", label: "Escolha a conta" }, ...accounts.map((item) => ({ value: item.id, label: `${item.name}${item.isDefault ? " (padrão)" : ""}` }))]}
                      />
                    </label>
                  ) : null}
                </div>
                <p className="text-[12.5px] text-charcoal/55">
                  Cada parcela da Conta Azul vira um lançamento (sem duplicar: usamos o id dela). Alterações feitas lá atualizam o lançamento aqui.
                </p>
              </div>
            ) : null}
          </>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-charcoal/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between">
          {status?.connected ? (
            <button type="button" className="text-left text-xs font-semibold text-burgundy hover:underline" onClick={() => void disconnect()} disabled={Boolean(busy)}>
              Desconectar Conta Azul
            </button>
          ) : (
            <span className="text-xs text-charcoal/50">Sem conexão? Exporte a planilha na Conta Azul e importe aqui.</span>
          )}
          <button type="button" className="btn-secondary" onClick={onImportSheet}>
            <HiOutlineDocumentArrowUp className="h-4 w-4" /> Importar planilha da Conta Azul
          </button>
        </div>
      </div>
    </Modal>
  );
}
