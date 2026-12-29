import { useState } from "react";
import { HiOutlineEnvelope } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import { showToast } from "@/components/ui/Toast";
import { areaAdminApi, type AreaDetail } from "@/lib/clientArea";
import { apiError } from "@/lib/errors";
import { CheckList, type SectionProps } from "./shared";

/** O que o cliente aprova (gravações e atas ficam só na área). */
const KINDS = ["script", "delivery", "approval"];
export const waitingApproval = (detail: AreaDetail) => detail.attention.filter((item) => KINDS.includes(item.kind));
export const savedEmails = (detail: AreaDetail) => (detail.settings.notifyEmails.length ? detail.settings.notifyEmails : detail.settings.contact?.email ? [detail.settings.contact.email] : []).join(", ");

export function parseEmails(value: string): { emails: string[]; error: string } {
  const emails = [...new Set(value.split(/[,;\s]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))];
  const bad = emails.find((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  return { emails, error: !emails.length ? "Informe o e-mail do cliente." : bad ? `E-mail inválido: ${bad}` : emails.length > 10 ? "Até 10 e-mails por aviso." : "" };
}

/** Manda o aviso e diz o que aconteceu. Lança com a mensagem quando nada saiu. */
export async function notifyClient(areaId: string, body: { emails: string[]; ids?: string[]; message?: string }) {
  const result = await areaAdminApi.notify(areaId, body);
  showToast({ message: result.failed.length ? `E-mail enviado, menos para ${result.failed.join(", ")}` : `E-mail enviado com ${result.items} ${result.items === 1 ? "item" : "itens"} para aprovar` });
}

export function NotifyFields({ emails, message, onEmails, onMessage }: { emails: string; message: string; onEmails: (value: string) => void; onMessage: (value: string) => void }) {
  return (
    <div className="space-y-2.5">
      <input className="input-search" type="text" inputMode="email" autoCapitalize="none" placeholder="E-mail do cliente (mais de um: separe por vírgula)" aria-label="E-mails do cliente" value={emails} onChange={(event) => onEmails(event.target.value)} />
      <textarea className="input-search min-h-[72px] resize-y" placeholder="Mensagem (opcional)" aria-label="Mensagem do e-mail" maxLength={2000} value={message} onChange={(event) => onMessage(event.target.value)} />
    </div>
  );
}

/** "Avisar cliente": e-mail com os itens que esperam aprovação e o link da área. */
export default function NotifyClient({ areaId, detail, reload, onClose }: SectionProps & { onClose: () => void }) {
  const items = waitingApproval(detail);
  const [chosen, setChosen] = useState(() => items.map((item) => item.id));
  const [emails, setEmails] = useState(savedEmails(detail));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = detail.settings.emailReady;

  async function send() {
    const parsed = parseEmails(emails);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await notifyClient(areaId, { emails: parsed.emails, ids: chosen, message: message.trim() || undefined });
      onClose();
      void reload();
    } catch (err) {
      setError(apiError(err, "Não foi possível enviar o e-mail."));
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Avisar o cliente por e-mail"
      description="O e-mail lista o que está esperando aprovação e leva direto para a área."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn-primary" disabled={busy || !ready || !chosen.length} onClick={() => void send()}>
            <HiOutlineEnvelope className="h-4 w-4" /> {busy ? "Enviando…" : "Enviar e-mail"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!ready ? <p className="text-sm text-burgundy">O envio de e-mails não está configurado no servidor.</p> : null}
        <div>
          <p className="label-caps mb-1.5">Itens para aprovar</p>
          <CheckList items={items.map((item) => ({ id: item.id, label: item.title, sublabel: item.subtitle }))} value={chosen} onChange={setChosen} empty="Nada esperando a aprovação do cliente. Envie um material primeiro." />
        </div>
        <NotifyFields emails={emails} message={message} onEmails={setEmails} onMessage={setMessage} />
        {detail.settings.notifiedAt ? <p className="text-xs text-charcoal/55">Último aviso em {new Date(detail.settings.notifiedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.</p> : null}
        {error ? (
          <p className="text-[13px] text-burgundy" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
