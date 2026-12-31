import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { LuChevronDown, LuChevronLeft, LuEllipsis, LuMaximize, LuMinimize } from "react-icons/lu";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { useBoardSave } from "@/hooks/useBoardSave";
import { mentionLabel, rememberMentionName } from "@/hooks/useMentionNames";
import { apiError } from "@/lib/errors";
import { whiteboards } from "@/lib/whiteboard/api";
import { fromCanvas, toCanvas } from "@/lib/whiteboard/canvasFile";
import { downloadBlob, exportPdf, exportPng, fileNameOf, renderBoard } from "@/lib/whiteboard/draw";
import { boundsOf } from "@/lib/whiteboard/geometry";
import { copyItems } from "@/lib/whiteboard/ops";
import type { BoardData, Whiteboard } from "@/lib/whiteboard/types";
import BoardCanvas from "./BoardCanvas";
import { BarButton } from "./StyleBars";

/*
 * Quadro com nome, salvamento e o menu de três pontos (modelo, exportar, importar, atalhos).
 * Usado na página do quadro e, com `embedded`, na aba "Mapa mental" de uma nota.
 */

const EMPTY: BoardData = { mode: "mind", items: [], links: [] };
const PILL = "rounded-full border border-charcoal/10 bg-surface shadow-soft";

interface Props {
  board: Whiteboard | null;
  readOnly?: boolean;
  /** Mapa de nota: cria o quadro no primeiro cartão. */
  create?: (data: BoardData) => Promise<Whiteboard>;
  embedded?: boolean;
  /** Nome usado nos arquivos quando o quadro ainda não existe. */
  name?: string;
}

const SHORTCUTS: [string, string][] = [
  ["Dois cliques no fundo", "Cria um post-it"],
  ["Clique no cartão", "Seleciona; outro clique começa a escrever"],
  ["Enter ou qualquer letra", "Escreve no cartão selecionado"],
  ["Tab ou +", "Cria um cartão já ligado"],
  ["Arrastar o +", "Liga a outro cartão"],
  ["@ no texto", "Menciona uma nota ou um quadro"],
  ["A", "Liga e desliga a seleção múltipla"],
  ["Shift + arrastar no fundo", "Seleciona uma área"],
  ["Shift ao mover", "Trava em linha reta"],
  ["Shift ao redimensionar", "Mantém a proporção"],
  ["Option/Alt + arrastar", "Duplica"],
  ["⌘/Ctrl + D", "Duplica a seleção"],
  ["⌘/Ctrl + Z e ⇧Z", "Desfaz e refaz"],
  ["⌘/Ctrl + C, X e V", "Copia, recorta e cola"],
  ["Setas", "Movem aos poucos"],
  ["⌘/Ctrl + roda ou pinça", "Zoom"],
  ["⌘/Ctrl + 0", "Ver tudo"],
  ["Delete", "Exclui a seleção"],
];

export default function BoardFrame({ board: initial, readOnly, create, embedded, name = "Mapa mental" }: Props) {
  const router = useRouter();
  const { board, setBoard, state, error, change, save, incoming, replace, latest } = useBoardSave(initial, create);
  const fileRef = useRef<HTMLInputElement>(null);
  const [nameAnchor, setNameAnchor] = useState<HTMLElement | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<"rename" | "template" | "shortcuts" | "">("");
  const [full, setFull] = useState(false);
  const title = board?.name || name;

  // Tela cheia: esconde o topo do sistema e, onde o navegador deixa, também o do navegador.
  useEffect(() => {
    const change = () => !document.fullscreenElement && setFull(false);
    document.addEventListener("fullscreenchange", change);
    return () => {
      document.removeEventListener("fullscreenchange", change);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  function toggleFull() {
    if (full) {
      setFull(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    } else {
      setFull(true);
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  }

  async function exportAs(kind: "png" | "pdf" | "canvas") {
    setExportAnchor(null);
    setMenuAnchor(null);
    const data = latest();
    try {
      if (!data.items.length) throw new Error("O quadro está vazio.");
      if (kind === "canvas") {
        downloadBlob(new Blob([toCanvas(data, mentionLabel)], { type: "application/json" }), fileNameOf(title, "canvas"));
        return;
      }
      const style = getComputedStyle(document.body);
      const probe = document.createElement("span");
      probe.className = "bg-canvas text-charcoal";
      document.body.append(probe);
      const colors = getComputedStyle(probe);
      const canvas = await renderBoard(data, mentionLabel, { background: colors.backgroundColor || style.backgroundColor, ink: colors.color });
      probe.remove();
      await (kind === "png" ? exportPng(canvas, title) : exportPdf(canvas, title));
    } catch (failure) {
      showToast({ message: failure instanceof Error ? failure.message : "Não foi possível exportar." });
    }
  }

  async function importFile(file: File) {
    try {
      const read = fromCanvas(await file.text());
      if (!read.items.length) throw new Error("Este .canvas está vazio.");
      const now = latest();
      const [mine, own] = [boundsOf(now.items), boundsOf(read.items)!];
      // Entra ao lado do que já existe.
      const copy = copyItems(read.items, read.links, mine ? { x: mine.x + mine.w + 120 - own.x, y: mine.y - own.y } : { x: 0, y: 0 });
      const next = { mode: now.mode, items: [...now.items, ...copy.items], links: [...now.links, ...copy.links] };
      replace(next);
      change(next);
      showToast({ message: `${copy.items.length} itens importados` });
    } catch (failure) {
      showToast({ message: failure instanceof Error ? failure.message : "Não foi possível importar." });
    }
  }

  async function patch(changes: { name?: string; team?: boolean }) {
    if (!board) return;
    try {
      const saved = await whiteboards.update(board._id, changes);
      if (!saved) return;
      setBoard({ ...board, name: saved.name, team: saved.team });
      rememberMentionName(board._id, saved.name);
    } catch (failure) {
      showToast({ message: apiError(failure, "Não foi possível salvar.") });
    }
  }

  async function remove() {
    if (!board || !(await confirmDialog({ title: "Excluir quadro", message: `Excluir “${board.name}”? Não dá para desfazer.`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await whiteboards.remove(board._id);
      void router.push("/quadros");
    } catch (failure) {
      showToast({ message: apiError(failure, "Não foi possível excluir.") });
    }
  }

  const closeMenus = () => {
    setNameAnchor(null);
    setMenuAnchor(null);
    setExportAnchor(null);
  };

  return (
    <div className={full ? "fixed inset-0 z-[1250] bg-canvas" : "h-full w-full"}>
      <BoardCanvas
        initial={initial || EMPTY}
        readOnly={readOnly}
        onChange={change}
        incoming={incoming}
        emptyHint={embedded ? "Dê dois cliques no fundo ou escolha um item na barra abaixo para começar o mapa desta nota." : undefined}
        topLeft={
          embedded && !full ? null : (
            <div className={`${PILL} flex min-w-0 items-center gap-1 py-1 pl-1 pr-3`}>
              {embedded ? null : (
                <BarButton label="Voltar para os quadros" onClick={() => void save().then(() => router.push("/quadros"))}>
                  <LuChevronLeft />
                </BarButton>
              )}
              {board && !readOnly ? (
                <button type="button" className="flex min-w-0 items-center gap-1 py-1.5 text-[13px] font-semibold text-charcoal" aria-haspopup="menu" onClick={(event) => setNameAnchor(event.currentTarget)}>
                  <span className="truncate">{title}</span>
                  <LuChevronDown className="shrink-0 text-charcoal/50" />
                </button>
              ) : (
                <span className="truncate py-1.5 pl-1 text-[13px] font-semibold text-charcoal">{title}</span>
              )}
              <span className={`shrink-0 pl-1 text-[11.5px] max-sm:hidden ${state === "error" ? "text-burgundy" : "text-charcoal/40"}`} role="status" title={error || undefined}>
                {readOnly ? "Só leitura" : state === "saving" ? "Salvando…" : state === "error" ? "Não salvou" : "Salvo"}
              </span>
            </div>
          )
        }
        topRight={
          <div className={`${PILL} flex items-center p-1`}>
            {embedded && board ? (
              <button type="button" className="shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-tan hover:bg-tan/10" onClick={() => void save().then(() => router.push(`/quadros/${board._id}`))}>
                Abrir no Quadro
              </button>
            ) : null}
            <BarButton label={full ? "Sair da tela cheia" : "Tela cheia"} onClick={toggleFull}>
              {full ? <LuMinimize /> : <LuMaximize />}
            </BarButton>
            <button type="button" aria-label="Mais opções do quadro" title="Mais opções" aria-haspopup="menu" className="flex h-9 w-9 items-center justify-center rounded-full text-[16px] text-charcoal/75 hover:bg-charcoal/[0.08]" onClick={(event) => setMenuAnchor(event.currentTarget)}>
              <LuEllipsis />
            </button>
          </div>
        }
      />

      <Menu anchorEl={nameAnchor} open={Boolean(nameAnchor)} onClose={closeMenus}>
        <MenuItem
          onClick={() => {
            closeMenus();
            setDialog("rename");
          }}
        >
          Renomear
        </MenuItem>
        {board?.canManage && !board.noteId ? (
          <MenuItem
            onClick={() => {
              closeMenus();
              void patch({ team: !board.team });
            }}
          >
            {board.team ? "Deixar só para mim" : "Liberar para a equipe"}
          </MenuItem>
        ) : null}
        {board?.canManage ? (
          <MenuItem
            sx={{ color: "error.main" }}
            onClick={() => {
              closeMenus();
              void remove();
            }}
          >
            Excluir
          </MenuItem>
        ) : null}
      </Menu>
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenus} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        <MenuItem
          onClick={() => {
            closeMenus();
            setDialog("template");
          }}
        >
          Salvar como modelo
        </MenuItem>
        <MenuItem onClick={(event) => setExportAnchor(event.currentTarget)} aria-haspopup="menu">
          Exportar <span className="ml-auto pl-6 text-charcoal/40">›</span>
        </MenuItem>
        {readOnly ? null : (
          <MenuItem
            onClick={() => {
              closeMenus();
              fileRef.current?.click();
            }}
          >
            Importar <span className="ml-auto pl-6 text-[12px] text-charcoal/40">.canvas</span>
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            closeMenus();
            setDialog("shortcuts");
          }}
        >
          Atalhos e ajuda
        </MenuItem>
      </Menu>
      <Menu anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)} anchorOrigin={{ vertical: "top", horizontal: "left" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        {(
          [
            ["png", "Imagem", "PNG"],
            ["pdf", "Documento", "PDF"],
            ["canvas", "Obsidian", ".canvas"],
          ] as const
        ).map(([kind, label, hint]) => (
          <MenuItem key={kind} onClick={() => void exportAs(kind)}>
            {label} <span className="ml-auto pl-6 text-[12px] text-charcoal/40">{hint}</span>
          </MenuItem>
        ))}
      </Menu>
      <input
        ref={fileRef}
        type="file"
        accept=".canvas,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />

      <NameDialog
        open={dialog === "rename"}
        title="Renomear quadro"
        initial={title}
        onClose={() => setDialog("")}
        onSubmit={async (next) => {
          await patch({ name: next });
          setDialog("");
        }}
      />
      <TemplateDialog open={dialog === "template"} name={title} data={latest} onClose={() => setDialog("")} />
      <Modal open={dialog === "shortcuts"} title="Atalhos e ajuda" onClose={() => setDialog("")} size="lg">
        <dl className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="flex items-baseline justify-between gap-4 text-[13px]">
              <dt className="shrink-0 font-semibold text-charcoal">{keys}</dt>
              <dd className="text-right text-charcoal/60">{action}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </div>
  );
}

export function NameDialog({ open, title, initial, submitLabel = "Salvar", onClose, onSubmit }: { open: boolean; title: string; initial: string; submitLabel?: string; onClose: () => void; onSubmit: (name: string) => Promise<void> | void }) {
  const [name, setName] = useState(initial);
  useEffect(() => {
    if (open) setName(initial);
  }, [open, initial]);
  return (
    <Modal open={open} title={title} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) void onSubmit(name.trim());
        }}
      >
        <input className="input-search" autoFocus value={name} maxLength={120} aria-label="Nome" onFocus={(event) => event.currentTarget.select()} onChange={(event) => setName(event.target.value)} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={!name.trim()}>
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Salvar como modelo: nome, com ou sem os textos, e liberar ou não para a equipe. */
export function TemplateDialog({ open, name: initial, data, onClose, onSaved }: { open: boolean; name: string; data: () => BoardData | Promise<BoardData>; onClose: () => void; onSaved?: () => void }) {
  const [name, setName] = useState(initial);
  const [texts, setTexts] = useState(true);
  const [team, setTeam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    setName(initial);
    setError("");
  }, [open, initial]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const content = await data();
      if (!content.items.length) throw new Error("O quadro está vazio.");
      await whiteboards.create({ name: name.trim(), isTemplate: true, texts, team, mode: content.mode, items: content.items, links: content.links });
      showToast({ message: `Modelo “${name.trim()}” salvo` });
      onSaved?.();
      onClose();
    } catch (failure) {
      setError(apiError(failure, failure instanceof Error ? failure.message : "Não foi possível salvar o modelo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Salvar como modelo" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="block text-[13px] text-charcoal/60">
          Nome do modelo
          <input className="input-search mt-1" autoFocus value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-charcoal">
          <input type="checkbox" className="h-4 w-4 accent-[var(--tan)]" checked={texts} onChange={(event) => setTexts(event.target.checked)} />
          Incluir os textos
        </label>
        <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-charcoal">
          <input type="checkbox" className="h-4 w-4 accent-[var(--tan)]" checked={team} onChange={(event) => setTeam(event.target.checked)} />
          Liberar para a equipe
        </label>
        {error ? <p className="text-[12.5px] text-burgundy">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
            Salvar modelo
          </button>
        </div>
      </form>
    </Modal>
  );
}
