// Tela "Início" do dono e do gerente: o ponto de hoje, para bater o olho.
import { erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { situacaoHoje, contarCategorias, ordenarHoje, CATEGORIAS } from "../core/equipe.js";
import { TIPOS_FOLGA, temEscala } from "../core/escala.js";
import { esc } from "../core/cadastro.js";
import { iniciais } from "../core/quiosque.js";
import { carregarBase, registrosPeriodo, ajustesPendentes } from "./dados-equipe.js";
import { icone, esqueleto, esqueletoKpis, vazio, erroBloco } from "../ui/ui.js";
import { abrirFotosDoDia, temFoto } from "../ui/fotos.js";
import { aplicarEdicoes } from "../core/ponto-edicao.js";

// selo de cada situação (sistema de cores único)
const SELO = { trabalhando: "selo-ok", intervalo: "selo-info", esquecido: "selo-alerta", nao_chegou: "selo-erro", falta: "selo-erro", aguardando: "selo-neutro", saiu: "selo-neutro", folga: "selo-info", livre: "selo-neutro" };
let timer = null;
const dataExtenso = (ms) => { const t = new Date(ms).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1); };

export async function montar(el, perfil) {
  clearInterval(timer);
  el.innerHTML = `<div class="space-y-4">${esqueletoKpis(6)}${esqueleto(5, "h-16")}</div>`;
  await desenhar(el, perfil);
  timer = setInterval(() => { if (el.isConnected && location.hash === "#inicio") desenhar(el, perfil, true); else clearInterval(timer); }, 120e3);
}

async function desenhar(el, perfil, silencioso = false) {
  try {
    const agora = Date.now(), hoje = diaLocal(agora);
    const desde = Date.parse(`${hoje}T00:00:00-03:00`) - 864e5; // desde ontem (turnos que viram a noite)
    const [base, pend] = await Promise.all([carregarBase(), ajustesPendentes()]);
    const ativos = base.pessoas.filter((p) => p.ativo === true);
    const linhas = ordenarHoje(await Promise.all(ativos.map(async (p) => {
      const registros = await registrosPeriodo(p.uid, desde, agora + 60e3);
      const regsHoje = aplicarEdicoes(registros, base.edicoesDe(p.uid)).efetivos.filter((r) => diaLocal(r.ms) === hoje);
      return { ...p, regsHoje, ...situacaoHoje({ registros, edicoes: base.edicoesDe(p.uid), ficha: base.fichaDe(p.uid), folgas: base.folgasDe(p.uid), agoraMs: agora }) };
    })));
    if (!el.isConnected) return;
    const c = contarCategorias(linhas);
    const semHorario = ativos.filter((p) => !temEscala(base.fichaDe(p.uid))).length;
    const semFacial = linhas.reduce((s, l) => s + l.semFacial, 0);
    const atrasaram = linhas.filter((l) => l.atrasoMin).length;

    const kpi = (n, t, ic, cor) => `<div class="kpi flex items-start gap-3">
      <div class="rounded-lg p-2 ${n ? cor : "bg-stone-100 text-stone-500"}">${icone(ic, "w-5 h-5")}</div>
      <div><div class="kpi-valor">${n}</div><div class="kpi-rotulo">${t}</div></div></div>`;

    const alertas = [
      pend.length ? `<div class="aviso-alerta items-center">${icone("documento")}<div class="flex-1"><b>${pend.length}</b> pedido(s) de “esqueci de bater” ${perfil.papel === "admin" ? "aguardando a sua decisão" : "aguardando os donos"}.</div>
        ${perfil.papel === "admin" ? '<a href="#equipe" data-aba="ajustes" class="btn-secundario btn-pequeno">Ver pedidos</a>' : ""}</div>` : "",
      c.esquecido ? `<div class="aviso-alerta">${icone("relogio")}<div><b>${c.esquecido}</b> pessoa(s) com turno aberto há mais de 16 h (esqueceu a saída?). Corrija em Equipe › Espelho.</div></div>` : "",
      semFacial ? `<div class="aviso-info">${icone("chave")}<div><b>${semFacial}</b> registro(s) hoje feitos com senha (sem reconhecimento facial). Vale conferir.</div></div>` : "",
      semHorario ? `<div class="aviso-neutro">${icone("info")}<div>${semHorario} pessoa(s) sem horário na ficha: para elas não há controle de falta e atraso. ${perfil.papel === "admin" ? '<a href="#usuarios" class="font-medium text-marca underline">Preencher fichas</a>' : ""}</div></div>` : "",
    ].filter(Boolean).join("");

    const lista = linhas.map((l) => {
      const det = [
        l.ultimo ? `${TIPOS_PONTO[l.ultimo.tipo]} às ${horaLocal(l.ultimo.ms)}${diaLocal(l.ultimo.ms) !== hoje ? " (ontem)" : ""}` : "Sem registro hoje",
        l.previsto ? `Escala ${l.previsto}` : "",
        l.folga ? TIPOS_FOLGA[l.folga] : "",
      ].filter(Boolean).join(" · ");
      return `<li class="flex items-center gap-3 py-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-marca-50 text-sm font-semibold text-marca-escuro" aria-hidden="true">${esc(iniciais(l.nome))}</span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="font-semibold">${esc(l.nome)}</span>
            <span class="${SELO[l.cat]}">${CATEGORIAS[l.cat].nome}</span>${l.atrasoMin ? `<span class="selo-alerta">Atraso ${l.atrasoMin} min</span>` : ""}</div>
          <div class="mt-0.5 text-sm text-stone-600">${det}</div>
        </div>
        ${perfil.papel === "admin" && l.regsHoje.some(temFoto) ? `<button data-fotos="${l.uid}" class="btn-icone h-10 w-10 min-h-0 text-marca hover:bg-marca-50" aria-label="Fotos de hoje de ${esc(l.nome)}" title="Fotos de hoje">${icone("camera")}</button>` : ""}
        <div class="shrink-0 text-right">
          <div class="font-semibold tabular-nums">${l.segundos ? fmtHoras(l.segundos) : "—"}</div>
          <div class="text-xs text-stone-600">${l.emAndamento ? "em andamento" : "hoje"}</div>
        </div>
      </li>`;
    }).join("");

    el.innerHTML = `<div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <p class="flex-1 text-sm text-stone-600"><span class="font-medium text-stone-900">${dataExtenso(agora)}</span> · atualizado às ${horaLocal(agora)}</p>
        <button id="atualizar" class="btn-secundario btn-pequeno">${icone("atualizar", "w-4 h-4")}Atualizar</button>
      </div>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        ${kpi(c.trabalhando + c.intervalo, "Na loja agora", "inicio", "bg-green-100 text-green-800")}
        ${kpi(c.nao_chegou, "Não chegaram", "alerta", "bg-red-100 text-red-800")}
        ${kpi(c.falta, "Faltaram", "erro", "bg-red-100 text-red-800")}
        ${kpi(atrasaram, "Atrasaram", "relogio", "bg-amber-100 text-amber-900")}
        ${kpi(c.saiu, "Já saíram", "saida", "bg-stone-200 text-stone-800")}
        ${kpi(c.folga, "De folga", "calendario", "bg-sky-100 text-sky-800")}
      </div>
      ${alertas ? `<div class="space-y-2">${alertas}</div>` : ""}
      <section class="cartao" aria-labelledby="t-equipe-hoje">
        <div class="cartao-cabeca"><h2 id="t-equipe-hoje" class="titulo-secao flex-1">Equipe hoje</h2><span class="text-sm text-stone-600">${linhas.length} ativo(s)</span></div>
        <div class="cartao-corpo pt-1">${linhas.length ? `<ul class="divide-y divide-stone-100">${lista}</ul>` : vazio({ icone: "equipe", titulo: "Nenhum funcionário ativo", texto: "Cadastre a equipe na tela Usuários." })}</div>
      </section>
    </div>`;
    el.querySelectorAll("[data-fotos]").forEach((b) => (b.onclick = () => { const l = linhas.find((x) => x.uid === b.dataset.fotos); abrirFotosDoDia({ nome: l.nome, dia: hoje, regs: l.regsHoje }); }));
    el.querySelector("#atualizar").onclick = () => { el.querySelector("#atualizar").disabled = true; desenhar(el, perfil); };
    el.querySelector("[data-aba=ajustes]")?.addEventListener("click", () => { try { sessionStorage.setItem("abaEquipe", "ajustes"); } catch { /* sem storage */ } });
  } catch (e) { if (!silencioso) el.innerHTML = erroBloco(erroAmigavel(e)); }
}
