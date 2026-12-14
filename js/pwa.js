// Liga o PWA: registra o service worker e oferece "Instalar app" (Android/computador) ou explica no iPhone/iPad.
const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pedido = null;

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1" || location.hostname === "localhost")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.warn("PWA:", e)));
}

function mostrarBotoes() {
  document.querySelectorAll("[data-instalar]").forEach((b) => { b.hidden = instalado() || (!pedido && !ehIOS); });
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pedido = e; mostrarBotoes(); });
window.addEventListener("appinstalled", () => { pedido = null; mostrarBotoes(); });

export async function instalarApp() {
  if (pedido) { pedido.prompt(); await pedido.userChoice.catch(() => {}); pedido = null; mostrarBotoes(); return; }
  if (ehIOS) {
    const { abrirModal } = await import("./ui/ui.js");
    abrirModal({
      titulo: "Instalar no iPhone ou iPad",
      corpo: `<ol class="list-decimal space-y-2 pl-5 text-stone-800"><li>Abra este site no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com a seta para cima).</li><li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li></ol>`,
      acoes: [{ valor: "cancelar", texto: "Entendi", classe: "btn-primario" }],
    });
  }
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-instalar]")) instalarApp(); });
document.addEventListener("DOMContentLoaded", mostrarBotoes);
mostrarBotoes();
