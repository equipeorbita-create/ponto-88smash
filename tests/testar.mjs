// Rode com:  node tests/testar.mjs
import assert from "node:assert/strict";
import { diaSemana, somaDias } from "../js/core/rotinas.js";
import { proximosTipos, esperaBatida, situacao, agruparTurnos, totalSegundos, diaLocal, fmtHoras, inicioMesMs, fimMesMs } from "../js/core/ponto.js";
import { aplicarEdicoes, validarEdicao } from "../js/core/ponto-edicao.js";
import { analisarDia, analisarMes, previstoNoDia, jornadaHoras, msDe, semana, escalaSemanal, resumoEscala, temEscala } from "../js/core/escala.js";
import { validarUsuario, validarFicha, normalizarFicha, ordenarUsuarios, gerarSenha, esc, validarTrocaSenha, normalizarLogin, usuarioDoEmail, loginSugerido, validarPin, gerarPin, validarTrocaPin } from "../js/core/cadastro.js";
import { listaDoTablet, ultimoEfetivo, avaliarCadastro, carimbo, iniciais } from "../js/core/quiosque.js";
import { mesesDisponiveis, nomeMes, montarMes, validarAjuste } from "../js/core/historico.js";
import { situacaoHoje, contarCategorias, ordenarHoje, linhaFrequencia, csvEspelho, csvFrequencia, paraCSV } from "../js/core/equipe.js";
import { segundosNoturnos, noturnoFicto, intervaloExigido, feriadosNacionais, feriadosDoMes, analisarLegal, textoComprovante } from "../js/core/legal.js";
import { escolherQualidade, hexDeBytes, idDaFoto, tamanhoLegivel } from "../js/core/foto-pura.js";
import { distancia, consistente, reconhece, mediaDescritores, validoModelo } from "../js/core/facial.js";

let ok = 0, falhou = 0;
const t = (nome, fn) => { try { fn(); ok++; } catch (e) { falhou++; console.log("FALHOU:", nome, "\n  ", e.message); } };
const H = (dia, hhmm) => msDe(dia, hhmm);
const h = 3600e3;

// rotinas
t("diaSemana", () => { assert.equal(diaSemana("2026-12-13"), 0); assert.equal(diaSemana("2026-12-14"), 1); });
t("somaDias virada de ano", () => { assert.equal(somaDias("2026-12-31", 1), "2027-01-01"); assert.equal(somaDias("2027-03-01", -1), "2027-02-28"); });
t("semana dom-sab", () => { const s = semana("2026-12-16"); assert.equal(s[0], "2026-12-13"); assert.equal(s[6], "2026-12-19"); });

// fuso
t("dia local às 23h30 de Fortaleza continua no mesmo dia", () => assert.equal(diaLocal(H("2026-12-14", "23:30")), "2026-12-14"));
t("limites do mês", () => { assert.equal(fimMesMs("2026-12") - inicioMesMs("2026-12"), 31 * 24 * h); assert.equal(fimMesMs("2026-12"), inicioMesMs("2027-01")); });
t("fmtHoras", () => { assert.equal(fmtHoras(8 * 3600 + 30 * 60), "8h30"); assert.equal(fmtHoras(null), "—"); });

// sequência
const agora = H("2026-12-14", "20:00");
t("sem registro -> entrada", () => assert.deepEqual(proximosTipos(null, agora), ["entrada"]));
t("após entrada", () => assert.deepEqual(proximosTipos({ tipo: "entrada", ms: agora - h }, agora), ["intervalo_inicio", "saida"]));
t("após intervalo_inicio", () => assert.deepEqual(proximosTipos({ tipo: "intervalo_inicio", ms: agora - h }, agora), ["intervalo_fim"]));
t("após intervalo_fim", () => assert.deepEqual(proximosTipos({ tipo: "intervalo_fim", ms: agora - h }, agora), ["saida"]));
t("após saída", () => assert.deepEqual(proximosTipos({ tipo: "saida", ms: agora - h }, agora), ["entrada"]));
t("turno esquecido >16h permite nova entrada", () => assert.deepEqual(proximosTipos({ tipo: "entrada", ms: agora - 17 * h }, agora), ["intervalo_inicio", "saida", "entrada"]));
t("situação", () => {
  assert.equal(situacao(null, agora), "fora");
  assert.equal(situacao({ tipo: "intervalo_inicio", ms: agora - h }, agora), "intervalo");
  assert.equal(situacao({ tipo: "entrada", ms: agora - 17 * h }, agora), "esquecido");
});

// batida repetida (novo)
t("bloqueia batida em menos de 45 s", () => { assert.equal(esperaBatida({ ms: agora - 30e3 }, agora), 15); assert.equal(esperaBatida({ ms: agora - 45e3 }, agora), 0); assert.equal(esperaBatida(null, agora), 0); });

// turnos
t("turno com intervalo", () => {
  const tr = agruparTurnos([
    { tipo: "entrada", ms: H("2026-12-14", "17:00") }, { tipo: "intervalo_inicio", ms: H("2026-12-14", "20:00") },
    { tipo: "intervalo_fim", ms: H("2026-12-14", "20:30") }, { tipo: "saida", ms: H("2026-12-14", "23:30") },
  ]);
  assert.equal(tr.length, 1); assert.equal(tr[0].segundos, 6 * 3600); assert.equal(tr[0].incompleto, false);
});
t("turno que passa da meia-noite fica no dia da entrada", () => {
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "18:00") }, { tipo: "saida", ms: H("2026-12-15", "02:00") }]);
  assert.equal(tr[0].dia, "2026-12-14"); assert.equal(tr[0].segundos, 8 * 3600);
});
t("turno sem saída é incompleto", () => {
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "18:00") }, { tipo: "entrada", ms: H("2026-12-15", "18:00") }, { tipo: "saida", ms: H("2026-12-15", "23:00") }]);
  assert.equal(tr.length, 2); assert.equal(tr[0].incompleto, true); assert.equal(tr[0].segundos, null); assert.equal(totalSegundos(tr), 5 * 3600);
});
t("saída sem entrada vira órfão", () => { const tr = agruparTurnos([{ tipo: "saida", ms: agora }]); assert.equal(tr[0].orfao, true); });

// edições
t("aplicar edições: alterar, anular, incluir", () => {
  const regs = [{ id: "a", tipo: "entrada", ms: 1000 }, { id: "b", tipo: "saida", ms: 5000 }, { id: "c", tipo: "entrada", ms: 9000 }];
  const eds = [
    { id: "e1", acao: "alterar", registroId: "a", emNovo: 500, tipo: "entrada", motivo: "corrigir", ms: 1 },
    { id: "e2", acao: "anular", registroId: "c", motivo: "duplicado", ms: 2 },
    { id: "e3", acao: "incluir", emNovo: 3000, tipo: "intervalo_inicio", motivo: "esqueceu", ms: 3 },
  ];
  const { efetivos, anulados } = aplicarEdicoes(regs, eds);
  assert.deepEqual(efetivos.map((r) => r.id), ["a", "ed_e3", "b"]);
  assert.equal(efetivos[0].ms, 500); assert.equal(efetivos[0].msOriginal, 1000);
  assert.equal(anulados.length, 1); assert.equal(regs[0].ms, 1000, "original não pode mudar");
});
t("validar edição", () => {
  assert.equal(validarEdicao({ acao: "anular", motivo: "abc" }, agora), "Explique o motivo (mínimo 5 letras).");
  assert.equal(validarEdicao({ acao: "alterar", motivo: "motivo ok", emNovo: agora + 1 }, agora), "O horário não pode estar no futuro.");
  assert.equal(validarEdicao({ acao: "incluir", motivo: "motivo ok", emNovo: agora - h }, agora), null);
});

// escala
const ficha = { horaEntrada: "17:00", horaSaida: "23:00", dias: [1, 2, 3, 4, 5, 6] }; // seg a sáb
t("jornada pela ficha e pela madrugada", () => { assert.equal(jornadaHoras(ficha), 6); assert.equal(jornadaHoras({}, { entrada: "18:00", saida: "02:00" }), 8); });
t("domingo não escalado; folga", () => {
  assert.equal(previstoNoDia(ficha, [], "2026-12-13").trabalha, false);
  assert.equal(previstoNoDia(ficha, [{ data: "2026-12-14", tipo: "atestado" }], "2026-12-14").folga, "atestado");
});
t("atraso só acima de 10 min (conta total)", () => {
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "17:12") }, { tipo: "saida", ms: H("2026-12-14", "23:00") }]);
  const d = analisarDia({ ficha, turnos: tr, dia: "2026-12-14", agoraMs: H("2026-12-15", "10:00") });
  assert.equal(d.status, "atraso"); assert.equal(d.atrasoMin, 12);
  const tr2 = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "17:09") }, { tipo: "saida", ms: H("2026-12-14", "23:00") }]);
  assert.equal(analisarDia({ ficha, turnos: tr2, dia: "2026-12-14", agoraMs: H("2026-12-15", "10:00") }).status, "ok");
});
t("hora extra só acima de 15 min", () => {
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "17:00") }, { tipo: "saida", ms: H("2026-12-14", "23:20") }]);
  assert.equal(analisarDia({ ficha, turnos: tr, dia: "2026-12-14", agoraMs: H("2026-12-15", "10:00") }).extraMin, 20);
  const tr2 = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "17:00") }, { tipo: "saida", ms: H("2026-12-14", "23:10") }]);
  assert.equal(analisarDia({ ficha, turnos: tr2, dia: "2026-12-14", agoraMs: H("2026-12-15", "10:00") }).extraMin, 0);
});
t("aguardando / não chegou / falta no dia", () => {
  const a = (hm) => analisarDia({ ficha, turnos: [], dia: "2026-12-14", agoraMs: H("2026-12-14", hm) }).status;
  assert.equal(a("17:05"), "aguardando"); assert.equal(a("17:30"), "nao_chegou"); assert.equal(a("23:30"), "falta");
  assert.equal(analisarDia({ ficha, turnos: [], dia: "2026-12-20", agoraMs: agora }).status, "nao_escalado");
  assert.equal(analisarDia({ ficha, turnos: [], dia: "2026-12-21", agoraMs: agora }).status, "futuro");
});
t("mês: contagem de faltas", () => {
  const { tot } = analisarMes({ ficha, turnos: [], mes: "2026-11", agoraMs: agora });
  assert.equal(tot.faltas, 25); // novembro/2026: 30 dias, 5 domingos
});

// facial
const v = (x) => Array.from({ length: 128 }, () => x);
t("facial", () => {
  assert.equal(validoModelo(v(0)), true); assert.equal(validoModelo([1, 2]), false);
  assert.ok(Math.abs(distancia(v(0), v(0.01)) - Math.sqrt(128 * 1e-4)) < 1e-9);
  assert.equal(reconhece(v(0), v(0.04)).ok, true); assert.equal(reconhece(v(0), v(0.05)).ok, false);
  assert.equal(consistente([v(0), v(0.01), v(0.02)]), true); assert.equal(consistente([v(0), v(0.1)]), false);
  assert.deepEqual(mediaDescritores([v(0), v(2)]), v(1));
});

// cadastro (Fase 2)
t("validar usuário (login + PIN)", () => {
  assert.equal(validarUsuario({ nome: "Ana", login: "ana", papel: "funcionario", pin: "482913" }), null);
  assert.equal(validarUsuario({ nome: "A", login: "ana", papel: "funcionario", pin: "482913" }), "Informe o nome (mínimo 2 letras).");
  assert.match(validarUsuario({ nome: "Ana", login: "a b", papel: "funcionario", pin: "482913" }), /Usuário inválido/);
  assert.equal(validarUsuario({ nome: "Ana", login: "ana", papel: "chefe", pin: "482913" }), "Escolha o perfil.");
  assert.equal(validarUsuario({ nome: "Ana", login: "ana", papel: "funcionario", pin: "123456" }), "PIN muito fácil de adivinhar (ex.: 123456, 000000). Escolha outro.");
  assert.match(validarUsuario({ nome: "Tablet", login: "tablet", papel: "quiosque", pin: "curta" }), /tablet precisa/);
  assert.equal(validarUsuario({ nome: "Ana", papel: "gerente" }, false), null, "edição não exige login/PIN");
});
t("login com usuário curto ou e-mail", () => {
  assert.equal(normalizarLogin(" Bruno.Lima "), "bruno.lima@ponto88smash.app");
  assert.equal(normalizarLogin("joão"), "joao@ponto88smash.app");
  assert.equal(normalizarLogin("ana@gmail.com"), "ana@gmail.com");
  assert.equal(normalizarLogin("ab"), null); assert.equal(normalizarLogin("com espaço"), null);
  assert.equal(usuarioDoEmail("bruno@ponto88smash.app"), "bruno"); assert.equal(usuarioDoEmail("ana@gmail.com"), "ana@gmail.com");
  assert.equal(loginSugerido("Carla Mendes da Silva"), "carla.silva"); assert.equal(loginSugerido("José"), "jose");
});
t("PIN de 6 números", () => {
  assert.equal(validarPin("4829"), "O PIN tem exatamente 6 números.");
  assert.equal(validarPin("48291a"), "O PIN tem exatamente 6 números.");
  for (const f of ["000000", "123456", "654321", "345678", "123123", "111111"]) assert.ok(validarPin(f), `${f} é fraco`);
  assert.equal(validarPin("482913"), null);
  for (let i = 0; i < 50; i++) { const p = gerarPin(); assert.equal(validarPin(p), null, p); }
  assert.equal(validarTrocaPin({ atual: "senhaantiga", nova: "482913", repetir: "482913" }), null);
  assert.equal(validarTrocaPin({ atual: "x", nova: "482913", repetir: "482914" }), "A confirmação não é igual ao novo PIN.");
});
t("ficha: escala vazia é permitida (horário a definir)", () => {
  const f = normalizarFicha({ cargo: " Chapeiro ", jornada: "", escala: {} });
  assert.equal(f.cargo, "Chapeiro"); assert.equal(f.jornada, null); assert.equal(validarFicha(f), null);
  assert.equal(Object.values(f.escala).filter(Boolean).length, 0);
});
t("ficha: escala por dia e validações", () => {
  assert.equal(validarFicha(normalizarFicha({ escala: { 1: { entrada: "18:00", saida: "" } } })), "Segunda: preencha a entrada e a saída (ou desmarque o dia).");
  assert.equal(validarFicha(normalizarFicha({ escala: { 6: { entrada: "18:00", saida: "18:00" } } })), "Sábado: entrada e saída não podem ser iguais.");
  assert.equal(validarFicha(normalizarFicha({ escala: { 1: { entrada: "17:00", saida: "23:00" }, 5: { entrada: "18:00", saida: "02:00" } }, jornada: "7,5" })), null);
  assert.equal(normalizarFicha({ jornada: "7,5" }).jornada, 7.5);
  assert.equal(validarFicha(normalizarFicha({ jornada: "30" })), "Jornada deve ficar entre 0 e 24 horas (ou vazia).");
  const antiga = normalizarFicha({ horaEntrada: "17:00", horaSaida: "23:00", dias: ["1", "3"] });
  assert.deepEqual(antiga.escala[1], { entrada: "17:00", saida: "23:00" }); assert.equal(antiga.escala[2], null, "converte a ficha antiga");
});
t("ordenar usuários e utilidades", () => {
  const l = ordenarUsuarios([{ nome: "Zé", papel: "funcionario", ativo: true }, { nome: "Tablet", papel: "quiosque", ativo: true }, { nome: "Bia", papel: "funcionario", ativo: false }, { nome: "Dono", papel: "admin", ativo: true }]);
  assert.deepEqual(l.map((x) => x.nome), ["Dono", "Zé", "Tablet", "Bia"]);
  const s = gerarSenha(); assert.equal(s.length, 8); assert.match(s, /^[a-z2-9]+$/);
  assert.equal(esc('<b>"x"</b>'), "&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
});

// tablet (Fase 3)
t("lista do tablet: só ativos que batem ponto, por nome", () => {
  const l = listaDoTablet([{ nome: "Zé", papel: "funcionario", ativo: true }, { nome: "Ana", papel: "gerente", ativo: true }, { nome: "Dono", papel: "admin", ativo: true }, { nome: "Tablet", papel: "quiosque", ativo: true }, { nome: "Bia", papel: "funcionario", ativo: false }]);
  assert.deepEqual(l.map((x) => x.nome), ["Ana", "Zé"]);
});
t("último efetivo respeita edições", () => {
  const regs = [{ id: "a", tipo: "entrada", ms: 1000 }, { id: "b", tipo: "saida", ms: 2000 }];
  assert.equal(ultimoEfetivo(regs).tipo, "saida");
  assert.equal(ultimoEfetivo(regs, [{ id: "e", acao: "anular", registroId: "b", motivo: "errado", ms: 5 }]).tipo, "entrada");
  assert.equal(ultimoEfetivo(regs, [{ id: "e", acao: "incluir", tipo: "entrada", emNovo: 3000, motivo: "esqueceu", ms: 5 }]).tipo, "entrada");
  assert.equal(ultimoEfetivo([]), null);
});
t("cadastro do rosto", () => {
  const a = (x, score = 0.9) => ({ descritor: Float32Array.from({ length: 128 }, () => x), score });
  assert.equal(avaliarCadastro([a(0), a(0.01)]).ok, false, "poucas amostras");
  assert.equal(avaliarCadastro([a(0), a(0.01), a(0.02, 0.5)]).ok, false, "uma de baixa qualidade");
  const r = avaliarCadastro([a(0), a(0.01), a(0.02)]); assert.equal(r.ok, true); assert.equal(r.modelo.length, 128); assert.ok(Math.abs(r.modelo[0] - 0.01) < 1e-6);
  const r2 = avaliarCadastro([a(0), a(0.01), a(0.02), a(0.5)]); assert.equal(r2.ok, true, "descarta a diferente"); assert.equal(r2.usadas, 3);
  assert.equal(avaliarCadastro([a(0), a(0.1), a(0.2)]).ok, false, "amostras diferentes entre si");
});
t("carimbo e iniciais", () => {
  assert.deepEqual(carimbo("Ana", "entrada", H("2026-12-14", "17:05")), ["Ana", "Entrada · 14/12/2026 17:05:00"]);
  assert.equal(iniciais("ana maria souza"), "AM"); assert.equal(iniciais(""), "?");
});

// meu ponto (Fase 4)
t("meses do seletor", () => {
  const m = mesesDisponiveis(H("2026-12-14", "10:00"));
  assert.equal(m.length, 60); assert.equal(m[0], "2026-12"); assert.equal(m[1], "2026-11"); assert.equal(m[12], "2025-12"); assert.equal(m[59], "2022-01");
  assert.equal(nomeMes("2026-03"), "março de 2026");
});
t("montar mês com edições e virada da meia-noite", () => {
  const ficha = { horaEntrada: "18:00", horaSaida: "02:00", dias: [1, 2, 3, 4, 5, 6] };
  const regs = [
    { id: "a", tipo: "entrada", ms: H("2026-11-30", "18:00") }, { id: "b", tipo: "saida", ms: H("2026-12-01", "02:00") }, // turno de novembro
    { id: "c", tipo: "entrada", ms: H("2026-12-01", "18:20") }, { id: "d", tipo: "saida", ms: H("2026-12-02", "02:00") },
    { id: "e", tipo: "entrada", ms: H("2026-12-02", "18:00") },
  ];
  const eds = [{ id: "x", acao: "incluir", tipo: "saida", emNovo: H("2026-12-03", "02:00"), motivo: "esqueceu", ms: 9 }, { id: "y", acao: "anular", registroId: "zzz", motivo: "outro mês", ms: 8 }];
  const r = montarMes({ registros: regs, edicoes: eds, ficha, mes: "2026-12", agoraMs: H("2026-12-03", "12:00") });
  const d1 = r.dias.find((d) => d.dia === "2026-12-01"), d2 = r.dias.find((d) => d.dia === "2026-12-02");
  assert.equal(d1.status, "atraso"); assert.equal(d1.atrasoMin, 20); assert.equal(d1.segundos, 7 * 3600 + 40 * 60);
  assert.equal(d2.status, "ok"); assert.equal(d2.segundos, 8 * 3600); assert.equal(d2.turnos[0].regs[1].incluido, true);
  assert.equal(r.dias.length, 31); assert.ok(!r.dias.some((d) => d.dia === "2026-11-30"));
  assert.equal(r.totalSegundos, 15 * 3600 + 40 * 60);
});
t("validar ajuste", () => {
  const agora = H("2026-12-14", "10:00");
  assert.equal(validarAjuste({ tipo: "saida", dia: "2026-12-13", hora: "23:00", justificativa: "esqueci" }, agora).ms, H("2026-12-13", "23:00"));
  assert.equal(validarAjuste({ tipo: "x", dia: "2026-12-13", hora: "23:00", justificativa: "esqueci" }, agora).erro, "Escolha o tipo de registro.");
  assert.equal(validarAjuste({ tipo: "saida", dia: "2026-12-14", hora: "11:00", justificativa: "esqueci" }, agora).erro, "O horário não pode estar no futuro.");
  assert.match(validarAjuste({ tipo: "saida", dia: "2026-10-01", hora: "11:00", justificativa: "esqueci" }, agora).erro, /31 dias/);
  assert.equal(validarAjuste({ tipo: "saida", dia: "2026-12-13", hora: "23:00", justificativa: "ab" }, agora).erro, "Explique o motivo (mínimo 3 letras).");
  const pend = [{ status: "pendente", tipo: "saida", ms: H("2026-12-13", "23:00") }];
  assert.match(validarAjuste({ tipo: "saida", dia: "2026-12-13", hora: "23:00", justificativa: "esqueci" }, agora, pend).erro, /já pediu/);
});

// equipe e início (Fase 5)
t("situação de hoje", () => {
  const ficha = { horaEntrada: "17:00", horaSaida: "23:00", dias: [0, 1, 2, 3, 4, 5, 6] };
  const s = (regs, hm, extra = {}) => situacaoHoje({ registros: regs, ficha, agoraMs: H("2026-12-14", hm), ...extra });
  assert.equal(s([], "16:00").cat, "aguardando");
  assert.equal(s([], "17:30").cat, "nao_chegou");
  assert.equal(s([], "23:30").cat, "falta");
  assert.equal(s([], "18:00", { folgas: [{ data: "2026-12-14", tipo: "atestado" }] }).cat, "folga");
  const t1 = s([{ id: "a", tipo: "entrada", ms: H("2026-12-14", "17:20") }, { id: "b", tipo: "intervalo_inicio", ms: H("2026-12-14", "19:00"), metodo: "senha" }], "19:30");
  assert.equal(t1.cat, "intervalo"); assert.equal(t1.atrasoMin, 20); assert.equal(t1.semFacial, 1); assert.equal(Math.round(t1.segundos / 60), 100);
  const t2 = s([{ id: "a", tipo: "entrada", ms: H("2026-12-14", "17:00") }, { id: "b", tipo: "saida", ms: H("2026-12-14", "23:00") }], "23:30");
  assert.equal(t2.cat, "saiu"); assert.equal(t2.segundos, 6 * 3600);
  const t3 = situacaoHoje({ registros: [{ id: "a", tipo: "entrada", ms: H("2026-12-13", "17:00") }], ficha: {}, agoraMs: H("2026-12-14", "12:00") });
  assert.equal(t3.cat, "esquecido");
  const t4 = situacaoHoje({ registros: [{ id: "a", tipo: "entrada", ms: H("2026-12-13", "22:00") }], ficha: {}, agoraMs: H("2026-12-14", "01:00") });
  assert.equal(t4.cat, "trabalhando", "turno de ontem que passa da meia-noite"); assert.equal(t4.emAndamento, true);
  const t5 = s([{ id: "a", tipo: "entrada", ms: H("2026-12-14", "17:00") }], "18:00", { edicoes: [{ id: "e", acao: "anular", registroId: "a", motivo: "errado", ms: 1 }] });
  assert.equal(t5.cat, "nao_chegou", "registro anulado não conta");
});
t("contar e ordenar", () => {
  const l = [{ nome: "B", cat: "saiu" }, { nome: "A", cat: "falta" }, { nome: "C", cat: "trabalhando" }];
  assert.equal(contarCategorias(l).falta, 1);
  assert.deepEqual(ordenarHoje(l).map((x) => x.nome), ["A", "C", "B"]);
});
t("frequência e CSV", () => {
  const ficha = { horaEntrada: "17:00", horaSaida: "23:00", dias: [1, 2, 3, 4, 5, 6] };
  const regs = [{ id: "a", tipo: "entrada", ms: H("2026-12-01", "17:15"), metodo: "senha" }, { id: "b", tipo: "saida", ms: H("2026-12-01", "23:30") }];
  const l = linhaFrequencia({ nome: "Ana", uid: "u", registros: regs, edicoes: [], folgas: [], ficha, mes: "2026-12", agoraMs: H("2026-12-02", "10:00") });
  assert.equal(l.presentes, 1); assert.equal(l.atrasos, 1); assert.equal(l.atrasoMin, 15); assert.equal(l.semFacial, 1); assert.equal(l.totalSegundos, 6.25 * 3600);
  const csv = csvFrequencia("2026-12", [l]);
  assert.ok(csv.startsWith("\uFEFF")); assert.match(csv, /Ana;6h15;/);
  assert.equal(paraCSV([["=1+1", 'a;"b"']]), '\uFEFF\'=1+1;"a;""b"""');
  const r = montarMes({ registros: regs, edicoes: [], folgas: [], ficha, mes: "2026-12", agoraMs: H("2026-12-02", "10:00") });
  const e = csvEspelho("Ana", "2026-12", r);
  assert.match(e, /01\/12\/2026;Ter;Entrada 17:15 \| Saída 23:30;6h15;Atraso;15/);
});

// legal (Fase 6)
t("hora noturna", () => {
  assert.equal(segundosNoturnos(H("2026-12-14", "18:00"), H("2026-12-15", "02:00")), 4 * 3600);
  assert.equal(segundosNoturnos(H("2026-12-14", "18:00"), H("2026-12-15", "02:00"), [[H("2026-12-14", "23:00"), H("2026-12-14", "23:30")]]), 3.5 * 3600);
  assert.equal(segundosNoturnos(H("2026-12-15", "04:00"), H("2026-12-15", "08:00")), 3600);
  assert.equal(segundosNoturnos(H("2026-12-14", "10:00"), H("2026-12-14", "18:00")), 0);
  assert.equal(segundosNoturnos(H("2026-12-14", "21:00"), H("2026-12-15", "06:00")), 7 * 3600);
  assert.ok(Math.abs(noturnoFicto(4 * 3600) / 3600 - 4.5714) < 1e-3);
});
t("intervalo exigido", () => { assert.equal(intervaloExigido(7 * 3600), 3600); assert.equal(intervaloExigido(6 * 3600), 900); assert.equal(intervaloExigido(4 * 3600), 0); });
t("feriados", () => {
  const f = feriadosNacionais(2026); assert.equal(f.get("2026-04-03"), "Sexta-feira Santa"); assert.equal(f.get("2026-11-20"), "Dia da Consciência Negra"); assert.equal(f.size, 10);
  assert.ok(feriadosNacionais(2025).has("2025-04-18")); assert.ok(feriadosNacionais(2027).has("2027-03-26"));
  const m = feriadosDoMes("2026-03", [{ data: "2026-03-19", nome: "São José" }, { data: "2026-04-01", nome: "x" }]);
  assert.equal(m.size, 1); assert.equal(m.get("2026-03-19"), "São José");
  const rec = feriadosDoMes("2027-03", [{ data: "03-25", nome: "Data Magna" }]); assert.equal(rec.get("2027-03-25"), "Data Magna", "feriado que se repete todo ano");
});
t("análise legal do mês", () => {
  const ficha = { horaEntrada: "18:00", horaSaida: "02:00", dias: [0, 1, 2, 3, 4, 5, 6] };
  const regs = [
    { id: "a", tipo: "entrada", ms: H("2026-12-24", "18:00") }, { id: "b", tipo: "intervalo_inicio", ms: H("2026-12-24", "22:00") },
    { id: "c", tipo: "intervalo_fim", ms: H("2026-12-24", "22:30") }, { id: "d", tipo: "saida", ms: H("2026-12-25", "02:00") },
    { id: "e", tipo: "entrada", ms: H("2026-12-25", "12:00") }, { id: "f", tipo: "saida", ms: H("2026-12-25", "17:00") },
  ];
  const r = analisarLegal(montarMes({ registros: regs, ficha, mes: "2026-12", agoraMs: H("2026-12-31", "10:00") }), feriadosDoMes("2026-12"));
  const d24 = r.dias.find((d) => d.dia === "2026-12-24"), d25 = r.dias.find((d) => d.dia === "2026-12-25");
  assert.equal(d24.noturnoSeg, 3.5 * 3600); assert.equal(d24.alertaIntervalo, true, "7,5 h com só 30 min");
  assert.equal(d25.feriado, "Natal"); assert.equal(d25.feriadoSeg, 5 * 3600); assert.equal(d25.alertaInterjornada, true, "só 10 h de descanso");
  assert.equal(d25.alertaIntervalo, true, "5 h sem pausa de 15 min");
  assert.equal(r.legal.feriadosTrabalhados, 1); assert.equal(r.legal.diasInterjornada, 1);
});
t("comprovante", () => {
  const txt = textoComprovante({ empresa: { nome: "88 Smash", cnpj: "00.000.000/0001-00" }, nome: "Ana", tipoNome: "Entrada", ms: H("2026-12-14", "17:05"), id: "abc", origem: "quiosque", metodo: "facial" });
  assert.match(txt, /CNPJ 00\.000\.000\/0001-00/); assert.match(txt, /14\/12\/2026, 17:05:00 \(horário de Brasília/); assert.match(txt, /tablet da loja · verificação: facial/); assert.match(txt, /Código: abc/);
});

t("trocar senha dentro do sistema", () => {
  assert.equal(validarTrocaSenha({ atual: "", nova: "abcdef", repetir: "abcdef" }), "Digite a sua senha atual.");
  assert.equal(validarTrocaSenha({ atual: "x", nova: "abc", repetir: "abc" }), "A nova senha precisa ter pelo menos 6 caracteres.");
  assert.equal(validarTrocaSenha({ atual: "x", nova: "abcdef", repetir: "abcdeg" }), "A confirmação não é igual à nova senha.");
  assert.equal(validarTrocaSenha({ atual: "abcdef", nova: "abcdef", repetir: "abcdef" }), "A nova senha precisa ser diferente da atual.");
  assert.equal(validarTrocaSenha({ atual: "velha1", nova: "nova123", repetir: "nova123" }), null);
});
// escala livre por dia + dia extra (pedido do dono)
t("escala diferente em cada dia da semana", () => {
  const ficha = { escala: { 1: { entrada: "17:00", saida: "23:00" }, 5: { entrada: "18:00", saida: "02:00" }, 6: { entrada: "16:00", saida: "00:00" } } };
  assert.equal(resumoEscala(ficha), "Seg 17:00–23:00 · Sex 18:00–02:00 · Sáb 16:00–00:00");
  assert.equal(temEscala(ficha), true); assert.equal(temEscala({}), false);
  // segunda 2026-12-14: 17h; sexta 2026-12-18: 18h às 2h (8 h de jornada)
  assert.equal(previstoNoDia(ficha, [], "2026-12-14").entrada, "17:00");
  assert.equal(previstoNoDia(ficha, [], "2026-12-15").trabalha, false, "terça é folga fixa");
  const sexta = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-18", "18:20") }, { tipo: "saida", ms: H("2026-12-19", "02:40") }]);
  const r = analisarDia({ ficha, turnos: sexta, dia: "2026-12-18", agoraMs: H("2026-12-20", "10:00") });
  assert.equal(r.atrasoMin, 20, "atraso medido pelo horário da sexta"); assert.equal(r.extraMin, 20, "jornada da sexta = 8 h");
  const seg = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-14", "17:00") }, { tipo: "saida", ms: H("2026-12-14", "23:30") }]);
  assert.equal(analisarDia({ ficha, turnos: seg, dia: "2026-12-14", agoraMs: H("2026-12-15", "10:00") }).extraMin, 30, "jornada da segunda = 6 h");
});
t("horário diferente só num dia", () => {
  const ficha = { escala: { 6: { entrada: "18:00", saida: "02:00" } } };
  const folgas = [{ data: "2026-12-19", tipo: "horario", entrada: "16:00", saida: "00:00" }];
  const p = previstoNoDia(ficha, folgas, "2026-12-19"); assert.equal(p.alterado, true); assert.equal(p.entrada, "16:00");
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-19", "16:15") }, { tipo: "saida", ms: H("2026-12-20", "00:00") }]);
  const r = analisarDia({ ficha, folgas, turnos: tr, dia: "2026-12-19", agoraMs: H("2026-12-21", "10:00") });
  assert.equal(r.atrasoMin, 15); assert.equal(r.status, "atraso");
});
t("dia extra lançado numa folga: todas as horas são extra", () => {
  const ficha = { escala: { 1: { entrada: "17:00", saida: "23:00" } } };
  const folgas = [{ data: "2026-12-15", tipo: "extra", entrada: "18:00", saida: "23:00" }]; // terça (folga fixa)
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-15", "18:00") }, { tipo: "intervalo_inicio", ms: H("2026-12-15", "20:00") }, { tipo: "intervalo_fim", ms: H("2026-12-15", "20:30") }, { tipo: "saida", ms: H("2026-12-15", "23:00") }]);
  const r = analisarDia({ ficha, folgas, turnos: tr, dia: "2026-12-15", agoraMs: H("2026-12-16", "10:00") });
  assert.equal(r.status, "extra"); assert.equal(r.extraMin, 270, "4h30 trabalhadas, todas extra");
  const m = analisarMes({ ficha, folgas, turnos: tr, mes: "2026-12", agoraMs: H("2026-12-16", "10:00") });
  assert.equal(m.tot.diasExtra, 1); assert.equal(m.tot.extraMin, 270);
  // lançou extra e a pessoa não veio: falta
  assert.equal(analisarDia({ ficha, folgas, turnos: [], dia: "2026-12-15", agoraMs: H("2026-12-16", "10:00") }).status, "falta");
});
t("trabalhou na folga sem lançamento: conta como extra e avisa", () => {
  const ficha = { escala: { 1: { entrada: "17:00", saida: "23:00" } } };
  const tr = agruparTurnos([{ tipo: "entrada", ms: H("2026-12-15", "17:00") }, { tipo: "saida", ms: H("2026-12-15", "21:00") }]);
  const r = analisarDia({ ficha, turnos: tr, dia: "2026-12-15", agoraMs: H("2026-12-16", "10:00") });
  assert.equal(r.status, "extra"); assert.equal(r.foraEscala, true); assert.equal(r.extraMin, 240);
  // sem escala nenhuma definida: não dá para dizer que é extra
  assert.equal(analisarDia({ ficha: {}, turnos: tr, dia: "2026-12-15", agoraMs: H("2026-12-16", "10:00") }).status, "sem_escala");
});
// foto comprimida + hash
{
  const tamanhos = { 0.72: 61000, 0.62: 47000, 0.52: 38000, 0.42: 30000, 0.34: 26000 };
  const r = await escolherQualidade(async (q) => ({ size: tamanhos[q], q }), 40000);
  t("foto: para em 0,52 (38 KB)", () => assert.equal(r.q, 0.52));
  const r2 = await escolherQualidade(async (q) => ({ size: 90000, q }), 40000);
  t("foto: se nada couber, usa a menor", () => assert.equal(r2.q, 0.34));
}
t("foto: hash em hexadecimal e id do Drive", () => {
  assert.equal(hexDeBytes(new Uint8Array([0, 15, 255, 16])), "000fff10");
  assert.equal(idDaFoto({ fotoId: "abc123xyz789" }), "abc123xyz789");
  assert.equal(idDaFoto({ foto: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=drivesdk" }), "1AbCdEfGhIjKlMnOp");
  assert.equal(idDaFoto({}), null);
  assert.equal(tamanhoLegivel(38912), "38 KB"); assert.equal(tamanhoLegivel(5300), "5,2 KB");
});
console.log(`\n${ok} testes ok, ${falhou} falharam.`);
process.exit(falhou ? 1 : 0);
