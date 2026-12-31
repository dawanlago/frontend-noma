import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { alertDialog, confirmDialog } from "@/components/ui/DialogHost";
import { apiError } from "@/lib/errors";
import { resources, type GoogleStatus } from "@/lib/resources";

/** Conexão da agenda Google de quem está logado: os compromissos vão para lá e os eventos pessoais aparecem na Agenda. */
export function useGoogleConnection(onChange?: (status: GoogleStatus) => void) {
  const router = useRouter();
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    resources.google
      .status()
      .then((data) => {
        setStatus(data);
        onChange?.(data);
      })
      .catch(() => setStatus(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Volta do Google: /agenda?google=conectado|erro|cancelado
  useEffect(() => {
    const result = router.query.google;
    if (!router.isReady || typeof result !== "string") return;
    void router.replace({ pathname: router.pathname }, undefined, { shallow: true });
    if (result === "conectado") {
      void alertDialog({
        title: "Google Agenda conectado",
        message: "Seus compromissos com data e hora (inclusive os próximos que já existiam) agora aparecem na sua agenda Google. Os eventos do Google aparecem aqui com o nome só para você; para os demais, apenas como Ocupado.",
      });
    } else if (result === "erro") {
      void alertDialog({ title: "Não foi possível conectar", message: "Tente de novo. Se continuar, avise quem administra o Noma." });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.google]);

  async function connect() {
    setBusy(true);
    try {
      window.location.href = await resources.google.connectUrl();
    } catch (err) {
      setBusy(false);
      void alertDialog({ title: "Não foi possível conectar", message: apiError(err, "Tente de novo em instantes.") });
    }
  }

  async function disconnect() {
    const ok = await confirmDialog({
      title: "Desconectar o Google Agenda?",
      message: "Os compromissos novos deixam de ir para a sua agenda Google. Os eventos que já estão lá continuam, mas deixam de aparecer no Noma.",
      confirmLabel: "Desconectar",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await resources.google.disconnect();
      const next = { ...status!, connected: false, email: "" };
      setStatus(next);
      onChange?.(next);
    } finally {
      setBusy(false);
    }
  }

  return { configured: Boolean(status?.configured), connected: Boolean(status?.connected), email: status?.email || "", busy, connect, disconnect };
}
