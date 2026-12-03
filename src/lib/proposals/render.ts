import { escapeHtml, slugify } from "@/utils/document";
import { driveThumbnail } from "./drive";
import { isUploadedVideoUrl, videoPlaybackUrl, videoPosterUrl } from "./video";
import {
  BILLING_SUFFIX,
  BODY_FONTS,
  DEFAULT_IMAGE_DISPLAY,
  TITLE_FONTS,
  type CustomBlock,
  type ImageDisplay,
  type ProposalData,
  type ProposalPackage,
  type ProposalTemplate,
} from "./model";
import { buildPages, type PortfolioVideo, type ProposalPage } from "./pages";
import { BASE_CSS, TEMPLATE_CSS } from "./styles";

export interface RenderOptions {
  /** Modo prévia dentro do editor: controlado via postMessage (seção atual ↔ etapa do editor). */
  embed?: boolean;
  /** Seção inicial (0-based) para onde a página rola ao abrir. */
  start?: number;
  /** Posição de rolagem (px) para restaurar ao refazer a prévia; tem prioridade sobre `start`. */
  scrollY?: number;
  /**
   * Botões "Aceitar proposta" (topo fixo, investimento, final e barra fixa no celular).
   * Os cliques viram postMessage `noma-proposal-accept` para a página que embute a proposta.
   */
  cta?: boolean;
}

const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** Peso de título pretendido por template (limitado ao que a fonte oferece). */
const TEMPLATE_TITLE_WEIGHT: Record<ProposalTemplate, number> = {
  dark: 800,
  light: 500,
  editorial: 500,
  studio: 600,
  bold: 900,
};

/** Bold: cada seção ganha um esquema de cor (a = cor da marca, k = preto, w = branco). */
const SCHEME_BOLD: Record<ProposalPage["kind"], "a" | "k" | "w"> = {
  cover: "a",
  company: "w",
  structure: "k",
  experience: "a",
  objectives: "k",
  portfolio: "w",
  investment: "k",
  custom: "w",
  closing: "a",
};

const CHECK_SVG =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
/** Player de vídeo enviado ao servidor (no lugar do iframe do Drive). */
const PLAYER_VIDEO_CSS =
  ".pl-box video{display:none;width:100%;height:100%;border-radius:12px;background:#000;object-fit:contain}.pl-box.is-upload video{display:block}.pl-box.is-upload iframe{display:none}";
const PLAY_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/></svg>';

// ——— utilidades ———

function e(value: string | undefined | null) {
  return escapeHtml(value || "");
}

/** Texto com quebras de linha preservadas. */
function nl(value: string | undefined | null) {
  return e(value).replace(/\r?\n/g, "<br>");
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Fator de redução de fonte para textos longos (1 = tamanho cheio). Na landing o texto quebra linha, então reduz menos. */
function fit(text: string, idealChars: number, min = 0.42) {
  const len = (text || "").trim().length;
  if (len <= idealChars) return 1;
  return Math.max(Math.max(min, 0.6), Math.sqrt(idealChars / len));
}

function fitLinear(text: string, idealChars: number, min = 0.35) {
  const len = (text || "").trim().length;
  if (len <= idealChars) return 1;
  return Math.max(min, idealChars / len);
}

function styleVar(name: string, value: number) {
  return value < 1 ? ` style="${name}:${value.toFixed(3)}"` : "";
}

function longDate(iso: string) {
  const [y, m, d] = (iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
}

/** Imagem embutida (data URL) ou enviada ao servidor (https, ex.: Cloudinary); o resto é descartado. */
function safeImage(src: string) {
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(src || "")) return src;
  return /^https:\/\/[^\s"'<>\\]+$/i.test(src || "") ? e(src) : "";
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "F43700";
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]) {
  const ch = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function mix(rgb: [number, number, number], target: number, amount: number) {
  const out = rgb.map((c) => Math.round(c + (target - c) * amount));
  return `rgb(${out.join(",")})`;
}

function moneyHtml(value: string) {
  const text = (value || "").trim() || "R$ 0,00";
  const match = text.match(/^R\$\s*(.+)$/);
  return match ? `<small>R$</small>${e(match[1])}` : e(text);
}

/** Fontes com itálico real no Google Fonts (o layout Editorial usa itálico). */
const ITALIC_FONTS = new Set(["Playfair Display", "DM Serif Display", "Lora"]);

function fontHref(title: string, body: string) {
  const families = Array.from(new Set([title, body])).map((name) => {
    const spec = TITLE_FONTS[name] || BODY_FONTS[name];
    const family = name.replace(/ /g, "+");
    const italic = ITALIC_FONTS.has(name);
    if (!spec) return `family=${family}`;
    if (spec.weights.length === 1) return italic ? `family=${family}:ital@0;1` : `family=${family}`;
    if (!italic) return `family=${family}:wght@${spec.weights.join(";")}`;
    const tuples = [...spec.weights.map((w) => `0,${w}`), ...spec.weights.map((w) => `1,${w}`)];
    return `family=${family}:ital,wght@${tuples.join(";")}`;
  });
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

function fontStack(name: string, fallback: string) {
  return `'${name}', ${fallback === "serif" ? "Georgia, 'Times New Roman', serif" : "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"}`;
}

const OBJECT_POSITION: Record<ImageDisplay["align"], string> = { left: "0% 50%", center: "50% 50%", right: "100% 50%" };

/** Estilo inline da <img> recortada: "mostrar inteira" e o lado mantido no recorte. */
function imgStyle(display: ImageDisplay) {
  const parts: string[] = [];
  if (display.fit === "contain") parts.push("object-fit:contain");
  if (display.align !== "center") parts.push(`object-position:${OBJECT_POSITION[display.align]}`);
  return parts.length ? ` style="${parts.join(";")}"` : "";
}

// ——— contexto comum ———

interface Ctx {
  data: ProposalData;
  embed: boolean;
  cta: boolean;
  clientDisplay: string;
  brandSmall: string;
  brandLarge: string;
}

function brand(data: ProposalData, large: boolean) {
  const logo = safeImage(data.company.logo);
  if (logo) return `<img src="${logo}" alt="${e(data.company.name || "Logo")}">`;
  return `<span class="wm">${e(data.company.name || (large ? "Sua empresa" : ""))}</span>`;
}

function checks(items: string[]) {
  const list = items.map((item) => item.trim()).filter(Boolean);
  if (!list.length) return "";
  return `<ul class="checks">${list.map((item) => `<li><i class="ck">${CHECK_SVG}</i><span>${e(item)}</span></li>`).join("")}</ul>`;
}

/** Botão de aceite (a página pública troca o estado via postMessage: aceita, desabilitada...). */
function acceptButton(extraClass = "") {
  return `<button type="button" class="btn-accept${extraClass ? ` ${extraClass}` : ""}" data-accept><i>${CHECK_SVG}</i><span class="lbl">Aceitar proposta</span></button>`;
}

// ——— seções ———

function coverSection(ctx: Ctx) {
  const { client, company } = ctx.data;
  const title = client.title.trim() || "Proposta Comercial";
  const endsWithPunct = /[.!?…]$/.test(title);
  const docLine = company.instagram || company.site || String(new Date().getFullYear());
  const forName = client.company.trim() || client.name.trim();
  const attention = client.company.trim() && client.name.trim() ? `A/C ${client.name.trim()}` : "";
  const date = longDate(client.date);
  return `<div class="cv">
<div class="cv-brand">${ctx.brandLarge}</div>
<div class="cv-doc">${e(docLine)}</div>
<div class="cv-main"><h1${styleVar("--fit", fit(title, 20, 0.5))}>${e(title)}${endsWithPunct ? "" : '<span class="dot">.</span>'}</h1></div>
<div class="cv-side">
<div class="cv-for"><span>Preparada para</span><strong>${e(forName || (ctx.embed ? "Nome do cliente" : "—"))}</strong>${attention ? `<em>${e(attention)}</em>` : ""}</div>
<div class="cv-meta">${date ? `<div><span>Data</span><strong>${e(date)}</strong></div>` : ""}${client.validity.trim() ? `<div><span>Validade</span><strong>${e(client.validity)}</strong></div>` : ""}</div>
</div>
<a class="cv-next" href="#s-1" aria-label="Ver a proposta"><span>Role para ver</span><i></i></a>
</div>`;
}

function companyBody(ctx: Ctx) {
  const { company } = ctx.data;
  const metrics = company.metrics.filter((m) => m.value.trim() || m.label.trim()).slice(0, 6);
  const name = company.name.trim() || (ctx.embed ? "Sua empresa" : "");
  return `<div class="co">
<div class="co-head"><p class="kicker">Quem somos</p><h2 class="h2"${styleVar("--fit", fit(name, 18))}>${e(name)}</h2>${company.tagline.trim() ? `<p class="lead">${nl(company.tagline)}</p>` : ""}</div>
${metrics.length ? `<div class="metrics m-${metrics.length}${metrics.length > 4 ? " many" : ""}">${metrics
    .map((m, i) => `<div class="metric" data-i="M.${pad(i + 1)}"><strong>${e(m.value)}</strong><span>${e(m.label)}</span></div>`)
    .join("")}</div>` : "<div></div>"}
</div>`;
}

function structureBody(ctx: Ctx) {
  const { structure } = ctx.data;
  const items = structure.images
    .map((src, index) => ({ src: safeImage(src), display: structure.imageDisplays[index] || DEFAULT_IMAGE_DISPLAY }))
    .filter((item) => item.src)
    .slice(0, 6);
  if (!items.length && !ctx.embed) {
    return `<div class="st solo"><div class="st-head"><p class="kicker">Estrutura</p><h2 class="h-xl"${styleVar("--fit", fit(structure.title, 22))}>${e(structure.title)}</h2></div></div>`;
  }
  // Com alguma foto redimensionada, a galeria vira uma grade livre (cada foto na largura escolhida).
  const free = items.some((item) => item.display.width > 0);
  let gallery: string;
  if (!items.length) {
    gallery = '<div class="gallery g-3"><div class="ph empty"></div><div class="ph empty"></div><div class="ph empty"></div></div>';
  } else if (free) {
    gallery = `<div class="gallery free">${items
      .map(({ src, display }, i) => {
        const width = display.width || 50;
        const natural = display.fit === "contain";
        return `<div class="ph${natural ? " nat" : ""}${width <= 50 ? " half" : ""}${width >= 75 ? " wide" : ""}" style="--w:${width}" data-i="IMG_${pad(i + 1)}"><img src="${src}" alt="" loading="lazy"${
          natural ? "" : imgStyle(display)
        }></div>`;
      })
      .join("")}</div>`;
  } else {
    gallery = `<div class="gallery g-${items.length}">${items
      .map(({ src, display }, i) => `<div class="ph" data-i="IMG_${pad(i + 1)}"><img src="${src}" alt="" loading="lazy"${imgStyle(display)}></div>`)
      .join("")}</div>`;
  }
  return `<div class="st">
<div class="st-head"><p class="kicker">Estrutura</p><h2 class="h2"${styleVar("--fit", fit(structure.title, 22))}>${e(structure.title)}</h2>${
    !items.length && ctx.embed ? '<p class="hint">Envie fotos da sua estrutura na etapa 03.</p>' : ""
  }</div>
${gallery}
</div>`;
}

function experienceBody(ctx: Ctx) {
  const { experience } = ctx.data;
  return `<div class="ex">
<div class="ex-stat"><div class="ex-num"${styleVar("--fitn", fitLinear(experience.number, 4))}>${e(experience.number)}</div>${
    experience.description.trim() ? `<p class="ex-desc">${e(experience.description)}</p>` : ""
  }</div>
<div class="ex-copy"><p class="kicker">Experiência</p><h2 class="h2"${styleVar("--fit", fit(experience.title, 34))}>${e(experience.title)}</h2>${
    experience.text.trim() ? `<p class="lead">${nl(experience.text)}</p>` : ""
  }</div>
</div>`;
}

function numberedList(items: string[]) {
  const list = items.map((item) => item.trim()).filter(Boolean).slice(0, 12);
  const listClass = list.length <= 3 ? "few" : list.length > 8 ? "many" : "";
  return `<ol class="ob-list ${listClass}">${list.map((item, i) => `<li><span class="n">${pad(i + 1)}</span><span>${e(item)}</span></li>`).join("")}</ol>`;
}

function objectivesBody(ctx: Ctx) {
  const { objectives } = ctx.data;
  return `<div class="ob">
<div class="ob-head"><p class="kicker">Objetivo</p><h2 class="h2"${styleVar("--fit", fit(objectives.title, 40))}>${e(objectives.title)}</h2></div>
${numberedList(objectives.items)}
</div>`;
}

function videoCard(video: PortfolioVideo) {
  // Enviado ao servidor: toca no <video> do player (mp4 otimizado, com o original como reserva).
  const uploaded = !video.driveId && isUploadedVideoUrl(video.url);
  const thumb = uploaded ? videoPosterUrl(video.url) : driveThumbnail(video.driveId);
  const target = uploaded
    ? `data-upload="${e(videoPlaybackUrl(video.url))}" data-original="${e(video.url)}" data-poster="${e(thumb)}"`
    : `data-video="${e(video.driveId)}"`;
  return `<button type="button" class="video" ${target} aria-label="Assistir ${e(video.title || `trabalho ${video.number}`)}">
<div class="thumb"><img class="tb" src="${e(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"><img class="tf" src="${e(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"><span class="vnum">${pad(video.number)}</span><span class="play">${PLAY_SVG}</span></div>
<div class="vmeta"><strong>${e(video.title || `Trabalho ${pad(video.number)}`)}</strong>${video.description.trim() ? `<p>${e(video.description)}</p>` : ""}</div>
</button>`;
}

function portfolioBody(ctx: Ctx, videos: PortfolioVideo[]) {
  const { portfolioIntro } = ctx.data;
  const total = videos.length;
  const cols = total === 1 ? "v-1" : total === 2 || total === 4 ? "v-2" : "v-3";
  return `<div class="pf">
<div class="pf-head"><div class="pi">${portfolioIntro.eyebrow.trim() ? `<p class="kicker">${e(portfolioIntro.eyebrow)}</p>` : ""}<h2 class="h-xl"${styleVar(
    "--fit",
    fit(portfolioIntro.title, 22),
  )}>${e(portfolioIntro.title)}</h2>${portfolioIntro.text.trim() ? `<p class="lead">${nl(portfolioIntro.text)}</p>` : ""}</div>${
    total ? `<p class="pi-count"><i>${PLAY_SVG}</i>${total} ${total === 1 ? "trabalho" : "trabalhos"}</p>` : ""
  }</div>
${total
    ? `<div class="videos ${cols}">${videos.map(videoCard).join("")}</div>`
    : ctx.embed
      ? '<p class="hint">Adicione vídeos (link do Google Drive ou arquivo enviado) na etapa 06.</p>'
      : ""}
</div>`;
}

function priceBox(label: string, value: string, bill: string, payment: string, note: string) {
  const extra = [
    payment.trim() ? `<p><span>Pagamento</span>${nl(payment)}</p>` : "",
    note.trim() ? `<p><span>Observação</span>${nl(note)}</p>` : "",
  ].join("");
  return `<div class="price"><span class="price-label">${e(label)}</span><strong class="price-value"${styleVar("--fitp", fitLinear(value, 11, 0.55))}>${moneyHtml(value)}</strong>${
    bill ? `<span class="price-bill">${e(bill)}</span>` : ""
  }${extra ? `<div class="price-extra">${extra}</div>` : ""}</div>`;
}

function investmentSingle(ctx: Ctx) {
  const { single } = ctx.data.investment;
  return `<div class="inv">
<div class="inv-info"><p class="kicker">Investimento</p><h2 class="h2"${styleVar("--fit", fit(single.name, 24))}>${e(single.name)}</h2>${
    single.description.trim() ? `<p class="lead">${nl(single.description)}</p>` : ""
  }${checks(single.items)}</div>
${priceBox("Investimento", single.value, BILLING_SUFFIX[single.billing] || "", single.payment, single.note)}
</div>`;
}

function packageRow(pkg: ProposalPackage, number: number, total: number) {
  return `<div class="inv pk-row">
<div class="inv-info"><p class="kicker">${e(pkg.name || `Plano ${pad(number)}`)} · ${number} de ${total}</p><h2 class="h2"${styleVar("--fit", fit(pkg.title, 24))}>${e(pkg.title)}</h2>${
    pkg.description.trim() ? `<p class="lead">${nl(pkg.description)}</p>` : ""
  }${checks(pkg.items)}</div>
${priceBox("Investimento", pkg.value, "", pkg.payment, pkg.note)}
</div>`;
}

function packageCard(pkg: ProposalPackage, number: number) {
  return `<article class="pkg"><span class="pkg-name">${e(pkg.name || `Plano ${pad(number)}`)}</span><h3>${e(pkg.title)}</h3>${
    pkg.description.trim() ? `<p class="d">${nl(pkg.description)}</p>` : ""
  }${checks(pkg.items)}<div class="pkg-price"><strong>${moneyHtml(pkg.value)}</strong>${pkg.payment.trim() ? `<span>${e(pkg.payment)}</span>` : ""}${
    pkg.note.trim() ? `<p class="note">${e(pkg.note)}</p>` : ""
  }</div></article>`;
}

function investmentBody(ctx: Ctx) {
  const { investment } = ctx.data;
  const packages = investment.packages;
  let body: string;
  if (investment.mode === "single" || packages.length === 0) {
    body = investmentSingle(ctx);
  } else {
    const total = packages.length;
    const head = `<div class="pk-head"><div><p class="kicker">Investimento</p><h2 class="h2">Opções de investimento</h2></div><span>${total} ${
      total === 1 ? "opção" : "opções"
    }</span></div>`;
    body =
      investment.packagesLayout === "separate"
        ? `<div class="pk">${head}<div class="pk-rows">${packages.map((pkg, i) => packageRow(pkg, i + 1, total)).join("")}</div></div>`
        : `<div class="pk">${head}<div class="pk-grid n-${Math.min(total, 3)}">${packages.map((pkg, i) => packageCard(pkg, i + 1)).join("")}</div></div>`;
  }
  const cta = ctx.cta
    ? `<div class="inv-cta">${acceptButton()}<span>${ctx.data.client.validity.trim() ? `Proposta válida por ${e(ctx.data.client.validity)}.` : "Aceite direto por aqui."}</span></div>`
    : "";
  return body + cta;
}

function closingBody(ctx: Ctx) {
  const { closing, company } = ctx.data;
  const rows: [string, string][] = [
    ["Empresa", closing.company || company.name],
    ["Site", closing.site || company.site],
    ["Contato", closing.contact || company.whatsapp],
    ["Instagram", company.instagram],
  ];
  const seen = new Set<string>();
  const contacts = rows
    .filter(([, value]) => {
      const key = value.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(([label, value]) => `<div><span>${e(label)}</span><strong>${e(value)}</strong></div>`)
    .join("");
  const logo = safeImage(company.logo);
  return `<div class="cl">
<div><p class="kicker">Próximo passo</p><h2 class="h-xl"${styleVar("--fit", fit(closing.call, 34, 0.5))}>${e(closing.call)}</h2>${
    logo ? `<div class="cl-brand"><img src="${logo}" alt=""></div>` : ""
  }</div>
${contacts ? `<div class="contacts">${contacts}</div>` : ctx.embed ? '<p class="hint">Preencha os contatos na etapa 08.</p>' : "<div></div>"}
</div>`;
}

/** Bloco livre: texto, destaque (frase grande), lista ou imagem. */
function customBody(ctx: Ctx, block: CustomBlock) {
  const kicker = block.kicker.trim() ? `<p class="kicker">${e(block.kicker)}</p>` : "";
  const title = block.title.trim() || (ctx.embed ? "Título do bloco" : "");
  if (block.style === "highlight") {
    return `<div class="cu cu-hl">${kicker}<blockquote class="h-xl"${styleVar("--fit", fit(title, 60, 0.4))}>${nl(title)}</blockquote>${
      block.text.trim() ? `<p class="cu-by">${nl(block.text)}</p>` : ""
    }</div>`;
  }
  if (block.style === "list") {
    return `<div class="ob cu-list"><div class="ob-head">${kicker}<h2 class="h2"${styleVar("--fit", fit(title, 34))}>${e(title)}</h2>${
      block.text.trim() ? `<p class="lead">${nl(block.text)}</p>` : ""
    }</div>${numberedList(block.items)}</div>`;
  }
  if (block.style === "image") {
    const src = safeImage(block.image);
    const display = block.imageDisplay || DEFAULT_IMAGE_DISPLAY;
    const natural = display.fit === "contain";
    const copy = `<div class="cu-copy">${kicker}<h2 class="h2"${styleVar("--fit", fit(title, 28))}>${e(title)}</h2>${
      block.text.trim() ? `<p class="lead">${nl(block.text)}</p>` : ""
    }</div>`;
    if (!src) {
      return `<div class="cu cu-img">${copy}<div class="ph empty">${ctx.embed ? '<p class="hint">Envie uma imagem em “Páginas e blocos”.</p>' : ""}</div></div>`;
    }
    // Tamanho automático: texto ao lado da foto (como sempre foi).
    if (!display.width) {
      return `<div class="cu cu-img">${copy}<div class="ph${natural ? " nat" : ""}"><img src="${src}" alt="${e(block.title)}" loading="lazy"${
        natural ? "" : imgStyle(display)
      }></div></div>`;
    }
    const figClass = [
      "cu-fig",
      `al-${display.align}`,
      display.width >= 100 ? "bleed" : "",
      display.width >= 75 ? "wide" : "",
      natural ? "nat" : "",
    ]
      .filter(Boolean)
      .join(" ");
    return `<div class="cu cu-sized">${copy}<figure class="${figClass}" style="--w:${display.width}"><img src="${src}" alt="${e(block.title)}" loading="lazy"></figure></div>`;
  }
  const paragraphs = block.text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${nl(part)}</p>`)
    .join("");
  return `<div class="cu cu-text"><div>${kicker}<h2 class="h2"${styleVar("--fit", fit(title, 30))}>${e(title)}</h2></div><div class="cu-prose">${paragraphs}</div></div>`;
}

function renderSection(ctx: Ctx, page: ProposalPage, index: number, alt: boolean) {
  const cls = `sec k-${page.kind} sch-${SCHEME_BOLD[page.kind]}${index === 0 ? " hero" : ""}${alt ? " alt" : ""}${
    page.kind === "custom" ? ` cu-${page.block.style}` : ""
  }`;
  const deco = '<i class="deco deco-a"></i><i class="deco deco-b"></i>';
  if (page.kind === "cover") return `<section class="${cls}" id="s-${index}" data-i="${index}">${deco}${coverSection(ctx)}</section>`;
  let body = "";
  switch (page.kind) {
    case "company":
      body = companyBody(ctx);
      break;
    case "structure":
      body = structureBody(ctx);
      break;
    case "experience":
      body = experienceBody(ctx);
      break;
    case "objectives":
      body = objectivesBody(ctx);
      break;
    case "portfolio":
      body = portfolioBody(ctx, page.videos);
      break;
    case "investment":
      body = investmentBody(ctx);
      break;
    case "custom":
      body = customBody(ctx, page.block);
      break;
    case "closing":
      body = closingBody(ctx);
      break;
  }
  return `<section class="${cls}" id="s-${index}" data-i="${index}">${deco}<div class="wrap">${body}</div></section>`;
}

/** Faixa final com o aceite (só na página pública). */
function ctaSection(ctx: Ctx) {
  const { client, company } = ctx.data;
  const sender = company.name.trim() || ctx.data.closing.company.trim();
  return `<section class="lp-cta"><div class="wrap">
<div><p class="kicker">Tudo certo?</p><h2 class="h2">Aceite a proposta${ctx.clientDisplay ? ` para ${e(ctx.clientDisplay)}` : ""}.</h2>
<p class="lead">O aceite fica registrado${sender ? ` para ${e(sender)}` : ""} e o próximo passo é combinado com você.${
    client.validity.trim() ? ` Proposta válida por ${e(client.validity)}.` : ""
  }</p></div>
<div class="lp-cta-act">${acceptButton("lg")}</div>
</div></section>`;
}

// ——— script do documento ———

function script(embed: boolean, start: number, scrollY: number | null) {
  return `(function(){
var EMBED=${embed ? "true" : "false"},START=${start},SY=${scrollY === null ? "null" : Math.max(0, Math.round(scrollY))};
var secs=[].slice.call(document.querySelectorAll('.sec[data-i]')),n=secs.length,cur=-1,lock=-1,lockT=0,ticking=false;
var topBar=document.getElementById('lp-top'),hero=secs[0],standalone=window.parent===window;
function report(k){if(EMBED){try{parent.postMessage({type:'noma-proposal-slide',index:k,total:n,y:window.scrollY||0},'*')}catch(e){}}
else if(standalone){try{history.replaceState(null,'',k?'#'+(k+1):location.pathname+location.search)}catch(e){}}}
function current(){var y=window.innerHeight*0.35,k=0;for(var j=0;j<n;j++){if(secs[j].getBoundingClientRect().top<=y)k=j}
var d=document.documentElement;if(window.innerHeight+(window.scrollY||0)>=d.scrollHeight-2)k=n-1;return k}
function update(){ticking=false;if(topBar&&hero)topBar.classList.toggle('on',hero.getBoundingClientRect().bottom<90);
if(lock>=0)return;var k=current();if(k!==cur){cur=k;report(k)}else if(EMBED){report(k)}}
window.addEventListener('scroll',function(){if(lock>=0){clearTimeout(lockT);lockT=setTimeout(function(){lock=-1},160)}
if(!ticking){ticking=true;requestAnimationFrame(update)}},{passive:true});
function go(k,smooth){k=Math.max(0,Math.min(n-1,k));if(!secs[k])return;lock=k;cur=k;
var top=secs[k].getBoundingClientRect().top+(window.scrollY||0);window.scrollTo({top:k?top:0,behavior:smooth?'smooth':'auto'});
clearTimeout(lockT);lockT=setTimeout(function(){lock=-1;update()},smooth?900:80)}
window.addEventListener('message',function(ev){var m=ev.data;if(!m||typeof m!=='object')return;
if(m.type==='noma-proposal-goto'&&typeof m.index==='number'){if(m.index!==cur)go(m.index,true)}
else if(m.type==='noma-proposal-cta'){setCta(m)}});
function setCta(st){var done=st.state==='accepted';document.body.classList.toggle('cta-done',done);
[].forEach.call(document.querySelectorAll('[data-accept]'),function(b){b.disabled=st.state!=='open';b.classList.toggle('is-done',done);
var l=b.querySelector('.lbl');if(l)l.textContent=done&&st.label?st.label:'Aceitar proposta';if(st.title)b.title=st.title;else b.removeAttribute('title')})}
var player=document.getElementById('player'),frameEl=player.querySelector('iframe'),openLink=document.getElementById('pl-open');
var vid=player.querySelector('video'),plBox=player.querySelector('.pl-box');
function srcEl(u,t){var s=document.createElement('source');s.src=u;if(t)s.type=t;return s}
function openUpload(el){closeVideo();var u=el.getAttribute('data-upload'),o=el.getAttribute('data-original');
vid.poster=el.getAttribute('data-poster')||'';vid.appendChild(srcEl(u,'video/mp4'));if(o&&o!==u)vid.appendChild(srcEl(o));vid.load();
openLink.href=o||u;openLink.textContent='Abrir vídeo em nova aba ↗';plBox.classList.add('is-upload');player.classList.add('open');
try{var pr=vid.play();if(pr&&pr.catch)pr.catch(function(){})}catch(e){}}
function openVideo(id){plBox.classList.remove('is-upload');openLink.textContent='Abrir no Google Drive ↗';frameEl.src='https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';openLink.href='https://drive.google.com/file/d/'+encodeURIComponent(id)+'/view';player.classList.add('open')}
function closeVideo(){player.classList.remove('open');frameEl.src='about:blank';vid.pause();while(vid.firstChild)vid.removeChild(vid.firstChild);vid.removeAttribute('poster');vid.load()}
document.addEventListener('click',function(ev){var t=ev.target;if(!t||!t.closest)return;
var acc=t.closest('[data-accept]');if(acc){ev.preventDefault();if(!acc.disabled){try{parent.postMessage({type:'noma-proposal-accept'},'*')}catch(e){}}return}
var nx=t.closest('.cv-next');if(nx){ev.preventDefault();go(1,true);return}
var up=t.closest('[data-upload]');if(up){ev.preventDefault();openUpload(up);return}
var v=t.closest('[data-video]');if(v){ev.preventDefault();openVideo(v.getAttribute('data-video'));return}
if(t===player||t.closest('[data-close]')){closeVideo()}});
document.addEventListener('keydown',function(ev){if(player.classList.contains('open')&&ev.key==='Escape')closeVideo()});
if(standalone&&!EMBED&&location.hash){var h=parseInt(location.hash.slice(1),10);if(h>0)START=h-1}
function first(){if(SY!==null){window.scrollTo(0,SY);cur=current()}else if(START>0){go(START,false)}else{cur=0}update()}
if(document.readyState==='complete')first();else window.addEventListener('load',first);
requestAnimationFrame(function(){requestAnimationFrame(function(){document.body.classList.remove('noanim')})});
})();`;
}

// ——— documento completo ———

export function renderProposalHtml(data: ProposalData, options: RenderOptions = {}): string {
  const embed = Boolean(options.embed);
  const cta = Boolean(options.cta);
  const pages = buildPages(data);
  const start = Math.max(0, Math.min(pages.length - 1, Math.floor(options.start || 0)));
  const scrollY = typeof options.scrollY === "number" && Number.isFinite(options.scrollY) ? options.scrollY : null;
  const clientDisplay = data.client.company.trim() || data.client.name.trim();
  const ctx: Ctx = {
    data,
    embed,
    cta,
    clientDisplay,
    brandSmall: brand(data, false),
    brandLarge: brand(data, true),
  };

  const template: ProposalTemplate = TEMPLATE_CSS[data.identity.template] ? data.identity.template : "dark";
  const titleFont = TITLE_FONTS[data.identity.titleFont] ? data.identity.titleFont : "Manrope";
  const bodyFont = BODY_FONTS[data.identity.bodyFont] ? data.identity.bodyFont : "Inter";
  const titleSpec = TITLE_FONTS[titleFont];
  const titleWeight = Math.min(TEMPLATE_TITLE_WEIGHT[template], Math.max(...titleSpec.weights));

  const rgb = hexToRgb(data.identity.color);
  const lum = luminance(rgb);
  const accent = `rgb(${rgb.join(",")})`;
  const lightAccent = lum > 0.42;
  const onAccent = lightAccent ? "#111111" : "#FFFFFF";
  const inkLight = lum > 0.4 ? mix(rgb, 0, 0.45) : accent;
  const inkDark = lum < 0.06 ? mix(rgb, 255, 0.5) : accent;
  const logoScale = Math.min(2.5, Math.max(0.5, (data.company.logoScale || 100) / 100));

  const vars = `:root{--accent:${accent};--accent-rgb:${rgb.join(",")};--on-accent:${onAccent};--on-accent-muted:${
    lightAccent ? "rgba(17,17,17,.66)" : "rgba(255,255,255,.74)"
  };--on-accent-line:${lightAccent ? "rgba(17,17,17,.2)" : "rgba(255,255,255,.28)"};--on-accent-card:${
    lightAccent ? "rgba(17,17,17,.08)" : "rgba(255,255,255,.13)"
  };--ink-light:${inkLight};--ink-dark:${inkDark};--tf:${fontStack(titleFont, titleSpec.fallback)};--bf:${fontStack(
    bodyFont,
    BODY_FONTS[bodyFont].fallback,
  )};--tw:${titleWeight};--ls:${logoScale.toFixed(2)}}`;

  const pageLight = template === "light" || template === "editorial" || template === "studio";
  const docTitle = clientDisplay ? `${data.client.title || "Proposta"} — ${clientDisplay}` : data.client.title || "Proposta";

  // Fundo alternado entre as seções (o Bold já alterna pelos esquemas de cor; o investimento tem fundo próprio).
  let count = 0;
  const sections = pages
    .map((page, index) => {
      const alt = index > 0 && template !== "bold" && page.kind !== "investment" && count % 2 === 1;
      if (index > 0) count += 1;
      return renderSection(ctx, page, index, alt);
    })
    .join("\n");

  const forLine = clientDisplay ? `Proposta para ${e(clientDisplay)}` : e(data.client.title || "Proposta");
  const date = longDate(data.client.date);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${e(docTitle)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${e(fontHref(titleFont, bodyFont))}">
<style>${vars}${BASE_CSS}${TEMPLATE_CSS[template]}${PLAYER_VIDEO_CSS}</style>
</head>
<body class="tpl-${template} noanim${embed ? " embed" : ""}${cta ? " has-cta" : ""}${pageLight ? " page-light" : ""}">
<header class="lp-top" id="lp-top"><div class="lp-top-in"><span class="lp-brand">${ctx.brandSmall}</span><span class="lp-for">${forLine}</span>${
    cta ? acceptButton("sm") : ""
  }</div></header>
<main>
${sections}
${cta ? ctaSection(ctx) : ""}
</main>
<footer class="lp-foot"><div class="wrap"><span class="lp-brand">${ctx.brandSmall}</span><span>${forLine}${date ? ` · ${e(date)}` : ""}</span></div></footer>
${cta ? `<div class="lp-bar">${acceptButton("block")}</div>` : ""}
<div id="player" role="dialog" aria-modal="true" aria-label="Vídeo"><div class="pl-box"><div class="pl-bar"><a id="pl-open" href="#" target="_blank" rel="noopener">Abrir no Google Drive ↗</a><button type="button" data-close>Fechar ✕</button></div><iframe title="Vídeo do Google Drive" allow="autoplay; fullscreen" allowfullscreen></iframe><video controls playsinline preload="metadata"></video></div></div>
<script>${script(embed, start, scrollY)}</script>
</body>
</html>`;
}

export function proposalFileName(data: ProposalData) {
  return `proposta-${slugify(data.client.company || data.client.name, "cliente")}.html`;
}
