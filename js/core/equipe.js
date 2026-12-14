// Lógica pura das telas do dono (Início e Equipe). Testável em node.
import { agruparTurnos, situacao, diaLocal, horaLocal, fmtHoras, TIPOS_PONTO } from "./ponto.js";
import { aplicarEdicoes } from "./ponto-edicao.js";
import { analisarDia, fmtMin, TIPOS_FOLGA } from "./escala.js";
import { montarMes, STATUS_DIA } from "./historico.js";
import { NOMES_DIAS, diaSemana } from "./rotinas.js";
import { analisarLegal } from "./legal.js";

export const CATEGORIAS = {
  trabalhando: { nome: "Trabalhando", cor: "bg-green-100 text-green-800" },
  intervalo: { nome: "Em intervalo", cor: "bg-sky-100 text-sky-800" },
  esquecido: { nome: "Sem saída (esqueceu?)", cor: "bg-amber-100 text-amber-800" },
  nao_chegou: { nome: "Não chegou", cor: "bg-red-100 text-red-800" },
  falta: { nome: "Faltou", cor: "bg-red-100 text-red-800" },
  aguardando: { nome: "Ainda vai chegar", cor: "bg-stone-100 text-stone-700" },
  saiu: { nome: "Já saiu", cor: "bg-stone-100 text-stone-700" },
  folga: { nome: "Folga", cor: "bg-sky-50 text-sky-700" },
  livre: { nome: "Sem escala hoje", cor: "bg-stone-50 text-stone-500" },
};
// ordem de importância na tela
export const ORDEM_CATEGORIAS = ["nao_chegou", "falta", "esquecido", "trabalhando", "intervalo", "aguardando", "saiu", "folga", "livre"];

// Situação de uma pessoa hoje. registros: [{id,tipo,ms,metodo}] desde ontem; edicoes da pessoa.
export function situacaoHoje({ registros = [], edicoes = [], ficha = {}, folgas = [], agoraMs }) {
  const { efetivos } = aplicarEdicoes(registros, edicoes);
  const ultimo = efetivos.length ? efetivos[efetivos.length - 1] : null;
  const sit = situacao(ultimo, agoraMs), hoje = diaLocal(agoraMs);
  const turnos = agruparTurnos(efetivos);
  const d = analisarDia({ ficha, folgas, turnos, dia: hoje, agoraMs });
  let cat;
  if (sit === "trabalhando" || sit === "intervalo" || sit === "esquecido") cat = sit;
  else if (["folga", "nao_chegou", "falta", "aguardando"].includes(d.status)) cat = d.status;
  else cat = d.trabalhou ? "saiu" : "livre";
  // horas: turnos fechados de hoje + turno em andamento (parcial)
  let segundos = turnos.filter((t) => t.dia === hoje).reduce((s, t) => s + (t.segundos || 0), 0);
  const ab = turnos[turnos.length - 1];
  const emAndamento = !!(ab && ab.aberto && sit !== "esquecido");
  if (emAndamento) segundos += Math.max(0, (agoraMs - ab.inicio) / 1000 - ab.intervalo - (ab.interIni ? (agoraMs - ab.interIni) / 1000 : 0));
  return {
    cat, ultimo, segundos, emAndamento,
    atrasoMin: d.atrasoMin || 0,
    previsto: d.previstoEntrada ? `${d.previstoEntrada}–${d.previstoSaida}` : "",
    folga: d.folga || null,
    semFacial: efetivos.filter((r) => diaLocal(r.ms) === hoje && r.metodo === "senha").length,
  };
}

export function contarCategorias(linhas) {
  const c = Object.fromEntries(Object.keys(CATEGORIAS).map((k) => [k, 0]));
  for (const l of linhas) c[l.cat]++;
  return c;
}
export const ordenarHoje = (linhas) => [...linhas].sort((a, b) => ORDEM_CATEGORIAS.indexOf(a.cat) - ORDEM_CATEGORIAS.indexOf(b.cat) || (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

// Uma linha da frequência mensal
export function linhaFrequencia({ nome, uid, registros, edicoes, folgas, ficha, mes, agoraMs, feriados }) {
  const r = analisarLegal(montarMes({ registros, edicoes, folgas, ficha, mes, agoraMs }), feriados);
  return { uid, nome, ...r.tot, ...r.legal, totalSegundos: r.totalSegundos, semFacial: r.dias.flatMap((d) => d.turnos.flatMap((t) => t.regs)).filter((x) => x.metodo === "senha").length };
}

// ---------- CSV (abre no Excel em português: separador ; e acentos ok) ----------
const cel = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s; // evita fórmula maliciosa no Excel
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const paraCSV = (linhas) => "﻿" + linhas.map((l) => l.map(cel).join(";")).join("\r\n");

export function csvEspelho(nome, mes, r) {
  const linhas = [["Espelho de ponto", nome, mes], [], ["Dia", "Semana", "Registros", "Horas", "Situação", "Atraso (min)", "Hora extra", "Folga/obs", "Correções", "Noturno (real)", "Feriado", "Alertas"]];
  for (const d of r.dias) {
    const regs = d.turnos.flatMap((t) => t.regs);
    const correcoes = [...regs.filter((x) => x.editado).map((x) => `${TIPOS_PONTO[x.tipo]} ${horaLocal(x.ms)}: ${x.incluido ? "incluído" : "alterado"} (${x.motivoEdicao || ""})`), ...d.anulados.map((x) => `${TIPOS_PONTO[x.tipo]} ${horaLocal(x.ms)}: anulado (${x.motivoEdicao || ""})`)].join(" | ");
    linhas.push([
      d.dia.split("-").reverse().join("/"), NOMES_DIAS[diaSemana(d.dia)],
      regs.map((x) => `${TIPOS_PONTO[x.tipo]} ${horaLocal(x.ms)}`).join(" | "),
      d.segundos ? fmtHoras(d.segundos) : "", STATUS_DIA[d.status] || "", d.atrasoMin || "", d.extraMin ? fmtMin(d.extraMin) : "",
      [d.folga ? TIPOS_FOLGA[d.folga] : "", d.foraEscala ? "trabalhou fora da escala" : "", d.alterado ? `horário do dia ${d.previstoEntrada}–${d.previstoSaida}` : ""].filter(Boolean).join(" | "), correcoes,
      d.noturnoSeg ? fmtHoras(d.noturnoSeg) : "", d.feriado || "",
      [d.alertaIntervalo ? "intervalo abaixo do mínimo" : "", d.alertaInterjornada ? "descanso entre turnos < 11 h" : ""].filter(Boolean).join(" | "),
    ]);
  }
  linhas.push([], ["Total de horas", fmtHoras(r.totalSegundos)], ["Faltas", r.tot.faltas], ["Atrasos", r.tot.atrasos, `${r.tot.atrasoMin} min`], ["Horas extras", fmtMin(r.tot.extraMin)], ["Dias extras", r.tot.diasExtra || 0],
    ...(r.legal ? [["Horas noturnas (reais)", fmtHoras(r.legal.noturnoSeg)], ["Horas noturnas (reduzidas, 52m30s)", fmtHoras(r.legal.noturnoFictoSeg)], ["Horas em feriado", fmtHoras(r.legal.feriadoSeg)]] : []));
  return paraCSV(linhas);
}

export function csvFrequencia(mes, linhas) {
  return paraCSV([["Frequência", mes], [], ["Nome", "Horas", "Dias previstos", "Presentes", "Faltas", "Atrasos", "Atraso total (min)", "Horas extras", "Folgas", "Dias extras", "Dias fora da escala", "Dias sem saída", "Registros sem facial", "Noturnas (reais)", "Noturnas (reduzidas)", "Horas em feriado", "Dias intervalo abaixo do mínimo", "Dias descanso < 11 h"],
    ...linhas.map((l) => [l.nome, fmtHoras(l.totalSegundos), l.previstos, l.presentes, l.faltas, l.atrasos, l.atrasoMin, fmtMin(l.extraMin), l.folgas, l.diasExtra || 0, l.foraEscala || 0, l.incompletos, l.semFacial,
      fmtHoras(l.noturnoSeg || 0), fmtHoras(l.noturnoFictoSeg || 0), fmtHoras(l.feriadoSeg || 0), l.diasIntervalo || 0, l.diasInterjornada || 0])]);
}
