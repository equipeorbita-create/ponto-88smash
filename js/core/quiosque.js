// Lógica pura do tablet (sem Firebase, sem câmera): testável em node.
import { aplicarEdicoes } from "./ponto-edicao.js";
import { consistente, mediaDescritores, validoModelo } from "./facial.js";
import { TIPOS_PONTO, diaLocal, horaLocal } from "./ponto.js";
import { BATEM_PONTO } from "./cadastro.js";

export const TERMO_VERSAO = "v1";
export const TERMO_TEXTO = [
  "Para registrar o ponto pelo rosto, a 88 Smash guarda um código numérico do seu rosto (128 números). Não é uma foto e não permite refazer a sua imagem.",
  "Esse código serve só para identificar você no tablet de ponto da loja. Ele não é compartilhado com ninguém.",
  "A cada registro, o tablet tira uma foto de conferência, guardada em pasta privada da empresa no Google Drive, com acesso restrito aos donos.",
  "Você pode recusar e usar só a senha, sem nenhum prejuízo. Também pode pedir aos donos, a qualquer momento, para apagar o seu código.",
  "Base: Lei Geral de Proteção de Dados (Lei 13.709/2018), com o seu consentimento.",
];

// Pessoas que aparecem no tablet: ativas, que batem ponto, em ordem de nome.
export const listaDoTablet = (usuarios) =>
  usuarios.filter((u) => u.ativo === true && BATEM_PONTO.includes(u.papel)).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

// Último registro valendo, já com as edições dos donos (anulado não conta; incluído conta).
export function ultimoEfetivo(registros, edicoes = []) {
  const { efetivos } = aplicarEdicoes(registros, edicoes);
  return efetivos.length ? efetivos[efetivos.length - 1] : null;
}

// Cadastro do rosto: amostras [{descritor, score}].
// Usa só as de boa qualidade (score >= 0,6) e exige pelo menos 3 parecidas entre si.
export function avaliarCadastro(amostras, { minScore = 0.6, minAmostras = 3, max = 0.45 } = {}) {
  const boas = amostras.filter((a) => a.score >= minScore && validoModelo(Array.from(a.descritor))).map((a) => Array.from(a.descritor));
  if (boas.length < minAmostras) return { ok: false, motivo: "Não deu para ver o rosto direito. Fique de frente, perto e com boa luz." };
  // tenta todas; se não forem parecidas, tenta deixar uma de fora
  const grupos = [boas, ...boas.map((_, i) => boas.filter((_, j) => j !== i))].filter((g) => g.length >= minAmostras);
  const bom = grupos.find((g) => consistente(g, max));
  if (!bom) return { ok: false, motivo: "As imagens ficaram diferentes entre si. Fique parado olhando para a câmera e tente de novo." };
  return { ok: true, modelo: mediaDescritores(bom), usadas: bom.length };
}

// Texto carimbado na foto de evidência.
export const carimbo = (nome, tipo, ms) => [nome, `${TIPOS_PONTO[tipo] || tipo} · ${diaLocal(ms).split("-").reverse().join("/")} ${horaLocal(ms, true)}`];

// Iniciais para o botão com o nome
export const iniciais = (nome = "") => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "?";
