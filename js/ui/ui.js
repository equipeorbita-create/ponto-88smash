// Componentes visuais compartilhados (sem dependências). Ícones desenhados para este projeto (traço 2px, 24x24).
import { esc } from "../core/cadastro.js";

const P = {
  inicio: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.6.2 4.4 1.9 5 4.9"/>',
  usuarios: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5"/>',
  sair: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  ok: '<path d="M5 12.5 10 17 19 7"/>',
  alerta: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
  erro: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  documento: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  baixar: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  lapis: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  lixeira: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  esquerda: '<path d="M15 5l-7 7 7 7"/>',
  direita: '<path d="M9 5l7 7-7 7"/>',
  recolher: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M15 10l-2 2 2 2"/>',
  expandir: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M13 10l2 2-2 2"/>',
  escudo: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  impressora: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  chave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
  rosto: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 10h.01M15 10h.01"/><path d="M9 15c1.7 1.3 4.3 1.3 6 0"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  compartilhar: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  atualizar: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16a5 5 0 0 1 6 0"/><path d="M12 19.5h.01"/>',
  semWifi: '<path d="M3 3l18 18"/><path d="M9 16a5 5 0 0 1 6 0"/><path d="M5.5 12.5a10 10 0 0 1 5-2.4"/><path d="M2 9a15 15 0 0 1 6.2-3.5"/><path d="M12 19.5h.01"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  intervalo: '<path d="M5 8h11v5a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z"/><path d="M16 9h2a2 2 0 0 1 0 4h-2"/><path d="M8 3v2M12 3v2"/>',
  entrada: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l4 4-4 4"/><path d="M3 12h10"/>',
  saida: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4"/><path d="M9 12h10"/>',
  lua: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  festa: '<path d="M4 20 9 7l8 8z"/><path d="M14 4v2M19 9h2M17.5 5.5 16 7"/>',
};

export function icone(nome, classe = "w-5 h-5") {
  return `<svg class="${classe} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[nome] || P.info}</svg>`;
}
export const ICONE_TIPO = { entrada: "entrada", intervalo_inicio: "intervalo", intervalo_fim: "relogio", saida: "saida" };

// ---------- toast (mensagem rápida no canto) ----------
function areaToasts() {
  let a = document.getElementById("toasts");
  if (!a) {
    a = document.createElement("div");
    a.id = "toasts";
    a.className = "pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:right-6 lg:left-auto";
    a.setAttribute("role", "status"); a.setAttribute("aria-live", "polite");
    document.body.appendChild(a);
  }
  return a;
}
export function toast(texto, tipo = "ok", ms = 3500) {
  const cores = { ok: "bg-green-800", erro: "bg-red-700", info: "bg-stone-800", alerta: "bg-amber-800" };
  const el = document.createElement("div");
  el.className = `toast ${cores[tipo] || cores.info} max-w-md`;
  el.innerHTML = `${icone(tipo === "erro" ? "erro" : tipo === "alerta" ? "alerta" : tipo === "info" ? "info" : "ok", "w-5 h-5 mt-0.5")}<span>${esc(texto)}</span>`;
  areaToasts().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- modal genérico ----------
// abrirModal({ titulo, subtitulo, corpo (html), acoes: [{valor, texto, classe}], aoEnviar(form, valor) -> string de erro | void })
export function abrirModal({ titulo, subtitulo = "", corpo = "", acoes = [], aoEnviar, largura = "", fixo = false }) {
  const d = document.createElement("dialog");
  d.className = `modal ${largura}`;
  d.setAttribute("aria-labelledby", "modal-titulo");
  d.innerHTML = `<form method="dialog" novalidate>
      <div class="modal-cabeca">
        <div class="flex-1 min-w-0"><h2 id="modal-titulo" class="text-lg font-semibold">${titulo}</h2>${subtitulo ? `<p class="subtitulo mt-0.5">${subtitulo}</p>` : ""}</div>
        ${fixo ? "" : `<button type="button" class="btn-icone -mr-2 -mt-1" data-fechar aria-label="Fechar">${icone("fechar")}</button>`}
      </div>
      <div class="modal-corpo">${corpo}<p class="erro-campo" data-erro role="alert"></p></div>
      ${acoes.length ? `<div class="modal-rodape">${acoes.map((a) => `<button value="${a.valor}" class="${a.classe || "btn-secundario"} ${a.extra || ""}" ${a.valor === "cancelar" ? "formnovalidate" : ""}>${a.texto}</button>`).join("")}</div>` : ""}
    </form>`;
  document.body.appendChild(d);
  const form = d.querySelector("form"), erro = d.querySelector("[data-erro]");
  const fechar = () => { d.close(); };
  d.addEventListener("close", () => d.remove());
  if (fixo) d.addEventListener("cancel", (e) => e.preventDefault()); // janela obrigatória: Esc não fecha
  else { d.addEventListener("click", (e) => { if (e.target === d) fechar(); }); d.querySelector("[data-fechar]").onclick = fechar; } // toque fora fecha
  form.addEventListener("submit", async (ev) => {
    const valor = ev.submitter?.value;
    if (valor === "cancelar" || !aoEnviar) return; // fecha
    ev.preventDefault();
    const botoes = [...form.querySelectorAll(".modal-rodape button")];
    const b = ev.submitter, textoB = b?.innerHTML;
    botoes.forEach((x) => (x.disabled = true));
    if (b) b.innerHTML = `<span class="carregando"></span>${textoB}`;
    erro.textContent = "";
    try {
      const r = await aoEnviar(form, valor);
      if (r) { erro.textContent = r; } else fechar();
    } catch (e) { erro.textContent = e?.message || String(e); }
    finally { if (d.open) { botoes.forEach((x) => (x.disabled = false)); if (b) b.innerHTML = textoB; } }
  });
  d.showModal();
  d.querySelector("input:not([type=hidden]):not([disabled]), select, textarea")?.focus();
  return d;
}

// ---------- confirmação (substitui o confirm() do navegador) ----------
export function confirmar({ titulo, texto = "", ok = "Confirmar", perigo = false }) {
  return new Promise((resolve) => {
    let resp = false;
    const d = abrirModal({
      titulo, corpo: texto ? `<p class="text-stone-700">${texto}</p>` : "",
      acoes: [{ valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: ok, classe: perigo ? "btn-perigo-cheio" : "btn-primario" }],
      aoEnviar: () => { resp = true; },
    });
    d.addEventListener("close", () => resolve(resp));
  });
}

// ---------- estados ----------
export const esqueleto = (linhas = 3, altura = "h-12") =>
  `<div class="space-y-3" aria-busy="true" aria-label="Carregando">${Array.from({ length: linhas }, () => `<div class="esqueleto ${altura}"></div>`).join("")}</div>`;
export const esqueletoKpis = (n = 4) =>
  `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-hidden="true">${Array.from({ length: n }, () => '<div class="esqueleto h-20"></div>').join("")}</div>`;

export const vazio = ({ icone: ic = "info", titulo, texto = "", acao = "" }) =>
  `<div class="vazio"><div class="rounded-full bg-stone-100 p-3 text-stone-600">${icone(ic, "w-6 h-6")}</div>
    <p class="font-semibold text-stone-900">${titulo}</p>${texto ? `<p class="text-sm text-stone-600 max-w-sm">${texto}</p>` : ""}${acao}</div>`;

export const erroBloco = (texto) => `<div class="aviso-erro">${icone("erro")}<div>${esc(texto)}</div></div>`;

// Botão em estado "carregando" enquanto uma promessa roda
export async function comCarregando(botao, fn) {
  const html = botao.innerHTML; botao.disabled = true; botao.innerHTML = `<span class="carregando"></span>${html}`;
  try { return await fn(); } finally { botao.disabled = false; botao.innerHTML = html; }
}

// Torna elementos com role="button" acionáveis pelo teclado (Enter/Espaço)
export function ativarTeclado(raiz) {
  raiz.querySelectorAll('[role="button"]').forEach((el) => {
    if (el.dataset.tecladoOk) return;
    el.dataset.tecladoOk = "1";
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); } });
  });
}
