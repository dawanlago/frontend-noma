import { useEffect, useState } from "react";
import { Toggle } from "@/components/notes/noteUi";
import { CHANNEL_OPTIONS, EVENT_ROWS, FREQUENCY_OPTIONS, LEVEL_OPTIONS, type AlertChannel, type SpaceAlertPrefs } from "./api";

/*
 * Preferências da pessoa no espaço: liga/desliga, como receber, frequência e o que receber por tipo.
 * Desligado, o resto fica apagado (e não clicável). Cada mudança salva sozinha (onChange).
 */

interface Props {
  /** Um aviso personalizado usa WhatsApp: pede o número mesmo sem o canal marcado acima. */
  needsPhone?: boolean;
  prefs: SpaceAlertPrefs;
  channels: { email: boolean; whatsapp: boolean };
  onChange: (patch: Partial<SpaceAlertPrefs>) => void;
}

export function ChannelPills({
  value,
  onChange,
  available,
  disabled,
}: {
  value: AlertChannel[];
  onChange: (next: AlertChannel[]) => void;
  available: { email: boolean; whatsapp: boolean };
  disabled?: boolean;
}) {
  const toggle = (channel: AlertChannel) => onChange(value.includes(channel) ? value.filter((item) => item !== channel) : [...value, channel]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {CHANNEL_OPTIONS.map((option) => {
        const off = (option.value === "whatsapp" && !available.whatsapp) || (option.value === "email" && !available.email);
        return (
          <button
            key={option.value}
            type="button"
            className="pill disabled:cursor-not-allowed disabled:opacity-50"
            aria-pressed={value.includes(option.value)}
            disabled={disabled || (off && !value.includes(option.value))}
            title={off ? (option.value === "whatsapp" ? "WhatsApp não conectado" : "E-mail não configurado") : undefined}
            onClick={() => toggle(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChannelHints({ value, available }: { value: AlertChannel[]; available: { email: boolean; whatsapp: boolean } }) {
  const hints = [!available.whatsapp ? "WhatsApp não conectado (Configurações → Integrações)." : "", !available.email ? "E-mail não configurado no servidor." : ""].filter(Boolean);
  const warn = (value.includes("whatsapp") && !available.whatsapp) || (value.includes("email") && !available.email);
  if (!hints.length) return null;
  return <p className={`mt-1.5 text-[11.5px] ${warn ? "text-tan" : "text-charcoal/50"}`}>{hints.join(" ")}</p>;
}

export default function AlertPrefsForm({ prefs, channels, onChange, needsPhone = false }: Props) {
  const [phone, setPhone] = useState(prefs.phone);
  useEffect(() => setPhone(prefs.phone), [prefs.phone]);
  const off = !prefs.enabled;

  return (
    <div className="space-y-4">
      <div className="card flex items-center justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-charcoal">Receber avisos do espaço</p>
          <p className="text-[12px] text-charcoal/55">{off ? "Desligado: nada deste espaço chega para você." : "Você recebe o que escolher abaixo."}</p>
        </div>
        <Toggle checked={prefs.enabled} onChange={(enabled) => onChange({ enabled })} label="Receber avisos do espaço" />
      </div>

      <div className={`space-y-4 transition-opacity ${off ? "pointer-events-none select-none opacity-40" : ""}`}>
        <section>
          <p className="label-caps mb-2">Como receber</p>
          <ChannelPills value={prefs.channels} onChange={(next) => onChange({ channels: next })} available={channels} disabled={off} />
          <ChannelHints value={prefs.channels} available={channels} />
          {(prefs.channels.includes("whatsapp") || needsPhone) && channels.whatsapp && (
            <label className="mt-2 block">
              <span className="mb-1 block text-[12px] text-charcoal/60">Seu WhatsApp (vale para todos os espaços)</span>
              <input
                className="input-search"
                inputMode="tel"
                placeholder="(11) 99999-9999"
                value={phone}
                disabled={off}
                onChange={(event) => setPhone(event.target.value)}
                onBlur={() => phone !== prefs.phone && onChange({ phone })}
              />
            </label>
          )}
          {!prefs.channels.length && <p className="mt-1.5 text-[11.5px] text-tan">Sem nenhum canal marcado, nada chega.</p>}
        </section>

        <section>
          <p className="label-caps mb-2">Frequência</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Frequência">
            {FREQUENCY_OPTIONS.map((option) => (
              <button key={option.value} type="button" role="radio" className="pill" aria-checked={prefs.frequency === option.value} disabled={off} onClick={() => onChange({ frequency: option.value })}>
                {option.label}
              </button>
            ))}
          </div>
          {prefs.frequency !== "instant" && (
            <p className="mt-1.5 text-[11.5px] text-charcoal/50">
              Os avisos ficam guardados e chegam juntos {prefs.frequency === "daily" ? "todo dia às 08:00" : "toda segunda às 08:00"}. A conversa do espaço continua na hora.
            </p>
          )}
        </section>

        <section>
          <p className="label-caps mb-2">O que receber</p>
          <div className="card divide-y divide-charcoal/[0.06]">
            {EVENT_ROWS.map((row) => (
              <div key={row.value} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <span className="text-[13px] text-charcoal">{row.label}</span>
                <div className="seg" role="radiogroup" aria-label={row.label}>
                  {LEVEL_OPTIONS.map((level) => (
                    <button
                      key={level.value}
                      type="button"
                      role="radio"
                      className="seg-item !px-2.5 !py-1 !text-[12px]"
                      aria-checked={prefs.events[row.value] === level.value}
                      disabled={off}
                      onClick={() => onChange({ events: { [row.value]: level.value } as SpaceAlertPrefs["events"] })}
                    >
                      {level.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
