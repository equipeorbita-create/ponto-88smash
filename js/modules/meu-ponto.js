// Tela "Meu ponto" (funcionário e gerente): bater ponto pelo celular, pedir ajuste ("esqueci de bater"),
// ver os pedidos e o histórico do mês (com as edições dos donos).
import { collection, query, where, orderBy, limit, getDocs, getDoc, doc, addDoc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, proximosTipos, esperaBatida, situacao, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { ACOES_EDICAO } from "../core/ponto-edicao.js";
import { TIPOS_FOLGA, fmtMin } from "../core/escala.js";
import { ultimoEfetivo } from "../core/quiosque.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, validarAjuste, STATUS_DIA, STATUS_AJUSTE, MAX_DIAS_AJUSTE } from "../core/historico.js";
import { esc } from "../core/cadastro.js";
import { NOMES_DIAS, diaSemana } from "../core/rotinas.js";
import { analisarLegal, feriadosDoMes, textoComprovante } from "../core/legal.js";
import { carregarEmpresa } from "./dados-equipe.js";

const btn = "rounded-xl px-4 py-3 font-semibold disabled:opacity-50";
const btnMarca = `${btn} bg-marca text-creme hover:bg-marca-escuro`;
const btnLinha = `${btn} border-2 border-marca text-marca bg-white`;
const campo = "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-marca";
const card = (html, extra = "") => `<section class="bg-white rounded-2xl border border-creme-escuro shadow-sm p-4 ${extra}">${html}</section>`;
const ms = (t) => (t?.toMillis ? t.toMillis() : null);
const dataBR = (dia) => dia.split("-").reverse().join("/");
const SIT = { fora: "Fora do turno", trabalhando: "Trabalhando", intervalo: "Em intervalo", esquecido: "Turno anterior sem saída" };
const COR_STATUS = { ok: "text-green-700", atraso: "text-amber-700", falta: "text-red-700", nao_chegou: "text-red-700", folga: "text-sky-700" };

let raiz, eu, ultimo = null, ajustes = [], empresa = null, regsDoMes = [];

export async function montar(el, perfil) {
  raiz = el; eu = perfil;
  raiz.innerHTML = `
    <div class="space-y-4">
      <div id="agora"></div>
      <div id="ajuste"></div>
      <div id="historico"></div>
    </div>
    <dialog id="dlgC" class="rounded-2xl p-0 w-[min(28rem,95vw)] backdrop:bg-black/40"></dialog>`;
  empresa = await carregarEmpresa().catch(() => ({ feriados: [] }));
  await Promise.all([desenharAgora(), desenharAjuste()]);
  desenharHistorico(mesesDisponiveis(Date.now())[0]);
}

// ---------- registrar agora ----------
async function buscarUltimo() {
  const [rs, es] = await Promise.all([
    getDocs(query(collection(db, "ponto", eu.uid, "registros"), orderBy("em", "desc"), limit(5))),
    getDocs(query(collection(db, "ponto_edicoes"), where("uid", "==", eu.uid))),
  ]);
  const regs = rs.docs.map((d) => ({ id: d.id, tipo: d.data().tipo, ms: ms(d.data().em) ?? Date.now() }));
  const eds = es.docs.map((d) => { const x = d.data(); return { id: d.id, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
  return ultimoEfetivo(regs, eds);
}

async function desenharAgora(aviso = "") {
  const box = raiz.querySelector("#agora");
  box.innerHTML = card("Carregando…");
  try {
    const [u, cfg] = await Promise.all([buscarUltimo(), getDoc(doc(db, "config", "ponto"))]);
    ultimo = u;
    const permitido = !cfg.exists() || cfg.data().permitirCelular !== false;
    const agora = Date.now(), sit = situacao(ultimo, agora), falta = esperaBatida(ultimo, agora);
    const tipos = proximosTipos(ultimo, agora);
    const ult = ultimo ? `Último: <b>${TIPOS_PONTO[ultimo.tipo]}</b> em ${dataBR(diaLocal(ultimo.ms))} às ${horaLocal(ultimo.ms)}` : "Nenhum registro ainda.";
    let acoes;
    if (!permitido) acoes = `<p class="mt-3 rounded-lg bg-creme-claro p-3 text-stone-700">O ponto pelo celular está <b>bloqueado</b> pelos donos. Registre no tablet da loja.</p>`;
    else if (falta) acoes = `<p class="mt-3 rounded-lg bg-creme-claro p-3 text-stone-700">Você acabou de registrar. Para evitar duplicado, aguarde ${falta} segundos. <button id="recarregar" class="underline text-marca">Atualizar</button></p>`;
    else acoes = `<div class="mt-4 grid gap-2 ${tipos.length > 1 ? "sm:grid-cols-2" : ""}">${tipos.map((t, i) => `<button data-tipo="${t}" class="${i === 0 ? btnMarca : btnLinha} py-4 text-lg">${TIPOS_PONTO[t]}</button>`).join("")}</div>`;
    box.innerHTML = card(`
      <div class="flex items-center gap-2 flex-wrap">
        <h2 class="font-titulo text-3xl text-marca tracking-wide flex-1">Registrar ponto</h2>
        <span class="text-xs rounded-full px-2 py-1 ${sit === "fora" ? "bg-stone-200" : sit === "esquecido" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}">${SIT[sit]}</span>
      </div>
      <p class="text-sm text-stone-600 mt-1">${ult}</p>
      ${aviso ? `<p class="mt-2 text-green-700 font-medium">${aviso}</p>` : ""}
      ${acoes}
      <p id="rMsg" class="mt-2 text-sm text-red-700 min-h-[1.25rem]"></p>`);
    box.querySelector("#recarregar")?.addEventListener("click", () => desenharAgora());
    box.querySelectorAll("[data-tipo]").forEach((b) => (b.onclick = () => registrar(b.dataset.tipo)));
  } catch (e) { box.innerHTML = card(`<p class="text-red-700">${esc(erroAmigavel(e))}</p>`); }
}

async function registrar(tipo) {
  const box = raiz.querySelector("#agora");
  if (!navigator.onLine) { box.querySelector("#rMsg").textContent = "Sem internet. O ponto só é registrado com internet."; return; }
  if (!confirm(`Registrar ${TIPOS_PONTO[tipo].toUpperCase()} agora?`)) return;
  box.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try {
    const ref = await addDoc(collection(db, "ponto", eu.uid, "registros"), {
      tipo, em: serverTimestamp(), origem: "ponto", metodo: "celular", verificacao: "login",
      por: eu.uid, porNome: eu.nome, semFoto: true,
    });
    await desenharAgora(`✅ Registrado: ${TIPOS_PONTO[tipo]} às ${horaLocal(Date.now())}. Comprovante no histórico abaixo (código ${ref.id.slice(0, 8)}).`);
    desenharHistorico(raiz.querySelector("#mes")?.value || mesesDisponiveis(Date.now())[0]);
  } catch (e) {
    const t = e?.code?.includes("permission-denied") ? "Registro recusado. O ponto pelo celular pode ter sido bloqueado agora pelos donos: atualize a página." : erroAmigavel(e);
    box.querySelector("#rMsg").textContent = t;
    box.querySelectorAll("button").forEach((b) => (b.disabled = false));
  }
}

// ---------- pedir ajuste ----------
async function desenharAjuste(aviso = "") {
  const box = raiz.querySelector("#ajuste");
  try {
    const s = await getDocs(query(collection(db, "ajustes_ponto"), where("uid", "==", eu.uid)));
    ajustes = s.docs.map((d) => ({ id: d.id, ...d.data(), ms: ms(d.data().em), criadoMs: ms(d.data().criadoEm) || Date.now() })).sort((a, b) => b.criadoMs - a.criadoMs);
  } catch (e) { box.innerHTML = card(`<p class="text-red-700">${esc(erroAmigavel(e))}</p>`); return; }
  const hoje = diaLocal(Date.now());
  const lista = ajustes.slice(0, 10).map((a) => `
    <li class="py-2 flex gap-2 items-start">
      <span class="text-xs rounded-full px-2 py-0.5 whitespace-nowrap ${a.status === "aprovado" ? "bg-green-100 text-green-800" : a.status === "recusado" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}">${STATUS_AJUSTE[a.status] || a.status}</span>
      <span class="text-sm"><b>${TIPOS_PONTO[a.tipo] || a.tipo}</b> em ${a.ms ? `${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}` : "?"}<br><span class="text-stone-500">“${esc(a.justificativa)}”${a.decididoPorNome ? ` · decidido por ${esc(a.decididoPorNome)}` : ""}</span></span>
    </li>`).join("");
  box.innerHTML = card(`
    <details ${aviso ? "open" : ""}>
      <summary class="cursor-pointer font-titulo text-2xl text-marca tracking-wide">Esqueci de bater (pedir ajuste)</summary>
      <form id="fAjuste" class="mt-3 grid gap-3 sm:grid-cols-2">
        <label class="text-sm font-medium">O que faltou
          <select name="tipo" class="${campo}"><option value="">Escolha…</option>${Object.entries(TIPOS_PONTO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-sm font-medium">Dia<input name="dia" type="date" max="${hoje}" value="${hoje}" class="${campo}"></label>
          <label class="text-sm font-medium">Hora<input name="hora" type="time" class="${campo}"></label>
        </div>
        <label class="text-sm font-medium sm:col-span-2">Motivo<input name="justificativa" maxlength="200" placeholder="Ex.: esqueci de bater a saída" class="${campo}"></label>
        <div class="sm:col-span-2 flex items-center gap-3 flex-wrap">
          <button class="${btnMarca}">Enviar pedido</button>
          <span class="text-xs text-stone-500">Um dono vai aprovar ou recusar. Até ${MAX_DIAS_AJUSTE} dias atrás.</span>
        </div>
        <p id="aMsg" class="sm:col-span-2 text-sm min-h-[1.25rem] ${aviso ? "text-green-700" : "text-red-700"}">${aviso}</p>
      </form>
      ${ajustes.length ? `<h3 class="mt-4 font-semibold">Meus pedidos</h3><ul class="divide-y divide-stone-200">${lista}</ul>` : ""}
    </details>`);
  box.querySelector("#fAjuste").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target)), msg = box.querySelector("#aMsg");
    const v = validarAjuste(f, Date.now(), ajustes);
    msg.className = "sm:col-span-2 text-sm min-h-[1.25rem] text-red-700";
    if (v.erro) { msg.textContent = v.erro; return; }
    ev.target.querySelector("button").disabled = true; msg.textContent = "Enviando…";
    try {
      await addDoc(collection(db, "ajustes_ponto"), {
        uid: eu.uid, nome: eu.nome, tipo: f.tipo, dia: f.dia, em: Timestamp.fromMillis(v.ms),
        justificativa: v.justificativa, status: "pendente", criadoEm: serverTimestamp(),
      });
      await desenharAjuste("✅ Pedido enviado. Aguarde a decisão do dono.");
    } catch (e) { msg.textContent = erroAmigavel(e); ev.target.querySelector("button").disabled = false; }
  };
}

// ---------- histórico do mês ----------
async function desenharHistorico(mes) {
  const box = raiz.querySelector("#historico");
  const opcoes = mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("");
  box.innerHTML = card(`
    <div class="flex items-center gap-2 flex-wrap">
      <h2 class="font-titulo text-3xl text-marca tracking-wide flex-1">Meu histórico</h2>
      <select id="mes" class="rounded-lg border border-stone-300 px-3 py-2">${opcoes}</select>
    </div>
    <div id="hConteudo" class="mt-3">Carregando…</div>`);
  box.querySelector("#mes").onchange = (e) => desenharHistorico(e.target.value);
  const alvo = box.querySelector("#hConteudo");
  try {
    const { ini, fim } = janelaMes(mes);
    const [rs, es, fs, fi] = await Promise.all([
      getDocs(query(collection(db, "ponto", eu.uid, "registros"), where("em", ">=", Timestamp.fromMillis(ini)), where("em", "<", Timestamp.fromMillis(fim)), orderBy("em"))),
      getDocs(query(collection(db, "ponto_edicoes"), where("uid", "==", eu.uid))),
      getDocs(query(collection(db, "folgas"), where("uid", "==", eu.uid))),
      getDoc(doc(db, "funcionarios", eu.uid)),
    ]);
    const registros = rs.docs.map((d) => { const x = d.data(); return { id: d.id, tipo: x.tipo, ms: ms(x.em), origem: x.origem, metodo: x.metodo }; });
    const edicoes = es.docs.map((d) => { const x = d.data(); return { id: d.id, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
    const folgas = fs.docs.map((d) => d.data());
    const ficha = fi.exists() ? fi.data() : {};
    if (box.querySelector("#mes").value !== mes) return; // trocou de mês no meio
    const r = analisarLegal(montarMes({ registros, edicoes, folgas, ficha, mes, agoraMs: Date.now() }), feriadosDoMes(mes, empresa?.feriados));
    regsDoMes = r.dias.flatMap((d) => d.turnos.flatMap((t) => t.regs));
    alvo.innerHTML = resumo(r) + tabela(r);
    alvo.querySelectorAll("[data-comp]").forEach((b) => (b.onclick = () => comprovante(regsDoMes.find((x) => x.id === b.dataset.comp))));
  } catch (e) { alvo.innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; }
}

function resumo({ tot, totalSegundos, legal }) {
  const it = (n, t, cor = "") => `<div class="rounded-xl bg-creme-claro p-3 text-center"><div class="text-2xl font-bold ${cor}">${n}</div><div class="text-xs text-stone-600">${t}</div></div>`;
  return `<div class="grid grid-cols-3 sm:grid-cols-6 gap-2">
    ${it(fmtHoras(totalSegundos), "horas trabalhadas")}${it(tot.presentes, "dias presentes")}${it(tot.faltas, "faltas", tot.faltas ? "text-red-700" : "")}
    ${it(tot.atrasos, "atrasos", tot.atrasos ? "text-amber-700" : "")}${it(fmtMin(tot.extraMin), "horas extras")}${it(fmtHoras(legal?.noturnoSeg || 0), "noturnas (22h–5h)")}
  </div>`;
}

function registroTxt(r) {
  const marcas = [];
  if (r.incluido) marcas.push("incluído pelo dono");
  else if (r.editado) marcas.push(`alterado pelo dono (era ${horaLocal(r.msOriginal)}${r.tipoOriginal !== r.tipo ? ", " + TIPOS_PONTO[r.tipoOriginal] : ""})`);
  if (r.origem === "ajuste") marcas.push("ajuste aprovado");
  if (r.metodo === "senha") marcas.push("sem facial");
  if (r.origem === "ponto") marcas.push("celular");
  if (r.motivoEdicao) marcas.push(`motivo: ${esc(r.motivoEdicao)}${r.editadoPorNome ? " · " + esc(r.editadoPorNome) : ""}`);
  const titulo = "";
  return `<button data-comp="${esc(r.id)}" class="inline-block mr-3 text-left hover:underline ${r.editado ? "text-sky-800" : ""}"${titulo}>${TIPOS_PONTO[r.tipo].replace("Início do intervalo", "Interv.").replace("Fim do intervalo", "Volta")} <b>${horaLocal(r.ms)}</b>${marcas.length ? ` <span class="text-xs text-stone-500">(${marcas.join(", ")})</span>` : ""}</button>`;
}

function tabela({ dias }) {
  const hoje = diaLocal(Date.now());
  const linhas = dias.filter((d) => d.dia <= hoje || d.turnos.length).map((d) => {
    const st = STATUS_DIA[d.status] ?? "";
    const extra = [d.atrasoMin ? `atraso ${d.atrasoMin} min` : "", d.extraMin ? `extra ${fmtMin(d.extraMin)}` : "", d.folga ? TIPOS_FOLGA[d.folga] : ""].filter(Boolean).join(" · ");
    const regs = d.turnos.flatMap((t) => t.regs).map(registroTxt).join("") + d.anulados.map((r) => `<span class="inline-block mr-3 text-stone-400"><s>${TIPOS_PONTO[r.tipo]} ${horaLocal(r.ms)}</s> <span class="text-xs">(anulado: ${esc(r.motivoEdicao || "")})</span></span>`).join("");
    const semSaida = d.turnos.some((t) => t.incompleto && !t.orfao) ? ' <span class="text-xs text-amber-700">(sem saída)</span>' : "";
    if (!regs && !st && !extra) return "";
    return `<tr class="border-t border-stone-200 align-top">
      <td class="py-2 pr-2 whitespace-nowrap"><b>${d.dia.slice(8)}</b> <span class="text-xs text-stone-500">${NOMES_DIAS[diaSemana(d.dia)]}</span></td>
      <td class="py-2 pr-2 text-sm">${regs || '<span class="text-stone-400">—</span>'}${semSaida}</td>
      <td class="py-2 pr-2 text-sm whitespace-nowrap text-right">${d.segundos ? fmtHoras(d.segundos) : ""}</td>
      <td class="py-2 text-sm ${COR_STATUS[d.status] || "text-stone-500"}">${st}${extra ? `<div class="text-xs text-stone-500">${extra}</div>` : ""}</td>
    </tr>`;
  }).join("");
  return `<div class="mt-4 overflow-x-auto"><table class="w-full">
    <thead><tr class="text-left text-xs text-stone-500"><th class="pb-1">Dia</th><th class="pb-1">Registros</th><th class="pb-1 text-right">Horas</th><th class="pb-1">Situação</th></tr></thead>
    <tbody>${linhas || '<tr><td colspan="4" class="py-4 text-center text-stone-500">Nenhum registro neste mês.</td></tr>'}</tbody></table></div>
    <p class="mt-2 text-xs text-stone-500">Toque num registro para ver o <b>comprovante</b>. Registros em azul foram corrigidos pelos donos. Riscados foram anulados. O motivo aparece ao lado.</p>`;
}

// ---------- comprovante de um registro ----------
function comprovante(r) {
  if (!r) return;
  const d = raiz.querySelector("#dlgC");
  const texto = r.incluido
    ? `Este registro foi incluído pelo dono (${r.editadoPorNome || "-"}) com o motivo: “${r.motivoEdicao || "-"}”.\n${TIPOS_PONTO[r.tipo]} em ${dataBR(diaLocal(r.ms))} às ${horaLocal(r.ms)}.`
    : textoComprovante({ empresa, nome: eu.nome, tipoNome: TIPOS_PONTO[r.tipo], ms: r.msOriginal ?? r.ms, id: r.id, origem: r.origem, metodo: r.metodo })
      + (r.editado ? `\n\nCorrigido pelo dono para ${TIPOS_PONTO[r.tipo]} às ${horaLocal(r.ms)} (${dataBR(diaLocal(r.ms))}). Motivo: ${r.motivoEdicao || "-"}` : "");
  d.innerHTML = `<div class="p-5">
    <h3 class="font-titulo text-2xl text-marca">Comprovante</h3>
    <pre class="mt-3 whitespace-pre-wrap text-sm bg-creme-claro rounded-lg p-3 font-mono">${esc(texto)}</pre>
    <p id="cMsg" class="text-sm text-green-700 min-h-[1.25rem] mt-1"></p>
    <div class="flex gap-2 justify-end flex-wrap">
      ${navigator.share ? `<button id="cShare" class="${btnLinha}">Compartilhar</button>` : ""}
      <button id="cCopiar" class="${btnLinha}">Copiar</button>
      <button id="cFechar" class="${btnMarca}">Fechar</button>
    </div></div>`;
  d.showModal();
  d.querySelector("#cFechar").onclick = () => d.close();
  d.querySelector("#cCopiar").onclick = async () => { try { await navigator.clipboard.writeText(texto); d.querySelector("#cMsg").textContent = "Copiado!"; } catch { d.querySelector("#cMsg").textContent = "Não foi possível copiar."; } };
  d.querySelector("#cShare")?.addEventListener("click", () => navigator.share({ title: "Comprovante de ponto", text: texto }).catch(() => {}));
}
