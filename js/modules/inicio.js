// Tela "Início" do dono e do gerente: o ponto de hoje, em tempo de bater o olho.
import { erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { situacaoHoje, contarCategorias, ordenarHoje, CATEGORIAS } from "../core/equipe.js";
import { TIPOS_FOLGA } from "../core/escala.js";
import { esc } from "../core/cadastro.js";
import { carregarBase, registrosPeriodo, ajustesPendentes } from "./dados-equipe.js";

const card = (html, extra = "") => `<section class="bg-white rounded-2xl border border-creme-escuro shadow-sm p-4 ${extra}">${html}</section>`;
let timer = null;

export async function montar(el, perfil) {
  clearInterval(timer);
  await desenhar(el, perfil);
  // atualiza sozinho a cada 2 minutos enquanto a tela estiver aberta
  timer = setInterval(() => { if (document.body.contains(el) && location.hash === "#inicio") desenhar(el, perfil, true); else clearInterval(timer); }, 120e3);
}

async function desenhar(el, perfil, silencioso = false) {
  if (!silencioso) el.innerHTML = card("Carregando o ponto de hoje…");
  try {
    const agora = Date.now(), hoje = diaLocal(agora);
    const desde = Date.parse(`${hoje}T00:00:00-03:00`) - 864e5; // desde ontem (turnos que viram a noite)
    const [base, pend] = await Promise.all([carregarBase(), ajustesPendentes()]);
    const ativos = base.pessoas.filter((p) => p.ativo === true);
    const linhas = ordenarHoje(await Promise.all(ativos.map(async (p) => ({
      ...p, ...situacaoHoje({ registros: await registrosPeriodo(p.uid, desde, agora + 60e3), edicoes: base.edicoesDe(p.uid), ficha: base.fichaDe(p.uid), folgas: base.folgasDe(p.uid), agoraMs: agora }),
    }))));
    const c = contarCategorias(linhas);
    const semHorario = ativos.filter((p) => !base.fichaDe(p.uid).horaEntrada).length;
    const semFacial = linhas.reduce((s, l) => s + l.semFacial, 0);

    const bloco = (n, t, cor) => `<div class="rounded-2xl p-3 text-center ${n ? cor : "bg-stone-50 text-stone-400"}"><div class="text-3xl font-bold">${n}</div><div class="text-xs">${t}</div></div>`;
    const alertas = [
      pend.length && perfil.papel === "admin" ? `<a href="#equipe" data-aba="ajustes" class="block rounded-xl bg-amber-50 border border-amber-200 p-3">📝 <b>${pend.length}</b> pedido(s) de ajuste aguardando você. <u>Ver</u></a>` : "",
      pend.length && perfil.papel !== "admin" ? `<div class="rounded-xl bg-amber-50 border border-amber-200 p-3">📝 <b>${pend.length}</b> pedido(s) de ajuste aguardando os donos.</div>` : "",
      c.esquecido ? `<div class="rounded-xl bg-amber-50 border border-amber-200 p-3">⏰ <b>${c.esquecido}</b> pessoa(s) com turno aberto há mais de 16 h (esqueceu a saída?). Corrija em Equipe > Espelho.</div>` : "",
      semFacial ? `<div class="rounded-xl bg-sky-50 border border-sky-200 p-3">🔑 <b>${semFacial}</b> registro(s) hoje feitos com senha (sem facial). Vale conferir.</div>` : "",
      semHorario ? `<div class="rounded-xl bg-stone-50 border border-stone-200 p-3">ℹ️ ${semHorario} pessoa(s) sem horário na ficha: para elas não há controle de falta/atraso. Preencha em Usuários > Ficha.</div>` : "",
    ].filter(Boolean).join("");

    const lista = linhas.map((l) => {
      const cat = CATEGORIAS[l.cat];
      const det = [
        l.ultimo ? `${TIPOS_PONTO[l.ultimo.tipo]} às ${horaLocal(l.ultimo.ms)}${diaLocal(l.ultimo.ms) !== hoje ? " (ontem)" : ""}` : "",
        l.previsto ? `escala ${l.previsto}` : "",
        l.folga ? TIPOS_FOLGA[l.folga] : "",
        l.atrasoMin ? `<span class="text-amber-700">atraso ${l.atrasoMin} min</span>` : "",
      ].filter(Boolean).join(" · ");
      return `<li class="py-3 flex items-center gap-3">
        <div class="flex-1 min-w-0"><div class="font-semibold">${esc(l.nome)}</div><div class="text-sm text-stone-600">${det || "&nbsp;"}</div></div>
        <div class="text-right text-sm tabular-nums">${l.segundos ? fmtHoras(l.segundos) : ""}${l.emAndamento ? '<div class="text-xs text-stone-500">em andamento</div>' : ""}</div>
        <span class="text-xs rounded-full px-2 py-1 whitespace-nowrap ${cat.cor}">${cat.nome}</span>
      </li>`;
    }).join("");

    el.innerHTML = `<div class="space-y-4">
      ${card(`<div class="flex items-center gap-2 flex-wrap">
          <h2 class="font-titulo text-3xl text-marca tracking-wide flex-1">Ponto de hoje</h2>
          <span class="text-sm text-stone-500">${new Date(agora).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "long" })} · atualizado às ${horaLocal(agora)}</span>
          <button id="atualizar" class="rounded-lg border border-marca text-marca px-3 py-1 text-sm">Atualizar</button>
        </div>
        <div class="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
          ${bloco(c.trabalhando + c.intervalo, "na loja", "bg-green-50 text-green-800")}
          ${bloco(c.nao_chegou, "não chegaram", "bg-red-50 text-red-800")}
          ${bloco(c.falta, "faltaram", "bg-red-50 text-red-800")}
          ${bloco(linhas.filter((l) => l.atrasoMin).length, "atrasaram", "bg-amber-50 text-amber-800")}
          ${bloco(c.saiu, "já saíram", "bg-stone-100 text-stone-700")}
          ${bloco(c.folga, "de folga", "bg-sky-50 text-sky-800")}
        </div>`)}
      ${alertas ? `<div class="space-y-2">${alertas}</div>` : ""}
      ${card(linhas.length ? `<ul class="divide-y divide-stone-200">${lista}</ul>` : '<p class="text-stone-500">Nenhum funcionário ativo. Cadastre em Usuários.</p>')}
    </div>`;
    el.querySelector("#atualizar").onclick = () => desenhar(el, perfil);
    el.querySelector("[data-aba=ajustes]")?.addEventListener("click", () => { try { sessionStorage.setItem("abaEquipe", "ajustes"); } catch { /* sem storage */ } });
  } catch (e) { el.innerHTML = card(`<p class="text-red-700">${esc(erroAmigavel(e))}</p>`); }
}
