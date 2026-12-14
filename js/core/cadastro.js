// Validação de usuários e fichas (funções puras, testáveis em node).
export const PAPEIS_VALIDOS = ["admin", "gerente", "funcionario", "quiosque"];
export const BATEM_PONTO = ["funcionario", "gerente"];
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validarUsuario({ nome, email, papel, senha } = {}, novo = true) {
  if (!nome || nome.trim().length < 2) return "Informe o nome (mínimo 2 letras).";
  if (nome.trim().length > 60) return "Nome muito longo (máximo 60).";
  if (novo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim())) return "E-mail inválido.";
  if (!PAPEIS_VALIDOS.includes(papel)) return "Escolha o perfil.";
  if (novo && (!senha || senha.length < 6)) return "A senha precisa ter pelo menos 6 caracteres.";
  return null;
}

// Ficha: horário pode ficar vazio (escala ainda não definida pelo dono).
export function validarFicha(f = {}) {
  const e = f.horaEntrada || "", s = f.horaSaida || "";
  if ((e || s) && !(HM.test(e) && HM.test(s))) return "Preencha entrada e saída no formato 00:00 (ou deixe as duas vazias).";
  if (e && e === s) return "Entrada e saída não podem ser iguais.";
  if (!Array.isArray(f.dias) || f.dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return "Dias inválidos.";
  if (e && !f.dias.length) return "Marque pelo menos um dia de trabalho.";
  if (f.jornada != null && !(f.jornada > 0 && f.jornada <= 24)) return "Jornada deve ficar entre 0 e 24 horas (ou vazia).";
  if (f.admissao && !/^\d{4}-\d{2}-\d{2}$/.test(f.admissao)) return "Data de admissão inválida.";
  if ((f.obs || "").length > 500) return "Observação muito longa (máximo 500).";
  return null;
}

// Limpa os dados do formulário antes de validar/gravar.
export function normalizarFicha(f = {}) {
  const t = (x) => String(x ?? "").trim();
  const j = t(f.jornada).replace(",", ".");
  return {
    cargo: t(f.cargo), telefone: t(f.telefone), admissao: t(f.admissao), obs: t(f.obs),
    horaEntrada: t(f.horaEntrada), horaSaida: t(f.horaSaida),
    dias: [...new Set((f.dias || []).map(Number))].sort((a, b) => a - b),
    jornada: j === "" ? null : Number(j),
  };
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
