/*
 * Service worker do Noma (PWA): guarda o "esqueleto" do app (páginas visitadas, JS/CSS do Next,
 * ícones) para o sistema abrir sem conexão. Os dados da API NÃO passam por aqui: ficam no
 * IndexedDB, separados por usuário + empresa (ver src/lib/offline/client.ts).
 *
 * - Navegação (HTML): rede primeiro; sem rede, a última cópia da mesma página (ou de uma página
 *   do mesmo tipo, ex.: outro projeto) e, por fim, um aviso simples de offline.
 * - /_next/static: em produção os arquivos têm hash → cache primeiro; em localhost, rede primeiro.
 * - Mensagem { type: "warm", routes } pré-carrega as telas principais para o uso offline.
 */
const VERSION = "v2";
const PAGES = `noma-pages-${VERSION}`;
const STATIC = `noma-static-${VERSION}`;
const PRECACHE = ["/manifest.webmanifest", "/favicon.ico", "/brand/favicon.png", "/apple-touch-icon.png", "/brand/noma-n.png", "/brand/icon-192.png"];
const DEV = self.location.hostname === "localhost" || self.location.hostname === "127.0.0.1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("noma-") && key !== PAGES && key !== STATIC).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function isStatic(url) {
  return url.pathname.startsWith("/_next/static/") || /\.(?:js|css|png|jpg|jpeg|svg|ico|webp|woff2?|webmanifest)$/.test(url.pathname);
}

function skip(url) {
  return url.pathname.startsWith("/_next/webpack-hmr") || url.pathname.startsWith("/__nextjs") || url.pathname.startsWith("/_next/data/") || url.pathname === "/sw.js";
}

const OFFLINE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Noma · offline</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#1b1614;color:#efe6d8;text-align:center;padding:16px}button{margin-top:16px;padding:10px 18px;border-radius:999px;border:0;background:#c9a45c;color:#1b1614;font-weight:600}</style></head>
<body><div><h1 style="font-size:20px">Você está offline</h1><p>Esta tela ainda não foi aberta neste aparelho. Abra-a uma vez com internet para usá-la offline.</p><button onclick="location.reload()">Tentar de novo</button></div></body></html>`;

async function pageFallback(request) {
  const cache = await caches.open(PAGES);
  const url = new URL(request.url);
  const exact = await cache.match(url.pathname);
  if (exact) return exact;
  // Mesma rota dinâmica (ex.: /projetos/<outro id>): o HTML do pages router é o mesmo.
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length > 1) {
    for (const key of await cache.keys()) {
      const other = new URL(key.url).pathname.split("/").filter(Boolean);
      if (other.length === segments.length && other[0] === segments[0]) return cache.match(key);
    }
  }
  return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function navigation(request) {
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic" && !response.redirected) {
      const copy = response.clone();
      caches.open(PAGES).then((cache) => cache.put(new URL(request.url).pathname, copy));
    }
    return response;
  } catch {
    return pageFallback(request);
  }
}

async function staticAsset(request) {
  const cache = await caches.open(STATIC);
  if (!DEV) {
    const cached = await cache.match(request);
    if (cached) return cached;
  }
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || skip(url)) return;
  if (request.mode === "navigate") {
    event.respondWith(navigation(request));
    return;
  }
  if (isStatic(url)) event.respondWith(staticAsset(request));
});

/** Baixa o HTML das telas principais e os arquivos /_next/static que ele referencia. */
async function warm(routes) {
  const pages = await caches.open(PAGES);
  const statics = await caches.open(STATIC);
  for (const route of routes) {
    try {
      const response = await fetch(route, { credentials: "same-origin" });
      if (!response.ok || response.redirected) continue;
      const html = await response.clone().text();
      await pages.put(route, response);
      const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)]+/g) || [])];
      for (const asset of assets) {
        if (!(await statics.match(asset))) await statics.add(asset).catch(() => undefined);
      }
    } catch {
      // Sem rede: tenta na próxima visita.
    }
  }
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm" && Array.isArray(event.data.routes)) {
    const port = event.ports && event.ports[0];
    event.waitUntil(warm(event.data.routes).then(() => port && port.postMessage("done")));
  }
});
