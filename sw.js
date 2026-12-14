// Service worker do Ponto 88 Smash (PWA).
// - Telas e código: busca na INTERNET primeiro (sempre a versão mais nova); sem internet, usa a cópia guardada.
// - Fontes, imagens, reconhecimento facial e SDK do Firebase (arquivos que não mudam): usa a cópia guardada.
// - Nunca guarda dados: Firebase (banco/login) e o script das fotos passam direto.
const VERSAO = "ponto88-v1";
const ESSENCIAIS = ["./", "./index.html", "./app.html", "./ponto.html", "./privacidade.html", "./css/app.css", "./manifest.webmanifest",
  "./img/logo.png", "./img/logo-escuro.png", "./img/icone-192.png", "./fonts/inter-latin-400-normal.woff2", "./fonts/inter-latin-600-normal.woff2", "./fonts/bebas-neue-latin-400-normal.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const imutavel = (url) => url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")
  || (url.origin === self.location.origin && /\/(vendor|fonts|img)\//.test(url.pathname));

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;                                   // gravações nunca passam pelo cache
  if (url.origin !== self.location.origin && !imutavel(url)) return;  // Firebase, Google, script das fotos: direto
  e.respondWith(imutavel(url) ? cacheAntes(req) : redeAntes(req));
});

async function cacheAntes(req) {
  const c = await caches.open(VERSAO), guardado = await c.match(req);
  if (guardado) return guardado;
  const r = await fetch(req);
  if (r.ok) c.put(req, r.clone());
  return r;
}
async function redeAntes(req) {
  const c = await caches.open(VERSAO);
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(req, { signal: ctl.signal, cache: "no-cache" });
    clearTimeout(t);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const guardado = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" ? await c.match("./index.html") : null);
    if (guardado) return guardado;
    throw err;
  }
}
