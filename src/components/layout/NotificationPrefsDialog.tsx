import { useEffect, useState } from "react";
import Field from "@/components/tools/Field";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { isNotificationSoundOn, playNotificationSound, setNotificationSoundOn } from "@/lib/notificationSound";
import { resources } from "@/lib/resources";
import type { NotificationPrefs } from "@/types";

/** Avisos no sino que cada pessoa liga/desliga (sem a chave = ligado). */
const ACTIVITY: { key: "notesActivity" | "spaceChat" | "mentions" | "demandCompleted"; label: string; hint: string }[] = [
  { key: "notesActivity", label: "Notas e pareceres dos espaços", hint: "Quando alguém publica uma nota ou parecer num espaço seu." },
  { key: "spaceChat", label: "Conversa dos espaços", hint: "Novas mensagens na conversa (um aviso por espaço até você abrir)." },
  { key: "mentions", label: "Menções", hint: "Quando alguém menciona você com @ numa nota ou na conversa." },
  { key: "demandCompleted", label: "Demandas concluídas", hint: "Nos projetos que você acompanha (responsável, supervisão ou admin)." },
];

const OPTIONS = [
  { value: "0", label: "Não avisar" },
  { value: "15", label: "15 minutos antes" },
  { value: "30", label: "30 minutos antes" },
  { value: "60", label: "1 hora antes" },
  { value: "120", label: "2 horas antes" },
  { value: "1440", label: "1 dia antes" },
];

/** Quando lembrar dos compromissos e se os lembretes também vão por e-mail. */
export default function NotificationPrefsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Som dos avisos: preferência deste navegador (fica fora do que vai para o servidor).
  const [sound, setSound] = useState(true);

  useEffect(() => {
    if (!open) return;
    setError("");
    setSound(isNotificationSoundOn());
    resources.notifications.prefs().then(setPrefs).catch(() => setPrefs({ reminderMinutes: 60, emailReminders: true, dailyDigest: true }));
  }, [open]);

  async function save() {
    if (!prefs) return;
    setBusy(true);
    try {
      await resources.notifications.updatePrefs(prefs);
      setNotificationSoundOn(sound);
      onClose();
    } catch (err) {
      setError(apiError(err, "Não foi possível salvar."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Lembretes e avisos"
      description="Vale para você, em todas as empresas."
      footer={
        <button type="button" className="btn-primary" disabled={busy || !prefs} onClick={() => void save()}>
          {busy ? "Salvando..." : "Salvar"}
        </button>
      }
    >
      {prefs ? (
        <div className="grid gap-4 pt-1">
          <Field label="Lembrar dos compromissos com hora">
            <Select value={String(prefs.reminderMinutes)} onChange={(value) => setPrefs({ ...prefs, reminderMinutes: Number(value) })} options={OPTIONS} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-charcoal">
            <input type="checkbox" className="mt-0.5" checked={prefs.dailyDigest} onChange={(e) => setPrefs({ ...prefs, dailyDigest: e.target.checked })} />
            <span>
              <strong>Resumo do dia</strong>
              <span className="block text-xs text-charcoal/55">De manhã, as atividades de hoje e as atrasadas.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-charcoal">
            <input type="checkbox" className="mt-0.5" checked={prefs.emailReminders} onChange={(e) => setPrefs({ ...prefs, emailReminders: e.target.checked })} />
            <span>
              <strong>Também por e-mail</strong>
              <span className="block text-xs text-charcoal/55">Além do sino no topo do sistema.</span>
            </span>
          </label>
          <div className="flex items-start gap-2 text-sm text-charcoal">
            <input id="noma-notification-sound" type="checkbox" className="mt-0.5" checked={sound} onChange={(e) => setSound(e.target.checked)} />
            <label htmlFor="noma-notification-sound" className="min-w-0 flex-1">
              <strong>Som das notificações</strong>
              <span className="block text-xs text-charcoal/55">Um toque curto quando chega um aviso novo (com o sistema aberto, neste navegador).</span>
            </label>
            <button type="button" className="btn-ghost h-7 w-auto shrink-0 whitespace-nowrap px-2.5 text-xs" onClick={() => playNotificationSound({ force: true })}>
              Ouvir
            </button>
          </div>
          <p className="label-caps -mb-1 mt-1">Avisos no sino</p>
          {ACTIVITY.map((item) => (
            <label key={item.key} className="flex items-start gap-2 text-sm text-charcoal">
              <input type="checkbox" className="mt-0.5" checked={prefs[item.key] !== false} onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })} />
              <span>
                <strong>{item.label}</strong>
                <span className="block text-xs text-charcoal/55">{item.hint}</span>
              </span>
            </label>
          ))}
          {error ? <p className="text-sm text-burgundy">{error}</p> : null}
        </div>
      ) : (
        <div className="skeleton h-24" />
      )}
    </Modal>
  );
}
