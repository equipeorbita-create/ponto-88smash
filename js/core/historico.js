// Histórico do mês e pedidos de ajuste (funções puras, testáveis em node).
import { agruparTurnos, inicioMesMs, fimMesMs, diaLocal, TIPOS_PONTO } from "./ponto.js";
import { aplicarEdicoes } from "./ponto-edicao.js";
import { analisarMes, msDe } from "./escala.js";
import { somaDias } from "./rotinas.js";

export const STATUS_DIA = {
  ok: "Presente", atraso: "Atraso", falta: "Falta", nao_chegou: "Ainda não chegou", aguardando: "Aguardando",
  futuro: "", folga: "Folga", sem_escala: "", nao_escalado: "", extra: "Dia extra",
};
export const STATUS_AJUSTE = { pendente: "Aguardando o dono", aprovado: "Aprovado", recusado: "Recusado" };
export const MAX_DIAS_AJUSTE = 31;

// Lista de meses para o seletor: do atual para trás (5 anos = 60 meses)
export function mesesDisponiveis(agoraMs, n = 60) {
  const [a, m] = diaLocal(agoraMs).slice(0, 7).split("-").map(Number), out = [];
  for (let i = 0; i < n; i++) { const t = a * 12 + (m - 1) - i; out.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`); }
  return out;
}
const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMes = (mes) => { const [a, m] = mes.split("-").map(Number); return `${NOMES_MES[m - 1]} de ${a}`; };

// Janela de busca do mês: 1 dia antes e 1 depois, para pegar turnos que viram a meia-noite
export const janelaMes = (mes) => ({ ini: inicioMesMs(mes) - 864e5, fim: fimMesMs(mes) + 864e5 });

// Junta registros + edições + folgas + ficha e devolve o mês pronto para mostrar.
export function montarMes({ registros = [], edicoes = [], folgas = [], ficha = {}, mes, agoraMs }) {
  const { ini, fim } = janelaMes(mes);
  const eds = edicoes.filter((e) => e.acao !== "incluir" || (e.emNovo >= ini && e.emNovo < fim));
  const { efetivos, anulados } = aplicarEdicoes(registros, eds);
  const turnos = agruparTurnos(efetivos);
  const { dias, tot } = analisarMes({ ficha, folgas, turnos, mes, agoraMs });
  const porDia = new Map();
  for (const t of turnos) { if (!porDia.has(t.dia)) porDia.set(t.dia, []); porDia.get(t.dia).push(t); }
  const anuladosPorDia = new Map();
  for (const r of anulados) { const d = diaLocal(r.ms); if (!anuladosPorDia.has(d)) anuladosPorDia.set(d, []); anuladosPorDia.get(d).push(r); }
  const linhas = dias.map((d) => ({ ...d, turnos: porDia.get(d.dia) || [], anulados: anuladosPorDia.get(d.dia) || [] }));
  return { dias: linhas, tot, totalSegundos: linhas.reduce((s, d) => s + (d.segundos || 0), 0) };
}

// Valida o pedido de ajuste. Devolve {erro} ou {ms}.
export function validarAjuste({ tipo, dia, hora, justificativa }, agoraMs, pendentes = []) {
  if (!TIPOS_PONTO[tipo]) return { erro: "Escolha o tipo de registro." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia || "") || !/^\d{2}:\d{2}$/.test(hora || "")) return { erro: "Informe o dia e a hora." };
  const ms = msDe(dia, hora);
  if (!Number.isFinite(ms)) return { erro: "Dia ou hora inválidos." };
  if (ms > agoraMs) return { erro: "O horário não pode estar no futuro." };
  if (agoraMs - ms > MAX_DIAS_AJUSTE * 864e5) return { erro: `Só dá para pedir ajuste dos últimos ${MAX_DIAS_AJUSTE} dias. Fale com o dono.` };
  const j = (justificativa || "").trim();
  if (j.length < 3) return { erro: "Explique o motivo (mínimo 3 letras)." };
  if (j.length > 200) return { erro: "Motivo muito longo (máximo 200)." };
  if (pendentes.some((p) => p.status === "pendente" && p.tipo === tipo && p.ms === ms)) return { erro: "Você já pediu esse mesmo ajuste. Aguarde o dono." };
  return { ms, justificativa: j };
}

export const hojeEOntem = (agoraMs) => ({ hoje: diaLocal(agoraMs), ontem: somaDias(diaLocal(agoraMs), -1) });
