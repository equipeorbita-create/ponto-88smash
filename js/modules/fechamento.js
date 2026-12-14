// Aba "Fechamento do mês" (dentro de Equipe): relatório para o contador, pronto para imprimir ou salvar em PDF,
// com folha de assinatura por funcionário. Também guarda os dados da empresa, os feriados locais e o backup.
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, horaLocal, fmtHoras, diaLocal } from "../core/ponto.js";
import { TIPOS_FOLGA, fmtMin, resumoEscala } from "../core/escala.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, STATUS_DIA } from "../core/historico.js";
import { analisarLegal, feriadosDoMes, feriadosNacionais, FERIADOS_SUGERIDOS } from "../core/legal.js";
import { csvFrequencia, linhaFrequencia } from "../core/equipe.js";
import { NOMES_DIAS, diaSemana } from "../core/rotinas.js";
import { esc } from "../core/cadastro.js";
import { EMPRESA } from "../core/empresa.js";
import { registrosPeriodo, baixarArquivo, exportarBackup } from "./dados-equipe.js";
import { icone, toast, confirmar, esqueleto, vazio, erroBloco, comCarregando } from "../ui/ui.js";

const dataBR = (d) => d.split("-").reverse().join("/");
const dataFeriado = (d) => (/^\d{2}-\d{2}$/.test(d) ? `${d.slice(3)}/${d.slice(0, 2)} (todo ano)` : dataBR(d));

let ctx, mes;

export function abaFechamento(c) {
  ctx = c; mes = mes || c.mesInicial;
  desenhar();
}

function desenhar() {
  const { alvo, dono } = ctx, empresa = ctx.empresa;
  const ano = Number(mes.slice(0, 4));
  const feriados = (empresa.feriados || []).slice().sort((a, b) => a.data.localeCompare(b.data));
  alvo.innerHTML = `<div class="space-y-4">
    <section class="cartao">
      <div class="cartao-cabeca">
        <div class="min-w-0 flex-1"><h2 class="titulo-secao">Fechamento do mês</h2><p class="subtitulo">Para o contador: resumo + uma página por funcionário, com assinatura.</p></div>
      </div>
      <div class="cartao-corpo flex flex-wrap items-center gap-2">
        <label class="sr-only" for="fMes">Mês</label>
        <select id="fMes" class="seletor min-w-0 flex-1 sm:flex-none">${mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("")}</select>
        <span class="hidden flex-1 sm:block"></span>
        <button id="fCsv" class="btn-secundario flex-1 sm:flex-none" disabled>${icone("baixar", "w-4 h-4")}Planilha</button>
        <button id="fPdf" class="btn-primario flex-1 sm:flex-none" disabled>${icone("impressora", "w-4 h-4")}Imprimir / PDF</button>
      </div>
    </section>
    <div id="fPrev">${esqueleto(1, "h-72")}</div>
    <div class="grid gap-4 lg:grid-cols-2">
      <section class="cartao">
        <div class="cartao-cabeca"><h2 class="titulo-secao">Dados da empresa</h2></div>
        <form id="fEmp" class="cartao-corpo space-y-3">
          <label class="rotulo">Razão social<input name="nome" value="${esc(empresa.nome)}" ${dono ? "" : "disabled"} class="campo"></label>
          <label class="rotulo">CNPJ<input name="cnpj" value="${esc(empresa.cnpj)}" ${dono ? "" : "disabled"} class="campo"></label>
          <p class="ajuda">Endereço e contato de privacidade: ${esc(EMPRESA.endereco)} · ${esc(EMPRESA.email)}</p>
          ${dono ? `<button class="btn-secundario">${icone("ok", "w-4 h-4")}Salvar dados</button>` : ""}
        </form>
      </section>
      <section class="cartao">
        <div class="cartao-cabeca"><div class="min-w-0 flex-1"><h2 class="titulo-secao">Feriados locais</h2><p class="subtitulo">Os nacionais entram sozinhos. Confirme os locais com o contador.</p></div></div>
        <div class="cartao-corpo space-y-3">
          <ul class="divide-y divide-stone-100 text-sm">${feriados.map((f) => `<li class="flex items-center gap-2 py-2"><span class="w-32 shrink-0 tabular-nums text-stone-700">${dataFeriado(f.data)}</span><span class="min-w-0 flex-1">${esc(f.nome)}</span>${dono ? `<button type="button" data-rm="${f.data}" class="btn-icone h-9 w-9 min-h-0 text-red-700" aria-label="Remover ${esc(f.nome)}">${icone("lixeira", "w-4 h-4")}</button>` : ""}</li>`).join("") || '<li class="py-2 text-stone-600">Nenhum cadastrado.</li>'}</ul>
          ${dono ? `<div class="grid gap-2 sm:grid-cols-[auto,1fr,auto]">
              <label class="sr-only" for="fFData">Data</label><input id="fFData" type="date" class="campo mt-0">
              <label class="sr-only" for="fFNome">Nome do feriado</label><input id="fFNome" placeholder="Nome do feriado" maxlength="60" class="campo mt-0">
              <button type="button" id="fFAdd" class="btn-secundario">${icone("mais", "w-4 h-4")}Adicionar</button></div>
            <label class="flex items-center gap-2 text-sm text-stone-800"><input id="fFRep" type="checkbox" checked class="h-4 w-4 rounded border-stone-400 accent-marca"> Repete todo ano</label>
            ${FERIADOS_SUGERIDOS.some((s) => !feriados.some((f) => f.data === s.data)) ? `<button type="button" id="fFSug" class="btn-discreto -ml-3">${icone("festa", "w-4 h-4")}Adicionar sugestões de Crato/CE</button>` : ""}` : ""}
          <p class="ajuda">Nacionais de ${ano}: ${[...feriadosNacionais(ano)].sort().map(([d, n]) => `${dataBR(d).slice(0, 5)} ${n}`).join(" · ")}</p>
        </div>
      </section>
    </div>
    ${dono ? `<section class="cartao"><div class="cartao-corpo flex flex-wrap items-center gap-3">
        <div class="rounded-lg bg-stone-100 p-2 text-stone-700">${icone("baixar")}</div>
        <div class="min-w-0 flex-1 basis-56"><h2 class="font-semibold">Backup completo</h2><p class="text-sm text-stone-600">Baixa todos os registros, fichas, edições e pedidos (sem os rostos). O plano grátis do Firebase não faz backup sozinho: baixe todo mês e guarde em local seguro.</p></div>
        <button id="fBackup" class="btn-secundario">${icone("baixar", "w-4 h-4")}Baixar backup</button></div></section>` : ""}
  </div>`;
  alvo.querySelector("#fMes").onchange = (e) => { mes = e.target.value; desenhar(); };
  if (dono) ligarEmpresa();
  gerar();
}

function ligarEmpresa() {
  const { alvo } = ctx;
  let feriados = [...(ctx.empresa.feriados || [])];
  const salvar = async (dados, msg) => {
    try {
      await setDoc(doc(db, "config", "empresa"), { ...dados, alteradoPor: ctx.eu.uid, alteradoEm: serverTimestamp() }, { merge: true });
      ctx.empresa = { ...ctx.empresa, ...dados }; ctx.aoMudarEmpresa(ctx.empresa);
      toast(msg); desenhar();
    } catch (e) { toast(erroAmigavel(e), "erro"); }
  };
  alvo.querySelector("#fEmp").onsubmit = (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    salvar({ nome: (f.nome || "").trim(), cnpj: (f.cnpj || "").trim() }, "Dados da empresa salvos.");
  };
  alvo.querySelector("#fFAdd").onclick = () => {
    const d = alvo.querySelector("#fFData").value, nome = alvo.querySelector("#fFNome").value.trim();
    if (!d || !nome) return toast("Informe a data e o nome do feriado.", "erro");
    const data = alvo.querySelector("#fFRep").checked ? d.slice(5) : d;
    feriados = [...feriados.filter((x) => x.data !== data), { data, nome }];
    salvar({ feriados }, "Feriado adicionado.");
  };
  alvo.querySelector("#fFSug")?.addEventListener("click", async () => {
    const novos = FERIADOS_SUGERIDOS.filter((s) => !feriados.some((f) => f.data === s.data));
    if (!(await confirmar({ titulo: "Adicionar sugestões?", texto: `${novos.map((s) => `<b>${dataFeriado(s.data)}</b> ${esc(s.nome)}`).join("<br>")}<br><br>Confirme com o contador se a loja deve seguir esses feriados.`, ok: "Adicionar" }))) return;
    feriados = [...feriados, ...novos];
    salvar({ feriados }, "Sugestões adicionadas.");
  });
  alvo.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmar({ titulo: "Remover feriado?", ok: "Remover", perigo: true }))) return;
    feriados = feriados.filter((x) => x.data !== b.dataset.rm); salvar({ feriados }, "Feriado removido.");
  }));
  alvo.querySelector("#fBackup")?.addEventListener("click", (ev) => comCarregando(ev.currentTarget, async () => {
    try {
      const json = await exportarBackup();
      baixarArquivo(`backup-ponto-88smash-${diaLocal(Date.now())}.json`, json, "application/json");
      toast("Backup baixado. Guarde em local seguro.");
    } catch (e) { toast(erroAmigavel(e), "erro"); }
  }));
}

async function gerar() {
  const { alvo, base } = ctx, empresa = ctx.empresa, meuMes = mes, agora = Date.now();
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
    prev.innerHTML = comDados.length ? `<section class="cartao">
        <div class="cartao-cabeca"><h2 class="titulo-secao flex-1">Prévia</h2><span class="text-sm text-stone-600">${comDados.length} funcionário(s) · ${comDados.length + 1} página(s)</span></div>
        <div class="cartao-corpo"><p class="ajuda mb-3">Em “Imprimir / PDF”, escolha <b>Salvar como PDF</b>. Cada funcionário sai numa página, com espaço para assinatura.</p>
        <div class="max-h-[70vh] overflow-auto rounded-xl border border-stone-200 bg-white p-4">${html}</div></div></section>`
      : `<div class="cartao">${vazio({ icone: "documento", titulo: "Nenhum registro neste mês" })}</div>`;
    const bPdf = alvo.querySelector("#fPdf"), bCsv = alvo.querySelector("#fCsv");
    bPdf.disabled = !comDados.length; bCsv.disabled = !comDados.length;
    bPdf.onclick = () => imprimir(html);
    bCsv.onclick = () => { baixarArquivo(`fechamento-${mes}.csv`, csvFrequencia(mes, comDados.map((d) => d.linha))); toast("Planilha baixada."); };
  } catch (e) { prev.innerHTML = erroBloco(erroAmigavel(e)); }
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
    <div class="flex-1"><div class="font-bold text-lg">${esc(empresa.nome || "")}</div><div class="text-sm">CNPJ ${esc(empresa.cnpj || "-")}</div><div class="text-[10px]">${esc(EMPRESA.endereco)}</div></div>
    <div class="text-right"><div class="font-bold">FECHAMENTO DE PONTO</div><div class="text-sm">${esc(subtitulo)}</div></div></div>`;
}

function relatorio(lista, empresa, feriados) {
  if (!lista.length) return '<p class="text-stone-500">Nenhum registro neste mês.</p>';
  const geradoEm = new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" });
  const th = "border border-stone-400 px-1 py-0.5 bg-stone-100", td = "border border-stone-300 px-1 py-0.5";
  const resumo = `<div class="pagina">
    ${cabecalho(empresa, `${nomeMes(mes)} · resumo geral`)}
    <table class="w-full text-xs border-collapse"><thead><tr>${["Funcionário", "Horas trab.", "Presentes", "Faltas", "Atrasos (min)", "Horas extras", "Dias extras", "Noturnas reais", "Noturnas reduzidas", "Horas em feriado", "Alertas descanso", "Sem facial"].map((h) => `<th class="${th}">${h}</th>`).join("")}</tr></thead>
    <tbody>${lista.map(({ linha: l }) => `<tr><td class="${td}">${esc(l.nome)}</td><td class="${td} text-center">${fmtHoras(l.totalSegundos)}</td><td class="${td} text-center">${l.presentes}</td><td class="${td} text-center">${l.faltas}</td><td class="${td} text-center">${l.atrasos} (${l.atrasoMin})</td><td class="${td} text-center">${fmtMin(l.extraMin)}</td><td class="${td} text-center">${l.diasExtra || 0}</td><td class="${td} text-center">${fmtHoras(l.noturnoSeg)}</td><td class="${td} text-center">${fmtHoras(l.noturnoFictoSeg)}</td><td class="${td} text-center">${fmtHoras(l.feriadoSeg)}</td><td class="${td} text-center">${l.diasIntervalo + l.diasInterjornada}</td><td class="${td} text-center">${l.semFacial}</td></tr>`).join("")}</tbody></table>
    <p class="text-xs mt-2">Feriados no mês: ${feriados.size ? [...feriados].sort().map(([d, n]) => `${dataBR(d)} ${esc(n)}`).join("; ") : "nenhum"}.</p>
    ${notas(geradoEm)}</div>`;

  const paginas = lista.map(({ p, ficha, r }) => {
    const dias = r.dias.filter((d) => d.turnos.length || d.anulados.length || ["falta", "folga", "extra"].includes(d.status) || d.feriado);
    const correcoes = r.dias.reduce((s, d) => s + d.anulados.length + d.turnos.flatMap((t) => t.regs).filter((x) => x.editado).length, 0);
    const linhas = dias.map((d) => {
      const regs = d.turnos.flatMap((t) => t.regs).map((x) => `${TIPOS_PONTO[x.tipo].replace("Início do intervalo", "Int.").replace("Fim do intervalo", "Volta")} ${horaLocal(x.ms)}${x.editado ? "*" : ""}${x.origem === "ajuste" ? "ª" : ""}`).join(" · ");
      const obs = [STATUS_DIA[d.status] || "", d.folga ? TIPOS_FOLGA[d.folga] : "", d.feriado ? `Feriado: ${esc(d.feriado)}` : "", d.foraEscala ? "fora da escala" : "", d.alterado ? `horário do dia ${d.previstoEntrada}–${d.previstoSaida}` : "", d.atrasoMin ? `atraso ${d.atrasoMin} min` : "", d.extraMin ? `extra ${fmtMin(d.extraMin)}` : "",
        d.alertaIntervalo ? "intervalo < mínimo" : "", d.alertaInterjornada ? "descanso < 11 h" : "", d.anulados.length ? `${d.anulados.length} anulado(s)` : ""].filter(Boolean).join("; ");
      return `<tr><td class="${td} whitespace-nowrap">${dataBR(d.dia).slice(0, 5)} ${NOMES_DIAS[diaSemana(d.dia)]}</td><td class="${td}">${regs || "-"}</td><td class="${td} text-center">${d.segundos ? fmtHoras(d.segundos) : ""}</td><td class="${td} text-center">${d.noturnoSeg ? fmtHoras(d.noturnoSeg) : ""}</td><td class="${td}">${obs}</td></tr>`;
    }).join("");
    const tot = (n, t) => `<div class="border border-stone-300 rounded p-1 text-center"><div class="font-bold">${n}</div><div class="text-[10px]">${t}</div></div>`;
    return `<div class="pagina">
      ${cabecalho(ctx.empresa, nomeMes(mes))}
      <div class="text-sm grid grid-cols-2 gap-x-4 mb-2">
        <div><b>Funcionário:</b> ${esc(p.nome)}</div><div><b>Cargo:</b> ${esc(ficha.cargo || "-")}</div>
        <div><b>Admissão:</b> ${ficha.admissao ? dataBR(ficha.admissao) : "-"}</div>
        <div class="col-span-2"><b>Escala:</b> ${esc(resumoEscala(ficha)) || "não definida"}</div>
      </div>
      <table class="w-full text-xs border-collapse"><thead><tr>${["Dia", "Registros", "Horas", "Noturno", "Observações"].map((h) => `<th class="${th}">${h}</th>`).join("")}</tr></thead><tbody>${linhas || `<tr><td colspan="5" class="${td} text-center">Sem registros.</td></tr>`}</tbody></table>
      <div class="grid grid-cols-5 gap-1 mt-2 text-xs">
        ${tot(fmtHoras(r.totalSegundos), "horas trabalhadas")}${tot(fmtMin(r.tot.extraMin), "horas extras")}${tot(fmtHoras(r.legal.noturnoSeg), "noturnas reais")}${tot(fmtHoras(r.legal.noturnoFictoSeg), "noturnas reduzidas")}${tot(fmtHoras(r.legal.feriadoSeg), "em feriado")}
        ${tot(r.tot.presentes + (r.tot.diasExtra ? ` (${r.tot.diasExtra} extra)` : ""), "dias trabalhados")}${tot(r.tot.faltas, "faltas")}${tot(`${r.tot.atrasos} (${r.tot.atrasoMin} min)`, "atrasos")}${tot(r.legal.diasIntervalo + r.legal.diasInterjornada, "alertas de descanso")}${tot(correcoes, "correções do dono")}
      </div>
      <p class="text-[10px] mt-1">* horário corrigido pelo empregador (motivo registrado no sistema) · ª lançado por pedido de ajuste aprovado.</p>
      <div class="grid grid-cols-2 gap-10 mt-10 text-xs text-center">
        <div><div class="border-t border-stone-800 pt-1">${esc(p.nome)}<br>Funcionário</div></div>
        <div><div class="border-t border-stone-800 pt-1">${esc(ctx.empresa.nome || "")}<br>Empregador</div></div>
      </div>
      <p class="text-[10px] text-center mt-2">Declaro que conferi os registros acima. Crato/CE, ____/____/______</p>
      ${notas(geradoEm)}</div>`;
  }).join("");
  return `<div class="relatorio text-stone-900">${resumo}${paginas}</div>`;
}

const notas = (geradoEm) => `<p class="text-[10px] text-stone-500 mt-3">Gerado em ${geradoEm} pelo sistema de ponto. Horários do servidor, horário de Brasília (UTC−3). Noturnas: trabalho entre 22h e 5h; reduzidas = hora noturna de 52 min 30 s (CLT art. 73). Alertas: intervalo abaixo do mínimo (art. 71) ou menos de 11 h entre turnos (art. 66). Este relatório não substitui o REP homologado (Portaria MTE 671/2021); valores a pagar são calculados pelo contador.</p>`;
