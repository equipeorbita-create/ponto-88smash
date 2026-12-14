// Janela "Conferência de fotos" (só para o dono): Entrada e Saída lado a lado, com hora, forma de conferência
// (rosto/PIN), integridade (hash SHA-256) e os demais registros do dia. As fotos vêm do Drive pelo script do Google.
import { auth } from "../firebase.js";
import { TIPOS_PONTO, horaLocal } from "../core/ponto.js";
import { esc } from "../core/cadastro.js";
import { idDaFoto, tamanhoLegivel } from "../core/foto-pura.js";
import { buscarFotos, motivoScript } from "../foto.js";
import { abrirModal, icone, toast } from "./ui.js";

const dataLonga = (dia) => { const t = new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1); };

function seloConferencia(r) {
  if (r.origem === "ponto") return `<span class="selo-neutro">${icone("relogio", "w-3.5 h-3.5")}Celular</span>`;
  if (r.origem === "ajuste") return `<span class="selo-neutro">${icone("documento", "w-3.5 h-3.5")}Ajuste aprovado</span>`;
  if (r.origem === "edicao" || r.incluido) return `<span class="selo-neutro">${icone("lapis", "w-3.5 h-3.5")}Incluído pelo dono</span>`;
  if (r.metodo === "senha") return `<span class="selo-alerta">${icone("chave", "w-3.5 h-3.5")}PIN (sem facial)</span>`;
  if (r.metodo === "facial+senha") return `<span class="selo-ok">${icone("rosto", "w-3.5 h-3.5")}Rosto cadastrado + PIN</span>`;
  const conf = r.distancia == null ? "" : r.distancia < 0.4 ? " · semelhança alta" : " · semelhança média";
  return `<span class="selo-ok">${icone("rosto", "w-3.5 h-3.5")}Rosto reconhecido${conf}</span>`;
}

function semFotoTexto(r) {
  if (r.origem === "ponto") return "Registrado pelo celular: não tem foto.";
  if (r.origem === "ajuste") return "Lançado por ajuste aprovado: não tem foto.";
  if (r.incluido || r.origem === "edicao") return "Incluído pelo dono: não tem foto.";
  return r.fotoErro ? `A foto não foi salva (${esc(String(r.fotoErro).split(" ")[0])}).` : "Sem foto de conferência.";
}

function cartao(r, destaque) {
  const id = idDaFoto(r);
  return `<figure class="overflow-hidden rounded-2xl border border-stone-200 bg-white ${destaque ? "" : "text-sm"}">
    <div class="relative aspect-[4/3] bg-stone-100">
      ${id ? `<div data-foto="${esc(id)}" class="esqueleto absolute inset-0 rounded-none"></div>` : `<div class="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-stone-600">${icone("camera", "w-8 h-8")}<span>${semFotoTexto(r)}</span></div>`}
      <span class="pointer-events-none absolute left-3 top-3 z-10 rounded-lg bg-black/65 px-2.5 py-1 text-sm font-semibold text-white">${TIPOS_PONTO[r.tipo]}</span>
    </div>
    <figcaption class="space-y-2 p-3">
      <div class="flex flex-wrap items-center gap-2"><span class="${destaque ? "text-2xl" : "text-lg"} font-semibold tabular-nums">${horaLocal(r.ms, true)}</span>${r.editado && !r.incluido ? `<span class="selo-info">corrigido (era ${horaLocal(r.msOriginal)})</span>` : ""}</div>
      <div class="flex flex-wrap gap-1.5">${seloConferencia(r)}</div>
      ${id ? `<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
          <span class="inline-flex items-center gap-1" title="Impressão digital (SHA-256): prova de que a foto não foi alterada">${icone("escudo", "w-3.5 h-3.5")}<span data-hash="${esc(id)}" class="font-mono">${r.fotoHash ? esc(r.fotoHash.slice(0, 12)) + "…" : "—"}</span></span>
          ${r.fotoBytes ? `<span>${tamanhoLegivel(r.fotoBytes)}</span>` : ""}
          ${r.foto ? `<a href="${esc(r.foto)}" target="_blank" rel="noopener" class="font-medium text-marca underline">Abrir no Drive</a>` : ""}</div>` : ""}
    </figcaption></figure>`;
}

// regs: registros (já com as correções) do dia, em ordem
export function abrirFotosDoDia({ nome, dia, regs }) {
  const ordenados = [...regs].sort((a, b) => a.ms - b.ms);
  const entrada = ordenados.find((r) => r.tipo === "entrada"), saida = [...ordenados].reverse().find((r) => r.tipo === "saida");
  const outros = ordenados.filter((r) => r !== entrada && r !== saida);
  const principal = (r, tipo) => (r ? cartao(r, true) : `<div class="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-4 text-center text-stone-600">${icone(tipo === "entrada" ? "entrada" : "saida", "w-8 h-8")}<span>Sem ${tipo === "entrada" ? "entrada" : "saída"} neste dia.</span></div>`);
  const d = abrirModal({
    titulo: "Conferência de fotos", subtitulo: `${esc(nome)} · ${dataLonga(dia)}`, largura: "sm:w-[min(56rem,calc(100vw-2rem))]",
    corpo: `<div class="grid gap-4 sm:grid-cols-2">${principal(entrada, "entrada")}${principal(saida, "saida")}</div>
      ${outros.length ? `<div><h3 class="mb-2 text-sm font-semibold text-stone-800">Outros registros do dia</h3><div class="grid grid-cols-2 gap-3 sm:grid-cols-3">${outros.map((r) => cartao(r, false)).join("")}</div></div>` : ""}
      <p class="flex items-start gap-2 text-xs text-stone-600">${icone("info", "w-4 h-4 mt-0.5")}<span>As fotos ficam numa pasta privada do Google Drive e só os donos veem. A impressão digital (SHA-256) foi conferida quando a foto foi salva: se a foto for trocada, ela não bate mais.</span></p>
      <p data-status class="text-sm text-stone-700" role="status"></p>`,
    acoes: [{ valor: "cancelar", texto: "Fechar", classe: "btn-primario" }],
  });
  carregar(d, ordenados);
  return d;
}

async function carregar(d, regs) {
  const ids = regs.map(idDaFoto).filter(Boolean);
  if (!ids.length) return;
  const status = d.querySelector("[data-status]");
  status.textContent = "Carregando fotos do Drive…";
  try {
    const fotos = await buscarFotos(await auth.currentUser.getIdToken(), ids);
    status.textContent = "";
    for (const [id, f] of Object.entries(fotos)) {
      d.querySelectorAll(`[data-foto="${CSS.escape(id)}"]`).forEach((alvo) => {
        if (!f || f.erro) { alvo.outerHTML = `<div class="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-stone-600">Foto indisponível (${esc(f?.erro || "erro")}).</div>`; return; }
        alvo.outerHTML = `<button type="button" data-ampliar class="absolute inset-0 cursor-zoom-in" aria-label="Ampliar a foto"><img src="${f.src}" alt="Foto de conferência" class="h-full w-full object-cover"></button>`;
      });
      if (f?.hash) d.querySelectorAll(`[data-hash="${CSS.escape(id)}"]`).forEach((h) => { h.textContent = f.hash.slice(0, 12) + "…"; h.title = f.hash; });
    }
    d.querySelectorAll("[data-ampliar]").forEach((b) => (b.onclick = () => {
      const img = b.querySelector("img"); const fig = b.closest("figure");
      const ampliado = fig.classList.toggle("sm:col-span-2");
      img.classList.toggle("object-cover", !ampliado); img.classList.toggle("object-contain", ampliado); img.classList.toggle("bg-black", ampliado);
    }));
  } catch (e) {
    status.className = "text-sm text-red-700";
    status.textContent = `Não foi possível carregar as fotos: ${motivoScript(e.codigo || e.message)}.`;
    d.querySelectorAll("[data-foto]").forEach((alvo) => { alvo.classList.remove("esqueleto"); });
    toast("Fotos indisponíveis agora.", "erro");
  }
}

export const temFoto = (r) => !!idDaFoto(r);
