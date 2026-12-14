// Regras trabalhistas para os relatórios (funções puras). NÃO calcula valores em R$: só horas e alertas
// para o contador conferir. Referências (CLT): hora noturna art. 73; intervalo art. 71; descanso entre turnos art. 66.
import { somaDias } from "./rotinas.js";
import { msDe } from "./escala.js";
import { diaLocal } from "./ponto.js";

export const NOTURNO_INI = "22:00", NOTURNO_FIM = "05:00";
export const FATOR_NOTURNO = 60 / 52.5; // hora noturna reduzida: 52 min 30 s valem 1 hora
export const INTERJORNADA_MIN_SEG = 11 * 3600;

const sobrepor = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

// Segundos trabalhados entre 22h e 5h, sem contar as pausas.
export function segundosNoturnos(iniMs, fimMs, pausas = []) {
  if (!(fimMs > iniMs)) return 0;
  let total = 0;
  for (let d = somaDias(diaLocal(iniMs), -1); d <= diaLocal(fimMs); d = somaDias(d, 1)) {
    const j1 = msDe(d, NOTURNO_INI), j2 = msDe(somaDias(d, 1), NOTURNO_FIM);
    const dentro = sobrepor(iniMs, fimMs, j1, j2);
    if (!dentro) continue;
    const pausado = pausas.reduce((s, [p1, p2]) => s + sobrepor(Math.max(iniMs, p1), Math.min(fimMs, p2), j1, j2), 0);
    total += dentro - pausado;
  }
  return Math.max(0, total / 1000);
}
export const noturnoFicto = (seg) => seg * FATOR_NOTURNO;

// Intervalo mínimo (art. 71): mais de 6 h de trabalho -> 1 h; de 4 h a 6 h -> 15 min.
export function intervaloExigido(segTrabalhados) {
  if (segTrabalhados > 6 * 3600) return 3600;
  if (segTrabalhados > 4 * 3600) return 15 * 60;
  return 0;
}

// Feriados nacionais (Lei 662/1949, Lei 6.802/1980, Lei 14.759/2023 + Sexta-feira Santa)
function pascoa(ano) { // algoritmo de Meeus/Jones/Butcher
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
export function feriadosNacionais(ano) {
  const f = new Map([
    [`${ano}-01-01`, "Confraternização Universal"], [`${ano}-04-21`, "Tiradentes"], [`${ano}-05-01`, "Dia do Trabalho"],
    [`${ano}-09-07`, "Independência"], [`${ano}-10-12`, "Nossa Senhora Aparecida"], [`${ano}-11-02`, "Finados"],
    [`${ano}-11-15`, "Proclamação da República"], [`${ano}-12-25`, "Natal"],
  ]);
  if (ano >= 2024) f.set(`${ano}-11-20`, "Dia da Consciência Negra");
  f.set(somaDias(pascoa(ano), -2), "Sexta-feira Santa");
  return f;
}
// Nacionais + os locais cadastrados pelo dono: [{data:"AAAA-MM-DD" (só aquele ano) ou "MM-DD" (todo ano), nome}]
export function feriadosDoMes(mes, locais = []) {
  const out = new Map([...feriadosNacionais(Number(mes.slice(0, 4)))].filter(([d]) => d.startsWith(mes)));
  for (const f of locais || []) {
    const d = /^\d{2}-\d{2}$/.test(f?.data || "") ? `${mes.slice(0, 4)}-${f.data}` : f?.data;
    if (d?.startsWith(mes)) out.set(d, f.nome || "Feriado local");
  }
  return out;
}
// Sugestões para a loja (Crato, CE). O dono confirma com o contador antes de usar.
export const FERIADOS_SUGERIDOS = [
  { data: "03-25", nome: "Data Magna do Ceará (estadual)" },
  { data: "09-01", nome: "Nossa Senhora da Penha (Crato)" },
];

// Junta as informações legais ao mês já montado (resultado de montarMes).
export function analisarLegal(mesMontado, feriados = new Map()) {
  let ultimoFim = null;
  const dias = mesMontado.dias.map((d) => {
    let noturno = 0, alertaIntervalo = false, alertaInterjornada = false;
    for (const t of d.turnos) {
      if (t.inicio == null) continue;
      if (t.fim != null) {
        noturno += segundosNoturnos(t.inicio, t.fim, t.pausas || []);
        if (t.intervalo < intervaloExigido(t.segundos || 0)) alertaIntervalo = true;
      }
      if (ultimoFim != null && t.inicio - ultimoFim < INTERJORNADA_MIN_SEG * 1000) alertaInterjornada = true;
      if (t.fim != null) ultimoFim = t.fim;
    }
    const feriado = feriados.get(d.dia) || null;
    return { ...d, noturnoSeg: noturno, noturnoFictoSeg: noturnoFicto(noturno), feriado, feriadoSeg: feriado ? d.segundos || 0 : 0, alertaIntervalo, alertaInterjornada };
  });
  const soma = (k) => dias.reduce((s, d) => s + (d[k] || 0), 0);
  return {
    ...mesMontado, dias,
    legal: {
      noturnoSeg: soma("noturnoSeg"), noturnoFictoSeg: soma("noturnoFictoSeg"), feriadoSeg: soma("feriadoSeg"),
      diasIntervalo: dias.filter((d) => d.alertaIntervalo).length, diasInterjornada: dias.filter((d) => d.alertaInterjornada).length,
      feriadosTrabalhados: dias.filter((d) => d.feriado && d.trabalhou).length,
    },
  };
}

// Texto do comprovante de um registro (para o funcionário guardar)
export function textoComprovante({ empresa = {}, nome, tipoNome, ms, id, origem, metodo }) {
  const quando = new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "medium" });
  return [
    `COMPROVANTE DE REGISTRO DE PONTO`,
    `${empresa.nome || "Hamburgueria 88 Smash LTDA"}${empresa.cnpj ? ` · CNPJ ${empresa.cnpj}` : ""}`,
    `Funcionário: ${nome}`,
    `Registro: ${tipoNome}`,
    `Data e hora: ${quando} (horário de Brasília, hora do servidor)`,
    `Origem: ${{ quiosque: "tablet da loja", ponto: "celular", ajuste: "ajuste aprovado" }[origem] || origem || "-"}${metodo ? ` · verificação: ${metodo}` : ""}`,
    `Código: ${id}`,
  ].join("\n");
}
