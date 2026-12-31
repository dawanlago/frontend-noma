import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";
import { mentions } from "@/lib/whiteboard/api";

/*
 * Menções "@" nas notas e na conversa dos espaços.
 * Mencionar grava um link Markdown para a página do registro — [@Maria](/contatos/<id>) — que o
 * servidor lê para mostrar a nota no histórico do registro e para avisar usuários mencionados.
 * As listas são carregadas uma vez por sessão (cada uma respeita o acesso da pessoa; sem acesso, vem vazia).
 */

export type MentionKind = "user" | "contact" | "company" | "project" | "lead" | "note" | "board" | "task";

export interface Mentionable {
  kind: MentionKind;
  id: string;
  label: string;
  href: string;
}

export const MENTION_KIND_LABEL: Record<MentionKind, string> = {
  user: "Pessoa",
  contact: "Contato",
  company: "Empresa",
  project: "Projeto",
  lead: "Negociação",
  note: "Nota",
  board: "Quadro",
  task: "Demanda",
};

const ROUTE: Record<MentionKind, string> = { user: "usuarios", contact: "contatos", company: "empresas", project: "projetos", lead: "crm", note: "anotacoes", board: "quadros", task: "atividades" };

export const mentionHref = (kind: MentionKind, id: string) => `/${ROUTE[kind]}/${id}`;

const cache = new Map<MentionKind, Promise<Mentionable[]>>();

type StaticKind = Exclude<MentionKind, "note" | "board">;

function load(kind: StaticKind): Promise<Mentionable[]> {
  const cached = cache.get(kind);
  if (cached) return cached;
  const make = (items: { _id: string; name?: string; title?: string; projectId?: string }[]) =>
    items
      .map((item) => ({
        kind,
        id: item._id,
        // Colchetes quebrariam o link em Markdown.
        label: (item.name || item.title || "").replace(/[[\]]/g, ""),
        href: kind !== "task" ? mentionHref(kind, item._id) : item.projectId ? `/projetos/${item.projectId}?demanda=${item._id}` : `/atividades?tarefa=${item._id}`,
      }))
      .filter((item) => item.label);
  const request: Promise<Mentionable[]> = (
    kind === "user"
      ? resources.users.list()
      : kind === "contact"
        ? resources.contacts.list()
        : kind === "company"
          ? resources.companies.list()
          : kind === "project"
            ? projectsApi.list()
            : kind === "task"
              ? resources.tasks.list({ status: "pending" })
              : resources.leads.list({ status: "open" })
  )
    // Pessoas: só usuários ativos do sistema (nunca contatos, clientes ou fornecedores).
    .then((items) => make((items as { _id: string; name?: string; isActive?: boolean }[]).filter((item) => kind !== "user" || item.isActive !== false)))
    .catch(() => {
      cache.delete(kind);
      return [];
    });
  cache.set(kind, request);
  return request;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Notas e quadros: a busca é no servidor, com o nome atual. */
async function searchPages(query: string): Promise<Mentionable[]> {
  const found = await mentions.search(query.trim()).catch(() => []);
  return found.map((item) => ({ kind: item.type, id: item.id, label: item.name.replace(/[[\]]/g, ""), href: mentionHref(item.type, item.id) }));
}

/** Busca nos registros mencionáveis, na ordem dos tipos pedidos (notas e quadros vêm primeiro quando pedidos primeiro). */
export async function searchMentionables(query: string, kinds: MentionKind[] = ["user", "contact", "company", "project", "lead"], limit = 8) {
  const wantsPages = kinds.includes("note") || kinds.includes("board");
  const [pages, ...lists] = await Promise.all([
    wantsPages ? searchPages(query).then((list) => list.filter((item) => kinds.includes(item.kind))) : [],
    ...kinds.filter((kind): kind is StaticKind => kind !== "note" && kind !== "board").map(load),
  ]);
  const q = normalize(query.trim());
  const all = lists.flat();
  const starts = all.filter((item) => normalize(item.label).startsWith(q));
  const contains = all.filter((item) => !normalize(item.label).startsWith(q) && normalize(item.label).includes(q));
  const records = [...starts, ...contains];
  if (!pages.length) return records.slice(0, limit);
  // Metade da lista para cada grupo; o que sobrar de um vai para o outro.
  const half = Math.max(limit - records.length, Math.ceil(limit / 2));
  const firstPages = kinds[0] === "note" || kinds[0] === "board";
  const chosenPages = pages.slice(0, half);
  const chosenRecords = records.slice(0, limit - chosenPages.length);
  return firstPages ? [...chosenPages, ...chosenRecords] : [...chosenRecords, ...chosenPages];
}

/** Texto com "@Nome" (como a pessoa vê no campo) vira Markdown com os links das menções escolhidas. */
export function withMentionLinks(text: string, picked: Mentionable[]) {
  let result = text;
  // Nomes mais longos primeiro ("@Ana Paula" antes de "@Ana").
  const unique = [...new Map(picked.map((item) => [item.href, item])).values()].sort((a, b) => b.label.length - a.label.length);
  for (const item of unique) {
    const token = `@${item.label}`;
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Só o "@Nome" solto (não o que já virou link).
    result = result.replace(new RegExp(`(^|[^\\[\\w])${escaped}(?![\\w\\]])`, "g"), `$1[${token}](${item.href})`);
  }
  return result;
}

/** Pedaços do texto: texto comum e menções/links internos (para exibir como chips). */
export function splitMentions(text: string): ({ type: "text"; text: string } | { type: "mention"; text: string; href: string })[] {
  const parts: ({ type: "text"; text: string } | { type: "mention"; text: string; href: string })[] = [];
  const pattern = /\[([^\]]+)\]\((\/[^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) parts.push({ type: "text", text: text.slice(last, match.index) });
    parts.push({ type: "mention", text: match[1], href: match[2] });
    last = match.index! + match[0].length;
  }
  if (last < text.length) parts.push({ type: "text", text: text.slice(last) });
  return parts;
}
