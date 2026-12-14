// Tela "Equipe" (donos e gerente). Abas: Espelho, Escala, Frequência, Ajustes, Fechamento.
// Só os DONOS editam (correções, folgas, aprovar ajuste). O gerente só vê.
import { collection, doc, getDocs, addDoc, deleteDoc, writeBatch, runTransaction, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { validarEdicao } from "../core/ponto-edicao.js";
import { TIPOS_FOLGA, DESCRICAO_FOLGA, TIPOS_COM_HORARIO, previstoNoDia, escalaSemanal, semana, msDe, fmtMin, hm, duracaoHoras } from "../core/escala.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, STATUS_AJUSTE } from "../core/historico.js";
import { linhaFrequencia, csvEspelho, csvFrequencia } from "../core/equipe.js";
import { analisarLegal, feriadosDoMes } from "../core/legal.js";
import { NOMES_DIAS, diaSemana, somaDias } from "../core/rotinas.js";
import { esc } from "../core/cadastro.js";
import { iniciais } from "../core/quiosque.js";
import { carregarBase, carregarEmpresa, registrosPeriodo, baixarArquivo, ms } from "./dados-equipe.js";
import { abaFechamento } from "./fechamento.js";
import { icone, toast, abrirModal, confirmar, esqueleto, esqueletoKpis, vazio, erroBloco, ativarTeclado } from "../ui/ui.js";
import { listaDias, kpisMes } from "../ui/dias.js";
import { abrirFotosDoDia } from "../ui/fotos.js";

const dataBR = (d) => d.split("-").reverse().join("/");
const ABAS = { espelho: ["Espelho", "documento"], escala: ["Escala", "calendario"], frequencia: ["Frequência", "equipe"], ajustes: ["Ajustes", "lapis"], fechamento: ["Fechamento", "impressora"] };
const SELO_AJ = { pendente: "selo-alerta", aprovado: "selo-ok", recusado: "selo-erro" };

let raiz, eu, dono, base, estado, empresa, pendentes = 0;

export async function montar(el, perfil) {
  raiz = el; eu = perfil; dono = perfil.papel === "admin";
  let aba = "espelho";
  try { aba = sessionStorage.getItem("abaEquipe") || aba; sessionStorage.removeItem("abaEquipe"); } catch { /* sem storage */ }
  estado = { aba, uid: null, mes: mesesDisponiveis(Date.now())[0], semanaDe: diaLocal(Date.now()), diaEscala: diaLocal(Date.now()) };
  raiz.innerHTML = `<div class="space-y-4">
      <div id="abas" class="segmentos" role="tablist" aria-label="Seções da equipe"></div>
      <div id="corpo" role="tabpanel">${esqueletoKpis(6)}</div>
    </div>`;
  try { [base, empresa] = await Promise.all([carregarBase(), carregarEmpresa()]); } catch (e) { corpo().innerHTML = erroBloco(erroAmigavel(e)); return; }
  try { pendentes = (await getDocs(collection(db, "ajustes_ponto"))).docs.filter((d) => d.data().status === "pendente").length; } catch { pendentes = 0; }
  estado.uid = base.pessoas.find((p) => p.ativo)?.uid || base.pessoas[0]?.uid || null;
  trocarAba(estado.aba);
}

function trocarAba(aba) {
  estado.aba = aba;
  raiz.querySelector("#abas").innerHTML = Object.entries(ABAS).map(([k, [nome, ic]]) =>
    `<button role="tab" data-aba="${k}" aria-selected="${k === aba}" class="segmento inline-flex items-center justify-center gap-1.5">${icone(ic, "w-4 h-4")}${nome}${k === "ajustes" && pendentes ? `<span class="ml-0.5 rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">${pendentes}</span>` : ""}</button>`).join("");
  raiz.querySelectorAll("#abas [data-aba]").forEach((b) => (b.onclick = () => trocarAba(b.dataset.aba)));
  raiz.querySelector(`#abas [data-aba="${aba}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  ({ espelho: abaEspelho, escala: abaEscala, frequencia: abaFrequencia, ajustes: abaAjustes,
    fechamento: () => abaFechamento({ alvo: corpo(), base, empresa, dono, eu, mesInicial: estado.mes, aoMudarEmpresa: (e) => { empresa = e; } }) })[aba]();
}
const corpo = () => raiz.querySelector("#corpo");
const nomeDe = (uid) => base.pessoas.find((p) => p.uid === uid)?.nome || "?";

const seletorPessoa = () => `<label class="sr-only" for="pessoa">Pessoa</label><select id="pessoa" class="seletor w-full sm:w-auto">${base.pessoas.map((p) => `<option value="${p.uid}" ${p.uid === estado.uid ? "selected" : ""}>${esc(p.nome)}${p.ativo ? "" : " (desativado)"}</option>`).join("")}</select>`;
const seletorMes = () => `<label class="sr-only" for="mes">Mês</label><select id="mes" class="seletor w-full sm:w-auto">${mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === estado.mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("")}</select>`;

// =============== ESPELHO ===============
async function abaEspelho() {
  if (!base.pessoas.length) { corpo().innerHTML = `<div class="cartao">${vazio({ icone: "equipe", titulo: "Nenhum funcionário cadastrado", texto: "Cadastre a equipe na tela Usuários." })}</div>`; return; }
  corpo().innerHTML = `<section class="cartao">
    <div class="cartao-cabeca">
      <div class="grid w-full gap-2 sm:flex sm:w-auto sm:flex-1">${seletorPessoa()}${seletorMes()}</div>
      <div class="flex w-full flex-wrap gap-2 sm:w-auto">
        ${dono ? `<button id="incluir" class="btn-secundario flex-1 sm:flex-none">${icone("mais", "w-4 h-4")}Incluir registro</button>` : ""}
        <button id="csv" class="btn-secundario flex-1 sm:flex-none" disabled>${icone("baixar", "w-4 h-4")}Planilha</button>
      </div>
    </div>
    <div id="esp" class="cartao-corpo">${esqueletoKpis(6)}<div class="mt-4">${esqueleto(5)}</div></div></section>`;
  corpo().querySelector("#pessoa").onchange = (e) => { estado.uid = e.target.value; abaEspelho(); };
  corpo().querySelector("#mes").onchange = (e) => { estado.mes = e.target.value; abaEspelho(); };
  const uid = estado.uid, mes = estado.mes, nome = nomeDe(uid);
  try {
    const { ini, fim } = janelaMes(mes);
    const registros = await registrosPeriodo(uid, ini, fim);
    if (uid !== estado.uid || mes !== estado.mes || estado.aba !== "espelho") return;
    const r = analisarLegal(montarMes({ registros, edicoes: base.edicoesDe(uid), folgas: base.folgasDe(uid), ficha: base.fichaDe(uid), mes, agoraMs: Date.now() }), feriadosDoMes(mes, empresa.feriados));
    const bCsv = corpo().querySelector("#csv"); bCsv.disabled = false;
    bCsv.onclick = () => { baixarArquivo(`espelho-${nome.replace(/\W+/g, "-")}-${mes}.csv`, csvEspelho(nome, mes, r)); toast("Planilha baixada."); };
    corpo().querySelector("#incluir")?.addEventListener("click", () => editar({ acao: "incluir", uid, dia: diaLocal(Date.now()) }));
    const alvo = corpo().querySelector("#esp");
    alvo.innerHTML = `${kpisMes(r)}
      <div class="mt-4">${listaDias(r, { editavel: dono })}</div>
      <p class="mt-3 text-xs text-stone-600">${dono ? "Toque num horário para corrigir ou anular. " : ""}Azul = corrigido pelo dono · tracejado = anulado · ${icone("camera", "w-3.5 h-3.5 inline")} = tem foto de conferência. O registro original nunca é apagado: toda correção fica guardada com o motivo.${dono ? " Use “Fotos” para conferir as fotos da entrada e da saída." : ""}</p>`;
    if (dono) {
      const todos = r.dias.flatMap((d) => d.turnos.flatMap((t) => t.regs));
      alvo.querySelectorAll("[data-reg]").forEach((b) => (b.onclick = (ev) => { if (ev.target.closest("a")) return; const x = todos.find((y) => y.id === b.dataset.reg); if (x) editar({ acao: "alterar", uid, reg: x }); }));
      alvo.querySelectorAll("[data-incluir]").forEach((b) => (b.onclick = () => editar({ acao: "incluir", uid, dia: b.dataset.incluir })));
      alvo.querySelectorAll("[data-fotos]").forEach((b) => (b.onclick = () => { const dd = r.dias.find((x) => x.dia === b.dataset.fotos); abrirFotosDoDia({ nome, dia: dd.dia, regs: dd.turnos.flatMap((t) => t.regs) }); }));
      ativarTeclado(alvo);
    }
  } catch (e) { corpo().querySelector("#esp").innerHTML = erroBloco(erroAmigavel(e)); }
}

function editar({ acao, uid, reg, dia }) {
  const nome = nomeDe(uid), incluir = acao === "incluir";
  const diaIni = reg ? diaLocal(reg.ms) : dia, horaIni = reg ? horaLocal(reg.ms) : "";
  abrirModal({
    titulo: incluir ? "Incluir registro" : "Corrigir registro", subtitulo: esc(nome),
    corpo: `${reg ? `<div class="aviso-neutro">${icone("info")}<div>Atual: <b>${TIPOS_PONTO[reg.tipo]}</b> em ${dataBR(diaIni)} às <b>${horaIni}</b>${reg.msOriginal ? ` (original: ${horaLocal(reg.msOriginal)})` : ""}</div></div>` : ""}
      <label class="rotulo">Tipo<select name="tipo" class="campo">${Object.entries(TIPOS_PONTO).map(([k, v]) => `<option value="${k}" ${reg?.tipo === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <div class="grid grid-cols-2 gap-3"><label class="rotulo">Dia<input name="dia" type="date" value="${diaIni}" max="${diaLocal(Date.now())}" class="campo"></label>
      <label class="rotulo">Hora<input name="hora" type="time" value="${horaIni}" class="campo"></label></div>
      <label class="rotulo">Motivo <span class="font-normal text-stone-600">(obrigatório)</span><input name="motivo" maxlength="200" class="campo" placeholder="Ex.: funcionário esqueceu de bater a saída"></label>
      <p class="ajuda">O registro original fica guardado; a correção aparece para o funcionário com o motivo.</p>`,
    acoes: [...(reg ? [{ valor: "anular", texto: "Anular registro", classe: "btn-perigo", extra: "sm:mr-auto" }] : []), { valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: incluir ? "Incluir" : "Salvar correção", classe: "btn-primario" }],
    aoEnviar: async (form, botao) => {
      const f = Object.fromEntries(new FormData(form));
      const a = botao === "anular" ? "anular" : acao;
      const emNovo = a === "anular" ? NaN : msDe(f.dia, f.hora || "x");
      const erro = validarEdicao({ acao: a, emNovo: Number.isFinite(emNovo) ? emNovo : NaN, motivo: f.motivo }, Date.now());
      if (erro) return erro;
      const dados = { uid, nome, acao: a, motivo: f.motivo.trim(), porUid: eu.uid, porNome: eu.nome, em: serverTimestamp() };
      if (a !== "anular") { dados.tipo = f.tipo; dados.emNovo = Timestamp.fromMillis(emNovo); }
      if (reg) { dados.registroId = reg.id; dados.emOriginal = Timestamp.fromMillis(reg.msOriginal ?? reg.ms); dados.tipoOriginal = reg.tipoOriginal || reg.tipo; }
      const novo = await addDoc(collection(db, "ponto_edicoes"), dados);
      base.edicoes.push({ id: novo.id, uid, acao: a, registroId: dados.registroId, tipo: dados.tipo, emNovo, motivo: dados.motivo, porNome: eu.nome, ms: Date.now() });
      toast(a === "anular" ? "Registro anulado." : a === "incluir" ? "Registro incluído." : "Correção salva.");
      abaEspelho();
    },
  });
}

// =============== ESCALA ===============
function celulaEscala(p, dia) {
  const pr = previstoNoDia(base.fichaDe(p.uid), base.folgasDe(p.uid), dia);
  if (pr.folga) return { txt: TIPOS_FOLGA[pr.folga], cor: "bg-sky-50 text-sky-900 ring-sky-200" };
  if (pr.extra) return { txt: pr.entrada ? `★ ${pr.entrada}–${pr.saida}` : "★ Extra", cor: "bg-amber-50 text-amber-950 ring-amber-300", dica: "Dia extra" };
  if (pr.alterado) return { txt: `✎ ${pr.entrada}–${pr.saida}`, cor: "bg-indigo-50 text-indigo-950 ring-indigo-200", dica: "Horário diferente" };
  if (pr.trabalha) return { txt: `${pr.entrada}–${pr.saida}`, cor: "bg-green-50 text-green-900 ring-green-200" };
  return { txt: pr.semEscala ? "Sem horário" : "Folga fixa", cor: "bg-stone-50 text-stone-600 ring-stone-200" };
}

function abaEscala() {
  const dias = semana(estado.semanaDe), hoje = diaLocal(Date.now()), ativos = base.pessoas.filter((p) => p.ativo);
  if (!dias.includes(estado.diaEscala)) estado.diaEscala = dias.includes(hoje) ? hoje : dias[0];
  const botaoCel = (p, d) => { const c = celulaEscala(p, d); return `<button ${dono ? "" : "disabled"} data-uid="${p.uid}" data-dia="${d}" class="w-full rounded-lg px-2 py-2 text-xs font-medium ring-1 ring-inset ${c.cor} ${dono ? "hover:ring-2 hover:ring-marca" : "cursor-default"}" aria-label="${esc(p.nome)}, ${dataBR(d)}: ${c.dica ? c.dica + " " : ""}${c.txt}" title="${c.dica || ""}">${c.txt}</button>`; };
  corpo().innerHTML = `<section class="cartao">
    <div class="cartao-cabeca">
      <button id="ant" class="btn-icone" aria-label="Semana anterior">${icone("esquerda")}</button>
      <div class="min-w-0 flex-1 text-center"><div class="font-semibold">${dias[0].slice(8)}/${dias[0].slice(5, 7)} a ${dias[6].slice(8)}/${dias[6].slice(5, 7)}</div><div class="text-xs text-stone-600">Semana de ${dias[6].slice(0, 4)}</div></div>
      <button id="prox" class="btn-icone" aria-label="Próxima semana">${icone("direita")}</button>
      <button id="hoje" class="btn-secundario btn-pequeno">Hoje</button>
    </div>
    <div class="cartao-corpo">
      <!-- computador: grade da semana -->
      <div class="hidden md:block overflow-x-auto">
        <table class="tabela table-fixed"><thead><tr><th class="w-40">Pessoa</th>${dias.map((d) => `<th class="text-center ${d === hoje ? "!text-marca" : ""}">${NOMES_DIAS[diaSemana(d)]} ${d.slice(8)}</th>`).join("")}</tr></thead>
        <tbody>${ativos.map((p) => `<tr><td class="font-medium"><div class="truncate">${esc(p.nome)}</div></td>${dias.map((d) => `<td class="px-1">${botaoCel(p, d)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      </div>
      <!-- celular: escolhe o dia e vê a lista -->
      <div class="md:hidden">
        <div class="grid grid-cols-7 gap-1" role="tablist" aria-label="Dia da semana">${dias.map((d) => `<button role="tab" aria-selected="${d === estado.diaEscala}" data-dia-sel="${d}" class="flex min-h-[52px] flex-col items-center justify-center rounded-xl text-xs ${d === estado.diaEscala ? "bg-marca text-white" : d === hoje ? "bg-marca-50 text-marca" : "bg-stone-100 text-stone-700"}"><span>${NOMES_DIAS[diaSemana(d)]}</span><span class="text-base font-semibold">${d.slice(8)}</span></button>`).join("")}</div>
        <ul class="mt-3 divide-y divide-stone-100">${ativos.map((p) => `<li class="flex items-center gap-3 py-2.5"><span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marca-50 text-xs font-semibold text-marca-escuro" aria-hidden="true">${esc(iniciais(p.nome))}</span><span class="min-w-0 flex-1 font-medium leading-tight">${esc(p.nome)}</span><span class="w-28 shrink-0">${botaoCel(p, estado.diaEscala)}</span></li>`).join("")}</ul>
      </div>
      ${ativos.length ? "" : vazio({ icone: "calendario", titulo: "Nenhum funcionário ativo" })}
      <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
        <span><span class="inline-block h-2.5 w-2.5 rounded-sm bg-green-200 align-middle"></span> horário da ficha</span>
        <span><span class="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-200 align-middle"></span> ✎ horário diferente no dia</span>
        <span><span class="inline-block h-2.5 w-2.5 rounded-sm bg-amber-300 align-middle"></span> ★ dia extra (tudo é hora extra)</span>
        <span><span class="inline-block h-2.5 w-2.5 rounded-sm bg-sky-200 align-middle"></span> folga, atestado, férias</span></div>
      <p class="mt-2 text-xs text-stone-600">O horário de cada dia da semana vem da Ficha (Usuários › Ficha). ${dono ? "Toque num dia para mudar só aquele dia: horário diferente, dia extra, folga, atestado ou férias." : "Só os donos fazem lançamentos."}</p>
    </div></section>`;
  corpo().querySelector("#ant").onclick = () => { estado.semanaDe = somaDias(dias[0], -7); abaEscala(); };
  corpo().querySelector("#prox").onclick = () => { estado.semanaDe = somaDias(dias[0], 7); abaEscala(); };
  corpo().querySelector("#hoje").onclick = () => { estado.semanaDe = hoje; estado.diaEscala = hoje; abaEscala(); };
  corpo().querySelectorAll("[data-dia-sel]").forEach((b) => (b.onclick = () => { estado.diaEscala = b.dataset.diaSel; abaEscala(); }));
  if (dono) corpo().querySelectorAll("button[data-uid][data-dia]").forEach((b) => (b.onclick = () => lancarFolga(b.dataset.uid, b.dataset.dia)));
}

function lancarFolga(uid, dia) {
  const nome = nomeDe(uid), atual = base.folgas.find((f) => f.uid === uid && f.data === dia);
  const doDia = escalaSemanal(base.fichaDe(uid))[diaSemana(dia)];
  const tipoIni = atual?.tipo || (doDia ? "horario" : "extra");
  const entIni = atual?.entrada || doDia?.entrada || "", saiIni = atual?.saida || doDia?.saida || "";
  const d = abrirModal({
    titulo: `${esc(nome)} · ${NOMES_DIAS[diaSemana(dia)]}, ${dataBR(dia)}`,
    subtitulo: doDia ? `Pela ficha: ${doDia.entrada}–${doDia.saida}` : "Pela ficha: folga neste dia",
    corpo: `<fieldset><legend class="rotulo">O que muda neste dia?</legend>
        <div class="mt-1 grid gap-2">${Object.entries(TIPOS_FOLGA).map(([k, v]) => `<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-marca has-[:checked]:bg-marca-50">
          <input type="radio" name="tipo" value="${k}" ${k === tipoIni ? "checked" : ""} class="mt-1 h-4 w-4 accent-marca">
          <span><span class="font-medium text-stone-900">${k === "extra" ? "★ " : k === "horario" ? "✎ " : ""}${v}</span><span class="block text-sm text-stone-600">${DESCRICAO_FOLGA[k]}</span></span></label>`).join("")}</div></fieldset>
      <div id="horas" class="grid grid-cols-2 gap-3">
        <label class="rotulo">Entrada<input name="entrada" type="time" value="${entIni}" class="campo"></label>
        <label class="rotulo">Saída<input name="saida" type="time" value="${saiIni}" class="campo"></label>
        <p id="durHoras" class="ajuda col-span-2"></p>
      </div>
      <label class="rotulo">Até o dia <span class="font-normal text-stone-600">(opcional, repete para vários dias seguidos)</span><input name="ate" type="date" min="${dia}" class="campo"></label>
      <label class="rotulo">Observação<input name="obs" maxlength="200" value="${esc(atual?.obs || "")}" class="campo" placeholder="Ex.: cobrir a folga do Bruno"></label>`,
    acoes: [...(atual ? [{ valor: "remover", texto: "Remover lançamento", classe: "btn-perigo", extra: "sm:mr-auto" }] : []), { valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: "Salvar", classe: "btn-primario" }],
    aoEnviar: async (form, botao) => {
      const f = Object.fromEntries(new FormData(form));
      if (botao === "remover") {
        await deleteDoc(doc(db, "folgas", `${uid}_${dia}`));
        base.folgas = base.folgas.filter((x) => !(x.uid === uid && x.data === dia));
        toast("Lançamento removido. Vale o horário da ficha."); return abaEscala();
      }
      const comHora = TIPOS_COM_HORARIO.includes(f.tipo);
      if (comHora && (!hm(f.entrada) || !hm(f.saida))) return "Informe a entrada e a saída deste dia.";
      if (comHora && f.entrada === f.saida) return "Entrada e saída não podem ser iguais.";
      const fim = f.ate && f.ate > dia ? f.ate : dia, datas = [];
      for (let x = dia; x <= fim; x = somaDias(x, 1)) datas.push(x);
      if (datas.length > 62) return "No máximo 62 dias de uma vez.";
      const lote = writeBatch(db);
      for (const x of datas) {
        const dados = { uid, nome, data: x, tipo: f.tipo, obs: (f.obs || "").trim(), criadoPor: eu.uid, criadoPorNome: eu.nome, criadoEm: serverTimestamp(), ...(comHora ? { entrada: f.entrada, saida: f.saida } : {}) };
        lote.set(doc(db, "folgas", `${uid}_${x}`), dados);
        base.folgas = base.folgas.filter((y) => !(y.uid === uid && y.data === x)); base.folgas.push({ id: `${uid}_${x}`, ...dados });
      }
      await lote.commit();
      toast(`${TIPOS_FOLGA[f.tipo]} lançado${datas.length > 1 ? ` para ${datas.length} dias` : ""}.`);
      abaEscala();
    },
  });
  const horas = d.querySelector("#horas"), dur = d.querySelector("#durHoras");
  const atualizar = () => {
    const t = d.querySelector("input[name=tipo]:checked")?.value;
    horas.hidden = !TIPOS_COM_HORARIO.includes(t);
    const e = d.querySelector("[name=entrada]").value, s = d.querySelector("[name=saida]").value;
    dur.textContent = hm(e) && hm(s) && e !== s ? `Duração: ${String(+duracaoHoras(e, s).toFixed(2)).replace(".", ",")} h${s <= e ? " (passa da meia-noite)" : ""}${t === "extra" ? " · todas contam como hora extra" : ""}` : "";
  };
  d.querySelector("form").addEventListener("input", atualizar); d.querySelector("form").addEventListener("change", atualizar); atualizar();
}

// =============== FREQUÊNCIA ===============
async function abaFrequencia() {
  corpo().innerHTML = `<section class="cartao">
    <div class="cartao-cabeca"><div class="flex flex-1 gap-2">${seletorMes()}</div><button id="csv" class="btn-secundario" disabled>${icone("baixar", "w-4 h-4")}Planilha</button></div>
    <div id="freq" class="cartao-corpo">${esqueleto(5)}</div></section>`;
  corpo().querySelector("#mes").onchange = (e) => { estado.mes = e.target.value; abaFrequencia(); };
  const mes = estado.mes, { ini, fim } = janelaMes(mes), agora = Date.now();
  try {
    const linhas = await Promise.all(base.pessoas.map(async (p) => linhaFrequencia({
      uid: p.uid, nome: p.nome + (p.ativo ? "" : " (desativado)"), registros: await registrosPeriodo(p.uid, ini, fim),
      edicoes: base.edicoesDe(p.uid), folgas: base.folgasDe(p.uid), ficha: base.fichaDe(p.uid), mes, agoraMs: agora, feriados: feriadosDoMes(mes, empresa.feriados),
    })));
    if (mes !== estado.mes || estado.aba !== "frequencia") return;
    const vis = linhas.filter((l) => l.totalSegundos || l.previstos || !l.nome.endsWith("(desativado)"));
    const b = corpo().querySelector("#csv"); b.disabled = !vis.length; b.onclick = () => { baixarArquivo(`frequencia-${mes}.csv`, csvFrequencia(mes, vis)); toast("Planilha baixada."); };
    const n = (v, cor = "") => `<td class="num ${v ? cor : "text-stone-500"}">${v}</td>`;
    const alertas = (l) => l.diasIntervalo + l.diasInterjornada;
    corpo().querySelector("#freq").innerHTML = vis.length ? `
      <div class="hidden lg:block overflow-x-auto"><table class="tabela">
        <thead><tr><th>Nome</th><th class="!text-right">Horas</th><th class="!text-right">Presentes</th><th class="!text-right">Faltas</th><th class="!text-right">Atrasos</th><th class="!text-right">Extras</th><th class="!text-right">Dias extras</th><th class="!text-right">Noturnas</th><th class="!text-right">Feriado</th><th class="!text-right">Folgas</th><th class="!text-right">Sem saída</th><th class="!text-right">Sem facial</th><th class="!text-right">Alertas</th></tr></thead>
        <tbody>${vis.map((l) => `<tr><td><button data-uid="${l.uid}" class="font-medium text-left hover:text-marca hover:underline">${esc(l.nome)}</button></td>
          <td class="num font-semibold">${fmtHoras(l.totalSegundos)}</td>${n(l.presentes)}${n(l.faltas, "text-red-700 font-semibold")}
          <td class="num ${l.atrasos ? "text-amber-800" : "text-stone-500"}">${l.atrasos}${l.atrasoMin ? ` · ${l.atrasoMin} min` : ""}</td>
          <td class="num">${fmtMin(l.extraMin)}</td>${n(l.diasExtra || 0, "text-marca font-semibold")}<td class="num">${fmtHoras(l.noturnoSeg)}</td><td class="num">${fmtHoras(l.feriadoSeg)}</td>
          ${n(l.folgas, "text-sky-800")}${n(l.incompletos, "text-amber-800")}${n(l.semFacial, "text-sky-800")}${n(alertas(l), "text-red-700 font-semibold")}</tr>`).join("")}</tbody></table></div>
      <ul class="space-y-3 lg:hidden">${vis.map((l) => `<li class="rounded-xl border border-stone-200 p-3">
          <div class="flex items-center gap-2"><button data-uid="${l.uid}" class="min-w-0 flex-1 truncate text-left font-semibold hover:text-marca">${esc(l.nome)}</button><span class="font-semibold tabular-nums">${fmtHoras(l.totalSegundos)}</span></div>
          <dl class="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
            ${[["Presentes", l.presentes, ""], ["Faltas", l.faltas, l.faltas ? "text-red-700" : ""], ["Atrasos", `${l.atrasos}${l.atrasoMin ? ` · ${l.atrasoMin}m` : ""}`, l.atrasos ? "text-amber-800" : ""], ["Extras", `${fmtMin(l.extraMin)}${l.diasExtra ? ` · ${l.diasExtra}d` : ""}`, l.diasExtra ? "text-marca" : ""], ["Noturnas", fmtHoras(l.noturnoSeg), ""], ["Alertas", alertas(l), alertas(l) ? "text-red-700" : ""]]
              .map(([t, v, c]) => `<div class="rounded-lg bg-stone-50 py-1.5"><dd class="text-sm font-semibold tabular-nums ${c}">${v}</dd><dt class="text-stone-600">${t}</dt></div>`).join("")}
          </dl></li>`).join("")}</ul>
      <p class="mt-3 text-xs text-stone-600">Atraso conta acima de 10 min de tolerância; hora extra, acima de 15 min sobre a jornada do dia; em dia extra, todas as horas contam como extra. Noturnas = horas reais entre 22h e 5h. Alertas = dias com intervalo abaixo do mínimo ou descanso menor que 11 h. Toque no nome para abrir o espelho.</p>`
      : vazio({ icone: "equipe", titulo: "Ninguém neste mês" });
    corpo().querySelectorAll("#freq [data-uid]").forEach((x) => (x.onclick = () => { estado.uid = x.dataset.uid; trocarAba("espelho"); }));
  } catch (e) { corpo().querySelector("#freq").innerHTML = erroBloco(erroAmigavel(e)); }
}

// =============== AJUSTES ===============
async function abaAjustes() {
  corpo().innerHTML = `<div class="cartao cartao-corpo">${esqueleto(3, "h-20")}</div>`;
  try {
    const s = await getDocs(collection(db, "ajustes_ponto"));
    const todos = s.docs.map((d) => ({ id: d.id, ...d.data(), ms: ms(d.data().em), criadoMs: ms(d.data().criadoEm) || 0, decididoMs: ms(d.data().decididoEm) || 0 }));
    const pend = todos.filter((a) => a.status === "pendente").sort((a, b) => a.criadoMs - b.criadoMs);
    const feitos = todos.filter((a) => a.status !== "pendente").sort((a, b) => b.decididoMs - a.decididoMs).slice(0, 30);
    pendentes = pend.length;
    const item = (a, acoes) => `<li class="flex flex-wrap items-center gap-3 py-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-marca-50 text-sm font-semibold text-marca-escuro" aria-hidden="true">${esc(iniciais(a.nome))}</span>
      <div class="min-w-0 flex-1 basis-56"><div><b>${esc(a.nome)}</b> · ${TIPOS_PONTO[a.tipo] || a.tipo} em <b>${a.ms ? `${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}` : "?"}</b></div>
        <div class="text-sm text-stone-600">“${esc(a.justificativa)}” · pedido em ${a.criadoMs ? `${dataBR(diaLocal(a.criadoMs))} ${horaLocal(a.criadoMs)}` : "?"}${a.decididoPorNome ? ` · por ${esc(a.decididoPorNome)}` : ""}</div></div>${acoes}</li>`;
    corpo().innerHTML = `<div class="space-y-4">
      <section class="cartao"><div class="cartao-cabeca"><h2 class="titulo-secao flex-1">Aguardando decisão</h2><span class="${pend.length ? "selo-alerta" : "selo-neutro"}">${pend.length}</span></div>
        <div class="cartao-corpo pt-1">${pend.length ? `<ul class="divide-y divide-stone-100">${pend.map((a) => item(a, dono
          ? (a.uid === eu.uid ? '<span class="text-sm text-stone-600">Seu pedido: outro dono decide</span>' : `<div class="flex w-full gap-2 sm:w-auto"><button data-nao="${a.id}" class="btn-secundario flex-1">Recusar</button><button data-ok="${a.id}" class="btn-primario flex-1">${icone("ok", "w-4 h-4")}Aprovar</button></div>`)
          : '<span class="text-sm text-stone-600">Só os donos decidem</span>')).join("")}</ul>` : vazio({ icone: "ok", titulo: "Nenhum pedido pendente", texto: "Quando alguém pedir “esqueci de bater”, o pedido aparece aqui." })}</div></section>
      <section class="cartao"><div class="cartao-cabeca"><h2 class="titulo-secao">Decididos recentemente</h2></div>
        <div class="cartao-corpo pt-1">${feitos.length ? `<ul class="divide-y divide-stone-100">${feitos.map((a) => item(a, `<span class="${SELO_AJ[a.status]}">${STATUS_AJUSTE[a.status]}</span>`)).join("")}</ul>` : '<p class="text-sm text-stone-600">Nenhum ainda.</p>'}
        <p class="mt-2 text-xs text-stone-600">Ao aprovar, o registro entra no ponto da pessoa marcado como “ajuste”, com quem aprovou.</p></div></section></div>`;
    corpo().querySelectorAll("[data-ok]").forEach((b) => (b.onclick = () => decidir(pend.find((a) => a.id === b.dataset.ok), "aprovado", b)));
    corpo().querySelectorAll("[data-nao]").forEach((b) => (b.onclick = () => decidir(pend.find((a) => a.id === b.dataset.nao), "recusado", b)));
  } catch (e) { corpo().innerHTML = erroBloco(erroAmigavel(e)); }
}

async function decidir(a, status, botao) {
  if (!a) return;
  const ok = await confirmar({ titulo: status === "aprovado" ? "Aprovar o pedido?" : "Recusar o pedido?", texto: `<b>${esc(a.nome)}</b>: ${TIPOS_PONTO[a.tipo]} em ${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}.<br><span class="text-stone-600">“${esc(a.justificativa)}”</span>`, ok: status === "aprovado" ? "Aprovar" : "Recusar", perigo: status !== "aprovado" });
  if (!ok) return;
  botao.closest("li").querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, "ajustes_ponto", a.id), atual = await tx.get(ref);
      if (!atual.exists() || atual.data().status !== "pendente") throw new Error("Este pedido já foi decidido por outra pessoa.");
      tx.update(ref, { status, decididoPor: eu.uid, decididoPorNome: eu.nome, decididoEm: serverTimestamp() });
      if (status === "aprovado") {
        const x = atual.data();
        tx.set(doc(db, "ponto", x.uid, "registros", `aj_${a.id}`), { tipo: x.tipo, em: x.em, origem: "ajuste", ajusteId: a.id, aprovadoPor: eu.uid, aprovadoPorNome: eu.nome, justificativa: x.justificativa, por: x.uid, porNome: x.nome, semFoto: true });
      }
    });
    toast(status === "aprovado" ? "Pedido aprovado e registro lançado." : "Pedido recusado.");
    await abaAjustes(); trocarAbaSoBotoes();
  } catch (e) { toast(e.code ? erroAmigavel(e) : e.message, "erro", 6000); botao.closest("li").querySelectorAll("button").forEach((b) => (b.disabled = false)); }
}
// atualiza o número de pendentes nas abas sem recarregar o conteúdo
function trocarAbaSoBotoes() {
  const b = raiz.querySelector('#abas [data-aba="ajustes"]');
  if (b) b.innerHTML = `${icone("lapis", "w-4 h-4")}Ajustes${pendentes ? `<span class="ml-0.5 rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-white">${pendentes}</span>` : ""}`;
}
