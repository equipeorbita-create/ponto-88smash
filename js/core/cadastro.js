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
