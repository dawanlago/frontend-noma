import { Fragment, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  HiChevronDown,
  HiOutlineArrowsPointingOut,
  HiOutlineCalendarDays,
  HiOutlineClipboardDocumentList,
  HiOutlinePrinter,
} from "react-icons/hi2";
import Modal from "@/components/ui/Modal";
import type { FormResponseView } from "@/types";
import { formatDateOnly, formatDateTime, whatsappLink } from "@/utils/format";

type Answer = FormResponseView["answers"][number];

const URL_PATTERN = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi;

/** Texto com links clicáveis (http/https/www). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_PATTERN);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part.startsWith("http") ? part : `https://${part}`}
            target="_blank"
            rel="noreferrer"
            className="break-all font-medium text-tan underline-offset-2 hover:underline"
          >
            {part}
          </a>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

const isDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

function isEmpty(answer: Answer) {
  if (Array.isArray(answer.value)) return answer.value.length === 0;
  if (typeof answer.value === "boolean") return false;
  return !String(answer.value ?? "").trim();
}

/** Respostas longas ocupam a linha inteira; as curtas ficam em duas colunas. */
function isLong(answer: Answer) {
  if (answer.type === "textarea" || answer.type === "multiselect") return true;
  return answer.text.length > 60 || answer.text.includes("\n");
}

function AnswerValue({ answer }: { answer: Answer }) {
  if (isEmpty(answer)) return <span className="text-charcoal/35">Sem resposta</span>;
  if (Array.isArray(answer.value)) {
    return (
      <span className="flex flex-wrap gap-1.5">
        {answer.value.map((item) => (
          <span key={item} className="chip bg-charcoal/[0.06] text-charcoal/80">
            {item}
          </span>
        ))}
      </span>
    );
  }
  if (typeof answer.value === "boolean") {
    return <span className={`chip ${answer.value ? "bg-sage/15 text-sage" : "bg-charcoal/[0.06] text-charcoal/60"}`}>{answer.value ? "Sim" : "Não"}</span>;
  }
  const text = String(answer.value).trim();
  if ((answer.type === "date" || answer.type === "eventDate") && isDateKey(text)) return <>{formatDateOnly(text)}</>;
  if (answer.type === "email") {
    return (
      <a href={`mailto:${text}`} className="break-all font-medium text-tan hover:underline">
        {text}
      </a>
    );
  }
  if (answer.type === "phone") {
    return (
      <a href={whatsappLink(text)} target="_blank" rel="noreferrer" className="font-medium text-tan hover:underline">
        {text}
      </a>
    );
  }
  const paragraphs = text.split(/\n\s*\n/);
  return (
    <span className="block space-y-2">
      {paragraphs.map((paragraph, index) => (
        <span key={index} className="block whitespace-pre-line break-words">
          <Linkified text={paragraph} />
        </span>
      ))}
    </span>
  );
}

/** Perguntas e respostas: a pergunta em rótulo pequeno, a resposta em texto normal. */
export function FormAnswersList({ answers: all, hideEmpty }: { answers: Answer[]; hideEmpty?: boolean }) {
  const answers = hideEmpty ? all.filter((answer) => !isEmpty(answer)) : all;
  if (!answers.length) return <p className="text-sm text-charcoal/50">Nenhuma resposta registrada.</p>;
  return (
    <dl className="grid gap-x-6 sm:grid-cols-2">
      {answers.map((answer) => (
        <div key={answer.key} className={`min-w-0 border-t border-charcoal/[0.06] py-3 ${isLong(answer) ? "sm:col-span-2" : ""}`}>
          <dt className="text-xs font-medium leading-snug text-charcoal/50">{answer.label}</dt>
          <dd className="mt-1 text-sm leading-relaxed text-charcoal">
            <AnswerValue answer={answer} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function origin(response: FormResponseView) {
  return response.inviteCode ? `enviado na negociação (código ${response.inviteCode})` : "link público";
}

function EventDateNote({ response }: { response: FormResponseView }) {
  if (!response.eventDate) return null;
  const days = response.daysUntilEvent;
  return (
    <span className={`chip ${response.unavailable ? "bg-burgundy/10 text-burgundy" : "bg-charcoal/[0.06] text-charcoal/65"}`}>
      <HiOutlineCalendarDays className="h-3.5 w-3.5" />
      Evento {formatDateOnly(response.eventDate)}
      {typeof days === "number" ? ` · ${days} dia${days === 1 ? "" : "s"} de antecedência` : ""}
      {response.unavailable ? " · data indisponível" : ""}
    </span>
  );
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function printableValue(answer: Answer) {
  if (isEmpty(answer)) return '<span class="muted">Sem resposta</span>';
  if (Array.isArray(answer.value)) return answer.value.map((item) => `<span class="pill">${escapeHtml(item)}</span>`).join(" ");
  const text = typeof answer.value === "boolean" ? (answer.value ? "Sim" : "Não") : String(answer.value).trim();
  if ((answer.type === "date" || answer.type === "eventDate") && isDateKey(text)) return formatDateOnly(text);
  return escapeHtml(text).replace(/\n/g, "<br>");
}

/** Abre uma página limpa com as respostas e chama a impressão (dá para salvar em PDF). */
export function printFormResponse(response: FormResponseView, subject = "") {
  const win = window.open("", "_blank", "width=860,height=960");
  if (!win) return;
  const rows = response.answers
    .map((answer) => `<div class="qa"><div class="q">${escapeHtml(answer.label)}</div><div class="a">${printableValue(answer)}</div></div>`)
    .join("");
  const meta = [`Respondido em ${formatDateTime(response.submittedAt)}`, subject, response.leadName ? `Negociação: ${response.leadName}` : ""]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" · ");
  win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(response.formName)}</title>
<style>
  body { font-family: Inter, -apple-system, "Segoe UI", sans-serif; color: #111827; margin: 40px; line-height: 1.5; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #6b7280; font-size: 12px; margin-bottom: 24px; }
  .qa { padding: 10px 0; border-top: 1px solid #e5e7eb; break-inside: avoid; }
  .q { font-size: 11px; color: #6b7280; font-weight: 600; margin-bottom: 3px; }
  .a { font-size: 13.5px; }
  .pill { display: inline-block; border: 1px solid #d1d5db; border-radius: 999px; padding: 1px 8px; font-size: 12px; margin: 0 4px 4px 0; }
  .muted { color: #9ca3af; }
</style></head><body><h1>${escapeHtml(response.formName)}</h1><div class="meta">${meta}</div>${rows}</body></html>`);
  win.document.close();
  win.focus();
  window.setTimeout(() => win.print(), 250);
}

/** Resposta completa em modal (com impressão / PDF). */
export function FormResponseModal({
  response,
  subject,
  showLead,
  onClose,
}: {
  response: FormResponseView | null;
  subject?: string;
  showLead?: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={Boolean(response)}
      onClose={onClose}
      size="lg"
      title={response ? `Formulário: ${response.formName}` : ""}
      description={response ? `Respondido em ${formatDateTime(response.submittedAt)} · ${origin(response)}` : undefined}
      footer={
        response ? (
          <>
            <button type="button" className="btn-secondary" onClick={() => printFormResponse(response, subject)}>
              <HiOutlinePrinter className="h-4 w-4" /> Imprimir / PDF
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              Fechar
            </button>
          </>
        ) : null
      }
    >
      {response ? (
        <>
          {response.eventDate || (showLead && response.leadName) ? (
            <div className="mb-3 flex flex-wrap gap-2">
              <EventDateNote response={response} />
              {showLead && response.leadName ? (
                <Link href={`/crm/${response.leadId}`} className="chip bg-tan/10 text-tan hover:bg-tan/15">
                  Negociação: {response.leadName}
                </Link>
              ) : null}
            </div>
          ) : null}
          <FormAnswersList answers={response.answers} />
        </>
      ) : null}
    </Modal>
  );
}

interface CardProps {
  response: FormResponseView;
  open: boolean;
  onToggle: () => void;
  onOpenFull: () => void;
  subject?: string;
  /** Mostra a negociação (perfil do contato). */
  showLead?: boolean;
}

/** Cartão recolhível: "Formulário: nome · respondido em" e as respostas organizadas. */
export function FormResponseCard({ response, open, onToggle, onOpenFull, subject, showLead }: CardProps) {
  const answered = response.answers.filter((answer) => !isEmpty(answer)).length;
  return (
    <article id={`resposta-${response._id}`} className="scroll-mt-24 rounded-xl border border-charcoal/[0.08] bg-surface">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-start gap-3 rounded-xl p-4 text-left transition hover:bg-beige/50"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-tan/10 text-tan" aria-hidden>
          <HiOutlineClipboardDocumentList className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-charcoal">Formulário: {response.formName}</span>
          <span className="mt-0.5 block text-xs text-charcoal/50">
            Respondido em {formatDateTime(response.submittedAt)} · {answered} resposta{answered === 1 ? "" : "s"} · {origin(response)}
            {showLead && response.leadName ? ` · ${response.leadName}` : ""}
          </span>
        </span>
        <HiChevronDown className={`mt-2 h-4 w-4 shrink-0 text-charcoal/45 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="px-4 pb-4">
          {response.eventDate || (showLead && response.leadId) ? (
            <div className="mb-2 flex flex-wrap gap-2">
              <EventDateNote response={response} />
              {showLead && response.leadId ? (
                <Link href={`/crm/${response.leadId}`} className="chip bg-tan/10 text-tan hover:bg-tan/15">
                  Negociação: {response.leadName || "abrir"}
                </Link>
              ) : null}
            </div>
          ) : null}
          <FormAnswersList answers={response.answers} hideEmpty />
          {answered < response.answers.length ? (
            <p className="border-t border-charcoal/[0.06] pt-2 text-xs text-charcoal/45">
              {response.answers.length - answered} pergunta{response.answers.length - answered === 1 ? "" : "s"} sem resposta (veja na resposta completa)
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-charcoal/[0.06] pt-3">
            <button type="button" className="btn-secondary !py-1.5" onClick={onOpenFull}>
              <HiOutlineArrowsPointingOut className="h-4 w-4" /> Abrir resposta completa
            </button>
            <button type="button" className="btn-secondary !py-1.5" onClick={() => printFormResponse(response, subject)}>
              <HiOutlinePrinter className="h-4 w-4" /> Imprimir / PDF
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

interface ListProps {
  responses: FormResponseView[];
  /** Nome do cliente/negociação impresso no cabeçalho do PDF. */
  subject?: string;
  showLead?: boolean;
  empty?: ReactNode;
  /** Abre a mais recente (padrão) ou começa tudo recolhido. */
  openFirst?: boolean;
}

/** Lista das respostas: a mais recente aberta; `#resposta-<id>` na URL abre e rola até ela. */
export function FormResponsesList({ responses, subject, showLead, empty, openFirst = true }: ListProps) {
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(openFirst && responses[0] ? [responses[0]._id] : []));
  const [full, setFull] = useState<FormResponseView | null>(null);

  useEffect(() => {
    function fromHash() {
      const match = window.location.hash.match(/^#resposta-(.+)$/);
      if (!match) return;
      const id = match[1];
      if (!responses.some((item) => item._id === id)) return;
      setOpenIds((current) => new Set([...current, id]));
      window.setTimeout(() => document.getElementById(`resposta-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [responses]);

  if (!responses.length) return <>{empty ?? null}</>;
  return (
    <>
      <div className="space-y-3">
        {responses.map((response) => (
          <FormResponseCard
            key={response._id}
            response={response}
            open={openIds.has(response._id)}
            showLead={showLead}
            subject={subject}
            onToggle={() =>
              setOpenIds((current) => {
                const next = new Set(current);
                if (next.has(response._id)) next.delete(response._id);
                else next.add(response._id);
                return next;
              })
            }
            onOpenFull={() => setFull(response)}
          />
        ))}
      </div>
      <FormResponseModal response={full} subject={subject} showLead={showLead} onClose={() => setFull(null)} />
    </>
  );
}

/**
 * Separa das observações da negociação os blocos que o formulário anexou ("Formulário respondido: …"
 * e o resumo "Pergunta: resposta" de quando a negociação nasceu pelo formulário). Não altera os dados:
 * só decide o que mostrar.
 */
export function splitFormNotes(notes: string, responses: FormResponseView[]) {
  if (!notes || !responses.length) return { manual: notes || "", fromForms: "" };
  const labels = new Set(["Data do evento", ...responses.flatMap((response) => response.answers.map((answer) => answer.label))]);
  const startsWithLabel = (line: string) => {
    const index = line.indexOf(":");
    return index > 0 && labels.has(line.slice(0, index).trim());
  };
  // Parágrafos de respostas longas (texto com linhas em branco) continuam o bloco do formulário.
  const answerTexts = responses.flatMap((response) => response.answers.map((answer) => answer.text)).filter((text) => text.length > 0);
  const insideAnswer = (line: string) => line.trim().length > 0 && answerTexts.some((text) => text.includes(line.trim()));
  const manual: string[] = [];
  const fromForms: string[] = [];
  let previousForm = false;
  for (const block of notes.split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((line) => line.trim());
    if (!lines.length) continue;
    const labeled = lines.filter(startsWithLabel).length;
    const isForm: boolean =
      /^Formulário respondido:/.test(lines[0]) ||
      (startsWithLabel(lines[0]) && labeled >= Math.max(2, Math.ceil(lines.length / 2))) ||
      (previousForm && insideAnswer(lines[0]));
    (isForm ? fromForms : manual).push(block.trim());
    previousForm = isForm;
  }
  return { manual: manual.join("\n\n"), fromForms: fromForms.join("\n\n") };
}
