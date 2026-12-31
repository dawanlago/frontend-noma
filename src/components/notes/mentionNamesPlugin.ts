import { Extension } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { BoardRef } from "@/lib/whiteboard/types";

/* Nas notas, a menção a outra nota ou a um quadro mostra o nome atual, sem mexer no texto salvo. */

type Labels = Record<string, { name: string; gone: boolean }>;

export const mentionNamesKey = new PluginKey<{ labels: Labels; decorations: DecorationSet }>("mentionNames");

export function refOfHref(href: string): BoardRef | null {
  const match = /^\/(anotacoes|quadros)\/([a-f0-9]{24})$/.exec(href);
  return match ? { type: match[1] === "anotacoes" ? "note" : "board", id: match[2] } : null;
}

function decorate(doc: Node, labels: Labels) {
  const list: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const href = node.marks.find((mark) => mark.type.name === "link")?.attrs.href as string | undefined;
    const label = href ? labels[refOfHref(href)?.id || ""] : undefined;
    if (!label?.name) return;
    list.push(Decoration.inline(pos, pos + node.nodeSize, { class: `mention-name${label.gone ? " mention-gone" : ""}`, "data-name": label.gone ? label.name : `@${label.name}` }));
  });
  return DecorationSet.create(doc, list);
}

export const MentionNames = Extension.create({
  name: "mentionNames",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: mentionNamesKey,
        state: {
          init: () => ({ labels: {} as Labels, decorations: DecorationSet.empty }),
          apply: (tr, value) => {
            const labels = (tr.getMeta(mentionNamesKey) as Labels | undefined) || value.labels;
            return labels === value.labels && !tr.docChanged ? value : { labels, decorations: decorate(tr.doc, labels) };
          },
        },
        props: { decorations: (state) => mentionNamesKey.getState(state)?.decorations },
      }),
    ];
  },
});
