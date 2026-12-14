// Aba "Fechamento do mês" (dentro de Equipe): relatório para o contador, pronto para imprimir ou salvar em PDF,
// com folha de assinatura por funcionário. Também guarda os dados da empresa e os feriados locais.
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, fmtHoras } from "../core/ponto.js";
import { TIPOS_FOLGA, fmtMin } from "../core/escala.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, STATUS_DIA } from "../core/historico.js";
import { analisarLegal, feriadosDoMes, feriadosNacionais } from "../core/legal.js";
import { csvFrequencia, linhaFrequencia } from "../core/equipe.js";
import { NOMES_DIAS, diaSemana } from "../core/rotinas.js";
import { esc } from "../core/cadastro.js";
import { registrosPeriodo, baixarArquivo } from "./dados-equipe.js";

const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";
const btnMarca = `${btn} bg-marca text-creme hover:bg-marca-escuro`;
const btnLinha = `${btn} border border-marca text-marca bg-white hover:bg-creme-claro`;
const campo = "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2";
const dataBR = (d) => d.split("-").reverse().join("/");

let ctx, mes;

export function abaFechamento(c) {
  ctx = c; mes = mes || c.mesInicial;
  desenhar();
}

function desenhar() {
  const { alvo, empresa, dono } = ctx;
  const ano = Number(mes.slice(0, 4));
  alvo.innerHTML = `
    <div class="flex gap-2 flex-wrap items-center">
      <select id="fMes" class="rounded-lg border border-stone-300 px-3 py-2">${mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("")}</select>
      <span class="flex-1"></span>
      <button id="fCsv" class="${btnLinha}" disabled>Baixar planilha (CSV)</button>
      <button id="fPdf" class="${btnMarca}" disabled>Imprimir / Salvar em PDF</button>
    </div>
    <details class="mt-3 rounded-xl border border-creme-escuro p-3">
      <summary class="cursor-pointer font-semibold">Dados da empresa e feriados locais</summary>
      <form id="fEmp" class="mt-3 space-y-3">
        <div class="grid sm:grid-cols-2 gap-3">
          <label class="text-sm font-medium">Razão social<input name="nome" value="${esc(empresa.nome)}" ${dono ? "" : "disabled"} class="${campo}"></label>
          <label class="text-sm font-medium">CNPJ<input name="cnpj" value="${esc(empresa.cnpj)}" ${dono ? "" : "disabled"} class="${campo}"></label>
        </div>
        <div>
          <div class="text-sm font-medium">Feriados locais (estaduais e municipais) <span class="text-stone-500 font-normal">· confirme a lista com o contador</span></div>
          <ul id="fFer" class="mt-1 text-sm space-y-1">${(empresa.feriados || []).slice().sort((a, b) => a.data.localeCompare(b.data)).map((f) => `<li class="flex items-center gap-2"><span class="w-24">${dataBR(f.data)}</span><span class="flex-1">${esc(f.nome)}</span>${dono ? `<button type="button" data-rm="${f.data}" class="text-red-700 text-xs underline">remover</button>` : ""}</li>`).join("") || '<li class="text-stone-500">Nenhum cadastrado.</li>'}</ul>
          ${dono ? `<div class="mt-2 flex gap-2 flex-wrap"><input id="fFData" type="date" class="rounded-lg border border-stone-300 px-2 py-1"><input id="fFNome" placeholder="Nome do feriado" maxlength="60" class="rounded-lg border border-stone-300 px-2 py-1 flex-1 min-w-[10rem]"><button type="button" id="fFAdd" class="${btnLinha}">Adicionar</button></div>` : ""}
          <p class="mt-2 text-xs text-stone-500">Nacionais de ${ano} (automáticos): ${[...feriadosNacionais(ano)].sort().map(([d, n]) => `${dataBR(d).slice(0, 5)} ${n}`).join(" · ")}</p>
        </div>
        ${dono ? `<div class="flex items-center gap-3"><button class="${btnMarca}">Salvar dados</button><span id="fEMsg" class="text-sm"></span></div>` : ""}
      </form>
    </details>
    <div id="fPrev" class="mt-4">Montando o fechamento…</div>`;
  alvo.querySelector("#fMes").onchange = (e) => { mes = e.target.value; desenhar(); };
  if (dono) ligarEmpresa();
  gerar();
}

function ligarEmpresa() {
  const { alvo, empresa } = ctx;
  let feriados = [...(empresa.feriados || [])];
  const salvar = async (dados, msg = "") => {
    const m = alvo.querySelector("#fEMsg");
    try {
      await setDoc(doc(db, "config", "empresa"), { ...dados, alteradoPor: ctx.eu.uid, alteradoEm: serverTimestamp() }, { merge: true });
      ctx.empresa = { ...ctx.empresa, ...dados }; ctx.aoMudarEmpresa(ctx.empresa);
      desenhar();
      if (msg) { alvo.querySelector("details").open = true; const m2 = alvo.querySelector("#fEMsg"); if (m2) { m2.className = "text-sm text-green-700"; m2.textContent = msg; } }
    } catch (e) { if (m) { m.className = "text-sm text-red-700"; m.textContent = erroAmigavel(e); } }
  };
  alvo.querySelector("#fEmp").onsubmit = (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    salvar({ nome: (f.nome || "").trim(), cnpj: (f.cnpj || "").trim() }, "✅ Dados salvos.");
  };
  alvo.querySelector("#fFAdd").onclick = () => {
    const data = alvo.querySelector("#fFData").value, nome = alvo.querySelector("#fFNome").value.trim();
    if (!data || !nome) { const m = alvo.querySelector("#fEMsg"); m.className = "text-sm text-red-700"; m.textContent = "Informe a data e o nome do feriado."; return; }
    feriados = [...feriados.filter((x) => x.data !== data), { data, nome }];
    salvar({ feriados }, "✅ Feriado adicionado.");
  };
  alvo.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { feriados = feriados.filter((x) => x.data !== b.dataset.rm); salvar({ feriados }, "Feriado removido."); }));
}

async function gerar() {
  const { alvo, base, empresa } = ctx, meuMes = mes, agora = Date.now();
  const prev = alvo.querySelector("#fPrev");
  try {
    const { ini, fim } = janelaMes(mes), feriados = feriadosDoMes(mes, empresa.feriados);
    const dados = await Promise.all(base.pessoas.map(async (p) => {
      const registros = await registrosPeriodo(p.uid, ini, fim);
      const args = { registros, edicoes: base.edicoesDe(p.uid), folgas: base.folgasDe(p.uid), ficha: base.fichaDe(p.uid), mes, agoraMs: agora };
      return { p, ficha: args.ficha, r: analisarLegal(montarMes(args), feriados), linha: linhaFrequencia({ ...args, uid: p.uid, nome: p.nome + (p.ativo ? "" : " (desativado)"), feriados }) };
    }));
    if (meuMes !== mes || !alvo.isConnected) return;
    const comDados = dados.filter((d) => d.r.totalSegundos || d.r.tot.previstos || d.r.tot.faltas);
    const html = relatorio(comDados, empresa, feriados);
    prev.innerHTML = `<p class="text-xs text-stone-500 mb-2">Prévia do documento. Em “Imprimir”, escolha <b>Salvar como PDF</b> para gerar o arquivo. Cada funcionário sai numa página, com espaço para assinatura.</p>
      <div class="rounded-xl border border-stone-300 bg-white p-4 overflow-x-auto max-h-[70vh] overflow-y-auto">${html}</div>`;
    const bPdf = alvo.querySelector("#fPdf"), bCsv = alvo.querySelector("#fCsv");
    bPdf.disabled = !comDados.length; bCsv.disabled = !comDados.length;
    bPdf.onclick = () => imprimir(html);
    bCsv.onclick = () => baixarArquivo(`fechamento-${mes}.csv`, csvFrequencia(mes, comDados.map((d) => d.linha)));
  } catch (e) { prev.innerHTML = `<p class="text-red-700">${esc(erroAmigavel(e))}</p>`; }
}

function imprimir(html) {
  let area = document.getElementById("impressao");
  if (!area) { area = document.createElement("div"); area.id = "impressao"; document.body.appendChild(area); }
  area.innerHTML = html;
  const tituloAntes = document.title;
  document.title = `Fechamento de ponto ${mes}`; // vira o nome sugerido do PDF
  window.print();
  document.title = tituloAntes;
}

// ---------- o documento ----------
function cabecalho(empresa, subtitulo) {
  return `<div class="flex items-start gap-3 border-b-2 border-stone-800 pb-2 mb-3">
    <img src="img/logo.png" alt="" class="w-14 h-14">
    <div class="flex-1"><div class="font-bold text-lg">${esc(empresa.nome || "")}</div><div class="text-sm">CNPJ ${esc(empresa.cnpj || "-")}</div></div>
    <div class="text-right"><div class="font-bold">FECHAMENTO DE PONTO</div><div class="text-sm">${esc(subtitulo)}</div></div></div>`;
}

function relatorio(lista, empresa, feriados) {
  if (!lista.length) return '<p class="text-stone-500">Nenhum registro neste mês.</p>';
  const geradoEm = new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" });
  const th = "border border-stone-400 px-1 py-0.5 bg-stone-100", td = "border border-stone-300 px-1 py-0.5";
  const resumo = `<div class="pagina">
    ${cabecalho(empresa, `${nomeMes(mes)} · resumo geral`)}
    <table class="w-full text-xs border-collapse"><thead><tr>${["Funcionário", "Horas trab.", "Presentes", "Faltas", "Atrasos (min)", "Horas extras", "Noturnas reais", "Noturnas reduzidas", "Horas em feriado", "Alertas descanso", "Sem facial"].map((h) => `<th class="${th}">${h}</th>`).join("")}</tr></thead>
    <tbody>${lista.map(({ linha: l }) => `<tr><td class="${td}">${esc(l.nome)}</td><td class="${td} text-center">${fmtHoras(l.totalSegundos)}</td><td class="${td} text-center">${l.presentes}</td><td class="${td} text-center">${l.faltas}</td><td class="${td} text-center">${l.atrasos} (${l.atrasoMin})</td><td class="${td} text-center">${fmtMin(l.extraMin)}</td><td class="${td} text-center">${fmtHoras(l.noturnoSeg)}</td><td class="${td} text-center">${fmtHoras(l.noturnoFictoSeg)}</td><td class="${td} text-center">${fmtHoras(l.feriadoSeg)}</td><td class="${td} text-center">${l.diasIntervalo + l.diasInterjornada}</td><td class="${td} text-center">${l.semFacial}</td></tr>`).join("")}</tbody></table>
    <p class="text-xs mt-2">Feriados no mês: ${feriados.size ? [...feriados].sort().map(([d, n]) => `${dataBR(d)} ${esc(n)}`).join("; ") : "nenhum"}.</p>
    ${notas(geradoEm)}</div>`;

  const paginas = lista.map(({ p, ficha, r }) => {
    const dias = r.dias.filter((d) => d.turnos.length || d.anulados.length || ["falta", "folga"].includes(d.status) || d.feriado);
    const correcoes = r.dias.reduce((s, d) => s + d.anulados.length + d.turnos.flatMap((t) => t.regs).filter((x) => x.editado).length, 0);
    const linhas = dias.map((d) => {
      const regs = d.turnos.flatMap((t) => t.regs).map((x) => `${TIPOS_PONTO[x.tipo].replace("Início do intervalo", "Int.").replace("Fim do intervalo", "Volta")} ${horaLocal(x.ms)}${x.editado ? "*" : ""}${x.origem === "ajuste" ? "ª" : ""}`).join(" · ");
      const obs = [STATUS_DIA[d.status] || "", d.folga ? TIPOS_FOLGA[d.folga] : "", d.feriado ? `Feriado: ${esc(d.feriado)}` : "", d.atrasoMin ? `atraso ${d.atrasoMin} min` : "", d.extraMin ? `extra ${fmtMin(d.extraMin)}` : "",
        d.alertaIntervalo ? "intervalo < mínimo" : "", d.alertaInterjornada ? "descanso < 11 h" : "", d.anulados.length ? `${d.anulados.length} anulado(s)` : ""].filter(Boolean).join("; ");
      return `<tr><td class="${td} whitespace-nowrap">${dataBR(d.dia).slice(0, 5)} ${NOMES_DIAS[diaSemana(d.dia)]}</td><td class="${td}">${regs || "-"}</td><td class="${td} text-center">${d.segundos ? fmtHoras(d.segundos) : ""}</td><td class="${td} text-center">${d.noturnoSeg ? fmtHoras(d.noturnoSeg) : ""}</td><td class="${td}">${obs}</td></tr>`;
    }).join("");
    const tot = (n, t) => `<div class="border border-stone-300 rounded p-1 text-center"><div class="font-bold">${n}</div><div class="text-[10px]">${t}</div></div>`;
    return `<div class="pagina">
      ${cabecalho(ctx.empresa, nomeMes(mes))}
      <div class="text-sm grid grid-cols-2 gap-x-4 mb-2">
        <div><b>Funcionário:</b> ${esc(p.nome)}</div><div><b>Cargo:</b> ${esc(ficha.cargo || "-")}</div>
        <div><b>Admissão:</b> ${ficha.admissao ? dataBR(ficha.admissao) : "-"}</div>
        <div><b>Escala:</b> ${ficha.horaEntrada ? `${ficha.horaEntrada}–${ficha.horaSaida} · ${(ficha.dias || []).map((i) => NOMES_DIAS[i]).join(", ")}` : "não definida"}</div>
      </div>
      <table class="w-full text-xs border-collapse"><thead><tr>${["Dia", "Registros", "Horas", "Noturno", "Observações"].map((h) => `<th class="${th}">${h}</th>`).join("")}</tr></thead><tbody>${linhas || `<tr><td colspan="5" class="${td} text-center">Sem registros.</td></tr>`}</tbody></table>
      <div class="grid grid-cols-5 gap-1 mt-2 text-xs">
        ${tot(fmtHoras(r.totalSegundos), "horas trabalhadas")}${tot(fmtMin(r.tot.extraMin), "horas extras")}${tot(fmtHoras(r.legal.noturnoSeg), "noturnas reais")}${tot(fmtHoras(r.legal.noturnoFictoSeg), "noturnas reduzidas")}${tot(fmtHoras(r.legal.feriadoSeg), "em feriado")}
        ${tot(r.tot.presentes, "dias presentes")}${tot(r.tot.faltas, "faltas")}${tot(`${r.tot.atrasos} (${r.tot.atrasoMin} min)`, "atrasos")}${tot(r.legal.diasIntervalo + r.legal.diasInterjornada, "alertas de descanso")}${tot(correcoes, "correções do dono")}
      </div>
      <p class="text-[10px] mt-1">* horário corrigido pelo empregador (motivo registrado no sistema) · ª lançado por pedido de ajuste aprovado.</p>
      <div class="grid grid-cols-2 gap-10 mt-10 text-xs text-center">
        <div><div class="border-t border-stone-800 pt-1">${esc(p.nome)}<br>Funcionário</div></div>
        <div><div class="border-t border-stone-800 pt-1">${esc(ctx.empresa.nome || "")}<br>Empregador</div></div>
      </div>
      <p class="text-[10px] text-center mt-2">Declaro que conferi os registros acima. Fortaleza, ____/____/______</p>
      ${notas(geradoEm)}</div>`;
  }).join("");
  return `<div class="relatorio text-stone-900">${resumo}${paginas}</div>`;
}

const notas = (geradoEm) => `<p class="text-[10px] text-stone-500 mt-3">Gerado em ${geradoEm} pelo sistema de ponto. Horários do servidor, fuso de Fortaleza. Noturnas: trabalho entre 22h e 5h; reduzidas = hora noturna de 52 min 30 s (CLT art. 73). Alertas: intervalo abaixo do mínimo (art. 71) ou menos de 11 h entre turnos (art. 66). Este relatório não substitui o REP homologado (Portaria MTE 671/2021); valores a pagar são calculados pelo contador.</p>`;
