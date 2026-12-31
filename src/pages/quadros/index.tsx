import { useMemo, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HiOutlineLockClosed, HiPlus } from "react-icons/hi2";
import { OverflowMenu } from "@/components/projects/BoardKit";
import Modal from "@/components/ui/Modal";
import { confirmDialog } from "@/components/ui/DialogHost";
import { showToast } from "@/components/ui/Toast";
import { NameDialog, TemplateDialog } from "@/components/whiteboard/BoardFrame";
import BoardThumb from "@/components/whiteboard/BoardThumb";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { whiteboards } from "@/lib/whiteboard/api";
import { fromCanvas } from "@/lib/whiteboard/canvasFile";
import { BUILT_IN, monthBoard, MONTHS } from "@/lib/whiteboard/templates";
import type { BoardData, WhiteboardCard } from "@/lib/whiteboard/types";

const EMPTY: BoardData = { mode: "free", items: [], links: [] };
const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** Quadros: galeria com miniaturas, modelos e criação. */
export default function BoardsPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const boards = useAsyncData(() => whiteboards.list());
  const templates = useAsyncData(() => whiteboards.templates());
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [year, setYear] = useState(new Date().getFullYear());
  const [renaming, setRenaming] = useState<WhiteboardCard | null>(null);
  const [asTemplate, setAsTemplate] = useState<WhiteboardCard | null>(null);
  const builtIn = useMemo(() => BUILT_IN.map((template) => ({ ...template, board: template.build() })), []);

  async function create(name: string, data: BoardData) {
    if (busy) return;
    setBusy(true);
    try {
      const board = await whiteboards.create({ name, mode: data.mode, items: data.items, links: data.links });
      void router.push(`/quadros/${board._id}`);
    } catch (error) {
      setBusy(false);
      showToast({ message: apiError(error, "Não foi possível criar o quadro.") });
    }
  }

  async function createFrom(template: WhiteboardCard) {
    try {
      await create(template.name, await whiteboards.get(template._id));
    } catch (error) {
      showToast({ message: apiError(error, "Não foi possível abrir o modelo.") });
    }
  }

  async function importFile(file: File) {
    try {
      await create(file.name.replace(/\.(canvas|json)$/i, ""), fromCanvas(await file.text()));
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : "Não foi possível importar." });
    }
  }

  async function remove(board: WhiteboardCard, template = false) {
    const what = template ? "modelo" : "quadro";
    if (!(await confirmDialog({ title: `Excluir ${what}`, message: `Excluir “${board.name}”? Não dá para desfazer.`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await whiteboards.remove(board._id);
      await (template ? templates : boards).reload();
    } catch (error) {
      showToast({ message: apiError(error, "Não foi possível excluir.") });
    }
  }

  const list = boards.data || [];

  return (
    <div className="mx-auto max-w-[1360px]">
      <Head>
        <title>Quadros | Noma</title>
      </Head>
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-[22px] font-semibold tracking-tight text-charcoal">Quadros</h1>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => fileRef.current?.click()}>
          Importar .canvas
        </button>
        <button type="button" className="btn-primary gap-1" disabled={busy} onClick={() => void create("Quadro sem nome", EMPTY)}>
          <HiPlus className="h-4 w-4" />
          Novo quadro
        </button>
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
      </header>

      <section className="mb-5">
        <h2 className="mb-2 text-[12.5px] font-medium text-charcoal/55">Começar por um modelo</h2>
        <div className="flex flex-wrap gap-2">
          {builtIn.map((template) => (
            <button key={template.key} type="button" className="pill" disabled={busy} onClick={() => (template.key === "month" ? setAll(true) : void create(template.label, template.board))}>
              {template.label}
            </button>
          ))}
          <button type="button" className="px-2 text-[13px] font-semibold text-tan hover:underline" onClick={() => setAll(true)}>
            Ver todos e criar ›
          </button>
        </div>
      </section>

      {boards.error ? <p className="mb-3 text-sm text-burgundy">{boards.error}</p> : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        <button
          type="button"
          className="flex min-h-[204px] items-center justify-center rounded-2xl border-2 border-dashed border-charcoal/15 text-[13.5px] font-semibold text-tan transition hover:border-tan/50 hover:bg-tan/5"
          disabled={busy}
          onClick={() => void create("Quadro sem nome", EMPTY)}
        >
          + Quadro em branco
        </button>
        {boards.isLoading && !boards.data ? [0, 1, 2].map((index) => <div key={index} className="skeleton h-[204px] rounded-2xl" />) : null}
        {list.map((board) => (
          <article key={board._id} className="group relative overflow-hidden rounded-2xl bg-charcoal/[0.05] transition hover:bg-charcoal/[0.08]">
            <Link href={`/quadros/${board._id}`} className="block">
              <BoardThumb board={board.preview} className="h-[146px] w-full bg-canvas/60 text-charcoal" />
              <div className="px-3 py-2.5 pr-11">
                <p className="flex items-center gap-1 text-[13.5px] font-semibold text-charcoal">
                  <span className="truncate">{board.name}</span>
                  {board.team || board.noteId ? null : <HiOutlineLockClosed className="h-3.5 w-3.5 shrink-0 text-charcoal/45" title="Só você vê" />}
                </p>
                <p className="truncate text-[12px] text-charcoal/50">
                  {board.ownerName} · {dateLabel(board.updatedAt)}
                  {board.noteId ? " · mapa de uma nota" : ""}
                </p>
              </div>
            </Link>
            <div className="absolute bottom-2 right-2">
              <OverflowMenu
                plain
                label={`Opções de ${board.name}`}
                items={[
                  { label: "Abrir", onClick: () => void router.push(`/quadros/${board._id}`) },
                  { label: "Renomear", onClick: () => setRenaming(board) },
                  { label: "Salvar como modelo", onClick: () => setAsTemplate(board) },
                  board.canManage && { label: "Excluir", danger: true, onClick: () => void remove(board) },
                ]}
              />
            </div>
          </article>
        ))}
      </div>

      <Modal open={all} title="Modelos" onClose={() => setAll(false)} size="xl">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {builtIn
              .filter((template) => template.key !== "month")
              .map((template) => (
                <button key={template.key} type="button" className="overflow-hidden rounded-2xl bg-charcoal/[0.05] text-left hover:bg-charcoal/[0.09]" disabled={busy} onClick={() => void create(template.label, template.board)}>
                  <BoardThumb board={template.board} className="h-[110px] w-full text-charcoal" />
                  <span className="block px-3 py-2 text-[13px] font-semibold text-charcoal">{template.label}</span>
                </button>
              ))}
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-charcoal">Calendário do mês</h3>
              <div className="ml-auto flex items-center gap-1 text-[13px] font-semibold text-charcoal">
                <button type="button" className="btn-ghost h-7 w-7" aria-label="Ano anterior" onClick={() => setYear(year - 1)}>
                  ‹
                </button>
                {year}
                <button type="button" className="btn-ghost h-7 w-7" aria-label="Próximo ano" onClick={() => setYear(year + 1)}>
                  ›
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {MONTHS.map((month, index) => (
                <button key={month} type="button" className="pill justify-center" disabled={busy} onClick={() => void create(`${month} ${year}`, monthBoard(year, index))}>
                  {month}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-charcoal">Modelos salvos</h3>
            {templates.data?.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {templates.data.map((template) => (
                  <div key={template._id} className="relative overflow-hidden rounded-2xl bg-charcoal/[0.05]">
                    <button type="button" className="block w-full text-left hover:bg-charcoal/[0.05]" disabled={busy} onClick={() => void createFrom(template)}>
                      <BoardThumb board={template.preview} className="h-[110px] w-full text-charcoal" />
                      <span className="block truncate px-3 pt-2 text-[13px] font-semibold text-charcoal">{template.name}</span>
                      <span className="block truncate px-3 pb-2 pr-10 text-[12px] text-charcoal/50">{template.team ? `Equipe · ${template.ownerName}` : "Só você"}</span>
                    </button>
                    {template.canManage ? (
                      <div className="absolute bottom-1.5 right-1.5">
                        <OverflowMenu plain label={`Opções do modelo ${template.name}`} items={[{ label: "Excluir modelo", danger: true, onClick: () => void remove(template, true) }]} />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12.5px] text-charcoal/50">Nenhum ainda. No quadro, use ⋯ → “Salvar como modelo”.</p>
            )}
          </div>
        </div>
      </Modal>

      <NameDialog
        open={Boolean(renaming)}
        title="Renomear quadro"
        initial={renaming?.name || ""}
        onClose={() => setRenaming(null)}
        onSubmit={async (name) => {
          try {
            await whiteboards.update(renaming!._id, { name });
            setRenaming(null);
            await boards.reload();
          } catch (error) {
            showToast({ message: apiError(error, "Não foi possível renomear.") });
          }
        }}
      />
      <TemplateDialog open={Boolean(asTemplate)} name={asTemplate?.name || ""} data={() => whiteboards.get(asTemplate!._id)} onClose={() => setAsTemplate(null)} onSaved={() => void templates.reload()} />
    </div>
  );
}
