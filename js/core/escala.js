// Escala, folgas e frequência (funções puras).
// Escala semanal LIVRE: cada dia da semana tem o seu horário (ou é folga fixa).
// Lançamentos por data (coleção "folgas"): folga, atestado, férias, DIA EXTRA (trabalho na folga, com horário)
// e HORÁRIO DIFERENTE (muda o horário só daquele dia).
import { diaSemana, somaDias, NOMES_DIAS } from "./rotinas.js";
import { diaLocal, OFFSET } from "./ponto.js";

export const TIPOS_FOLGA = { folga: "Folga", atestado: "Atestado", ferias: "Férias", extra: "Dia extra", horario: "Horário diferente" };
export const DESCRICAO_FOLGA = {
  folga: "Não trabalha neste dia.", atestado: "Ausência justificada por atestado.", ferias: "Férias.",
  extra: "Trabalha num dia de folga. Todas as horas do dia contam como hora extra.",
  horario: "Trabalha neste dia, mas num horário diferente do normal.",
};
export const TIPOS_SEM_TRABALHO = ["folga", "atestado", "ferias"];
export const TIPOS_COM_HORARIO = ["extra", "horario"];

export const hm = (s) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s || "") ? s : "");
export const msDe = (dia, hhmm) => Date.parse(`${dia}T${hhmm}:00${OFFSET}`);
const fimPrevistoMs = (dia, e, s) => { let f = msDe(dia, s); if (f <= msDe(dia, e)) f += 864e5; return f; }; // turno que passa da meia-noite
export const duracaoHoras = (e, s) => (fimPrevistoMs("2000-01-01", e, s) - msDe("2000-01-01", e)) / 36e5;

// Escala da semana: {0..6: {entrada, saida} | null}. Aceita a ficha antiga (horaEntrada/horaSaida/dias).
export function escalaSemanal(ficha = {}) {
  const out = {};
  if (ficha.escala && typeof ficha.escala === "object") {
    for (let i = 0; i < 7; i++) { const d = ficha.escala[i] ?? ficha.escala[String(i)]; out[i] = d && hm(d.entrada) && hm(d.saida) ? { entrada: d.entrada, saida: d.saida } : null; }
    return out;
  }
  const tem = hm(ficha.horaEntrada) && hm(ficha.horaSaida);
  for (let i = 0; i < 7; i++) out[i] = tem && (ficha.dias || []).includes(i) ? { entrada: ficha.horaEntrada, saida: ficha.horaSaida } : null;
  return out;
}
export const temEscala = (ficha) => Object.values(escalaSemanal(ficha)).some(Boolean);

// "Seg, Ter, Qua 17:00–23:00 · Sáb 18:00–02:00"
export function resumoEscala(ficha) {
  const sem = escalaSemanal(ficha), grupos = new Map();
  for (const i of [1, 2, 3, 4, 5, 6, 0]) if (sem[i]) { const k = `${sem[i].entrada}–${sem[i].saida}`; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(NOMES_DIAS[i]); }
  return grupos.size ? [...grupos].map(([h, dias]) => `${dias.join(", ")} ${h}`).join(" · ") : "";
}

// Jornada do dia em horas: a fixa da ficha (se preenchida) ou a duração do horário previsto daquele dia
export function jornadaHoras(ficha = {}, previsto = null) {
  if (ficha.jornada > 0) return ficha.jornada;
  if (previsto?.entrada && previsto?.saida) return duracaoHoras(previsto.entrada, previsto.saida);
  const primeiro = Object.values(escalaSemanal(ficha)).find(Boolean);
  return primeiro ? duracaoHoras(primeiro.entrada, primeiro.saida) : 0;
}

// O que está previsto para a pessoa neste dia (escala da semana + lançamentos do dia)
export function previstoNoDia(ficha = {}, folgas = [], dia) {
  const f = folgas.find((x) => x.data === dia), sem = escalaSemanal(ficha), doDia = sem[diaSemana(dia)];
  const obs = f?.obs || "";
  const horaLancada = f && hm(f.entrada) && hm(f.saida) ? { entrada: f.entrada, saida: f.saida } : null;
  if (f && TIPOS_SEM_TRABALHO.includes(f.tipo)) return { trabalha: false, folga: f.tipo, obs };
  if (f?.tipo === "extra") return { trabalha: true, extra: true, obs, ...(horaLancada || doDia || { entrada: null, saida: null }) };
  if (f?.tipo === "horario" && horaLancada) return { trabalha: true, alterado: true, obs, ...horaLancada };
  if (!Object.values(sem).some(Boolean)) return { trabalha: false, folga: null, semEscala: true };
  if (!doDia) return { trabalha: false, folga: null, semEscala: false };
  return { trabalha: true, ...doDia };
}

// turnos: resultado de agruparTurnos.
// Status: folga | sem_escala | nao_escalado | futuro | aguardando | nao_chegou | falta | atraso | ok | extra
export function analisarDia({ ficha, folgas = [], turnos = [], dia, agoraMs, tolMin = 10, tolExtraMin = 15 }) {
  const p = previstoNoDia(ficha, folgas, dia), reais = turnos.filter((t) => t.dia === dia && t.inicio != null), seg = reais.reduce((s, t) => s + (t.segundos || 0), 0);
  const base = { dia, segundos: seg, trabalhou: reais.length > 0, incompleto: reais.some((t) => t.incompleto) };
  if (!p.trabalha) {
    // trabalhou numa folga sem lançamento: conta como dia extra (todas as horas) e avisa "fora da escala"
    if (reais.length && !p.semEscala) return { ...base, status: "extra", extra: true, foraEscala: true, folga: p.folga || null, atrasoMin: 0, extraMin: Math.round(seg / 60) };
    return { ...base, status: p.folga ? "folga" : p.semEscala ? "sem_escala" : "nao_escalado", folga: p.folga || null };
  }
  const hoje = diaLocal(agoraMs);
  const out = { ...base, previstoEntrada: p.entrada, previstoSaida: p.saida, extra: !!p.extra, alterado: !!p.alterado, atrasoMin: 0, extraMin: 0 };
  if (!reais.length) {
    if (dia > hoje) return { ...out, status: "futuro" };
    if (dia < hoje) return { ...out, status: "falta" };
    if (!p.entrada) return { ...out, status: "aguardando" };
    if (agoraMs > fimPrevistoMs(dia, p.entrada, p.saida)) return { ...out, status: "falta" };
    return { ...out, status: agoraMs > msDe(dia, p.entrada) + tolMin * 6e4 ? "nao_chegou" : "aguardando" };
  }
  if (p.entrada) {
    const primeiro = Math.min(...reais.map((t) => t.inicio)), atraso = Math.round((primeiro - msDe(dia, p.entrada)) / 6e4);
    out.atrasoMin = atraso > tolMin ? atraso : 0;
  }
  if (p.extra) return { ...out, extraMin: Math.round(seg / 60), status: "extra" }; // dia extra: tudo é hora extra
  const j = jornadaHoras(ficha, p) * 3600;
  if (j > 0 && seg > j + tolExtraMin * 60) out.extraMin = Math.round((seg - j) / 60);
  return { ...out, status: out.atrasoMin ? "atraso" : "ok" };
}

export function analisarMes({ ficha, folgas = [], turnos = [], mes, agoraMs, tolMin, tolExtraMin }) {
  const [a, m] = mes.split("-").map(Number), n = new Date(Date.UTC(a, m, 0)).getUTCDate(), dias = [];
  for (let d = 1; d <= n; d++) dias.push(analisarDia({ ficha, folgas, turnos, dia: `${mes}-${String(d).padStart(2, "0")}`, agoraMs, tolMin, tolExtraMin }));
  const c = (s) => dias.filter((x) => x.status === s);
  const tot = {
    previstos: dias.filter((x) => ["ok", "atraso", "falta", "nao_chegou"].includes(x.status)).length,
    presentes: dias.filter((x) => ["ok", "atraso", "extra"].includes(x.status)).length,
    faltas: c("falta").length, atrasos: c("atraso").length,
    atrasoMin: c("atraso").reduce((s, x) => s + x.atrasoMin, 0),
    extraMin: dias.reduce((s, x) => s + (x.extraMin || 0), 0),
    diasExtra: c("extra").length, foraEscala: dias.filter((x) => x.foraEscala).length,
    folgas: c("folga").length, incompletos: dias.filter((x) => x.incompleto).length,
  };
  return { dias, tot };
}

export const semana = (dia) => { const ini = somaDias(dia, -diaSemana(dia)); return Array.from({ length: 7 }, (_, i) => somaDias(ini, i)); }; // domingo a sábado
export const fmtMin = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;
