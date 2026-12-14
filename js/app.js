// Casca do app: confere login, monta o menu conforme o perfil e abre cada tela.
// Nas próximas fases, cada tela vira um módulo em js/modules/ e é ligada aqui.
import { configurado, usuarioAtual, sair, PAPEIS } from "./firebase.js";
import { horaLocal, diaLocal } from "./core/ponto.js";
import { esc } from "./core/cadastro.js";

const $ = (id) => document.getElementById(id);

// Telas do sistema: quem vê cada uma e em que fase ela chega
const TELAS = [
  { id: "inicio", nome: "Início", papeis: ["admin", "gerente"], modulo: "./modules/inicio.js" },
  { id: "meu-ponto", nome: "Meu ponto", papeis: ["funcionario", "gerente"], modulo: "./modules/meu-ponto.js" },
  { id: "equipe", nome: "Equipe", papeis: ["admin", "gerente"], modulo: "./modules/equipe.js" },
  { id: "usuarios", nome: "Usuários", papeis: ["admin"], modulo: "./modules/usuarios.js" },
];

function card(html) { return `<section class="bg-white rounded-2xl border border-creme-escuro shadow-sm p-5">${html}</section>`; }

async function abrir(tela, perfil) {
  document.querySelectorAll("#menu button").forEach((b) => {
    const ativo = b.dataset.id === tela.id;
    b.className = `px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${ativo ? "bg-creme-claro text-marca" : "text-creme hover:bg-marca-escuro"}`;
  });
  history.replaceState(null, "", `#${tela.id}`);
  if (tela.modulo) {
    $("conteudo").innerHTML = card("Carregando…");
    try { const m = await import(tela.modulo); await m.montar($("conteudo"), perfil); }
    catch (e) { console.error(e); $("conteudo").innerHTML = card(`<p class="text-red-700">Erro ao abrir a tela: ${e.message}</p>`); }
    return;
  }
  $("conteudo").innerHTML = card(`
    <h2 class="font-titulo text-3xl text-marca tracking-wide">${tela.nome}</h2>
    <p class="mt-2 text-stone-600">Esta tela chega na <b>Fase ${tela.fase}</b>.</p>
    <p class="mt-4 text-sm text-stone-500">Login funcionando: ${esc(perfil.nome)} (${PAPEIS[perfil.papel] || perfil.papel}) · ${diaLocal(Date.now()).split("-").reverse().join("/")} ${horaLocal(Date.now())}</p>`);
}

async function iniciar() {
  if (!configurado) { location.replace("index.html"); return; }
  const r = await usuarioAtual();
  if (!r?.user || !r.perfil || r.perfil.ativo !== true) { if (r?.user) await sair(); location.replace("index.html"); return; }
  const perfil = r.perfil;
  if (perfil.papel === "quiosque") { location.replace("ponto.html"); return; }

  $("quem").textContent = `${perfil.nome} · ${PAPEIS[perfil.papel] || "perfil inválido"}`;
  const minhas = TELAS.filter((t) => t.papeis.includes(perfil.papel));
  $("menu").innerHTML = minhas.map((t) => `<button data-id="${t.id}">${t.nome}</button>`).join("");
  $("menu").addEventListener("click", (e) => { const t = minhas.find((x) => x.id === e.target.dataset?.id); if (t) abrir(t, perfil); });
  if (!minhas.length) {
    $("conteudo").innerHTML = card(PAPEIS[perfil.papel] ? "Seu perfil não tem telas liberadas."
      : `<p class="text-red-700 font-semibold">Perfil não reconhecido: “${esc(perfil.papel)}”.</p><p class="mt-2">No Firebase > Firestore > usuarios > seu documento, o campo <b>papel</b> precisa ser exatamente: <code>admin</code>, <code>gerente</code>, <code>funcionario</code> ou <code>quiosque</code> (minúsculo, sem acento).</p>`);
    return;
  }
  abrir(minhas.find((t) => `#${t.id}` === location.hash) || minhas[0], perfil);
  // links internos (ex.: "Ver ajustes" no Início)
  window.addEventListener("hashchange", () => { const t = minhas.find((x) => `#${x.id}` === location.hash); if (t) abrir(t, perfil); });
}

$("sair").addEventListener("click", async () => { await sair(); location.replace("index.html"); });
iniciar().catch((e) => { console.error(e); $("conteudo").innerHTML = card(`<p class="text-red-700">Erro ao carregar: ${e.message}</p>`); });
