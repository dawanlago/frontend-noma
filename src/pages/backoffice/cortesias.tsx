import { useState } from "react";
import { HiOutlineClipboardDocument, HiOutlinePlus } from "react-icons/hi2";
import BackofficeShell from "@/components/backoffice/BackofficeShell";
import CourtesyForm from "@/components/backoffice/CourtesyForm";
import { CourtesyChip, Empty, LoadError, useLoad } from "@/components/backoffice/parts";
import { confirmDialog } from "@/components/ui/DialogHost";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { backofficeApi, type BoCourtesy } from "@/lib/backoffice";
import { apiError } from "@/lib/errors";
import { copyText } from "@/utils/document";
import { formatDateOnly } from "@/utils/format";

const load = async () => {
  const [courtesies, accounts, settings] = await Promise.all([backofficeApi.courtesies(), backofficeApi.accounts(), backofficeApi.settings()]);
  return { courtesies, accounts, settings };
};

const linkButton = "text-xs font-semibold text-tan hover:underline";

function Courtesies({ creating, closeCreate }: { creating: boolean; closeCreate: () => void }) {
  const { data, error, reload } = useLoad(load);
  const [editing, setEditing] = useState<BoCourtesy | null>(null);
  const [invite, setInvite] = useState<{ name: string; link: string; emailed: boolean } | null>(null);

  if (error) return <LoadError message={error} onRetry={() => void reload()} />;
  if (!data) return <div className="skeleton h-72 rounded-3xl" />;

  async function revoke(item: BoCourtesy) {
    const ok = await confirmDialog({
      title: `Encerrar a cortesia de ${item.accountName}?`,
      message: item.blockOnEnd ? "A conta perde o acesso agora. Os dados ficam guardados e você pode reativar depois." : "A conta continua com acesso ao sistema.",
      confirmLabel: "Encerrar",
      danger: true,
    });
    if (!ok) return;
    try {
      await backofficeApi.updateCourtesy(item._id, { revoke: true });
      showToast({ message: "Cortesia encerrada." });
      await reload();
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível encerrar.") });
    }
  }

  async function newInvite(item: BoCourtesy) {
    try {
      const result = await backofficeApi.invite(item._id, false);
      setInvite({ name: item.contactName, link: result.invite, emailed: result.emailed });
    } catch (err) {
      showToast({ message: apiError(err, "Não foi possível gerar o convite.") });
    }
  }

  const close = () => {
    setEditing(null);
    closeCreate();
  };

  return (
    <>
      <div className="card overflow-x-auto">
        {data.courtesies.length ? (
          <table className="data-table min-w-[820px] text-left text-[13px]">
            <thead>
              <tr>
                {["Conta", "Validade", "Ao terminar", "Situação", "Ações"].map((label) => (
                  <th key={label} className="px-4 py-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.courtesies.map((item) => (
                <tr key={item._id}>
                  <td className="max-w-[300px] px-4 py-3">
                    <span className="block truncate font-semibold text-charcoal">{item.accountName}</span>
                    <span className="block truncate text-xs text-charcoal/55">{[item.contactEmail, item.reason].filter(Boolean).join(" · ") || "Conta que já existia"}</span>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-charcoal/75">
                    {item.endsAt ? `Até ${formatDateOnly(item.endsAt)}` : "Sem validade"}
                    <span className="block text-xs text-charcoal/50">Desde {formatDateOnly(item.startsAt)}</span>
                  </td>
                  <td className="px-4 py-3 text-charcoal/75">{item.blockOnEnd ? "Perde o acesso" : "Continua usando"}</td>
                  <td className="px-4 py-3">
                    <CourtesyChip state={item.state} />
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      <button type="button" className={linkButton} onClick={() => setEditing(item)}>
                        {item.state === "revoked" ? "Reativar" : item.state === "expired" ? "Renovar" : "Editar"}
                      </button>
                      {item.newAccount && item.state === "active" ? (
                        <button type="button" className={linkButton} onClick={() => void newInvite(item)}>
                          Novo convite
                        </button>
                      ) : null}
                      {item.state === "active" ? (
                        <button type="button" className="text-xs font-semibold text-burgundy hover:underline" onClick={() => void revoke(item)}>
                          Encerrar
                        </button>
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Nenhuma cortesia ainda. Use “Nova cortesia” para liberar uma conta sem cobrança.</Empty>
        )}
      </div>

      {creating || editing ? (
        <CourtesyForm
          courtesy={editing}
          accounts={data.accounts}
          emailReady={data.settings.emailReady}
          onClose={close}
          onSaved={(result) => {
            close();
            if (result?.invite) setInvite({ name: result.courtesy.contactName, link: result.invite, emailed: result.emailed });
            else showToast({ message: result?.courtesy.newAccount ? "Cortesia criada. A pessoa já tem cadastro: entra com a senha que usa." : "Cortesia salva." });
            void reload();
          }}
        />
      ) : null}
      {invite ? (
        <Modal open title="Convite pronto" description={invite.emailed ? `O convite foi enviado por e-mail para ${invite.name}.` : `Mande este link para ${invite.name}.`} onClose={() => setInvite(null)}>
          <p className="mb-3 text-[13px] text-charcoal/65">Quem abrir o link cria a senha da conta. Ele vale por 7 dias e funciona uma vez.</p>
          <div className="flex items-center gap-2">
            <input readOnly className="input-search" value={invite.link} aria-label="Link do convite" onFocus={(event) => event.target.select()} />
            <button type="button" className="btn-primary shrink-0" onClick={() => void copyText(invite.link).then(() => showToast({ message: "Link copiado." }))}>
              <HiOutlineClipboardDocument className="h-4 w-4" /> Copiar
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export default function BackofficeCourtesies() {
  const [creating, setCreating] = useState(false);
  return (
    <BackofficeShell
      title="Cortesias"
      description="Contas liberadas sem cobrança, com ou sem data para terminar."
      actions={
        <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
          <HiOutlinePlus className="h-4 w-4" /> Nova cortesia
        </button>
      }
    >
      <Courtesies creating={creating} closeCreate={() => setCreating(false)} />
    </BackofficeShell>
  );
}
