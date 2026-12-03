import { extractDriveId } from "./drive";
import { sectionVisible, type CustomBlock, type PortfolioItem, type ProposalData, type SectionKey } from "./model";
import { isUploadedVideoUrl } from "./video";

export interface PortfolioVideo extends PortfolioItem {
  driveId: string;
  number: number;
}

/**
 * Seções da proposta (landing page): a capa e depois uma seção por item de "Páginas e blocos".
 * O portfólio reúne todos os vídeos e o investimento todos os pacotes numa seção só.
 */
export type ProposalPage =
  | { kind: "cover" }
  | { kind: "company" }
  | { kind: "structure" }
  | { kind: "experience" }
  | { kind: "objectives" }
  | { kind: "portfolio"; videos: PortfolioVideo[] }
  | { kind: "investment" }
  | { kind: "custom"; block: CustomBlock }
  | { kind: "closing" };

export type PageKind = ProposalPage["kind"];

/** Etapa do editor (1–11) responsável por cada seção. */
export const PAGE_STEP: Record<PageKind, number> = {
  cover: 1,
  company: 2,
  structure: 3,
  experience: 4,
  objectives: 5,
  portfolio: 6,
  investment: 7,
  closing: 8,
  custom: 9,
};

export const PAGE_LABELS: Record<PageKind, string> = {
  cover: "Capa",
  company: "Sua empresa",
  structure: "Estrutura",
  experience: "Experiência",
  objectives: "Objetivo",
  portfolio: "Portfólio",
  investment: "Investimento",
  custom: "Bloco livre",
  closing: "Fechamento",
};

export function validVideos(data: ProposalData): PortfolioVideo[] {
  const out: PortfolioVideo[] = [];
  data.portfolio.forEach((item) => {
    // Vídeo enviado ao servidor não tem driveId (fica "").
    const driveId = extractDriveId(item.url);
    if (driveId || isUploadedVideoUrl(item.url)) out.push({ ...item, driveId: driveId || "", number: out.length + 1 });
  });
  return out;
}

/** Sequência de seções da proposta: a capa e depois a ordem escolhida em "Páginas e blocos". */
export function buildPages(data: ProposalData): ProposalPage[] {
  const pages: ProposalPage[] = [{ kind: "cover" }];
  const blocks = new Map(data.customBlocks.map((block) => [`custom:${block.id}`, block]));

  data.layout.order.forEach((key) => {
    const block = blocks.get(key);
    if (block) {
      pages.push({ kind: "custom", block });
      return;
    }
    const section = key as SectionKey;
    if (!sectionVisible(data, section)) return;
    if (section === "portfolio") pages.push({ kind: "portfolio", videos: validVideos(data) });
    else pages.push({ kind: section });
  });
  return pages;
}

/** Primeira página que corresponde à etapa; se a etapa não gera página, a anterior mais próxima. */
export function pageIndexForStep(pages: ProposalPage[], step: number): number | null {
  if (step >= 10) return null;
  const exact = pages.findIndex((page) => PAGE_STEP[page.kind] === step);
  if (exact >= 0) return exact;
  let best = 0;
  pages.forEach((page, index) => {
    if (PAGE_STEP[page.kind] < step) best = index;
  });
  return best;
}

/** Seção do layout ("company", "portfolio", "custom:<id>"...) a que a página pertence. */
export function layoutKeyOf(page: ProposalPage): string {
  if (page.kind === "custom") return `custom:${page.block.id}`;
  return page.kind;
}
