// DADOS DE DEMONSTRAÇÃO, só para os testes visuais (pessoas fictícias). Nunca vão para o site publicado.
(function () {
  const OFF = "-03:00", DIA = 864e5;
  const hoje = new Date(Date.now()).toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" });
  const somaDias = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const ms = (d, hm) => Date.parse(`${d}T${hm}:00${OFF}`);
  const ts = (n) => ({ __ts: n });
  const dow = (d) => new Date(`${d}T12:00:00Z`).getUTCDay();
  let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const hmMais = (hm, min) => { const [h, m] = hm.split(":").map(Number), t = (h * 60 + m + min + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

  const pessoas = [
    { uid: "dono1", nome: "Davi Paiva", email: "dono@demo.test", papel: "admin", ativo: true },
    { uid: "ger1", nome: "Ana Souza", email: "ana@demo.test", papel: "gerente", ativo: true, ficha: { horaEntrada: "10:00", horaSaida: "18:00", dias: [1, 2, 3, 4, 5, 6], escala: { 1: { entrada: "10:00", saida: "18:00" }, 2: { entrada: "10:00", saida: "18:00" }, 3: { entrada: "12:00", saida: "20:00" }, 4: { entrada: "10:00", saida: "18:00" }, 5: { entrada: "14:00", saida: "22:00" }, 6: { entrada: "16:00", saida: "00:00" } }, cargo: "Gerente", admissao: "2026-03-02", telefone: "(88) 90000-0001" } },
    { uid: "f1", nome: "Bruno Lima", email: "bruno@demo.test", papel: "funcionario", ativo: true, ficha: { horaEntrada: "18:00", horaSaida: "02:00", dias: [0, 2, 3, 4, 5, 6], cargo: "Chapeiro", admissao: "2026-05-04" } },
    { uid: "f2", nome: "Carla Mendes", email: "carla@demo.test", papel: "funcionario", ativo: true, ficha: { horaEntrada: "17:00", horaSaida: "23:00", dias: [1, 2, 3, 4, 5, 6], cargo: "Atendente", admissao: "2026-06-01" } },
    { uid: "f3", nome: "Diego Rocha", email: "diego@demo.test", papel: "funcionario", ativo: true, ficha: { cargo: "Auxiliar de cozinha", dias: [] } },
    { uid: "f4", nome: "Elisa Prado", email: "elisa@demo.test", papel: "funcionario", ativo: false },
    { uid: "tab1", nome: "Tablet da loja", email: "tablet@demo.test", papel: "quiosque", ativo: true },
  ];
  const docs = {}, contas = {};
  for (const p of pessoas) {
    contas[p.uid] = { email: p.email };
    docs[`usuarios/${p.uid}`] = { nome: p.nome, email: p.email, papel: p.papel, ativo: p.ativo, pinDefinido: p.uid !== "f3" };
    if (p.ficha) docs[`funcionarios/${p.uid}`] = { nome: p.nome, ...p.ficha };
  }
  let n = 0;
  const reg = (uid, tipo, quando, extra = {}) => { const id = `r${++n}`; docs[`ponto/${uid}/registros/${id}`] = { tipo, em: ts(quando), origem: "quiosque", metodo: rnd() < 0.12 ? "senha" : "facial", por: uid, ...extra }; return id; };

  // últimos 24 dias (até ontem)
  for (let i = 24; i >= 1; i--) {
    const d = somaDias(hoje, -i);
    for (const p of pessoas.filter((x) => x.ficha?.horaEntrada)) {
      if (!p.ficha.dias.includes(dow(d))) continue;
      if (p.uid === "f2" && i === 9) continue; // falta
      if (p.uid === "f1" && i === 1) { reg(p.uid, "entrada", ms(d, "18:04")); continue; } // esqueceu a saída ontem
      const atraso = rnd() < 0.2 ? 11 + Math.floor(rnd() * 20) : Math.floor(rnd() * 8) - 3;
      const e = ms(d, hmMais(p.ficha.horaEntrada, atraso));
      const fimBase = ms(d, p.ficha.horaSaida) <= ms(d, p.ficha.horaEntrada) ? ms(d, p.ficha.horaSaida) + DIA : ms(d, p.ficha.horaSaida);
      reg(p.uid, "entrada", e);
      reg(p.uid, "intervalo_inicio", e + 3 * 3600e3);
      reg(p.uid, "intervalo_fim", e + 3 * 3600e3 + (rnd() < 0.15 ? 30 : 60) * 60e3);
      reg(p.uid, "saida", fimBase + Math.floor(rnd() * 40 - 5) * 60e3);
    }
    if (dow(d) !== 0 && i % 2 === 0) { reg("f3", "entrada", ms(d, "09:00")); reg("f3", "saida", ms(d, "13:05"), { origem: "ponto", metodo: "celular" }); }
  }
  // hoje
  const agora = Date.now();
  if (agora > ms(hoje, "10:12")) { reg("ger1", "entrada", ms(hoje, "10:12")); }
  if (agora > ms(hoje, "09:05")) { reg("f3", "entrada", ms(hoje, "09:05"), { origem: "ponto", metodo: "celular" }); }

  // correções dos donos, folga, ajustes
  const alvo = Object.keys(docs).find((k) => k.startsWith("ponto/f2/registros/"));
  docs["ponto_edicoes/e1"] = { uid: "f2", nome: "Carla Mendes", acao: "alterar", registroId: alvo.split("/").pop(), tipo: "entrada", emNovo: docs[alvo].em, motivo: "Relógio do tablet atrasado (teste)", porUid: "dono1", porNome: "Davi Paiva", em: ts(agora - 5 * DIA) };
  docs[`folgas/f2_${somaDias(hoje, -3)}`] = { uid: "f2", nome: "Carla Mendes", data: somaDias(hoje, -3), tipo: "atestado", obs: "Consulta médica" };
  docs[`folgas/f1_${somaDias(hoje, 2)}`] = { uid: "f1", nome: "Bruno Lima", data: somaDias(hoje, 2), tipo: "folga", obs: "" };
  docs["ajustes_ponto/a1"] = { uid: "f1", nome: "Bruno Lima", tipo: "saida", dia: somaDias(hoje, -1), em: ts(ms(somaDias(hoje, -1), "23:58") + 2 * 3600e3), justificativa: "Esqueci de bater a saída ontem", status: "pendente", criadoEm: ts(agora - 3 * 3600e3) };
  docs["ajustes_ponto/a2"] = { uid: "f2", nome: "Carla Mendes", tipo: "entrada", dia: somaDias(hoje, -6), em: ts(ms(somaDias(hoje, -6), "17:00")), justificativa: "Tablet sem internet", status: "aprovado", criadoEm: ts(agora - 6 * DIA), decididoPor: "dono1", decididoPorNome: "Davi Paiva", decididoEm: ts(agora - 5 * DIA) };
  docs["config/ponto"] = { permitirCelular: true };
  // escala: dia extra numa folga (com horário) e horário diferente num dia
  const segundaQueVem = somaDias(hoje, ((8 - dow(hoje)) % 7) || 7);
  docs[`folgas/f2_${somaDias(segundaQueVem, -1)}`] = { uid: "f2", nome: "Carla Mendes", data: somaDias(segundaQueVem, -1), tipo: "extra", entrada: "17:00", saida: "23:00", obs: "Cobrir evento" };
  docs[`folgas/f1_${somaDias(hoje, 4)}`] = { uid: "f1", nome: "Bruno Lima", data: somaDias(hoje, 4), tipo: "horario", entrada: "16:00", saida: "00:00", obs: "" };
  const domPassado = somaDias(hoje, -dow(hoje) - 7); // Carla trabalhou num domingo (folga) sem lançamento
  reg("f2", "entrada", ms(domPassado, "17:00")); reg("f2", "saida", ms(domPassado, "21:30"));
  docs["biometria/f2"] = { descritor: Array.from({ length: 128 }, (_, i) => Math.sin(i) / 10), versao: 1 };
  docs["consentimentos/f2"] = { aceito: true, cadastrada: true, versao: "v1", metodo: "tablet", nome: "Carla Mendes", em: ts(agora - 30 * DIA) };

  // fotos de conferência: as do tablet ganham id no Drive e impressão digital (o script simulado devolve a imagem)
  for (const [k, d] of Object.entries(docs)) {
    if (!k.startsWith("ponto/") || d.origem !== "quiosque") continue;
    const id = "demo" + k.split("/").pop();
    d.fotoId = id; d.foto = `https://drive.google.com/file/d/${id}/view`; d.fotoHash = "a3f1" + id.padEnd(60, "0").slice(0, 60); d.fotoBytes = 31000 + (id.length * 977) % 9000;
  }
  window.__DEMO = { docs, contas };
})();
