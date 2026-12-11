import { projectsApi } from "@/lib/projects";
import { resources } from "@/lib/resources";

/*
 * Menções "@" nas notas e na conversa dos espaços.
 * Mencionar grava um link Markdown para a página do registro — [@Maria](/contatos/<id>) — que o
 * servidor lê para mostrar a nota no histórico do registro e para avisar usuários mencionados.
 * As listas são carregadas uma vez por sessão (cada uma respeita o acesso da pessoa; sem acesso, vem vazia).
 */

export type MentionKind = "user" | "contact" | "company" | "project" | "lead";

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
};

const ROUTE: Record<MentionKind, string> = { user: "usuarios", contact: "contatos", company: "empresas", project: "projetos", lead: "crm" };

export const mentionHref = (kind: MentionKind, id: string) => `/${ROUTE[kind]}/${id}`;

const cache = new Map<MentionKind, Promise<Mentionable[]>>();

function load(kind: MentionKind): Promise<Mentionable[]> {
  const cached = cache.get(kind);
  if (cached) return cached;
  const make = (items: { _id: string; name?: string; title?: string }[]) =>
    items.map((item) => ({ kind, id: item._id, label: item.name || item.title || "", href: mentionHref(kind, item._id) })).filter((item) => item.label);
  const request: Promise<Mentionable[]> = (
    kind === "user"
      ? resources.users.list()
      : kind === "contact"
        ? resources.contacts.list()
        : kind === "company"
          ? resources.companies.list()
          : kind === "project"
            ? projectsApi.list()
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

/** Busca nos registros mencionáveis (pessoas primeiro). */
export async function searchMentionables(query: string, kinds: MentionKind[] = ["user", "contact", "company", "project", "lead"], limit = 8) {
  const lists = await Promise.all(kinds.map(load));
  const q = normalize(query.trim());
  const all = lists.flat();
  const starts = all.filter((item) => normalize(item.label).startsWith(q));
  const contains = all.filter((item) => !normalize(item.label).startsWith(q) && normalize(item.label).includes(q));
  return [...starts, ...contains].slice(0, limit);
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
