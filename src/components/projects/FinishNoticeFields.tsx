import UserMultiSelect from "@/components/tasks/UserMultiSelect";
import type { FinishOptions, NoticeChannel, NoticeDraft } from "@/lib/finishNotice";

const MODES: { value: NoticeDraft["mode"]; label: string }[] = [
  { value: "default", label: "Padrão" },
  { value: "custom", label: "Escolher" },
  { value: "none", label: "Ninguém" },
];

/** "Quem avisar" ao concluir: padrão, escolher (canais, pessoas e contatos de fora) ou ninguém. */
export default function FinishNoticeFields({ draft, options, onChange }: { draft: NoticeDraft; options: FinishOptions; onChange: (draft: NoticeDraft) => void }) {
  const set = (patch: Partial<NoticeDraft>) => onChange({ ...draft, ...patch });
  const channels: { value: NoticeChannel; label: string; off?: string }[] = [
    { value: "system", label: "No sistema" },
    { value: "email", label: "E-mail", off: options.channels.email ? undefined : "O envio de e-mails não está configurado" },
    { value: "whatsapp", label: "WhatsApp", off: options.channels.whatsapp ? undefined : "Conecte o WhatsApp em Configurações → Integrações" },
  ];
  const withoutPhone = draft.channels.includes("whatsapp") ? options.people.filter((person) => draft.userIds.includes(person._id) && !person.whatsapp) : [];
  const defaults = options.people.filter((person) => options.defaultIds.includes(person._id)).map((person) => person.name);

  return (
    <div className="space-y-3">
      <div className="seg w-full" role="tablist" aria-label="Quem avisar">
        {MODES.map((mode) => (
          <button key={mode.value} type="button" role="tab" aria-selected={draft.mode === mode.value} className="seg-item flex-1" onClick={() => set({ mode: mode.value })}>
            {mode.label}
          </button>
        ))}
      </div>
      {draft.mode === "default" ? (
        <p className="text-[12px] text-charcoal/55">
          {defaults.length ? `Avisa ${defaults.slice(0, 4).join(", ")}${defaults.length > 4 ? ` e mais ${defaults.length - 4}` : ""}, como cada um configurou nos avisos.` : "Ninguém além de você recebe o aviso padrão."}
        </p>
      ) : null}
      {draft.mode === "custom" ? (
        <>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {channels.map((channel) => (
              <label key={channel.value} title={channel.off} className={`flex items-center gap-2 text-[13px] ${channel.off ? "cursor-not-allowed text-charcoal/40" : "cursor-pointer text-charcoal/80"}`}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[hsl(var(--c-tan))]"
                  disabled={Boolean(channel.off)}
                  checked={!channel.off && draft.channels.includes(channel.value)}
                  onChange={(event) => set({ channels: event.target.checked ? [...draft.channels, channel.value] : draft.channels.filter((item) => item !== channel.value) })}
                />
                {channel.label}
              </label>
            ))}
          </div>
          {channels.some((channel) => channel.off) ? <p className="text-[11.5px] text-charcoal/50">{channels.map((channel) => channel.off).filter(Boolean).join(". ")}.</p> : null}
          <UserMultiSelect users={options.people} value={draft.userIds} addLabel="Adicionar pessoa" onChange={(userIds) => set({ userIds })} />
          {withoutPhone.length ? (
            <p className="text-[11.5px] text-burgundy">
              Sem número de WhatsApp nos avisos: {withoutPhone.map((person) => person.name).join(", ")}. Cada pessoa cadastra o seu na aba Avisos de um espaço.
            </p>
          ) : null}
          {draft.channels.includes("email") ? (
            <input className="input-search" placeholder="Outros e-mails (ex.: cliente), separados por vírgula" aria-label="Outros e-mails" value={draft.emails} onChange={(event) => set({ emails: event.target.value })} />
          ) : null}
          {draft.channels.includes("whatsapp") ? (
            <input className="input-search" placeholder="Outros números com DDD, separados por vírgula" aria-label="Outros números de WhatsApp" value={draft.phones} onChange={(event) => set({ phones: event.target.value })} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
