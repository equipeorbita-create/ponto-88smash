// Casca do app: confere o login, monta o menu conforme o perfil e abre cada tela.
// Computador: menu lateral (recolhível). Celular: cabeçalho compacto + menu inferior.
import { configurado, usuarioAtual, sair, PAPEIS } from "./firebase.js";
import { esc } from "./core/cadastro.js";
import { iniciais } from "./core/quiosque.js";
import { icone, erroBloco } from "./ui/ui.js";
import { trocarPin, exigirPin } from "./ui/conta.js";

const $ = (id) => document.getElementById(id);

// Telas do sistema. O ponto do dia a dia é batido no TABLET; estas telas são para celular e computador.
const TELAS = [
  { id: "inicio", nome: "Início", icone: "inicio", papeis: ["admin", "gerente"], modulo: "./modules/inicio.js", sub: "O ponto de hoje" },
  { id: "meu-ponto", nome: "Meu ponto", icone: "relogio", papeis: ["funcionario", "gerente"], modulo: "./modules/meu-ponto.js", sub: "Seus registros, pedidos e comprovantes" },
  { id: "equipe", nome: "Equipe", icone: "equipe", papeis: ["admin", "gerente"], modulo: "./modules/equipe.js", sub: "Espelho, escala, frequência, ajustes e fechamento" },
  { id: "usuarios", nome: "Usuários", icone: "usuarios", papeis: ["admin"], modulo: "./modules/usuarios.js", sub: "Pessoas, fichas, tablet e configurações" },
];

let minhas = [], perfil = null, atual = null;

function lerPref(k) { try { return localStorage.getItem(k); } catch { return null; } }
function gravarPref(k, v) { try { localStorage.setItem(k, v); } catch { /* sem storage */ } }

function desenharMenus() {
  $("menuLateral").innerHTML = minhas.map((t) => `
    <a href="#${t.id}" data-id="${t.id}" class="item-menu flex items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-medium text-stone-700 hover:bg-stone-100" title="${t.nome}">
      ${icone(t.icone)}<span class="rotulo-menu truncate">${t.nome}</span></a>`).join("");
  $("menuInferior").innerHTML = `<div class="mx-auto grid max-w-md" style="grid-template-columns: repeat(${minhas.length}, minmax(0, 1fr))">${minhas.map((t) => `
    <a href="#${t.id}" data-id="${t.id}" class="item-menu flex min-h-[60px] flex-col items-center justify-center gap-1 text-xs font-medium text-stone-600">
      ${icone(t.icone, "w-6 h-6")}<span>${t.nome}</span></a>`).join("")}</div>`;
}

function marcarAtivo(id) {
  document.querySelectorAll(".item-menu").forEach((a) => {
    const ativo = a.dataset.id === id;
    a.setAttribute("aria-current", ativo ? "page" : "false");
    a.classList.toggle("bg-marca-50", ativo && a.closest("#menuLateral"));
    a.classList.toggle("text-marca", ativo);
    a.classList.toggle("text-stone-700", !ativo && !!a.closest("#menuLateral"));
    a.classList.toggle("text-stone-600", !ativo && !!a.closest("#menuInferior"));
  });
}

function aplicarRecolhido(recolhido) {
  $("lateral").classList.toggle("w-64", !recolhido);
  $("lateral").classList.toggle("w-20", recolhido);
  $("pagina").classList.toggle("lg:pl-64", !recolhido);
  $("pagina").classList.toggle("lg:pl-20", recolhido);
  document.querySelectorAll("#lateral .rotulo-menu").forEach((el) => el.classList.toggle("hidden", recolhido));
  $("recolher").innerHTML = `${icone(recolhido ? "expandir" : "recolher")}<span class="rotulo-menu ${recolhido ? "hidden" : ""}">Recolher menu</span>`;
  $("recolher").setAttribute("aria-label", recolhido ? "Expandir menu" : "Recolher menu");
  $("recolher").setAttribute("aria-expanded", String(!recolhido));
}

async function abrir(tela) {
  atual = tela;
  marcarAtivo(tela.id);
  $("tituloPagina").textContent = tela.nome;
  $("subtituloPagina").textContent = tela.sub;
  document.title = `${tela.nome} · Ponto 88 Smash`;
  if (location.hash !== `#${tela.id}`) history.replaceState(null, "", `#${tela.id}`);
  const alvo = $("conteudo");
  alvo.innerHTML = `<div class="space-y-4" aria-busy="true"><div class="esqueleto h-24"></div><div class="esqueleto h-64"></div></div>`;
  try { const m = await import(tela.modulo); if (atual === tela) await m.montar(alvo, perfil); }
  catch (e) { console.error(e); alvo.innerHTML = erroBloco(`Erro ao abrir a tela: ${e.message}`); }
}

async function iniciar() {
  if (!configurado) { location.replace("index.html"); return; }
  const r = await usuarioAtual();
  if (!r?.user || !r.perfil || r.perfil.ativo !== true) { if (r?.user) await sair(); location.replace("index.html"); return; }
  perfil = r.perfil;
  if (perfil.papel === "quiosque") { location.replace("ponto.html"); return; }

  $("nomeLateral").textContent = perfil.nome;
  $("papelLateral").textContent = PAPEIS[perfil.papel] || "perfil inválido";
  $("avatarLateral").textContent = iniciais(perfil.nome);
  minhas = TELAS.filter((t) => t.papeis.includes(perfil.papel));
  if (!minhas.length) {
    $("tituloPagina").textContent = "Acesso";
    $("conteudo").innerHTML = PAPEIS[perfil.papel]
      ? erroBloco("Seu perfil não tem telas liberadas.")
      : `<div class="aviso-erro">${icone("erro")}<div><p class="font-semibold">Perfil não reconhecido: “${esc(perfil.papel)}”.</p><p class="mt-1">No Firebase > Firestore > usuarios > seu documento, o campo <b>papel</b> precisa ser exatamente: <code>admin</code>, <code>gerente</code>, <code>funcionario</code> ou <code>quiosque</code>.</p></div></div>`;
    return;
  }
  await exigirPin(perfil); // primeiro acesso: cria o próprio PIN
  desenharMenus();
  aplicarRecolhido(lerPref("menuRecolhido") === "1");
  $("recolher").onclick = () => { const r2 = !$("lateral").classList.contains("w-20"); gravarPref("menuRecolhido", r2 ? "1" : "0"); aplicarRecolhido(r2); };
  window.addEventListener("hashchange", () => { const t = minhas.find((x) => `#${x.id}` === location.hash); if (t && t !== atual) abrir(t); });
  abrir(minhas.find((t) => `#${t.id}` === location.hash) || minhas[0]);
}

const fazerSair = async () => { await sair(); location.replace("index.html"); };
$("sairLateral").onclick = fazerSair;
$("sairTopo").onclick = fazerSair;
$("senhaLateral").onclick = trocarPin;
$("senhaTopo").onclick = trocarPin;
iniciar().catch((e) => { console.error(e); $("conteudo").innerHTML = erroBloco(`Erro ao carregar: ${e.message}`); });
