// Componente compartilhado: lista de dias do mês (Meu histórico e Espelho de ponto).
// Funciona igual no celular e no computador: data à esquerda, registros que quebram linha, horas e situação à direita.
import { TIPOS_PONTO, horaLocal, diaLocal, fmtHoras } from "../core/ponto.js";
import { TIPOS_FOLGA, fmtMin } from "../core/escala.js";
import { STATUS_DIA } from "../core/historico.js";
import { NOMES_DIAS, diaSemana } from "../core/rotinas.js";
import { esc } from "../core/cadastro.js";
import { icone } from "./ui.js";
import { idDaFoto } from "../core/foto-pura.js";

export const SELO_STATUS = { ok: "selo-ok", atraso: "selo-alerta", falta: "selo-erro", nao_chegou: "selo-erro", aguardando: "selo-neutro", folga: "selo-info", extra: "selo-marca" };
const CURTO = { entrada: "Entrada", intervalo_inicio: "Intervalo", intervalo_fim: "Volta", saida: "Saída" };

function chip(x, { editavel, comprovante }) {
  const marcas = [];
  if (x.incluido) marcas.push("incluído pelo dono");
  else if (x.editado) marcas.push(`era ${horaLocal(x.msOriginal)}${x.tipoOriginal && x.tipoOriginal !== x.tipo ? " · " + TIPOS_PONTO[x.tipoOriginal] : ""}`);
  if (x.origem === "ajuste") marcas.push("ajuste");
  if (x.metodo === "senha") marcas.push("sem facial");
  if (x.origem === "ponto") marcas.push("celular");
  const acao = editavel ? `data-reg="${esc(x.id)}" role="button" tabindex="0" aria-label="Corrigir ${CURTO[x.tipo]} das ${horaLocal(x.ms)}"`
    : comprovante ? `data-comp="${esc(x.id)}" role="button" tabindex="0" aria-label="Comprovante: ${CURTO[x.tipo]} das ${horaLocal(x.ms)}"` : "";
  return `<span ${acao} class="chip ${x.editado ? "chip-editado" : ""} ${acao ? "cursor-pointer hover:border-marca" : ""}">
    <span class="text-stone-600">${CURTO[x.tipo]}</span> <b class="tabular-nums">${horaLocal(x.ms)}</b>
    ${marcas.length ? `<span class="text-xs text-stone-600">· ${esc(marcas.join(" · "))}</span>` : ""}
    ${editavel && idDaFoto(x) ? `<span class="text-stone-500" title="Tem foto de conferência">${icone("camera", "w-4 h-4")}</span>` : ""}</span>`;
}

// r: resultado de analisarLegal(montarMes(...)). opções: editavel (dono), comprovante (funcionário), mostrarFuturo
export function listaDias(r, { editavel = false, comprovante = false } = {}) {
  const hoje = diaLocal(Date.now());
  const linhas = r.dias.filter((d) => d.dia <= hoje || d.turnos.length || d.folga).map((d) => {
    const regs = d.turnos.flatMap((t) => t.regs);
    const st = STATUS_DIA[d.status] || "";
    const extras = [
      d.feriado ? `<span class="selo-marca">${icone("festa", "w-3.5 h-3.5")}${esc(d.feriado)}</span>` : "",
      d.folga ? `<span class="selo-info">${TIPOS_FOLGA[d.folga]}</span>` : "",
      d.foraEscala ? '<span class="selo-alerta">Trabalhou fora da escala</span>' : "",
      d.alterado ? `<span class="selo-neutro">Horário do dia: ${d.previstoEntrada}–${d.previstoSaida}</span>` : "",
      d.extra && !d.foraEscala && d.previstoEntrada ? `<span class="selo-neutro">Extra previsto: ${d.previstoEntrada}–${d.previstoSaida}</span>` : "",
      d.atrasoMin ? `<span class="selo-alerta">Atraso ${d.atrasoMin} min</span>` : "",
      d.extraMin ? `<span class="selo-info">Extra ${fmtMin(d.extraMin)}</span>` : "",
      d.noturnoSeg ? `<span class="selo-neutro">${icone("lua", "w-3.5 h-3.5")}Noturno ${fmtHoras(d.noturnoSeg)}</span>` : "",
      d.turnos.some((t) => t.incompleto && !t.orfao) ? '<span class="selo-alerta">Sem saída</span>' : "",
      d.alertaIntervalo ? '<span class="selo-erro">Intervalo abaixo do mínimo</span>' : "",
      d.alertaInterjornada ? '<span class="selo-erro">Descanso menor que 11 h</span>' : "",
    ].filter(Boolean).join("");
    const anulados = d.anulados.map((x) => `<span class="chip border-dashed text-stone-600"><s>${CURTO[x.tipo]} ${horaLocal(x.ms)}</s><span class="text-xs">· anulado: ${esc(x.motivoEdicao || "")}</span></span>`).join("");
    const motivos = regs.filter((x) => x.motivoEdicao).map((x) => `<li>${CURTO[x.tipo]} ${horaLocal(x.ms)}: ${esc(x.motivoEdicao)}${x.editadoPorNome ? ` <span class="text-stone-600">(${esc(x.editadoPorNome)})</span>` : ""}</li>`).join("");
    if (!regs.length && !anulados && !st && !extras && !editavel) return "";
    return `<li class="py-3">
      <div class="flex items-center gap-2">
        <div class="flex items-baseline gap-1.5 ${d.dia === hoje ? "rounded-lg bg-marca-50 px-2 py-0.5 text-marca" : ""}">
          <span class="text-lg font-semibold leading-none tabular-nums">${d.dia.slice(8)}</span><span class="text-sm text-stone-600">${NOMES_DIAS[diaSemana(d.dia)]}</span>${d.dia === hoje ? '<span class="text-xs font-medium">· hoje</span>' : ""}
        </div>
        <span class="flex-1"></span>
        ${editavel && regs.some((x) => idDaFoto(x)) ? `<button data-fotos="${d.dia}" class="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-marca hover:bg-marca-50" aria-label="Ver fotos de ${d.dia.split("-").reverse().join("/")}">${icone("camera", "w-4 h-4")}Fotos</button>` : ""}
        ${d.segundos ? `<span class="font-semibold tabular-nums">${fmtHoras(d.segundos)}</span>` : ""}
        ${st ? `<span class="${SELO_STATUS[d.status] || "selo-neutro"}">${st}</span>` : ""}
      </div>
      <div class="mt-2 flex flex-wrap gap-1.5">${regs.map((x) => chip(x, { editavel, comprovante })).join("")}${anulados}
        ${!regs.length && !anulados ? '<span class="py-1 text-sm text-stone-600">Sem registros</span>' : ""}
        ${editavel ? `<button data-incluir="${d.dia}" class="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-sm font-medium text-marca hover:bg-marca-50" aria-label="Incluir registro em ${d.dia.split("-").reverse().join("/")}">${icone("mais", "w-4 h-4")}Incluir</button>` : ""}</div>
      ${extras ? `<div class="mt-1.5 flex flex-wrap gap-1.5">${extras}</div>` : ""}
      ${motivos ? `<ul class="mt-1.5 text-xs text-sky-900">${motivos}</ul>` : ""}
    </li>`;
  }).join("");
  return linhas ? `<ul class="divide-y divide-stone-100">${linhas}</ul>` : "";
}

// Indicadores do mês
export function kpisMes(r) {
  const k = (v, t, cor = "") => `<div class="kpi"><div class="kpi-valor ${cor}">${v}</div><div class="kpi-rotulo">${t}</div></div>`;
  const alertas = (r.legal?.diasIntervalo || 0) + (r.legal?.diasInterjornada || 0);
  return `<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
    ${k(fmtHoras(r.totalSegundos), "Horas trabalhadas")}
    ${k(r.tot.presentes, "Dias presentes")}
    ${k(r.tot.faltas, "Faltas", r.tot.faltas ? "text-red-700" : "")}
    ${k(`${r.tot.atrasos}<span class="text-sm font-medium text-stone-600"> · ${r.tot.atrasoMin} min</span>`, "Atrasos", r.tot.atrasos ? "text-amber-800" : "")}
    ${k(fmtMin(r.tot.extraMin), "Horas extras")}
    ${r.tot.diasExtra ? k(r.tot.diasExtra, "Dias extras", "text-marca") : ""}
    ${k(fmtHoras(r.legal?.noturnoSeg || 0), "Noturnas (22h–5h)")}
    ${r.tot.incompletos ? k(r.tot.incompletos, "Dias sem saída", "text-amber-800") : ""}
    ${alertas ? k(alertas, "Alertas de descanso", "text-red-700") : ""}
    ${r.legal?.feriadoSeg ? k(fmtHoras(r.legal.feriadoSeg), "Horas em feriado") : ""}
  </div>`;
}
