import { maskCurrencyBRL, todayISO } from "@/utils/format";
import { isUploadedVideoUrl } from "./video";

export type ProposalTemplate = "dark" | "light" | "editorial" | "studio" | "bold";
export type InvestmentMode = "single" | "packages";
export type PackagesLayout = "grid" | "separate";
export type Billing = "mensal" | "único" | "por projeto" | "por diária" | "trimestral";

export interface Metric {
  value: string;
  label: string;
}

/** De onde vem o vídeo: link do Google Drive ou arquivo enviado ao servidor (Cloudinary). */
export type PortfolioSource = "drive" | "upload";

export interface PortfolioItem {
  id: string;
  /** Link do Drive ou, quando enviado, o link original do vídeo no Cloudinary. */
  url: string;
  title: string;
  description: string;
  /** Itens antigos não têm: vale "drive". */
  source?: PortfolioSource;
  /** Id do vídeo no Cloudinary (só nos enviados). */
  publicId?: string;
  /** Tamanho do arquivo enviado, em bytes. */
  bytes?: number;
}

export interface ProposalPackage {
  id: string;
  name: string;
  title: string;
  description: string;
  items: string[];
  value: string;
  payment: string;
  note: string;
}

/** Seções fixas da proposta que podem ser reordenadas e ligadas/desligadas (a capa é sempre a primeira). */
export type SectionKey = "company" | "structure" | "experience" | "objectives" | "portfolio" | "investment" | "closing";

export const SECTION_KEYS: SectionKey[] = ["company", "structure", "experience", "objectives", "portfolio", "investment", "closing"];

export const SECTION_TITLES: Record<SectionKey, string> = {
  company: "Sua empresa",
  structure: "Estrutura",
  experience: "Clientes/experiência",
  objectives: "Objetivo",
  portfolio: "Portfólio",
  investment: "Investimento",
  closing: "Fechamento",
};

/** Estilos de bloco livre (página extra criada pelo usuário). */
export type CustomBlockStyle = "text" | "highlight" | "list" | "image";

export const CUSTOM_BLOCK_STYLES: { value: CustomBlockStyle; title: string; description: string }[] = [
  { value: "text", title: "Texto", description: "Título e parágrafos (ex.: sobre o projeto, metodologia)." },
  { value: "highlight", title: "Destaque", description: "Uma frase grande, citação ou depoimento." },
  { value: "list", title: "Lista", description: "Título e itens (ex.: etapas, entregáveis, cronograma)." },
  { value: "image", title: "Imagem", description: "Foto grande com título e legenda." },
];

/** Recorte da foto: preenche o espaço cortando as bordas ou mostra a foto inteira. */
export type ImageFit = "cover" | "contain";
export type ImageAlign = "left" | "center" | "right";

/**
 * Como uma foto aparece na proposta. Documentos antigos não têm: valem os padrões
 * (`width: 0` = tamanho automático do layout, `cover`, centro), que reproduzem o visual de antes.
 */
export interface ImageDisplay {
  /** Largura em % da área de conteúdo (20–100). 0 = automático. */
  width: number;
  fit: ImageFit;
  /** Nos blocos de imagem: posição da foto na linha. Na galeria: o lado mantido no recorte. */
  align: ImageAlign;
}

export const DEFAULT_IMAGE_DISPLAY: ImageDisplay = { width: 0, fit: "cover", align: "center" };

export const IMAGE_WIDTH_PRESETS: { value: number; label: string; title: string }[] = [
  { value: 0, label: "Auto", title: "Tamanho automático do layout" },
  { value: 33, label: "P", title: "Pequena (1/3 da largura)" },
  { value: 50, label: "M", title: "Média (metade da largura)" },
  { value: 75, label: "G", title: "Grande (3/4 da largura)" },
  { value: 100, label: "Largura total", title: "Ocupa toda a largura" },
];

export const IMAGE_MIN_WIDTH = 20;

/** Escala da logo em % do tamanho padrão. */
export const LOGO_SCALE_MIN = 50;
export const LOGO_SCALE_MAX = 250;

export interface CustomBlock {
  id: string;
  style: CustomBlockStyle;
  /** Texto pequeno acima do título (ex.: "Metodologia"). */
  kicker: string;
  title: string;
  text: string;
  items: string[];
  image: string;
  /** Tamanho, recorte e alinhamento da imagem (estilo "Imagem"). */
  imageDisplay: ImageDisplay;
}

/** Ordem das páginas depois da capa: chaves de `SectionKey` ou `custom:<id>` dos blocos livres. */
export interface ProposalLayout {
  order: string[];
  /** Seções desligadas (Estrutura e Experiência também respeitam o `enabled` delas). */
  hidden: SectionKey[];
}

export const customKey = (id: string) => `custom:${id}`;

export interface ProposalData {
  company: {
    name: string;
    logo: string;
    site: string;
    instagram: string;
    whatsapp: string;
    tagline: string;
    metrics: Metric[];
    /** Tamanho da logo em % do padrão (100 = como antes). */
    logoScale: number;
  };
  client: { name: string; company: string; title: string; date: string; validity: string };
  structure: {
    enabled: boolean;
    title: string;
    images: string[];
    /** Ajustes de cada foto, na mesma ordem de `images`. */
    imageDisplays: ImageDisplay[];
  };
  experience: { enabled: boolean; number: string; description: string; title: string; text: string };
  objectives: { title: string; items: string[] };
  portfolioIntro: { eyebrow: string; title: string; text: string };
  portfolio: PortfolioItem[];
  investment: {
    mode: InvestmentMode;
    packagesLayout: PackagesLayout;
    single: {
      name: string;
      description: string;
      items: string[];
      value: string;
      billing: Billing;
      payment: string;
      note: string;
    };
    packages: ProposalPackage[];
  };
  closing: { call: string; company: string; site: string; contact: string };
  identity: { template: ProposalTemplate; color: string; titleFont: string; bodyFont: string };
  /** Ordem e visibilidade das páginas. */
  layout: ProposalLayout;
  /** Páginas livres criadas pelo usuário (texto, destaque, lista, imagem). */
  customBlocks: CustomBlock[];
  /** Negociação do CRM de onde a proposta saiu (vazio = avulsa). */
  leadId: string;
}

export const MAX_STRUCTURE_IMAGES = 6;
export const LOGO_MAX_WIDTH = 600;
export const STRUCTURE_MAX_WIDTH = 1400;
export const IMAGE_QUALITY = 0.8;
/** Acima disso o documento salvo fica pesado para o servidor. */
export const SIZE_WARNING_BYTES = 3.5 * 1024 * 1024;

export const BILLING_OPTIONS: { value: Billing; label: string }[] = [
  { value: "mensal", label: "Mensal" },
  { value: "único", label: "Pagamento único" },
  { value: "por projeto", label: "Por projeto" },
  { value: "por diária", label: "Por diária" },
  { value: "trimestral", label: "Trimestral" },
];

export const BILLING_SUFFIX: Record<Billing, string> = {
  mensal: "/ mês",
  único: "pagamento único",
  "por projeto": "por projeto",
  "por diária": "por diária",
  trimestral: "/ trimestre",
};

export const TEMPLATE_OPTIONS: { value: ProposalTemplate; title: string; description: string; badge?: string }[] = [
  { value: "dark", title: "01 — Dark Premium", description: "Premium, alto contraste.", badge: "Principal" },
  { value: "light", title: "02 — Minimal Light", description: "Claro, muito espaço negativo." },
  { value: "editorial", title: "03 — Editorial", description: "Assimétrico, tipográfico." },
  { value: "studio", title: "04 — Studio", description: "Técnico, modular." },
  { value: "bold", title: "05 — Bold", description: "Blocos de cor, tipografia forte." },
];

export const TEMPLATE_NAMES: Record<ProposalTemplate, string> = {
  dark: "Dark Premium",
  light: "Minimal Light",
  editorial: "Editorial",
  studio: "Studio",
  bold: "Bold",
};

interface FontSpec {
  /** Pesos disponíveis no Google Fonts (pedir um peso inexistente quebra o CSS inteiro). */
  weights: number[];
  kind: "sans" | "serif" | "display-serif";
  fallback: string;
}

export const TITLE_FONTS: Record<string, FontSpec> = {
  Manrope: { weights: [400, 500, 600, 700, 800], kind: "sans", fallback: "sans-serif" },
  Montserrat: { weights: [400, 500, 600, 700, 800, 900], kind: "sans", fallback: "sans-serif" },
  "Playfair Display": { weights: [400, 500, 600, 700, 800, 900], kind: "display-serif", fallback: "serif" },
  "Space Grotesk": { weights: [400, 500, 600, 700], kind: "sans", fallback: "sans-serif" },
  "DM Serif Display": { weights: [400], kind: "display-serif", fallback: "serif" },
};

export const BODY_FONTS: Record<string, FontSpec> = {
  Inter: { weights: [400, 500, 600, 700], kind: "sans", fallback: "sans-serif" },
  "DM Sans": { weights: [400, 500, 600, 700], kind: "sans", fallback: "sans-serif" },
  Lora: { weights: [400, 500, 600, 700], kind: "serif", fallback: "serif" },
  "IBM Plex Sans": { weights: [400, 500, 600, 700], kind: "sans", fallback: "sans-serif" },
};

/** Pares legíveis: título serifado de display pede texto sem serifa. */
export function bodyFontsFor(titleFont: string): string[] {
  const title = TITLE_FONTS[titleFont];
  return Object.keys(BODY_FONTS).filter((body) => !(title?.kind === "display-serif" && BODY_FONTS[body].kind === "serif"));
}

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Converte um valor numérico em texto "R$ 4.233,60" (sem espaço não separável). */
export function moneyText(value: number) {
  return `R$ ${maskCurrencyBRL(value)}`;
}

/** "R$ 4.233,60" → "4.233,60" (o formato do MoneyInput). */
export function moneyInputValue(text: string) {
  return (text || "").replace(/^R\$\s*/, "").trim();
}

export function moneyFromInput(masked: string) {
  return masked ? `R$ ${masked}` : "R$ 0,00";
}

export function defaultPackages(): ProposalPackage[] {
  return [
    {
      id: uid(),
      name: "Plano 01",
      title: "4 Reels",
      description: "Meia diária de produção.",
      items: ["Planejamento", "Captação", "Edição"],
      value: "R$ 0,00",
      payment: "",
      note: "",
    },
    {
      id: uid(),
      name: "Plano 02",
      title: "8 Reels",
      description: "Uma diária completa de produção.",
      items: ["Planejamento", "Captação", "Edição", "Roteiro dos vídeos"],
      value: "R$ 0,00",
      payment: "",
      note: "",
    },
  ];
}

export function defaultData(): ProposalData {
  return {
    company: {
      name: "",
      logo: "",
      site: "",
      instagram: "",
      whatsapp: "",
      tagline: "Focados em criação de conteúdo para as redes sociais.",
      metrics: [
        { value: "4 anos", label: "no mercado" },
        { value: "+10 anos", label: "de experiência na área" },
      ],
      logoScale: 100,
    },
    client: { name: "", company: "", title: "Proposta Comercial", date: todayISO(), validity: "7 dias" },
    structure: { enabled: true, title: "Nosso escritório", images: [], imageDisplays: [] },
    experience: {
      enabled: true,
      number: "+30",
      description: "parceiros ativos.",
      title: "Empresas que confiam no nosso trabalho.",
      text: "",
    },
    objectives: {
      title: "Implementar o nosso método na sua empresa para:",
      items: [
        "Gerar autoridade.",
        "Atrair novos clientes.",
        "Valorizar os atuais.",
        "Criar constância.",
        "Melhorar a comunicação.",
        "Produzir sem improviso.",
      ],
    },
    portfolioIntro: {
      eyebrow: "Trabalhos selecionados",
      title: "Produção audiovisual",
      text: "Uma seleção de trabalhos que representam nossa entrega.",
    },
    portfolio: [],
    investment: {
      mode: "single",
      packagesLayout: "grid",
      single: {
        name: "Produção de Conteúdo",
        description: "",
        items: ["Planejamento e alinhamento", "Captação de vídeo", "Edição e entrega"],
        value: "R$ 0,00",
        billing: "mensal",
        payment: "",
        note: "",
      },
      packages: defaultPackages(),
    },
    closing: {
      call: "Vamos produzir conteúdos que façam a empresa ser lembrada?",
      company: "",
      site: "",
      contact: "",
    },
    identity: { template: "dark", color: "#F43700", titleFont: "Manrope", bodyFont: "Inter" },
    layout: { order: [...SECTION_KEYS], hidden: [] },
    customBlocks: [],
    leadId: "",
  };
}

export function newCustomBlock(style: CustomBlockStyle): CustomBlock {
  const base = { id: uid(), style, kicker: "", title: "", text: "", items: [] as string[], image: "", imageDisplay: { ...DEFAULT_IMAGE_DISPLAY } };
  if (style === "text") return { ...base, kicker: "Sobre o projeto", title: "Como vamos trabalhar", text: "Descreva aqui o projeto, a metodologia ou qualquer informação extra." };
  if (style === "highlight") return { ...base, title: "“Uma frase que resume a parceria.”", text: "Nome do cliente · Empresa" };
  if (style === "list") return { ...base, kicker: "Etapas", title: "Cronograma", items: ["Reunião de alinhamento", "Roteiro e pré-produção", "Gravação", "Edição e entrega"] };
  return { ...base, kicker: "Bastidores", title: "Um título para a imagem", text: "" };
}

/** Ordem saneada: só chaves conhecidas, sem repetição; seções/blocos que faltarem entram no lugar padrão. */
export function normalizeOrder(order: unknown, blocks: CustomBlock[]): string[] {
  const valid = new Set<string>([...SECTION_KEYS, ...blocks.map((block) => customKey(block.id))]);
  const out: string[] = [];
  (Array.isArray(order) ? order : []).forEach((key) => {
    if (typeof key === "string" && valid.has(key) && !out.includes(key)) out.push(key);
  });
  SECTION_KEYS.forEach((key, index) => {
    if (out.includes(key)) return;
    // Entra antes da próxima seção padrão que já está na lista.
    const nextKnown = SECTION_KEYS.slice(index + 1).find((next) => out.includes(next));
    const at = nextKnown ? out.indexOf(nextKnown) : out.length;
    out.splice(at, 0, key);
  });
  blocks.forEach((block) => {
    const key = customKey(block.id);
    if (out.includes(key)) return;
    const closing = out.indexOf("closing");
    out.splice(closing >= 0 ? closing : out.length, 0, key);
  });
  return out;
}

/** A seção aparece na proposta? */
export function sectionVisible(data: ProposalData, key: SectionKey): boolean {
  if (data.layout.hidden.includes(key)) return false;
  if (key === "structure") return data.structure.enabled;
  if (key === "experience") return data.experience.enabled;
  return true;
}

type Loose = Record<string, unknown>;

function num(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value))) : fallback;
}

/** Ajustes de imagem saneados (ausentes ou inválidos = padrão). */
export function normalizeImageDisplay(value: unknown): ImageDisplay {
  const raw = obj(value);
  const width = num(raw.width, 0, 0, 100);
  return {
    width: width && width < IMAGE_MIN_WIDTH ? IMAGE_MIN_WIDTH : width,
    fit: oneOf(raw.fit, ["cover", "contain"] as const, "cover"),
    align: oneOf(raw.align, ["left", "center", "right"] as const, "center"),
  };
}

function obj(value: unknown): Loose {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Loose) : {};
}

function str(value: unknown, fallback: string) {
  return typeof value === "string" ? value : fallback;
}

function bool(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function strList(value: unknown, fallback: string[]) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

/** Mescla um documento salvo (talvez antigo/incompleto) com os valores padrão. */
export function normalize(partial: Partial<ProposalData>): ProposalData {
  const d = defaultData();
  const p = obj(partial);
  const company = obj(p.company);
  const client = obj(p.client);
  const structure = obj(p.structure);
  const experience = obj(p.experience);
  const objectives = obj(p.objectives);
  const intro = obj(p.portfolioIntro);
  const investment = obj(p.investment);
  const single = obj(investment.single);
  const closing = obj(p.closing);
  const identity = obj(p.identity);

  const layout = obj(p.layout);
  const customBlocks: CustomBlock[] = (Array.isArray(p.customBlocks) ? p.customBlocks : []).slice(0, 30).map((raw) => {
    const block = obj(raw);
    return {
      id: str(block.id, "") || uid(),
      style: oneOf(block.style, CUSTOM_BLOCK_STYLES.map((item) => item.value), "text"),
      kicker: str(block.kicker, ""),
      title: str(block.title, ""),
      text: str(block.text, ""),
      items: strList(block.items, []),
      image: str(block.image, ""),
      imageDisplay: normalizeImageDisplay(block.imageDisplay),
    };
  });
  const structureImages = strList(structure.images, []).slice(0, MAX_STRUCTURE_IMAGES);
  const hidden = strList(layout.hidden, []).filter((key): key is SectionKey => (SECTION_KEYS as string[]).includes(key));

  const titleFont = oneOf(identity.titleFont, Object.keys(TITLE_FONTS), d.identity.titleFont);
  const allowedBody = bodyFontsFor(titleFont);
  const bodyFont = oneOf(identity.bodyFont, allowedBody, allowedBody[0]);

  return {
    company: {
      name: str(company.name, d.company.name),
      logo: str(company.logo, ""),
      site: str(company.site, ""),
      instagram: str(company.instagram, ""),
      whatsapp: str(company.whatsapp, ""),
      tagline: str(company.tagline, d.company.tagline),
      metrics: Array.isArray(company.metrics)
        ? company.metrics.map((m) => ({ value: str(obj(m).value, ""), label: str(obj(m).label, "") }))
        : d.company.metrics,
      logoScale: num(company.logoScale, 100, LOGO_SCALE_MIN, LOGO_SCALE_MAX),
    },
    client: {
      name: str(client.name, ""),
      company: str(client.company, ""),
      title: str(client.title, d.client.title),
      date: str(client.date, d.client.date),
      validity: str(client.validity, d.client.validity),
    },
    structure: {
      enabled: bool(structure.enabled, true),
      title: str(structure.title, d.structure.title),
      images: structureImages,
      imageDisplays: structureImages.map((_, index) =>
        normalizeImageDisplay(Array.isArray(structure.imageDisplays) ? structure.imageDisplays[index] : undefined),
      ),
    },
    experience: {
      enabled: bool(experience.enabled, true),
      number: str(experience.number, d.experience.number),
      description: str(experience.description, d.experience.description),
      title: str(experience.title, d.experience.title),
      text: str(experience.text, ""),
    },
    objectives: {
      title: str(objectives.title, d.objectives.title),
      items: strList(objectives.items, d.objectives.items),
    },
    portfolioIntro: {
      eyebrow: str(intro.eyebrow, d.portfolioIntro.eyebrow),
      title: str(intro.title, d.portfolioIntro.title),
      text: str(intro.text, d.portfolioIntro.text),
    },
    portfolio: Array.isArray(p.portfolio)
      ? p.portfolio.map((raw) => {
          const item = obj(raw);
          const url = str(item.url, "");
          // Só conta como enviado se o link for um vídeo do Cloudinary; o resto segue como Drive.
          const uploaded = isUploadedVideoUrl(url);
          return {
            id: str(item.id, "") || uid(),
            url,
            title: str(item.title, ""),
            description: str(item.description, ""),
            source: uploaded ? ("upload" as const) : ("drive" as const),
            publicId: uploaded ? str(item.publicId, "") : "",
            bytes: uploaded && typeof item.bytes === "number" ? item.bytes : 0,
          };
        })
      : [],
    investment: {
      mode: oneOf(investment.mode, ["single", "packages"] as const, "single"),
      packagesLayout: oneOf(investment.packagesLayout, ["grid", "separate"] as const, "grid"),
      single: {
        name: str(single.name, d.investment.single.name),
        description: str(single.description, ""),
        items: strList(single.items, d.investment.single.items),
        value: str(single.value, d.investment.single.value),
        billing: oneOf(single.billing, BILLING_OPTIONS.map((o) => o.value), "mensal"),
        payment: str(single.payment, ""),
        note: str(single.note, ""),
      },
      packages: Array.isArray(investment.packages)
        ? investment.packages.map((raw, index) => {
            const pkg = obj(raw);
            return {
              id: str(pkg.id, "") || uid(),
              name: str(pkg.name, `Plano ${String(index + 1).padStart(2, "0")}`),
              title: str(pkg.title, ""),
              description: str(pkg.description, ""),
              items: strList(pkg.items, []),
              value: str(pkg.value, "R$ 0,00"),
              payment: str(pkg.payment, ""),
              note: str(pkg.note, ""),
            };
          })
        : d.investment.packages,
    },
    closing: {
      call: str(closing.call, d.closing.call),
      company: str(closing.company, ""),
      site: str(closing.site, ""),
      contact: str(closing.contact, ""),
    },
    identity: {
      template: oneOf(identity.template, TEMPLATE_OPTIONS.map((o) => o.value), "dark"),
      color: /^#[0-9a-f]{6}$/i.test(str(identity.color, "")) ? str(identity.color, "") : d.identity.color,
      titleFont,
      bodyFont,
    },
    layout: { order: normalizeOrder(layout.order, customBlocks), hidden },
    customBlocks,
    leadId: /^[a-f0-9]{24}$/.test(str(p.leadId, "")) ? str(p.leadId, "") : "",
  };
}

export function titleOf(data: ProposalData) {
  return data.client.company.trim() || data.client.name.trim() || "Proposta sem nome";
}

/** Tamanho aproximado do documento salvo, em bytes. */
export function approximateSize(data: ProposalData) {
  return JSON.stringify(data).length;
}
