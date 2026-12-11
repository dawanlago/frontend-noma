import { useEffect, useState, useSyncExternalStore } from "react";
import {
  HiOutlineArrowPath,
  HiOutlineCloudArrowUp,
  HiOutlineSignalSlash,
  HiOutlineXMark,
} from "react-icons/hi2";
import {
  discardOutboxItem,
  refreshOutboxStatus,
  replayOutbox,
  retryOutboxItem,
} from "@/lib/offline/client";
import { registerServiceWorker } from "@/lib/offline/registerSW";
import {
  getOfflineStatus,
  SERVER_STATUS,
  subscribeOffline,
} from "@/lib/offline/status";

/**
 * Aviso de conexão (montado uma vez em _app): offline mostrando dados salvos, ações pendentes de
 * envio, sincronização e ações recusadas pelo servidor (para tentar de novo ou descartar).
 */
export default function OfflineIndicator() {
  const status = useSyncExternalStore(
    subscribeOffline,
    getOfflineStatus,
    () => SERVER_STATUS,
  );
  const [open, setOpen] = useState(false);
  const [syncedShown, setSyncedShown] = useState(0);

  useEffect(() => {
    registerServiceWorker();
    void refreshOutboxStatus();
  }, []);

  // Depois de sincronizar: oferece atualizar a tela por alguns segundos.
  useEffect(() => {
    if (!status.lastSynced) return;
    setSyncedShown(status.lastSynced);
    const timer = window.setTimeout(() => setSyncedShown(0), 12_000);
    return () => window.clearTimeout(timer);
  }, [status.lastSynced]);

  const pending = status.outbox.filter((item) => item.status === "pending");
  const failed = status.outbox.filter((item) => item.status === "error");
  const showSynced = syncedShown > 0 && !status.offline && !pending.length;
  if (!status.offline && !pending.length && !failed.length && !showSynced)
    return null;

  let text = "";
  if (status.offline)
    text = status.servingCache
      ? "Você está offline — mostrando dados salvos"
      : "Você está offline";
  else if (status.syncing || pending.length) text = "Sincronizando alterações…";
  else if (failed.length)
    text = `${failed.length} alteraç${failed.length > 1 ? "ões" : "ão"} não sincronizada${failed.length > 1 ? "s" : ""}`;
  else text = "Alterações sincronizadas";

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-2 z-[1400] flex justify-center px-4"
      aria-live="polite"
    >
      <div className="pointer-events-auto w-full max-w-md">
        <div
          role="status"
          className="flex items-center gap-2 rounded-full border border-charcoal/[0.08] bg-surface px-4 py-2 text-sm text-charcoal shadow-lg"
        >
          {status.offline ? (
            <HiOutlineSignalSlash
              className="h-4 w-4 shrink-0 text-tan"
              aria-hidden
            />
          ) : (
            <HiOutlineCloudArrowUp
              className={`h-4 w-4 shrink-0 text-tan ${status.syncing ? "animate-pulse" : ""}`}
              aria-hidden
            />
          )}
          <span className="min-w-0 flex-1 truncate font-medium">{text}</span>
          {pending.length || failed.length ? (
            <button
              type="button"
              className="pill shrink-0"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
            >
              {pending.length
                ? `${pending.length} pendente${pending.length > 1 ? "s" : ""}`
                : "Revisar"}
            </button>
          ) : null}
          {showSynced ? (
            <button
              type="button"
              className="shrink-0 font-semibold text-tan hover:underline"
              onClick={() => window.location.reload()}
            >
              Atualizar
            </button>
          ) : null}
        </div>
        {open && (pending.length || failed.length) ? (
          <div className="card mt-2 max-h-[50vh] overflow-y-auto p-3 text-sm shadow-lg">
            <div className="mb-2 flex items-center justify-between">
              <span className="label-caps">Fila de envio</span>
              <button
                type="button"
                className="text-charcoal/50 hover:text-charcoal"
                aria-label="Fechar"
                onClick={() => setOpen(false)}
              >
                <HiOutlineXMark className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2">
              {[...failed, ...pending].map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-charcoal/[0.08] px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-charcoal">
                      {item.label}
                    </span>
                    <span
                      className={`pill shrink-0 ${item.status === "error" ? "text-tan" : "text-charcoal/60"}`}
                    >
                      {item.status === "error" ? "erro" : "pendente"}
                    </span>
                  </div>
                  {item.status === "error" ? (
                    <div className="mt-1">
                      <p className="text-xs text-charcoal/60">{item.error}</p>
                      <div className="mt-1 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          className="btn-secondary !h-8 gap-1 whitespace-nowrap !px-3 text-xs"
                          onClick={() => void retryOutboxItem(item.id)}
                        >
                          <HiOutlineArrowPath
                            className="h-3.5 w-3.5"
                            aria-hidden
                          />{" "}
                          Tentar de novo
                        </button>
                        <button
                          type="button"
                          className="btn-secondary !h-8 gap-1 whitespace-nowrap !px-3 text-xs"
                          onClick={() => void discardOutboxItem(item.id)}
                        >
                          Descartar
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {pending.length && !status.offline ? (
              <button
                type="button"
                className="btn-secondary mt-3 w-full"
                onClick={() => void replayOutbox()}
              >
                Enviar agora
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
