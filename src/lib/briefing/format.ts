import { escapeHtml } from "@/utils/document";
import { formatDateOnly } from "@/utils/format";
import type { BriefingData } from "./model";
import { BRIEFING_TEMPLATES } from "./templates";

export const EMPTY_LABEL = "Não informado";

export interface BriefingItem {
  label: string;
  value: string;
  long?: boolean;
  /** Entra no contador de campos preenchidos. */
  counted?: boolean;
}

export interface BriefingBlock {
  title: string;
  items: BriefingItem[];
}

export interface BriefingSummary {
  title: string;
  typeLabel: string;
  blocks: BriefingBlock[];
  filled: number;
  total: number;
}

const item = (label: string, value: string, long = false): BriefingItem => ({ label, value: value.trim(), long, counted: true });

/** Organiza o briefing em blocos para o preview, o texto e o PDF. */
export function buildBriefing(data: BriefingData): BriefingSummary {
  const template = BRIEFING_TEMPLATES[data.type];
  const specific = data.specific[data.type] || {};

  const blocks: BriefingBlock[] = [
    {
      title: "Projeto",
      items: [
        { label: "Tipo de projeto", value: template.title, counted: false },
        item("Cliente", data.client.clientName),
        item("Projeto", data.client.projectName),
        item("Contato responsável", data.client.contact),
        item("WhatsApp / e-mail", data.client.channel),
      ],
    },
    {
      title: "Objetivo",
      items: [item("Objetivo principal", data.goal.mainGoal, true), item("Público que queremos atingir", data.goal.audience, true)],
    },
    {
      title: template.sectionTitle,
      items: template.fields.map((field) =>
        item(field.label, field.kind === "date" ? formatDateOnly(specific[field.key]) : specific[field.key] || "", field.kind === "textarea"),
      ),
    },
    ...(data.customFields.length
      ? [
          {
            title: "Campos adicionais",
            items: data.customFields.map((field) =>
              item(field.label.trim() || "Campo sem nome", field.type === "date" ? formatDateOnly(field.value) : field.value, field.type === "textarea"),
            ),
          },
        ]
      : []),
    {
      title: "Produção",
      items: [
        item("Data da gravação", formatDateOnly(data.production.date)),
        item("Horário", data.production.time),
        item("Local", data.production.location, true),
        item("Informações da gravação", data.production.notes, true),
      ],
    },
    {
      title: "Direção criativa",
      items: [
        item("Referências", data.creative.references, true),
        item("O que devemos evitar", data.creative.avoid, true),
        item("Observações importantes", data.creative.notes, true),
      ],
    },
    {
      title: "Entrega",
      items: [
        item("Formato principal", data.delivery.format),
        item("Prazo final", formatDateOnly(data.delivery.deadline)),
        item("Número de revisões", data.delivery.revisions),
        item("Canal de publicação", data.delivery.channel),
        {
          label: "Autorização de portfólio",
          value: data.delivery.portfolio ? "Confirmar autorização" : "Não solicitada",
          counted: false,
        },
      ],
    },
  ];

  const counted = blocks.flatMap((block) => block.items.filter((entry) => entry.counted));
  return {
    title: data.client.projectName.trim() || data.client.clientName.trim() || "Briefing de produção",
    typeLabel: template.title,
    blocks,
    filled: counted.filter((entry) => entry.value).length,
    total: counted.length,
  };
}

export function briefingToText(summary: BriefingSummary): string {
  const lines = ["BRIEFING DE PRODUÇÃO", summary.title, ""];
  summary.blocks.forEach((block) => {
    lines.push(block.title.toUpperCase());
    block.items.forEach((entry) => {
      const value = entry.value || EMPTY_LABEL;
      if (entry.long && value.includes("\n")) lines.push(`• ${entry.label}:`, ...value.split("\n").map((line) => `  ${line}`));
      else lines.push(`• ${entry.label}: ${value}`);
    });
    lines.push("");
  });
  return lines.join("\n").trim();
}

export interface BriefingBrand {
  /** Cor principal (#RRGGBB). */
  color: string;
  /** Logo em data URL (vazio = sem logo). */
  logo: string;
  companyName: string;
}

export function briefingToHtml(summary: BriefingSummary, brand: BriefingBrand): string {
  const value = (text: string) =>
    text ? escapeHtml(text).replace(/\n/g, "<br />") : `<span class="empty">${EMPTY_LABEL}</span>`;

  return `
    <header>
      ${brand.logo ? `<img class="logo" src="${brand.logo}" alt="" />` : ""}
      <p class="eyebrow">Briefing de produção · ${escapeHtml(summary.typeLabel)}</p>
      <h1>${escapeHtml(summary.title)}</h1>
      <p class="progress">Campos preenchidos: ${summary.filled} / ${summary.total}</p>
    </header>
    ${summary.blocks
      .map(
        (block) => `
      <section>
        <h2>${escapeHtml(block.title)}</h2>
        <div class="items">
          ${block.items
            .map((entry) => `<div class="item"><p class="label">${escapeHtml(entry.label)}</p><div class="value">${value(entry.value)}</div></div>`)
            .join("")}
        </div>
      </section>`,
      )
      .join("")}
    <footer>${escapeHtml(brand.companyName)} · documento de uso interno da produção.</footer>`;
}

/** CSS do PDF com a cor escolhida no briefing. */
export function briefingPrintCss(color: string) {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#111111";
  return `
  @page { size: A4; margin: 22mm 24mm; }
  body { line-height: 1.6; }
  /* Na tela (antes de salvar), o documento fica centralizado com respiro nas laterais. */
  @media screen { body { max-width: 720px; margin: 48px auto; padding: 0 40px; } }
  header { border-bottom: 3px solid ${safe}; padding-bottom: 20px; margin-bottom: 12px; }
  .logo { display: block; max-height: 48px; max-width: 180px; object-fit: contain; margin: 0 0 18px; }
  .eyebrow { font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: ${safe}; margin: 0 0 8px; text-align: left; }
  h1 { text-align: left; font-size: 28px; line-height: 1.2; letter-spacing: -0.01em; margin: 0 0 8px; }
  .progress { font-size: 11px; color: #777; margin: 0; text-align: left; }
  section { break-inside: avoid; margin-top: 36px; }
  h2 { font-size: 15px; letter-spacing: .02em; color: #111; margin: 0 0 14px; padding-bottom: 8px; border-bottom: 1px solid #e6e8ec; }
  h2::before { content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 2px; background: ${safe}; margin-right: 8px; vertical-align: 1px; }
  .items { display: grid; gap: 16px; padding-left: 16px; }
  .item { break-inside: avoid; }
  .label { margin: 0 0 3px; font-size: 10.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #8a8f98; }
  .value { font-size: 13px; color: #1a1a1a; white-space: pre-line; }
  .empty { color: #b3b3b3; font-style: italic; }
  footer { margin-top: 44px; padding-top: 14px; border-top: 1px solid #eee; font-size: 10px; color: #999; text-align: center; }
`;
}
