import { useEffect, useMemo, useRef, useState } from "react";
import { HiOutlineFolderOpen } from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import { apiError } from "@/lib/errors";
import { importVault, readVault, type VaultFile } from "@/lib/obsidian";
import type { NoteSpace } from "@/types";

type Result = Awaited<ReturnType<typeof importVault>>;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function Names({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl bg-charcoal/[0.04] p-3">
      <p className="font-semibold text-charcoal">{title}</p>
      <ul className="mt-1 max-h-32 list-disc overflow-y-auto pl-5 text-charcoal/70">
        {items.map((item) => (
          <li key={item} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Traz a pasta de notas do Obsidian para os Espaços. Repetir a importação atualiza as mesmas páginas. */
export default function ObsidianImport({ open, spaces, onClose, onImported }: { open: boolean; spaces: NoteSpace[]; onClose: () => void; onImported: () => void }) {
  const folderRef = useRef<HTMLInputElement | null>(null);
  const [vault, setVault] = useState("");
  const [files, setFiles] = useState<VaultFile[] | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [spaceId, setSpaceId] = useState("");
  const [shared, setShared] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const busy = sent !== null;

  useEffect(() => {
    if (!open) return;
    setFiles(null);
    setOff(new Set());
    setShared(false);
    setError("");
    setResult(null);
  }, [open]);

  const folders = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of files || []) map.set(item.folder, (map.get(item.folder) || 0) + 1);
    return [...map.entries()];
  }, [files]);
  const chosen = (files || []).filter((item) => !off.has(item.folder));
  const writable = spaces.filter((space) => space.canWrite !== false);

  function pick(list: FileList | null) {
    if (!list?.length) return;
    const read = readVault(list);
    setVault(read.vault);
    setFiles(read.files);
    setOff(new Set());
    setResult(null);
    setError(read.files.length ? "" : "Não há notas .md nessa pasta. Escolha a pasta do cofre do Obsidian.");
  }

  async function run() {
    setSent(0);
    setError("");
    try {
      setResult(await importVault(vault, chosen, { spaceId: spaceId || undefined, shared: Boolean(spaceId) && shared }, setSent));
    } catch (err) {
      setError(apiError(err, "A importação parou no meio. Pode tentar de novo: as notas já enviadas não se repetem."));
    } finally {
      setSent(null);
      onImported();
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onClose())}
      title="Trazer notas do Obsidian"
      description="Escolha a pasta do seu cofre. Cada nota vira uma página aqui, com os links entre elas funcionando."
      footer={
        result ? (
          <button type="button" className="btn-primary" onClick={onClose}>
            Concluir
          </button>
        ) : (
          <>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" disabled={busy || !chosen.length} onClick={() => void run()}>
              {busy ? `Trazendo ${sent} de ${chosen.length}...` : chosen.length ? `Trazer ${plural(chosen.length, "nota", "notas")}` : "Trazer notas"}
            </button>
          </>
        )
      }
    >
      <input
        ref={(node) => {
          folderRef.current = node;
          // Atributo fora do padrão do React: escolhe a pasta inteira.
          node?.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
      />
      {result ? (
        <div className="grid gap-3 text-sm text-charcoal/75">
          <p className="text-base font-semibold text-charcoal">
            {[
              result.created ? plural(result.created, "página criada", "páginas criadas") : "",
              result.updated ? plural(result.updated, "atualizada", "atualizadas") : "",
              result.unchanged ? plural(result.unchanged, "já estava igual", "já estavam iguais") : "",
            ]
              .filter(Boolean)
              .join(", ") || "Nada mudou"}
            .
          </p>
          <Names title="Mudaram aqui e no Obsidian. Mantive a versão do Noma:" items={result.conflicts} />
          <Names title="Grandes demais para trazer:" items={result.skipped} />
        </div>
      ) : (
        <div className="grid gap-4">
          <button
            type="button"
            className="flex items-center gap-3 rounded-2xl border border-dashed border-charcoal/20 p-4 text-left transition hover:border-tan/50"
            disabled={busy}
            onClick={() => folderRef.current?.click()}
          >
            <HiOutlineFolderOpen className="h-6 w-6 shrink-0 text-tan" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-charcoal">{files ? vault : "Escolher a pasta do Obsidian"}</span>
              <span className="block text-xs text-charcoal/55">{files ? `${plural(files.length, "nota encontrada", "notas encontradas")} · clique para trocar` : "Só as notas são lidas. Imagens e outros arquivos ficam no computador."}</span>
            </span>
          </button>

          {folders.length > 1 ? (
            <fieldset disabled={busy}>
              <legend className="label-caps mb-1.5">Pastas</legend>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-charcoal/10 p-1.5">
                {folders.map(([folder, count]) => (
                  <label key={folder} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-charcoal hover:bg-charcoal/[0.04]">
                    <input
                      type="checkbox"
                      checked={!off.has(folder)}
                      onChange={() =>
                        setOff((current) => {
                          const next = new Set(current);
                          if (!next.delete(folder)) next.add(folder);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1 truncate">{folder || "Fora de pastas"}</span>
                    <span className="text-xs text-charcoal/50">{count}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          {files?.length ? (
            <>
              <div>
                <span className="label-caps mb-1.5 block">Guardar em</span>
                <Select value={spaceId} onChange={setSpaceId} placeholder="Sem espaço (só eu vejo)" options={[{ value: "", label: "Sem espaço (só eu vejo)" }, ...writable.map((space) => ({ value: space._id, label: space.name }))]} />
              </div>
              {spaceId ? (
                <label className="flex items-start gap-2.5 text-sm text-charcoal">
                  <input type="checkbox" className="mt-1" checked={shared} onChange={(event) => setShared(event.target.checked)} />
                  <span>
                    Mostrar para as pessoas do espaço
                    <span className="block text-xs text-charcoal/55">Desmarcado, só você vê as páginas.</span>
                  </span>
                </label>
              ) : null}
              <p className="text-xs text-charcoal/55">Importar de novo atualiza as páginas que já vieram, sem duplicar, e elas continuam no espaço onde estão. O que você editar aqui não volta para o Obsidian.</p>
            </>
          ) : null}
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-burgundy">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
