// Tela "Equipe" (donos e gerente). Abas: Espelho, Escala, Frequência, Ajustes.
// Só os DONOS editam (edições, folgas, aprovar ajuste). O gerente só vê.
import { collection, doc, getDocs, addDoc, setDoc, deleteDoc, writeBatch, runTransaction, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { validarEdicao } from "../core/ponto-edicao.js";
import { TIPOS_FOLGA, previstoNoDia, semana, msDe, fmtMin } from "../core/escala.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, STATUS_DIA, STATUS_AJUSTE } from "../core/historico.js";
import { linhaFrequencia, csvEspelho, csvFrequencia } from "../core/equipe.js";
import { analisarLegal, feriadosDoMes } from "../core/legal.js";
import { NOMES_DIAS, diaSemana, somaDias } from "../core/rotinas.js";
import { esc } from "../core/cadastro.js";
import { carregarBase, carregarEmpresa, registrosPeriodo, baixarArquivo, ms } from "./dados-equipe.js";
import { abaFechamento } from "./fechamento.js";

const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";
const btnMarca = `${btn} bg-marca text-creme hover:bg-marca-escuro`;
const btnLinha = `${btn} border border-marca text-marca bg-white hover:bg-creme-claro`;
const campo = "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-marca";
const sel = "rounded-lg border border-stone-300 px-3 py-2";
const dataBR = (d) => d.split("-").reverse().join("/");
const COR_STATUS = { ok: "text-green-700", atraso: "text-amber-700", falta: "text-red-700", nao_chegou: "text-red-700", folga: "text-sky-700" };
const ABAS = { espelho: "Espelho de ponto", escala: "Escala", frequencia: "Frequência", ajustes: "Ajustes", fechamento: "Fechamento do mês" };

let raiz, eu, dono, base, estado, empresa;

export async function montar(el, perfil) {
  raiz = el; eu = perfil; dono = perfil.papel === "admin";
  let aba = "espelho";
  try { aba = sessionStorage.getItem("abaEquipe") || aba; sessionStorage.removeItem("abaEquipe"); } catch { /* sem storage */ }
  estado = { aba, uid: null, mes: mesesDisponiveis(Date.now())[0], semanaDe: diaLocal(Date.now()) };
  raiz.innerHTML = `<section class="bg-white rounded-2xl border border-creme-escuro shadow-sm">
      <nav id="abas" class="flex gap-1 border-b border-creme-escuro px-2 pt-2 overflow-x-auto"></nav>
      <div id="corpo" class="p-4">Carregando…</div>
    </section>
    <dialog id="dlg" class="rounded-2xl p-0 w-[min(30rem,95vw)] backdrop:bg-black/40"></dialog>`;
  try { [base, empresa] = await Promise.all([carregarBase(), carregarEmpresa()]); } catch (e) { raiz.querySelector("#corpo").innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; return; }
  estado.uid = base.pessoas.find((p) => p.ativo)?.uid || base.pessoas[0]?.uid || null;
  trocarAba(estado.aba);
}

function trocarAba(aba) {
  estado.aba = aba;
  raiz.querySelector("#abas").innerHTML = Object.entries(ABAS).map(([k, v]) =>
    `<button data-aba="${k}" class="px-4 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${k === aba ? "bg-creme-claro text-marca border border-b-0 border-creme-escuro" : "text-stone-600 hover:text-marca"}">${v}</button>`).join("");
  raiz.querySelectorAll("#abas button").forEach((b) => (b.onclick = () => trocarAba(b.dataset.aba)));
  ({ espelho: abaEspelho, escala: abaEscala, frequencia: abaFrequencia, ajustes: abaAjustes,
    fechamento: () => abaFechamento({ alvo: corpo(), base, empresa, dono, eu, mesInicial: estado.mes, aoMudarEmpresa: (e) => { empresa = e; } }) })[aba]();
}
const corpo = () => raiz.querySelector("#corpo");
const nomeDe = (uid) => base.pessoas.find((p) => p.uid === uid)?.nome || "?";

function dialogo(html, aoSalvar, { textoSalvar = "Salvar", extraBotoes = "" } = {}) {
  const d = raiz.querySelector("#dlg");
  d.innerHTML = `<form method="dialog" class="p-5 space-y-3">${html}
    <p id="dmsg" class="text-sm text-red-700 min-h-[1.25rem]"></p>
    <div class="flex justify-end gap-2 flex-wrap">${extraBotoes}<button value="cancelar" formnovalidate class="${btnLinha}">Cancelar</button><button value="ok" class="${btnMarca}">${textoSalvar}</button></div></form>`;
  d.showModal();
  const form = d.querySelector("form");
  form.onsubmit = async (ev) => {
    if (ev.submitter?.value === "cancelar") return;
    ev.preventDefault();
    const msg = d.querySelector("#dmsg");
    form.querySelectorAll("button").forEach((b) => (b.disabled = true)); msg.textContent = "Salvando…";
    try { const erro = await aoSalvar(Object.fromEntries(new FormData(form)), ev.submitter?.value, form); if (erro) { msg.textContent = erro; form.querySelectorAll("button").forEach((b) => (b.disabled = false)); } else d.close(); }
    catch (e) { msg.textContent = erroAmigavel(e); form.querySelectorAll("button").forEach((b) => (b.disabled = false)); }
  };
  return d;
}

const seletorPessoa = () => `<select id="pessoa" class="${sel}">${base.pessoas.map((p) => `<option value="${p.uid}" ${p.uid === estado.uid ? "selected" : ""}>${esc(p.nome)}${p.ativo ? "" : " (desativado)"}</option>`).join("")}</select>`;
const seletorMes = () => `<select id="mes" class="${sel}">${mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === estado.mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("")}</select>`;

// =============== ESPELHO ===============
async function abaEspelho() {
  if (!base.pessoas.length) { corpo().innerHTML = "Nenhum funcionário cadastrado."; return; }
  corpo().innerHTML = `<div class="flex gap-2 flex-wrap items-center">${seletorPessoa()}${seletorMes()}
      <span class="flex-1"></span>
      ${dono ? `<button id="incluir" class="${btnLinha}">+ Incluir registro</button>` : ""}
      <button id="csv" class="${btnLinha}">Baixar planilha (CSV)</button></div>
    <div id="esp" class="mt-4">Carregando…</div>`;
  corpo().querySelector("#pessoa").onchange = (e) => { estado.uid = e.target.value; abaEspelho(); };
  corpo().querySelector("#mes").onchange = (e) => { estado.mes = e.target.value; abaEspelho(); };
  const uid = estado.uid, mes = estado.mes, nome = nomeDe(uid);
  try {
    const { ini, fim } = janelaMes(mes);
    const registros = await registrosPeriodo(uid, ini, fim);
    if (uid !== estado.uid || mes !== estado.mes || estado.aba !== "espelho") return;
    const r = analisarLegal(montarMes({ registros, edicoes: base.edicoesDe(uid), folgas: base.folgasDe(uid), ficha: base.fichaDe(uid), mes, agoraMs: Date.now() }), feriadosDoMes(mes, empresa.feriados));
    corpo().querySelector("#csv").onclick = () => baixarArquivo(`espelho-${nome.replace(/\W+/g, "-")}-${mes}.csv`, csvEspelho(nome, mes, r));
    corpo().querySelector("#incluir")?.addEventListener("click", () => editar({ acao: "incluir", uid, dia: diaLocal(Date.now()) }));
    const hoje = diaLocal(Date.now());
    const it = (n, t, cor = "") => `<div class="rounded-xl bg-creme-claro p-3 text-center"><div class="text-xl font-bold ${cor}">${n}</div><div class="text-xs text-stone-600">${t}</div></div>`;
    const linhas = r.dias.filter((d) => d.dia <= hoje || d.turnos.length).map((d) => {
      const regs = d.turnos.flatMap((t) => t.regs).map((x) => {
        const marcas = [x.incluido ? "incluído" : x.editado ? `era ${horaLocal(x.msOriginal)}` : "", x.origem === "ajuste" ? "ajuste" : "", x.metodo === "senha" ? "sem facial" : "", x.origem === "ponto" ? "celular" : ""].filter(Boolean);
        return `<span ${dono ? 'role="button" tabindex="0"' : ""} data-reg="${esc(x.id)}" class="inline-flex items-center gap-1 rounded-lg border px-2 py-1 mr-1 mb-1 text-sm ${x.editado ? "border-sky-300 bg-sky-50 text-sky-900" : "border-stone-200 bg-white"} ${dono ? "hover:border-marca cursor-pointer" : ""}" title="${x.motivoEdicao ? "Motivo: " + esc(x.motivoEdicao) : ""}">
          ${TIPOS_PONTO[x.tipo].replace("Início do intervalo", "Interv.").replace("Fim do intervalo", "Volta")} <b>${horaLocal(x.ms)}</b>${marcas.length ? `<span class="text-xs text-stone-500">(${marcas.join(", ")})</span>` : ""}${x.foto ? ` <a href="${esc(x.foto)}" target="_blank" rel="noopener" class="text-xs" title="Foto de conferência">📷</a>` : ""}</span>`;
      }).join("") + d.anulados.map((x) => `<span class="inline-block mr-1 mb-1 text-sm text-stone-400" title="Anulado: ${esc(x.motivoEdicao || "")}"><s>${TIPOS_PONTO[x.tipo]} ${horaLocal(x.ms)}</s></span>`).join("");
      const extra = [d.feriado ? `🎉 ${esc(d.feriado)}` : "", d.atrasoMin ? `atraso ${d.atrasoMin} min` : "", d.extraMin ? `extra ${fmtMin(d.extraMin)}` : "", d.noturnoSeg ? `noturno ${fmtHoras(d.noturnoSeg)}` : "", d.folga ? TIPOS_FOLGA[d.folga] : "", d.turnos.some((t) => t.incompleto && !t.orfao) ? "sem saída" : "",
        d.alertaIntervalo ? '<span class="text-red-700">⚠ intervalo abaixo do mínimo</span>' : "", d.alertaInterjornada ? '<span class="text-red-700">⚠ descanso &lt; 11 h</span>' : ""].filter(Boolean).join(" · ");
      return `<tr class="border-t border-stone-200 align-top">
        <td class="py-2 pr-2 whitespace-nowrap"><b>${d.dia.slice(8)}</b> <span class="text-xs text-stone-500">${NOMES_DIAS[diaSemana(d.dia)]}</span></td>
        <td class="py-2 pr-2">${regs || '<span class="text-stone-400 text-sm">—</span>'}${dono ? ` <button data-incluir="${d.dia}" class="text-xs text-marca underline">+ incluir</button>` : ""}</td>
        <td class="py-2 pr-2 text-sm text-right whitespace-nowrap">${d.segundos ? fmtHoras(d.segundos) : ""}</td>
        <td class="py-2 text-sm ${COR_STATUS[d.status] || "text-stone-500"}">${STATUS_DIA[d.status] || ""}${extra ? `<div class="text-xs text-stone-500">${extra}</div>` : ""}</td></tr>`;
    }).join("");
    const alvo = corpo().querySelector("#esp");
    alvo.innerHTML = `<div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
        ${it(fmtHoras(r.totalSegundos), "horas")}${it(r.tot.presentes, "presentes")}${it(r.tot.faltas, "faltas", r.tot.faltas ? "text-red-700" : "")}
        ${it(`${r.tot.atrasos} (${r.tot.atrasoMin} min)`, "atrasos", r.tot.atrasos ? "text-amber-700" : "")}${it(fmtMin(r.tot.extraMin), "horas extras")}${it(r.tot.incompletos, "sem saída", r.tot.incompletos ? "text-amber-700" : "")}
        ${it(fmtHoras(r.legal.noturnoSeg), "noturnas (22h–5h)")}${it(fmtHoras(r.legal.feriadoSeg), "em feriado")}${it(r.legal.diasIntervalo + r.legal.diasInterjornada, "alertas de descanso", r.legal.diasIntervalo + r.legal.diasInterjornada ? "text-red-700" : "")}</div>
      <div class="mt-4 overflow-x-auto"><table class="w-full"><thead><tr class="text-left text-xs text-stone-500"><th>Dia</th><th>Registros ${dono ? "(toque para corrigir)" : ""}</th><th class="text-right">Horas</th><th>Situação</th></tr></thead>
      <tbody>${linhas || '<tr><td colspan="4" class="py-4 text-center text-stone-500">Nenhum registro.</td></tr>'}</tbody></table></div>
      <p class="mt-2 text-xs text-stone-500">Azul = corrigido pelo dono · riscado = anulado · 📷 = foto de conferência (abre no Drive, só para quem tem acesso à pasta). O registro original nunca é apagado: toda correção fica guardada com o motivo.</p>`;
    if (dono) {
      const todos = r.dias.flatMap((d) => d.turnos.flatMap((t) => t.regs));
      alvo.querySelectorAll("[data-reg]").forEach((b) => (b.onclick = (ev) => { if (ev.target.closest("a")) return; const x = todos.find((y) => y.id === b.dataset.reg); if (x) editar({ acao: "alterar", uid, reg: x }); }));
      alvo.querySelectorAll("[data-incluir]").forEach((b) => (b.onclick = () => editar({ acao: "incluir", uid, dia: b.dataset.incluir })));
    }
  } catch (e) { corpo().querySelector("#esp").innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; }
}

function editar({ acao, uid, reg, dia }) {
  const nome = nomeDe(uid), incluir = acao === "incluir";
  const diaIni = reg ? diaLocal(reg.ms) : dia, horaIni = reg ? horaLocal(reg.ms) : "";
  dialogo(`
    <h3 class="font-titulo text-2xl text-marca">${incluir ? "Incluir registro" : "Corrigir registro"} · ${esc(nome)}</h3>
    ${reg ? `<p class="text-sm text-stone-600">Atual: <b>${TIPOS_PONTO[reg.tipo]}</b> em ${dataBR(diaIni)} às ${horaIni}${reg.msOriginal ? ` (original: ${horaLocal(reg.msOriginal)})` : ""}</p>` : ""}
    <div class="grid grid-cols-3 gap-2">
      <label class="text-sm font-medium col-span-3">Tipo<select name="tipo" class="${campo}">${Object.entries(TIPOS_PONTO).map(([k, v]) => `<option value="${k}" ${reg?.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="text-sm font-medium col-span-2">Dia<input name="dia" type="date" value="${diaIni}" max="${diaLocal(Date.now())}" class="${campo}"></label>
      <label class="text-sm font-medium">Hora<input name="hora" type="time" value="${horaIni}" class="${campo}"></label>
    </div>
    <label class="block text-sm font-medium">Motivo (obrigatório)<input name="motivo" maxlength="200" class="${campo}" placeholder="Ex.: funcionário esqueceu de bater a saída"></label>
    <p class="text-xs text-stone-500">O registro original fica guardado; a correção aparece para o funcionário com o motivo.</p>`,
  async (f, botao) => {
    const a = botao === "anular" ? "anular" : acao;
    const emNovo = a === "anular" ? null : msDe(f.dia, f.hora || "x");
    const erro = validarEdicao({ acao: a, emNovo: Number.isFinite(emNovo) ? emNovo : NaN, motivo: f.motivo }, Date.now());
    if (erro) return erro;
    if (a === "anular" && !confirm(`Anular ${TIPOS_PONTO[reg.tipo]} das ${horaLocal(reg.ms)}?`)) return "Cancelado.";
    const dados = { uid, nome, acao: a, motivo: f.motivo.trim(), porUid: eu.uid, porNome: eu.nome, em: serverTimestamp() };
    if (a !== "anular") { dados.tipo = f.tipo; dados.emNovo = Timestamp.fromMillis(emNovo); }
    if (reg) { dados.registroId = reg.id; dados.emOriginal = Timestamp.fromMillis(reg.msOriginal ?? reg.ms); dados.tipoOriginal = reg.tipoOriginal || reg.tipo; }
    const novo = await addDoc(collection(db, "ponto_edicoes"), dados);
    base.edicoes.push({ id: novo.id, uid, acao: a, registroId: dados.registroId, tipo: dados.tipo, emNovo, motivo: dados.motivo, porNome: eu.nome, ms: Date.now() });
    abaEspelho();
  }, { extraBotoes: reg ? `<button value="anular" class="${btn} border border-red-600 text-red-700 mr-auto">Anular registro</button>` : "" });
}

// =============== ESCALA ===============
function abaEscala() {
  const dias = semana(estado.semanaDe), hoje = diaLocal(Date.now());
  const ativos = base.pessoas.filter((p) => p.ativo);
  const cel = (p, dia) => {
    const pr = previstoNoDia(base.fichaDe(p.uid), base.folgasDe(p.uid), dia);
    let txt, cor;
    if (pr.folga) { txt = TIPOS_FOLGA[pr.folga]; cor = "bg-sky-50 text-sky-800"; }
    else if (pr.trabalha) { txt = `${pr.entrada}–${pr.saida}${pr.extra ? " ★" : ""}`; cor = pr.extra ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-900"; }
    else { txt = pr.semEscala ? "sem horário" : "—"; cor = "text-stone-400"; }
    return `<td class="p-1"><button ${dono ? "" : "disabled"} data-uid="${p.uid}" data-dia="${dia}" class="w-full rounded-lg px-1 py-2 text-xs ${cor} ${dia === hoje ? "ring-2 ring-marca" : ""} ${dono ? "hover:ring-2 hover:ring-marca-claro" : ""}">${txt}</button></td>`;
  };
  corpo().innerHTML = `
    <div class="flex items-center gap-2 flex-wrap">
      <button id="ant" class="${btnLinha}">◀ Semana anterior</button>
      <div class="flex-1 text-center font-semibold">${dataBR(dias[0])} a ${dataBR(dias[6])}</div>
      <button id="hoje" class="${btnLinha}">Hoje</button><button id="prox" class="${btnLinha}">Próxima ▶</button>
    </div>
    <div class="mt-3 overflow-x-auto"><table class="w-full min-w-[40rem] table-fixed">
      <thead><tr class="text-xs text-stone-500"><th class="w-32 text-left">Pessoa</th>${dias.map((d) => `<th>${NOMES_DIAS[diaSemana(d)]} ${d.slice(8)}/${d.slice(5, 7)}</th>`).join("")}</tr></thead>
      <tbody>${ativos.map((p) => `<tr class="border-t border-stone-100"><td class="text-sm font-medium pr-2 truncate">${esc(p.nome)}</td>${dias.map((d) => cel(p, d)).join("")}</tr>`).join("") || '<tr><td colspan="8" class="py-4 text-center text-stone-500">Nenhum funcionário ativo.</td></tr>'}</tbody>
    </table></div>
    <p class="mt-2 text-xs text-stone-500">O horário fixo vem da Ficha (Usuários > Ficha). ${dono ? "Toque num dia para lançar folga, atestado, férias ou dia extra (★)." : "Só os donos lançam folgas."}</p>`;
  corpo().querySelector("#ant").onclick = () => { estado.semanaDe = somaDias(dias[0], -7); abaEscala(); };
  corpo().querySelector("#prox").onclick = () => { estado.semanaDe = somaDias(dias[0], 7); abaEscala(); };
  corpo().querySelector("#hoje").onclick = () => { estado.semanaDe = hoje; abaEscala(); };
  if (dono) corpo().querySelectorAll("[data-dia]").forEach((b) => (b.onclick = () => lancarFolga(b.dataset.uid, b.dataset.dia)));
}

function lancarFolga(uid, dia) {
  const nome = nomeDe(uid), atual = base.folgas.find((f) => f.uid === uid && f.data === dia);
  dialogo(`
    <h3 class="font-titulo text-2xl text-marca">${esc(nome)} · ${dataBR(dia)}</h3>
    <label class="block text-sm font-medium">Lançar<select name="tipo" class="${campo}">${Object.entries(TIPOS_FOLGA).map(([k, v]) => `<option value="${k}" ${atual?.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
    <label class="block text-sm font-medium">Até o dia (opcional, para vários dias seguidos)<input name="ate" type="date" min="${dia}" class="${campo}"></label>
    <label class="block text-sm font-medium">Observação<input name="obs" maxlength="200" value="${esc(atual?.obs || "")}" class="${campo}"></label>
    <p class="text-xs text-stone-500">“Dia extra” = a pessoa trabalha num dia que normalmente é folga (usa o horário da ficha).</p>`,
  async (f, botao) => {
    if (botao === "remover") {
      await deleteDoc(doc(db, "folgas", `${uid}_${dia}`));
      base.folgas = base.folgas.filter((x) => !(x.uid === uid && x.data === dia));
      return abaEscala();
    }
    const fim = f.ate && f.ate > dia ? f.ate : dia, datas = [];
    for (let d = dia; d <= fim; d = somaDias(d, 1)) datas.push(d);
    if (datas.length > 62) return "No máximo 62 dias de uma vez.";
    const lote = writeBatch(db);
    for (const d of datas) {
      const dados = { uid, nome, data: d, tipo: f.tipo, obs: (f.obs || "").trim(), criadoPor: eu.uid, criadoPorNome: eu.nome, criadoEm: serverTimestamp() };
      lote.set(doc(db, "folgas", `${uid}_${d}`), dados);
      base.folgas = base.folgas.filter((x) => !(x.uid === uid && x.data === d)); base.folgas.push({ id: `${uid}_${d}`, ...dados });
    }
    await lote.commit();
    abaEscala();
  }, { extraBotoes: atual ? `<button value="remover" class="${btn} border border-red-600 text-red-700 mr-auto">Remover</button>` : "" });
}

// =============== FREQUÊNCIA ===============
async function abaFrequencia() {
  corpo().innerHTML = `<div class="flex gap-2 flex-wrap items-center">${seletorMes()}<span class="flex-1"></span><button id="csv" class="${btnLinha}" disabled>Baixar planilha (CSV)</button></div><div id="freq" class="mt-4">Carregando…</div>`;
  corpo().querySelector("#mes").onchange = (e) => { estado.mes = e.target.value; abaFrequencia(); };
  const mes = estado.mes, { ini, fim } = janelaMes(mes), agora = Date.now();
  try {
    const linhas = await Promise.all(base.pessoas.map(async (p) => linhaFrequencia({
      uid: p.uid, nome: p.nome + (p.ativo ? "" : " (desativado)"), registros: await registrosPeriodo(p.uid, ini, fim),
      edicoes: base.edicoesDe(p.uid), folgas: base.folgasDe(p.uid), ficha: base.fichaDe(p.uid), mes, agoraMs: agora, feriados: feriadosDoMes(mes, empresa.feriados),
    })));
    if (mes !== estado.mes || estado.aba !== "frequencia") return;
    const vis = linhas.filter((l) => l.totalSegundos || l.previstos || !l.nome.endsWith("(desativado)"));
    const b = corpo().querySelector("#csv"); b.disabled = false; b.onclick = () => baixarArquivo(`frequencia-${mes}.csv`, csvFrequencia(mes, vis));
    const n = (v, cor) => `<td class="py-2 px-2 text-center ${v ? cor : "text-stone-400"}">${v}</td>`;
    corpo().querySelector("#freq").innerHTML = `<div class="overflow-x-auto"><table class="w-full text-sm">
      <thead><tr class="text-xs text-stone-500"><th class="text-left">Nome</th><th>Horas</th><th>Previstos</th><th>Presentes</th><th>Faltas</th><th>Atrasos</th><th>Atraso total</th><th>Extras</th><th>Folgas</th><th>Sem saída</th><th>Sem facial</th><th>Noturnas</th><th>Feriado</th><th>Alertas</th></tr></thead>
      <tbody>${vis.map((l) => `<tr class="border-t border-stone-200"><td class="py-2 pr-2 font-medium"><button data-uid="${l.uid}" class="underline decoration-dotted text-left">${esc(l.nome)}</button></td>
        <td class="py-2 px-2 text-center font-semibold">${fmtHoras(l.totalSegundos)}</td>${n(l.previstos, "")}${n(l.presentes, "text-green-700")}${n(l.faltas, "text-red-700 font-semibold")}${n(l.atrasos, "text-amber-700")}
        <td class="py-2 px-2 text-center ${l.atrasoMin ? "text-amber-700" : "text-stone-400"}">${l.atrasoMin} min</td><td class="py-2 px-2 text-center">${fmtMin(l.extraMin)}</td>${n(l.folgas, "text-sky-700")}${n(l.incompletos, "text-amber-700")}${n(l.semFacial, "text-sky-700")}
        <td class="py-2 px-2 text-center">${fmtHoras(l.noturnoSeg)}</td><td class="py-2 px-2 text-center">${fmtHoras(l.feriadoSeg)}</td>${n(l.diasIntervalo + l.diasInterjornada, "text-red-700 font-semibold")}</tr>`).join("") || '<tr><td colspan="14" class="py-4 text-center text-stone-500">Ninguém neste mês.</td></tr>'}</tbody></table></div>
      <p class="mt-2 text-xs text-stone-500">Atraso conta acima de 10 min de tolerância; hora extra acima de 15 min sobre a jornada. Noturnas = horas reais entre 22h e 5h. Alertas = dias com intervalo abaixo do mínimo ou descanso menor que 11 h entre turnos. Toque no nome para abrir o espelho.</p>`;
    corpo().querySelectorAll("#freq [data-uid]").forEach((b) => (b.onclick = () => { estado.uid = b.dataset.uid; trocarAba("espelho"); }));
  } catch (e) { corpo().querySelector("#freq").innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; }
}

// =============== AJUSTES ===============
async function abaAjustes() {
  corpo().innerHTML = "Carregando…";
  try {
    const s = await getDocs(collection(db, "ajustes_ponto"));
    const todos = s.docs.map((d) => ({ id: d.id, ...d.data(), ms: ms(d.data().em), criadoMs: ms(d.data().criadoEm) || 0, decididoMs: ms(d.data().decididoEm) || 0 }));
    const pend = todos.filter((a) => a.status === "pendente").sort((a, b) => a.criadoMs - b.criadoMs);
    const feitos = todos.filter((a) => a.status !== "pendente").sort((a, b) => b.decididoMs - a.decididoMs).slice(0, 30);
    const item = (a, acoes) => `<li class="py-3 flex gap-3 flex-wrap items-center">
      <div class="flex-1 min-w-[14rem]"><div><b>${esc(a.nome)}</b> · ${TIPOS_PONTO[a.tipo] || a.tipo} em <b>${a.ms ? `${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}` : "?"}</b></div>
        <div class="text-sm text-stone-600">“${esc(a.justificativa)}” · pedido em ${a.criadoMs ? `${dataBR(diaLocal(a.criadoMs))} ${horaLocal(a.criadoMs)}` : "?"}${a.decididoPorNome ? ` · ${STATUS_AJUSTE[a.status].toLowerCase()} por ${esc(a.decididoPorNome)}` : ""}</div></div>${acoes}</li>`;
    corpo().innerHTML = `
      <h3 class="font-semibold">Aguardando decisão (${pend.length})</h3>
      <ul class="divide-y divide-stone-200">${pend.map((a) => item(a, dono ? (a.uid === eu.uid ? '<span class="text-xs text-stone-500">Seu pedido: outro dono decide</span>' : `<div class="flex gap-2"><button data-ok="${a.id}" class="${btnMarca}">Aprovar</button><button data-nao="${a.id}" class="${btnLinha}">Recusar</button></div>`) : '<span class="text-xs text-stone-500">Só os donos decidem</span>')).join("") || '<li class="py-3 text-stone-500">Nenhum pedido pendente. 👍</li>'}</ul>
      <p id="ajMsg" class="text-sm min-h-[1.25rem] mt-1"></p>
      <h3 class="font-semibold mt-4">Decididos recentemente</h3>
      <ul class="divide-y divide-stone-200">${feitos.map((a) => item(a, `<span class="text-xs rounded-full px-2 py-0.5 ${a.status === "aprovado" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}">${STATUS_AJUSTE[a.status]}</span>`)).join("") || '<li class="py-3 text-stone-500">Nenhum ainda.</li>'}</ul>
      <p class="mt-2 text-xs text-stone-500">Ao aprovar, o registro entra no ponto da pessoa marcado como “ajuste”, com quem aprovou.</p>`;
    corpo().querySelectorAll("[data-ok]").forEach((b) => (b.onclick = () => decidir(pend.find((a) => a.id === b.dataset.ok), "aprovado", b)));
    corpo().querySelectorAll("[data-nao]").forEach((b) => (b.onclick = () => decidir(pend.find((a) => a.id === b.dataset.nao), "recusado", b)));
  } catch (e) { corpo().innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; }
}

async function decidir(a, status, botao) {
  if (!a) return;
  if (!confirm(`${status === "aprovado" ? "Aprovar" : "Recusar"} o pedido de ${a.nome}: ${TIPOS_PONTO[a.tipo]} em ${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}?`)) return;
  botao.closest("li").querySelectorAll("button").forEach((b) => (b.disabled = true));
  const msg = corpo().querySelector("#ajMsg");
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, "ajustes_ponto", a.id), atual = await tx.get(ref);
      if (!atual.exists() || atual.data().status !== "pendente") throw new Error("Este pedido já foi decidido por outra pessoa.");
      tx.update(ref, { status, decididoPor: eu.uid, decididoPorNome: eu.nome, decididoEm: serverTimestamp() });
      if (status === "aprovado") {
        const x = atual.data();
        tx.set(doc(db, "ponto", x.uid, "registros", `aj_${a.id}`), {
          tipo: x.tipo, em: x.em, origem: "ajuste", ajusteId: a.id, aprovadoPor: eu.uid, aprovadoPorNome: eu.nome,
          justificativa: x.justificativa, por: x.uid, porNome: x.nome, semFoto: true,
        });
      }
    });
    abaAjustes();
  } catch (e) { msg.className = "text-sm min-h-[1.25rem] mt-1 text-red-700"; msg.textContent = e.code ? erroAmigavel(e) : e.message; botao.closest("li").querySelectorAll("button").forEach((b) => (b.disabled = false)); }
}
