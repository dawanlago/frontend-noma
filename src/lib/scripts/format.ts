import { escapeHtml } from "@/utils/document";
import { isImageUrl, parseDuration, titleOf, totalDuration, type ScriptData, type ScriptScene } from "./model";

/*
 * Exportação do roteiro: um documento completo (HTML) usado para imprimir/PDF, baixar em Word
 * e para a prévia, e o texto para copiar (normal ou formatado para o WhatsApp).
 */

/** Tabela = equipe de gravação; Cena a cena = leitura/aprovação do cliente; Teleprompter = só as falas, em letra grande. */
export type ScriptLayout = "table" | "cards" | "teleprompter";

export const SCRIPT_LAYOUTS: { value: ScriptLayout; title: string; description: string }[] = [
  { value: "table", title: "Tabela de gravação", description: "Cena, ação, fala, minutagem e observações lado a lado. Ideal para o set." },
  { value: "cards", title: "Cena a cena", description: "Uma cena embaixo da outra, fácil de ler e aprovar com o cliente." },
  { value: "teleprompter", title: "Teleprompter", description: "Só as falas, em letra grande, para quem grava ler." },
];

export interface ScriptExportOptions {
  layout: ScriptLayout;
  briefingTitle?: string;
  /** Nome e logo da produtora (Configurações → Geral). */
  brand?: { name: string; logo: string; color?: string };
  /** Observações das cenas e observações gerais. */
  includeNotes?: boolean;
  /** Campo de aprovação do cliente no fim do documento. */
  includeApproval?: boolean;
  /** Fotos de referência das cenas (padrão: sim). */
  includeImages?: boolean;
  /** Título do documento (vira o nome sugerido do PDF ao salvar pela impressão). */
  docTitle?: string;
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Minutagem acumulada de cada cena ("0:00–0:15"); vazio quando a duração não dá para somar. */
export function sceneTimecodes(data: ScriptData): string[] {
  let elapsed = 0;
  let known = true;
  return data.scenes.map((scene) => {
    const seconds = parseDuration(scene.duration);
    if (seconds === null || !known) {
      known = false;
      return "";
    }
    const label = `${clock(elapsed)}–${clock(elapsed + seconds)}`;
    elapsed += seconds;
    return label;
  });
}

function metaItems(data: ScriptData, briefingTitle = "") {
  return [
    data.client.trim() ? ["Cliente", data.client.trim()] : null,
    data.format.trim() ? ["Formato", data.format.trim()] : null,
    briefingTitle ? ["Briefing", briefingTitle] : null,
    ["Cenas", String(data.scenes.length)],
    ["Duração", totalDuration(data.scenes).label],
  ].filter((item): item is string[] => Boolean(item));
}

export function scriptToText(data: ScriptData, briefingTitle = "", whatsapp = false): string {
  const b = (value: string) => (whatsapp ? `*${value}*` : value);
  const times = sceneTimecodes(data);
  const lines = [b(`ROTEIRO · ${titleOf(data)}`)];
  metaItems(data, briefingTitle).forEach(([label, value]) => lines.push(`${label}: ${value}`));
  lines.push("");
  data.scenes.forEach((scene, index) => {
    const extra = [scene.duration.trim(), times[index]].filter(Boolean).join(" · ");
    lines.push(b(`CENA ${index + 1}${extra ? ` (${extra})` : ""}`));
    if (scene.description.trim()) lines.push(`${whatsapp ? "🎬 " : "Ação: "}${scene.description.trim()}`);
    if (scene.audio.trim()) lines.push(`${whatsapp ? "🎙️ " : "Fala: "}${scene.audio.trim()}`);
    if (scene.notes.trim()) lines.push(`${whatsapp ? "📝 " : "Obs.: "}${whatsapp ? `_${scene.notes.trim()}_` : scene.notes.trim()}`);
    if (scene.images.length) {
      lines.push(`${whatsapp ? "🖼️ " : ""}Referências (${scene.images.length}):`);
      scene.images.forEach((image, n) => lines.push(`${n + 1}. ${image.caption.trim() ? `${image.caption.trim()} — ` : ""}${image.url}`));
    }
    lines.push("");
  });
  if (data.notes.trim()) lines.push(b("OBSERVAÇÕES GERAIS"), data.notes.trim());
  return lines.join("\n").trim();
}

const text = (value: string) => escapeHtml(value.trim()).replace(/\n/g, "<br />");
const safeColor = (value?: string) => (value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#111111");
/** Fotos da cena com link seguro para ir no HTML. */
const sceneImages = (scene: ScriptScene) => scene.images.filter((image) => isImageUrl(image.url));

/**
 * Foto do Cloudinary em tamanho de documento (as originais têm até 1920px): o PDF/Word fica leve
 * e a impressão não espera dezenas de fotos grandes. Outros links seguem como estão.
 */
export function documentImageUrl(url: string, width = 640) {
  const match = url.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i);
  // Já tem transformação ("c_fill,w_300/…", "f_auto/…"): mantém.
  if (!match || /^[a-z]{1,3}_[^/]*\//.test(match[2])) return url;
  return `${match[1]}c_limit,w_${width},q_80/${match[2]}`;
}

/** Miniaturas da cena. `width` vai como atributo para o Word respeitar o tamanho. */
function imagesHtml(scene: ScriptScene, sceneNumber: number, variant: "table" | "cards") {
  const list = sceneImages(scene);
  if (!list.length) return "";
  const width = variant === "table" ? 116 : 200;
  return `<div class="refs refs-${variant}">${list
    .map((image, n) => {
      const caption = image.caption.trim();
      const alt = escapeHtml(caption || `Cena ${sceneNumber} — referência ${n + 1}`);
      return `<figure><a href="${escapeHtml(image.url)}"><img src="${escapeHtml(documentImageUrl(image.url))}" width="${width}" alt="${alt}"></a>${
        caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""
      }</figure>`;
    })
    .join("")}</div>`;
}

const safeLogo = (value?: string) => (value && /^(https:\/\/|data:image\/)[^\s"'<>]+$/i.test(value) ? escapeHtml(value) : "");

function header(data: ScriptData, options: ScriptExportOptions) {
  const logo = safeLogo(options.brand?.logo);
  const name = options.brand?.name?.trim() || "";
  const meta = metaItems(data, options.briefingTitle)
    .map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join("");
  return `<header class="doc-head">
  <div class="brand">${logo ? `<img src="${logo}" alt="${escapeHtml(name || "Logo")}">` : name ? `<b>${escapeHtml(name)}</b>` : ""}<span>Roteiro</span></div>
  <h1>${escapeHtml(titleOf(data))}</h1>
  <div class="meta">${meta}</div>
</header>`;
}

function tableBody(data: ScriptData, options: ScriptExportOptions, times: string[]) {
  const notes = options.includeNotes !== false;
  const images = options.includeImages !== false;
  return `<table class="scenes">
  <thead><tr><th class="n">#</th><th>Ação / imagem</th><th>Áudio / fala</th><th class="d">Tempo</th>${notes ? "<th>Observações</th>" : ""}</tr></thead>
  <tbody>${data.scenes
    .map(
      (scene, index) =>
        `<tr><td class="n">${index + 1}</td><td>${text(scene.description)}${images ? imagesHtml(scene, index + 1, "table") : ""}</td><td class="fala">${text(scene.audio)}</td><td class="d">${text(scene.duration)}${
          times[index] ? `<small>${times[index]}</small>` : ""
        }</td>${notes ? `<td class="obs">${text(scene.notes)}</td>` : ""}</tr>`,
    )
    .join("")}</tbody>
</table>`;
}

function cardsBody(data: ScriptData, options: ScriptExportOptions, times: string[]) {
  const notes = options.includeNotes !== false;
  const images = options.includeImages !== false;
  return `<ol class="cards">${data.scenes
    .map((scene, index) => {
      const tag = [scene.duration.trim(), times[index]].filter(Boolean).join(" · ");
      const withImages = images && sceneImages(scene).length > 0;
      return `<li${withImages ? ' class="has-refs"' : ""}><div class="card-head"><b>Cena ${index + 1}</b>${tag ? `<span>${escapeHtml(tag)}</span>` : ""}</div>${
        scene.description.trim() ? `<p><em>Imagem</em>${text(scene.description)}</p>` : ""
      }${scene.audio.trim() ? `<p class="fala"><em>Fala</em>${text(scene.audio)}</p>` : ""}${
        notes && scene.notes.trim() ? `<p class="obs"><em>Obs.</em>${text(scene.notes)}</p>` : ""
      }${withImages ? `<div class="refs-block"><em>Referências</em>${imagesHtml(scene, index + 1, "cards")}</div>` : ""}</li>`;
    })
    .join("")}</ol>`;
}

function teleprompterBody(data: ScriptData) {
  const lines = data.scenes
    .map((scene, index) => (scene.audio.trim() ? `<section><span>Cena ${index + 1}</span><p>${text(scene.audio)}</p></section>` : ""))
    .join("");
  return `<div class="prompter">${lines || "<p class='empty'>Nenhuma fala escrita nas cenas.</p>"}</div>`;
}

const DOC_CSS = (accent: string, layout: ScriptLayout) => `
@page { size: A4 ${layout === "table" ? "landscape" : "portrait"}; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: Inter, "Segoe UI", Arial, sans-serif; color: #15161a; font-size: 12.5px; line-height: 1.55; background: #fff; }
.page { max-width: ${layout === "table" ? "1100px" : "760px"}; margin: 0 auto; padding: 28px 24px 40px; }
.doc-head { border-bottom: 3px solid ${accent}; padding-bottom: 14px; margin-bottom: 18px; }
.brand { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 14px; }
.brand img { height: 30px; max-width: 180px; object-fit: contain; }
.brand b { font-size: 14px; }
.brand span { font-size: 10px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: ${accent}; margin-left: auto; }
h1 { font-size: 24px; line-height: 1.2; margin: 0 0 12px; letter-spacing: -.01em; }
.meta { display: flex; flex-wrap: wrap; gap: 8px 22px; }
.meta span { display: block; font-size: 9.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #777; }
.meta strong { font-size: 12.5px; }
table.scenes { width: 100%; border-collapse: collapse; }
.scenes th, .scenes td { text-align: left; vertical-align: top; padding: 9px 10px; border-bottom: 1px solid #e3e5e9; }
.scenes th { font-size: 9.5px; letter-spacing: .1em; text-transform: uppercase; color: #666; border-bottom: 2px solid #15161a; }
.scenes tr { break-inside: avoid; }
.scenes .n { width: 34px; font-weight: 700; color: ${accent}; }
.scenes .d { width: 84px; white-space: nowrap; font-weight: 600; }
.scenes .d small { display: block; font-weight: 500; color: #888; font-size: 10.5px; }
.scenes .fala { font-weight: 500; }
.scenes .obs { color: #666; font-size: 11.5px; }
.cards { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; }
.cards li { border: 1px solid #e3e5e9; border-left: 4px solid ${accent}; border-radius: 8px; padding: 12px 16px; break-inside: avoid; }
.card-head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 6px; }
.card-head b { font-size: 13px; }
.card-head span { font-size: 11px; color: #777; font-weight: 600; }
.cards p { margin: 4px 0 0; }
.cards em { display: block; font-style: normal; font-size: 9.5px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #888; }
.cards .fala { font-size: 14px; font-weight: 500; }
.cards .obs { color: #666; font-size: 11.5px; }
.refs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.refs figure { margin: 0; break-inside: avoid; }
.refs a { display: block; }
.refs img { display: block; height: auto; border-radius: 4px; border: 1px solid #e3e5e9; object-fit: cover; }
.refs-table figure { width: 116px; }
.refs-table img { width: 116px; height: 72px; }
.refs-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.refs-cards img { width: 100%; aspect-ratio: 16 / 10; }
.refs figcaption { font-size: 10px; line-height: 1.35; color: #666; margin-top: 3px; }
.refs-block { margin-top: 8px; }
.cards li.has-refs { break-inside: auto; }
.prompter section { margin: 0 0 26px; break-inside: avoid; }
.prompter span { font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: ${accent}; }
.prompter p { font-size: 26px; line-height: 1.45; font-weight: 500; margin: 4px 0 0; }
.prompter .empty { font-size: 14px; color: #777; }
.general { margin-top: 22px; padding: 14px 16px; background: #f5f6f8; border-radius: 8px; break-inside: avoid; }
.general h2 { margin: 0 0 6px; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: #666; }
.general p { margin: 0; }
.approval { margin-top: 34px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; break-inside: avoid; }
.approval div { border-top: 1px solid #15161a; padding-top: 6px; font-size: 10.5px; color: #666; }
.foot { margin-top: 28px; font-size: 10px; color: #999; text-align: right; }
@media print { .page { padding: 0; max-width: none; } }
`;

/** Cabeçalho, cenas, observações gerais e aprovação de um roteiro (o miolo do documento). */
function scriptContent(data: ScriptData, options: ScriptExportOptions) {
  const times = sceneTimecodes(data);
  const body =
    options.layout === "teleprompter" ? teleprompterBody(data) : options.layout === "cards" ? cardsBody(data, options, times) : tableBody(data, options, times);
  const general = options.includeNotes !== false && options.layout !== "teleprompter" && data.notes.trim()
    ? `<section class="general"><h2>Observações gerais</h2><p>${text(data.notes)}</p></section>`
    : "";
  const approval = options.includeApproval && options.layout !== "teleprompter"
    ? `<section class="approval"><div>Aprovado por (cliente)</div><div>Data</div></section>`
    : "";
  return `${header(data, options)}${body}${general}${approval}`;
}

/** Documento completo (HTML) do roteiro no formato escolhido. */
export function scriptDocument(data: ScriptData, options: ScriptExportOptions): string {
  const accent = safeColor(options.brand?.color);
  const today = new Date().toLocaleDateString("pt-BR");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(options.docTitle?.trim() || `Roteiro — ${titleOf(data)}`)}</title><style>${DOC_CSS(accent, options.layout)}</style></head>
<body><main class="page">${scriptContent(data, options)}<p class="foot">Gerado em ${today}${
    options.brand?.name ? ` · ${escapeHtml(options.brand.name)}` : ""
  }</p></main></body></html>`;
}

/* ------------------------- Vários roteiros num documento ------------------------- */

export interface ScriptBundleItem {
  data: ScriptData;
  briefingTitle?: string;
  /** Projeto vinculado (aparece no sumário). */
  projectName?: string;
}

const BUNDLE_CSS = (accent: string) => `
.cover { min-height: 60vh; display: flex; flex-direction: column; }
.cover .brand { margin-bottom: 48px; }
.cover h1 { font-size: 34px; margin-bottom: 6px; }
.cover .sub { color: #666; font-size: 13px; margin: 0 0 28px; }
.toc { list-style: none; padding: 0; margin: 0; border-top: 2px solid #15161a; }
.toc li { display: flex; gap: 14px; align-items: baseline; padding: 10px 2px; border-bottom: 1px solid #e3e5e9; }
.toc .num { font-weight: 700; color: ${accent}; width: 26px; flex: none; }
.toc a { color: inherit; text-decoration: none; font-weight: 600; font-size: 14px; }
.toc .info { display: block; font-size: 11px; color: #777; font-weight: 500; margin-top: 2px; }
.toc .dur { margin-left: auto; white-space: nowrap; font-size: 11.5px; color: #555; font-weight: 600; }
.script { page-break-before: always; break-before: page; padding-top: 4px; }
.script .of { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: #999; margin: 0 0 8px; }
@media screen { .script { margin-top: 48px; border-top: 1px dashed #d0d3d9; padding-top: 32px; } }
`;

/**
 * Vários roteiros num documento só (PDF/Word): capa com sumário e cada roteiro começando numa página nova,
 * com a mesma formatação da exportação individual (inclusive as fotos de referência).
 */
export function scriptsBundleDocument(items: ScriptBundleItem[], options: Omit<ScriptExportOptions, "briefingTitle">): string {
  const accent = safeColor(options.brand?.color);
  const logo = safeLogo(options.brand?.logo);
  const name = options.brand?.name?.trim() || "";
  const today = new Date().toLocaleDateString("pt-BR");
  const totalSeconds = items.reduce((sum, item) => sum + totalDuration(item.data.scenes).seconds, 0);
  const toc = items
    .map((item, index) => {
      const info = [item.data.client.trim(), item.projectName?.trim() ? `Projeto: ${item.projectName.trim()}` : "", item.data.format.trim(), `${item.data.scenes.length} ${item.data.scenes.length === 1 ? "cena" : "cenas"}`]
        .filter(Boolean)
        .join(" · ");
      return `<li><span class="num">${index + 1}</span><span><a href="#roteiro-${index + 1}">${escapeHtml(titleOf(item.data))}</a><span class="info">${escapeHtml(info)}</span></span><span class="dur">${totalDuration(item.data.scenes).label}</span></li>`;
    })
    .join("");
  const cover = `<section class="cover">
  <div class="brand">${logo ? `<img src="${logo}" alt="${escapeHtml(name || "Logo")}">` : name ? `<b>${escapeHtml(name)}</b>` : ""}<span>Roteiros</span></div>
  <h1>${items.length} ${items.length === 1 ? "roteiro" : "roteiros"}</h1>
  <p class="sub">Duração somada ${clock(totalSeconds)} · Gerado em ${today}${name ? ` · ${escapeHtml(name)}` : ""}</p>
  <ol class="toc">${toc}</ol>
</section>`;
  const scripts = items
    .map(
      (item, index) =>
        `<section class="script" id="roteiro-${index + 1}"><p class="of">Roteiro ${index + 1} de ${items.length}</p>${scriptContent(item.data, {
          ...options,
          briefingTitle: item.briefingTitle,
        })}</section>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(options.docTitle?.trim() || `Roteiros (${items.length})`)}</title><style>${DOC_CSS(accent, options.layout)}${BUNDLE_CSS(accent)}</style></head>
<body><main class="page">${cover}${scripts}<p class="foot">Gerado em ${today}${name ? ` · ${escapeHtml(name)}` : ""}</p></main></body></html>`;
}

/* ------------------------------- Word e nome do arquivo ------------------------------- */

/**
 * O mesmo HTML preparado para abrir no Word: namespaces do Office, visualização de impressão
 * e BOM (sem ele, acentos e emojis podem virar símbolos estranhos em algumas versões do Word).
 */
export function wordDocument(html: string): string {
  const withNamespaces = html.replace(
    /<html([^>]*)>/i,
    '<html$1 xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">',
  );
  const withView = withNamespaces.replace(
    /<head>/i,
    "<head><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->",
  );
  return `\ufeff${withView}`;
}

/**
 * Nome de arquivo seguro (sem / \\ : * ? " < > | e controles), preservando acentos e espaços,
 * com no máximo 120 caracteres. Vazio vira `fallback`.
 */
export function safeFileName(value: string, fallback = "roteiro") {
  const clean = value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .slice(0, 120)
    .trim();
  return clean || fallback;
}

/** "01", "02"… com o número de dígitos do total (10 roteiros → 01…10). */
export function orderPrefix(index: number, total: number) {
  return String(index + 1).padStart(Math.max(2, String(total).length), "0");
}
