import { useMemo, useState } from "react";
import { useRouter } from "next/router";
import { HiOutlineMagnifyingGlass, HiOutlinePlus } from "react-icons/hi2";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import ChargeForm from "@/components/backoffice/ChargeForm";
import { ChargeChip, Empty, FormError, LoadError, fieldClass, fieldLabel, useLoad } from "@/components/backoffice/parts";
import DateInput from "@/components/ui/DateInput";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { showToast } from "@/components/ui/Toast";
import { METHOD_LABELS, backofficeApi, formatCents, type BoCharge, type ChargeState } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { copyText } from "@/utils/document";
import { formatDateOnly, formatDateTime, todayISO } from "@/utils/format";

const load = async () => {
  const [charges, accounts, settings] = await Promise.all([backofficeApi.charges(), backofficeApi.accounts(), backofficeApi.settings()]);
  return { charges, accounts, settings };
};

const TABS: { value: "" | ChargeState; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "open", label: "Em aberto" },
  { value: "overdue", label: "Vencidas" },
  { value: "paid", label: "Pagas" },
  { value: "canceled", label: "Canceladas" },
];

function PayModal({ charge, onClose, onPay }: { charge: BoCharge; onClose: () => void; onPay: (paidDate: string, method: string) => Promise<void> }) {
  const [paidDate, setPaidDate] = useState(todayISO());
  const [method, setMethod] = useState("pix");
  const [error, setError] = useState("");
  return (
    <Modal
      open
      title="Registrar pagamento"
      description={`${charge.customerName} · ${formatCents(charge.amountCents)}`}
      onClose={onClose}
      footer={
        <button type="button" className="btn-primary" disabled={!paidDate} onClick={() => void onPay(paidDate, method).catch((err) => setError(apiError(err, "Não foi possível registrar.")))}>
          Marcar como paga
        </button>
      }
    >
      <div className="grid gap-4 pt-1 sm:grid-cols-2">
        <label className={fieldLabel}>
          Pago em
          <DateInput className={fieldClass} value={paidDate} onChange={setPaidDate} max={todayISO()} />
        </label>
        <div className={fieldLabel}>
          Forma
          <Select value={method} onChange={setMethod} options={Object.entries(METHOD_LABELS).map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="sm:col-span-2">
          <FormError>{error}</FormError>
        </div>
      </div>
    </Modal>
  );
}

const linkButton = "text-xs font-semibold text-tan hover:underline";

function Charges({ creating, closeCreate }: { creating: boolean; closeCreate: () => void }) {
  const router = useRouter();
  const { data, error, reload } = useLoad(load);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<BoCharge | null>(null);
  const [paying, setPaying] = useState<BoCharge | null>(null);
  const tab = (TABS.find((item) => item.value === router.query.situacao)?.value || "") as "" | ChargeState;

  const charges = data?.charges;
  const counts = useMemo(() => {
    const map: Record<string, number> = { "": charges?.length || 0 };
    charges?.forEach((charge) => (map[charge.state] = (map[charge.state] || 0) + 1));
    return map;
  }, [charges]);
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (charges || []).filter(
      (charge) => (!tab || charge.state === tab) && (!term || `${charge.number} ${charge.customerName} ${charge.customerEmail} ${charge.description}`.toLowerCase().includes(term)),
    );
  }, [charges, q, tab]);

  if (error) return <LoadError message={error} onRetry={() => void reload()} />;
  if (!data) return <div className="skeleton h-72 rounded-3xl" />;

  async function act(charge: BoCharge, body: Record<string, unknown>, message: string) {
    try {
      await backofficeApi.updateCharge(charge._id, body);
      showToast({ message });
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível atualizar a cobrança.") });
    }
    await reload();
  }

  async function cancel(charge: BoCharge) {
    if (await confirmDialog({ title: `Cancelar a cobrança nº ${charge.number}?`, message: "O link deixa de aceitar pagamento. Você pode reabrir depois.", confirmLabel: "Cancelar cobrança", cancelLabel: "Voltar", danger: true }))
      await act(charge, { action: "cancel" }, "Cobrança cancelada.");
  }

  async function send(charge: BoCharge) {
    if (!(await confirmDialog({ title: "Enviar por e-mail?", message: `A cobrança de ${formatCents(charge.amountCents)} vai para ${charge.customerEmail}.`, confirmLabel: "Enviar" }))) return;
    try {
      await backofficeApi.sendCharge(charge._id);
      showToast({ message: `Cobrança enviada para ${charge.customerEmail}.` });
      await reload();
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível enviar.") });
    }
  }

  return (
    <>
      {data.settings.pixKey ? null : (
        <p className="card mb-4 px-4 py-3 text-[13px] text-charcoal/80">
          Cadastre a chave Pix em{" "}
          <button type="button" className="font-semibold text-tan hover:underline" onClick={() => void router.push("/backoffice/ajustes")}>
            Ajustes
          </button>{" "}
          para o cliente conseguir pagar pelo link da cobrança.
        </p>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="seg" role="tablist" aria-label="Situação">
          {TABS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              className="seg-item"
              onClick={() => void router.replace({ pathname: router.pathname, query: item.value ? { situacao: item.value } : {} }, undefined, { shallow: true })}
            >
              {item.label} <span className="opacity-60">{counts[item.value] || 0}</span>
            </button>
          ))}
        </div>
        <label className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <span className="sr-only">Buscar cobrança</span>
          <HiOutlineMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/45" aria-hidden />
          <input type="search" className="input-search !pl-9" placeholder="Cliente, número ou descrição" value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
        <span className="ml-auto text-[13px] text-charcoal/60">
          Soma da lista: <strong className="tabular-nums text-charcoal">{formatCents(rows.reduce((sum, charge) => sum + charge.amountCents, 0))}</strong>
        </span>
      </div>

      <div className="card overflow-x-auto">
        {rows.length ? (
          <table className="data-table min-w-[860px] text-left text-[13px]">
            <thead>
              <tr>
                {["Nº", "Cliente", "Vencimento", "Valor", "Situação", "Ações"].map((label) => (
                  <th key={label} className={`px-4 py-3 ${label === "Valor" ? "text-right" : ""}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((charge) => {
                const open = charge.state === "open" || charge.state === "overdue";
                return (
                  <tr key={charge._id}>
                    <td className="px-4 py-3 tabular-nums text-charcoal/60">{charge.number}</td>
                    <td className="max-w-[300px] px-4 py-3">
                      <span className="block truncate font-semibold text-charcoal">{charge.customerName}</span>
                      <span className="block truncate text-xs text-charcoal/55">
                        {charge.description}
                        {charge.installments > 1 ? ` · ${charge.installment}/${charge.installments}` : ""}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-charcoal/75">{formatDateOnly(charge.dueDate)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-charcoal">{formatCents(charge.amountCents)}</td>
                    <td className="px-4 py-3">
                      <ChargeChip state={charge.state} />
                      <span className="mt-1 block text-[11px] text-charcoal/50">
                        {charge.state === "paid"
                          ? `${formatDateOnly(charge.paidDate)} · ${METHOD_LABELS[charge.method] || charge.method}`
                          : open && charge.sentAt
                            ? `Enviada ${formatDateTime(charge.sentAt)}`
                            : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap gap-x-3 gap-y-1">
                        {open ? (
                          <>
                            <button type="button" className={linkButton} onClick={() => setPaying(charge)}>
                              Marcar paga
                            </button>
                            <button
                              type="button"
                              className={linkButton}
                              onClick={() => void copyText(`${window.location.origin}/cobranca/${charge.token}`).then(() => showToast({ message: "Link da cobrança copiado." }))}
                            >
                              Copiar link
                            </button>
                            {charge.customerEmail && data.settings.emailReady ? (
                              <button type="button" className={linkButton} onClick={() => void send(charge)}>
                                {charge.sentAt ? "Reenviar" : "Enviar"}
                              </button>
                            ) : null}
                            <button type="button" className={linkButton} onClick={() => setEditing(charge)}>
                              Editar
                            </button>
                            <button type="button" className="text-xs font-semibold text-burgundy hover:underline" onClick={() => void cancel(charge)}>
                              Cancelar
                            </button>
                          </>
                        ) : (
                          <button type="button" className={linkButton} onClick={() => void act(charge, { action: "reopen" }, "Cobrança reaberta.")}>
                            Reabrir
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty>{data.charges.length ? "Nenhuma cobrança com estes filtros." : "Nenhuma cobrança ainda. Use “Gerar cobrança” para criar a primeira."}</Empty>
        )}
      </div>

      {creating || editing ? (
        <ChargeForm
          charge={editing}
          accounts={data.accounts}
          onClose={() => {
            setEditing(null);
            closeCreate();
          }}
          onSaved={(message) => {
            setEditing(null);
            closeCreate();
            showToast({ message });
            void reload();
          }}
        />
      ) : null}
      {paying ? (
        <PayModal
          charge={paying}
          onClose={() => setPaying(null)}
          onPay={async (paidDate, method) => {
            await backofficeApi.updateCharge(paying._id, { action: "pay", paidDate, method });
            setPaying(null);
            showToast({ message: "Pagamento registrado." });
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

export default function BackofficeCharges() {
  const [creating, setCreating] = useState(false);
  return (
    <BackofficeShell
      title="Cobranças"
      description="Gere, envie e acompanhe o que cada cliente tem a pagar."
      actions={
        <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
          <HiOutlinePlus className="h-4 w-4" /> Gerar cobrança
        </button>
      }
    >
      <Charges creating={creating} closeCreate={() => setCreating(false)} />
    </BackofficeShell>
  );
}
