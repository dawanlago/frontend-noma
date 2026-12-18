import { useCallback, useEffect, useState } from "react";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import { confirmDialog } from "@/components/ui/DialogHost";
import ScriptPeople from "@/components/scripts/ScriptPeople";
import Modal from "@/components/ui/Modal";
import { apiError } from "@/lib/errors";
import { scriptLinkUrl, scriptsApi, type ScriptShare } from "@/lib/scripts/api";
import { copyText } from "@/utils/document";
import { formatDateTime } from "@/utils/format";

interface ShareScriptModalProps {
  id: string;
  open: boolean;
  onClose: () => void;
  /** Salva as alterações pendentes antes de gerar o link. */
  beforeCreate?: () => Promise<unknown>;
}

/** "Compartilhar": pessoas da equipe e link público só de leitura (/r/<token>), que mostra sempre a versão salva mais recente. */
export default function ShareScriptModal({ id, open, onClose, beforeCreate }: ShareScriptModalProps) {
  const [share, setShare] = useState<ScriptShare | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      setShare(await scriptsApi.share.get(id));
    } catch (err) {
      setError(apiError(err, "Não foi possível carregar o link do roteiro."));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  async function run(action: () => Promise<ScriptShare>, fallback: string) {
    setBusy(true);
    setError("");
    try {
      setShare(await action());
    } catch (err) {
      setError(apiError(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  async function createLink(regenerate = false) {
    if (
      regenerate &&
      !(await confirmDialog({
        title: "Gerar um novo link?",
        message: "O link atual deixa de funcionar na hora. Quem precisar continuar acompanhando recebe o novo.",
        confirmLabel: "Gerar novo link",
      }))
    )
      return;
    await run(async () => {
      await beforeCreate?.();
      return scriptsApi.share.create(id, { regenerate });
    }, "Não foi possível criar o link.");
  }

  async function disableLink() {
    if (
      !(await confirmDialog({
        title: "Desativar o link?",
        message: "Quem tiver o endereço não vai mais conseguir abrir o roteiro. Você pode reativar depois (o mesmo endereço volta a funcionar).",
        confirmLabel: "Desativar",
        danger: true,
      }))
    )
      return;
    await run(() => scriptsApi.share.disable(id), "Não foi possível desativar o link.");
  }

  async function copy(url: string) {
    await copyText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  const link = share?.link;
  const url = link ? scriptLinkUrl(link.token) : "";

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Compartilhar roteiro"
      description="Dê acesso a pessoas da equipe ou gere um link só de leitura para o cliente."
    >
      <div className="space-y-5">
        <ScriptPeople id={id} />
        <p className="label-caps border-t border-charcoal/[0.08] pt-4">Link público</p>
        {error ? <p className="rounded-xl border border-burgundy/20 bg-burgundy/[0.06] px-4 py-3 text-sm text-burgundy">{error}</p> : null}

        {!share && isLoading ? (
          <div className="skeleton h-20" />
        ) : link?.isActive ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                value={url}
                aria-label="Link do roteiro"
                className="input-search min-w-0 flex-1 font-mono !text-[13px]"
                onFocus={(event) => event.currentTarget.select()}
              />
              <div className="flex gap-2">
                <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={() => void copy(url)}>
                  <ContentCopyRounded sx={{ fontSize: 17 }} />
                  {copied ? "Copiado!" : "Copiar"}
                </button>
                <a href={url} target="_blank" rel="noopener noreferrer" className="btn-secondary" title="Abrir o link" aria-label="Abrir o link">
                  <OpenInNewRounded sx={{ fontSize: 17 }} />
                </a>
              </div>
            </div>
            <p className="text-xs text-charcoal/50">Criado em {formatDateTime(link.createdAt)}. Quem abrir não precisa de login e não consegue editar.</p>
          </div>
        ) : (
          <div className="card-muted flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-charcoal/65">
              {link ? "O link deste roteiro está desativado: ninguém consegue abri-lo." : "Este roteiro ainda não tem link público."}
            </p>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void createLink(false)}>
              {busy ? "Aguarde…" : link ? "Reativar link" : "Criar link"}
            </button>
          </div>
        )}

        <label className={`flex items-start gap-3 rounded-xl border border-charcoal/10 p-3 ${link ? "cursor-pointer" : "opacity-60"}`}>
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[hsl(var(--c-tan))]"
            checked={Boolean(link?.hideNotes)}
            disabled={!link || busy}
            onChange={(event) => void run(() => scriptsApi.share.setHideNotes(id, event.target.checked), "Não foi possível alterar a opção.")}
          />
          <span>
            <span className="block text-sm font-semibold text-charcoal">Esconder observações internas</span>
            <span className="block text-xs text-charcoal/55">As observações das cenas e as gerais não aparecem no link (ex.: enviar ao cliente).</span>
          </span>
        </label>

        {link?.isActive ? (
          <div className="flex flex-wrap gap-4">
            <button type="button" className="text-sm font-semibold text-tan" disabled={busy} onClick={() => void createLink(true)}>
              Gerar novo link
            </button>
            <button type="button" className="text-sm font-semibold text-burgundy" disabled={busy} onClick={() => void disableLink()}>
              Desativar link
            </button>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
