// Validação de usuários e fichas (funções puras, testáveis em node).
export const PAPEIS_VALIDOS = ["admin", "gerente", "funcionario", "quiosque"];
export const BATEM_PONTO = ["funcionario", "gerente"];
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validarUsuario({ nome, login, papel, pin } = {}, novo = true) {
  if (!nome || nome.trim().length < 2) return "Informe o nome (mínimo 2 letras).";
  if (nome.trim().length > 60) return "Nome muito longo (máximo 60).";
  if (!PAPEIS_VALIDOS.includes(papel)) return "Escolha o perfil.";
  if (novo && !normalizarLogin(login)) return "Usuário inválido: use de 3 a 30 letras ou números, sem espaço (ex.: bruno.lima), ou um e-mail.";
  if (novo && papel === "quiosque" && (!pin || pin.length < 10)) return "A senha do tablet precisa ter pelo menos 10 caracteres.";
  if (novo && papel !== "quiosque") return validarPin(pin);
  return null;
}

// Ficha: escala livre por dia da semana. escala = {0..6: {entrada, saida} | null} (null = folga fixa).
// Tudo pode ficar vazio (escala ainda não definida pelo dono).
const DIAS_NOME = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export function validarFicha(f = {}) {
  const esc = f.escala || {};
  for (let i = 0; i < 7; i++) {
    const d = esc[i];
    if (!d) continue;
    if (!HM.test(d.entrada || "") || !HM.test(d.saida || "")) return `${DIAS_NOME[i]}: preencha a entrada e a saída (ou desmarque o dia).`;
    if (d.entrada === d.saida) return `${DIAS_NOME[i]}: entrada e saída não podem ser iguais.`;
  }
  if (f.jornada != null && !(f.jornada > 0 && f.jornada <= 24)) return "Jornada deve ficar entre 0 e 24 horas (ou vazia).";
  if (f.admissao && !/^\d{4}-\d{2}-\d{2}$/.test(f.admissao)) return "Data de admissão inválida.";
  if ((f.obs || "").length > 500) return "Observação muito longa (máximo 500).";
  return null;
}

// Limpa os dados do formulário antes de validar/gravar. Aceita a escala nova ou o formato antigo (horaEntrada/horaSaida/dias).
export function normalizarFicha(f = {}) {
  const t = (x) => String(x ?? "").trim();
  const j = t(f.jornada).replace(",", ".");
  const escala = {};
  for (let i = 0; i < 7; i++) {
    let d = f.escala ? (f.escala[i] ?? f.escala[String(i)]) : null;
    if (!f.escala && (f.dias || []).map(Number).includes(i) && (f.horaEntrada || f.horaSaida)) d = { entrada: f.horaEntrada, saida: f.horaSaida };
    escala[i] = d ? { entrada: t(d.entrada), saida: t(d.saida) } : null;
  }
  return { cargo: t(f.cargo), telefone: t(f.telefone), admissao: t(f.admissao), obs: t(f.obs), jornada: j === "" ? null : Number(j), escala };
}

// Ativos primeiro; depois donos, gerentes, funcionários, tablet; depois nome.
export function ordenarUsuarios(lista) {
  const ordem = { admin: 0, gerente: 1, funcionario: 2, quiosque: 3 };
  return [...lista].sort((a, b) => (b.ativo === true) - (a.ativo === true) || (ordem[a.papel] ?? 9) - (ordem[b.papel] ?? 9) || (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
}

// Senha inicial fácil de ditar (sem letras confusas como l, 1, O, 0).
export function gerarSenha(n = 8) {
  const c = "abcdefghjkmnpqrstuvwxyz23456789", v = new Uint32Array(n);
  globalThis.crypto.getRandomValues(v);
  return Array.from(v, (x) => c[x % c.length]).join("");
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

// Troca de senha dentro do sistema (sem depender de e-mail). Devolve texto de erro ou null.
export function validarTrocaSenha({ atual, nova, repetir } = {}) {
  if (!atual) return "Digite a sua senha atual.";
  if (!nova || nova.length < 6) return "A nova senha precisa ter pelo menos 6 caracteres.";
  if (nova !== repetir) return "A confirmação não é igual à nova senha.";
  if (nova === atual) return "A nova senha precisa ser diferente da atual.";
  return null;
}

// ---------- login com usuário + PIN ----------
export const DOMINIO_LOGIN = "ponto88smash.app"; // e-mail interno: o Firebase exige e-mail, a pessoa só vê o "usuário"
const semAcento = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// "Bruno" -> "bruno@ponto88smash.app"; e-mail completo passa como está; inválido -> null
export function normalizarLogin(x) {
  const v = semAcento(x).trim().toLowerCase();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
  return /^[a-z0-9][a-z0-9._-]{2,29}$/.test(v) ? `${v}@${DOMINIO_LOGIN}` : null;
}
export const usuarioDoEmail = (email = "") => (email.endsWith(`@${DOMINIO_LOGIN}`) ? email.slice(0, -DOMINIO_LOGIN.length - 1) : email);
export const emailInterno = (email = "") => email.endsWith(`@${DOMINIO_LOGIN}`);
export function loginSugerido(nome = "") {
  const p = semAcento(nome).toLowerCase().replace(/[^a-z\s]/g, "").trim().split(/\s+/).filter(Boolean);
  return p.length > 1 ? `${p[0]}.${p[p.length - 1]}` : p[0] || "";
}

// PIN de 6 números (o Firebase exige no mínimo 6 caracteres). Bloqueia os fáceis de adivinhar.
const PINS_FRACOS = new Set(["123123", "112233", "121212", "102030", "147258", "159753", "010203", "202020", "101010", "123321", "696969", "131313"]);
export function pinFraco(pin) {
  if (/^(\d)\1{5}$/.test(pin) || PINS_FRACOS.has(pin)) return true;
  const d = [...pin].map(Number), passos = d.slice(1).map((x, i) => x - d[i]);
  return passos.every((p) => p === 1) || passos.every((p) => p === -1);
}
export function validarPin(pin) {
  if (!/^\d{6}$/.test(pin || "")) return "O PIN tem exatamente 6 números.";
  if (pinFraco(pin)) return "PIN muito fácil de adivinhar (ex.: 123456, 000000). Escolha outro.";
  return null;
}
export function gerarPin() {
  for (;;) {
    const v = new Uint32Array(6); globalThis.crypto.getRandomValues(v);
    const pin = Array.from(v, (x) => x % 10).join("");
    if (!pinFraco(pin)) return pin;
  }
}
export function validarTrocaPin({ atual, nova, repetir } = {}) {
  if (!atual) return "Digite o seu PIN ou senha atual.";
  const e = validarPin(nova); if (e) return e;
  if (nova !== repetir) return "A confirmação não é igual ao novo PIN.";
  if (nova === atual) return "O novo PIN precisa ser diferente do atual.";
  return null;
}
