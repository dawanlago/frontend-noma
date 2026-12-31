import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import { confirmDialog } from "@/components/ui/DialogHost";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanyName, useWorkspace } from "@/contexts/WorkspaceContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { apiError } from "@/lib/errors";
import { DEFAULT_SEGMENTS, generateProspecting, goalTexts, opportunityTexts, type SegmentCopy } from "@/lib/prospecting/generate";
import { CHANNEL_LABELS, DEFAULT_PROSPECT, STYLES, type ProspectChannel, type ProspectStyle } from "@/lib/prospecting/options";
import { resources } from "@/lib/resources";
import type { OptionItem } from "@/types";

export type CopyTab = "prospectSegment" | "prospectOpportunity" | "prospectGoal";

const SEGMENT_FIELDS: { key: keyof SegmentCopy; label: string; hint: string }[] = [
  { key: "angle", label: "O que o vídeo pode mostrar", hint: "Completa as frases das oportunidades. Ex.: os pratos e o clima da casa" },
  { key: "hook", label: "Abertura", hint: "Usada quando você não escreve uma observação sobre a empresa." },
  { key: "question", label: "Pergunta", hint: "Entra na mensagem consultiva." },
  { key: "business", label: "Argumento de negócio", hint: "Entra no LinkedIn e no e-mail." },
];

const META_KEY: Record<CopyTab, string> = { prospectSegment: "copy", prospectOpportunity: "messages", prospectGoal: "cta" };

const VARIABLES = [
  { key: "angulo", label: "o que mostrar" },
  { key: "empresa", label: "empresa" },
  { key: "pessoa", label: "pessoa" },
  { key: "produtora", label: "produtora" },
  { key: "oportunidade", label: "oportunidade" },
];

type Values = Record<string, string>;

/** Textos do item: o que foi salvo, completado com o padrão do sistema. */
function textsOf(tab: CopyTab, value: string, meta?: Record<string, unknown>): Values {
  if (tab === "prospectSegment") {
    const base = DEFAULT_SEGMENTS[value] || DEFAULT_SEGMENTS.other;
    const saved = (meta?.copy || {}) as Partial<SegmentCopy>;
    return Object.fromEntries(SEGMENT_FIELDS.map((field) => [field.key, saved[field.key] || base[field.key]]));
  }
  const settings = { metaOf: () => meta };
  return { ...(tab === "prospectGoal" ? goalTexts(settings, value) : opportunityTexts(settings, value)) };
}

/** Edição de um item (área, oportunidade ou objetivo) com a mensagem pronta ao lado. Salva sozinho. */
export default function CopyEditor({ item, tab }: { item: OptionItem; tab: CopyTab }) {
  const { options, optionsOf, labelOf, upsertOption, fieldsOf } = useWorkspace();
  const { user } = useAuth();
  const producer = useCompanyName();
  const { data: products } = useAsyncData(() => resources.products.list(), []);
  const [values, setValues] = useState<Values>(() => textsOf(tab, item.value, item.meta));
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [channel, setChannel] = useState<ProspectChannel>("instagram");
  const [style, setStyle] = useState<ProspectStyle>("natural");
  const lastField = useRef<HTMLTextAreaElement | null>(null);

  // Salvamento automático: `meta` guarda a última versão (os pedidos vão em fila, um de cada vez).
  const meta = useRef<Record<string, unknown>>({ ...(item.meta || {}) });
  const timer = useRef<number | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);

  const send = useCallback(() => {
    timer.current = null;
    if (alive.current) setStatus("saving");
    queue.current = queue.current.then(async () => {
      try {
        upsertOption(await resources.options.update(item._id, { meta: meta.current }));
        if (alive.current && timer.current === null) {
          setError("");
          setStatus("saved");
        }
      } catch (err) {
        if (alive.current) {
          setError(apiError(err, "Não foi possível salvar."));
          setStatus("error");
        }
      }
    });
  }, [item._id, upsertOption]);

  const schedule = useCallback(
    (next: Record<string, unknown>, wait = 800) => {
      meta.current = next;
      if (timer.current !== null) window.clearTimeout(timer.current);
      setStatus("saving");
      timer.current = window.setTimeout(send, wait);
    },
    [send],
  );

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      // Trocou de item ou de tela no meio da espera: salva antes de sair.
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        send();
      }
    };
  }, [send]);

  function change(key: string, text: string) {
    const next = { ...values, [key]: text };
    setValues(next);
    schedule({ ...meta.current, [META_KEY[tab]]: next });
  }

  function insert(variable: string) {
    const field = lastField.current;
    const key = field?.name || fields[0].key;
    const text = values[key] || "";
    const at = field ? field.selectionStart : text.length;
    const end = field ? field.selectionEnd : text.length;
    change(key, `${text.slice(0, at)}{${variable}}${text.slice(end)}`);
    window.requestAnimationFrame(() => {
      if (!field) return;
      field.focus();
      field.setSelectionRange(at + variable.length + 2, at + variable.length + 2);
    });
  }

  async function restore() {
    if (!(await confirmDialog({ title: "Voltar ao texto padrão?", message: `Os textos que você escreveu para "${item.label}" serão substituídos.`, confirmLabel: "Restaurar" }))) return;
    const next = { ...meta.current };
    delete next[META_KEY[tab]];
    setValues(textsOf(tab, item.value));
    schedule(next, 0);
  }

  const fields = tab === "prospectSegment" ? SEGMENT_FIELDS : STYLES.map((option) => ({ key: option.id as string, label: option.label, hint: option.hint }));
  const customized = Boolean(item.meta?.[META_KEY[tab]]);
  const productId = typeof meta.current.productId === "string" ? meta.current.productId : "";
  const variables = [
    ...VARIABLES,
    ...(tab === "prospectOpportunity" && productId
      ? [
          { key: "produto", label: "produto" },
          { key: "descricao_produto", label: "descrição do produto" },
        ]
      : []),
    ...fieldsOf("prospecting").map((field) => ({ key: field.key, label: field.label.toLowerCase() })),
  ];

  const preview = useMemo(() => {
    const result = generateProspecting(
      {
        ...DEFAULT_PROSPECT,
        channel,
        company: "Empresa Exemplo",
        person: "Carla",
        observation: "",
        segment: tab === "prospectSegment" ? item.value : optionsOf("prospectSegment")[0]?.value || "other",
        opportunities: [tab === "prospectOpportunity" ? item.value : optionsOf("prospectOpportunity")[0]?.value || "unsure"],
        goal: tab === "prospectGoal" ? item.value : optionsOf("prospectGoal")[0]?.value || "start_conversation",
      },
      {
        senderName: user?.name || "",
        producer,
        labelOf,
        metaOf: (list, value) =>
          list === tab && value === item.value
            ? { ...(item.meta || {}), productId, [META_KEY[tab]]: values }
            : options.find((option) => option.list === list && option.value === value)?.meta,
        customText: {},
        productOf: (id) => products?.find((product) => product._id === id),
      },
    );
    return result.messages.find((message) => message.id === style) || result.messages[0];
  }, [channel, style, tab, item, values, productId, options, optionsOf, user?.name, producer, labelOf, products]);

  return (
    <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="card p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="min-w-0 truncate text-lg font-semibold text-charcoal">{item.label}</h2>
          <div className="flex items-center gap-3 text-xs" aria-live="polite">
            {status === "saving" ? <span className="text-charcoal/50">Salvando...</span> : null}
            {status === "saved" ? <span className="text-sage">Salvo</span> : null}
            {customized ? (
              <button type="button" className="font-medium text-charcoal/55 hover:text-charcoal hover:underline" onClick={() => void restore()}>
                Voltar ao padrão
              </button>
            ) : null}
          </div>
        </div>
        {status === "error" ? (
          <p role="alert" className="mb-4 text-sm text-burgundy">
            {error}{" "}
            <button type="button" className="font-semibold underline" onClick={() => schedule(meta.current, 0)}>
              Tentar de novo
            </button>
          </p>
        ) : null}

        {tab === "prospectOpportunity" ? (
          <div className="mb-5 max-w-sm">
            <p className="mb-1 text-[13px] font-semibold text-charcoal">Produto ligado (opcional)</p>
            <Select
              value={productId}
              placeholder="Nenhum produto"
              options={[{ value: "", label: "Nenhum produto" }, ...(products || []).map((product) => ({ value: product._id, label: product.name }))]}
              onChange={(next) => schedule({ ...meta.current, productId: next }, 0)}
            />
          </div>
        ) : null}

        <div className="grid gap-4">
          {fields.map((field) => (
            <label key={field.key} className="block">
              <span className="block text-[13px] font-semibold text-charcoal">{field.label}</span>
              <span className="mb-1.5 block text-xs text-charcoal/50">{field.hint}</span>
              <textarea
                name={field.key}
                rows={2}
                className="input-search min-h-[64px] resize-y [field-sizing:content]"
                value={values[field.key] || ""}
                onFocus={(event) => (lastField.current = event.currentTarget)}
                onChange={(event) => change(field.key, event.target.value)}
              />
            </label>
          ))}
        </div>

        {/* Nas áreas os textos entram como estão; as variáveis valem para oportunidades e objetivos. */}
        {tab !== "prospectSegment" ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-charcoal/50">Inserir no texto:</span>
            {variables.map((variable) => (
              <button
                key={variable.key}
                type="button"
                title={`{${variable.key}}`}
                className="rounded-full border border-charcoal/10 px-2.5 py-1 text-xs text-charcoal/75 transition hover:border-charcoal/25 hover:text-charcoal"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(variable.key)}
              >
                {variable.label}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="card p-5 2xl:sticky 2xl:top-4" aria-label="Prévia da mensagem">
        <h3 className="mb-3 text-sm font-semibold text-charcoal">Como a mensagem fica</h3>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Select value={channel} onChange={(next) => setChannel(next as ProspectChannel)} options={Object.entries(CHANNEL_LABELS).map(([value, label]) => ({ value, label }))} placeholder="Canal" />
          <Select value={style} onChange={(next) => setStyle(next as ProspectStyle)} options={STYLES.map((option) => ({ value: option.id, label: option.label }))} placeholder="Estilo" />
        </div>
        {preview?.subject ? <p className="mb-2 text-sm text-charcoal/70">Assunto: {preview.subject}</p> : null}
        <p className="card-muted whitespace-pre-line px-4 py-3 text-sm leading-6 text-charcoal">{preview?.text}</p>
      </section>
    </div>
  );
}
