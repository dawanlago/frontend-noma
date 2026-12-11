import { useEffect, useState } from "react";
import { showToast } from "@/components/ui/Toast";
import { areaAdminApi, shortDateTime } from "@/lib/clientArea";
import { attempt, type SectionProps } from "./shared";

export default function MessagesSection({ areaId, detail, reload }: SectionProps) {
  const [text, setText] = useState("");
  const [whatsapp, setWhatsapp] = useState(false);
  const [busy, setBusy] = useState(false);
  const unread = detail.messages.some((message) => message.from === "client" && !message.readAt);
  const canWhatsapp = detail.settings.whatsappReady && Boolean(detail.settings.contact?.phone);

  useEffect(() => {
    if (unread) void areaAdminApi.markRead(areaId).catch(() => undefined);
  }, [unread, areaId]);

  const send = async () => {
    setBusy(true);
    await attempt(
      async () => {
        const result = await areaAdminApi.reply(areaId, text.trim(), whatsapp && canWhatsapp);
        if (result.whatsappError) showToast({ message: `Resposta salva na área, mas o WhatsApp falhou: ${result.whatsappError}` });
        setText("");
      },
      reload,
      "Resposta enviada",
    );
    setBusy(false);
  };

  return (
    <div className="card mx-auto max-w-2xl space-y-3 p-4">
      {detail.messages.length ? (
        <ul className="space-y-2">
          {detail.messages.map((message) => (
            <li key={message.id} className={`flex ${message.from === "team" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${message.from === "team" ? "bg-tan/15" : "bg-charcoal/[0.06]"}`}>
                <p className="whitespace-pre-line break-words text-charcoal">{message.text}</p>
                <p className="mt-0.5 text-[10.5px] text-charcoal/50">
                  {message.from === "client" ? `${detail.area.name} (cliente)` : message.authorName} · {shortDateTime(message.at)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-center text-sm text-charcoal/55">Nenhuma mensagem. O cliente escreve pelo botão “Mandar uma mensagem”.</p>
      )}
      <textarea className="input-search min-h-[90px]" placeholder="Responder ao cliente (aparece na área)" value={text} onChange={(event) => setText(event.target.value)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={`flex items-center gap-2 text-xs ${canWhatsapp ? "text-charcoal/75" : "text-charcoal/45"}`} title={canWhatsapp ? "" : "Precisa da Z-API ativa e de um contato com telefone"}>
          <input type="checkbox" disabled={!canWhatsapp} checked={whatsapp && canWhatsapp} onChange={(event) => setWhatsapp(event.target.checked)} />
          Enviar também pelo WhatsApp{detail.settings.contact?.phone ? ` (${detail.settings.contact.phone})` : ""}
        </label>
        <button type="button" className="btn-primary" disabled={!text.trim() || busy} onClick={() => void send()}>
          Responder
        </button>
      </div>
    </div>
  );
}
