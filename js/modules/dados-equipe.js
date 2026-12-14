// Leitura dos dados da equipe no Firestore (usado pelo Início e pela Equipe).
import { collection, query, where, orderBy, getDocs, getDoc, doc, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "../firebase.js";
import { BATEM_PONTO } from "../core/cadastro.js";
import { EMPRESA } from "../core/empresa.js";

const ms = (t) => (t?.toMillis ? t.toMillis() : null);
export { ms };

// Pessoas que batem ponto (com ou sem ativo), fichas, folgas e edições de todos, de uma vez.
export async function carregarBase() {
  const [us, fs, fo, es] = await Promise.all([
    getDocs(collection(db, "usuarios")), getDocs(collection(db, "funcionarios")),
    getDocs(collection(db, "folgas")), getDocs(collection(db, "ponto_edicoes")),
  ]);
  const pessoas = us.docs.map((d) => ({ uid: d.id, ...d.data() })).filter((u) => BATEM_PONTO.includes(u.papel))
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  const fichas = new Map(fs.docs.map((d) => [d.id, d.data()]));
  const folgas = fo.docs.map((d) => ({ id: d.id, ...d.data() }));
  const edicoes = es.docs.map((d) => { const x = d.data(); return { id: d.id, uid: x.uid, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
  // as funções leem sempre as listas atuais do objeto (a tela troca base.folgas depois de salvar)
  const base = {
    pessoas, fichas, folgas, edicoes,
    fichaDe: (uid) => base.fichas.get(uid) || {},
    folgasDe: (uid) => base.folgas.filter((f) => f.uid === uid),
    edicoesDe: (uid) => base.edicoes.filter((e) => e.uid === uid),
  };
  return base;
}

export async function registrosPeriodo(uid, iniMs, fimMs) {
  const s = await getDocs(query(collection(db, "ponto", uid, "registros"), where("em", ">=", Timestamp.fromMillis(iniMs)), where("em", "<", Timestamp.fromMillis(fimMs)), orderBy("em")));
  return s.docs.map((d) => { const x = d.data(); return { id: d.id, tipo: x.tipo, ms: ms(x.em) ?? Date.now(), origem: x.origem, metodo: x.metodo, distancia: x.distancia ?? null, foto: x.foto || null, fotoId: x.fotoId || null, fotoHash: x.fotoHash || null, fotoBytes: x.fotoBytes || null, fotoErro: x.fotoErro || null }; });
}

export async function ajustesPendentes() {
  const s = await getDocs(query(collection(db, "ajustes_ponto"), where("status", "==", "pendente")));
  return s.docs.map((d) => ({ id: d.id, ...d.data(), ms: ms(d.data().em), criadoMs: ms(d.data().criadoEm) || 0 })).sort((a, b) => a.criadoMs - b.criadoMs);
}

export function baixarArquivo(nome, conteudo, tipo = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Dados da empresa e feriados locais (config/empresa). Padrão até o dono salvar na tela Fechamento.
export const EMPRESA_PADRAO = { nome: EMPRESA.razao, cnpj: EMPRESA.cnpj };
export async function carregarEmpresa() {
  const s = await getDoc(doc(db, "config", "empresa"));
  const padrao = { nome: EMPRESA_PADRAO.nome, cnpj: EMPRESA_PADRAO.cnpj, feriados: [] };
  return s.exists() ? { ...padrao, ...s.data() } : padrao;
}

// Backup completo (sem a biometria, que é dado sensível e pode ser recadastrada). Datas viram texto ISO.
export async function exportarBackup(aoProgredir = () => {}) {
  const limpar = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v?.toMillis ? new Date(v.toMillis()).toISOString() : v]));
  const lerColecao = async (...caminho) => (await getDocs(collection(db, ...caminho))).docs.map((d) => ({ id: d.id, ...limpar(d.data()) }));
  const saida = { geradoEm: new Date().toISOString(), sistema: "Ponto 88 Smash", observacao: "Backup sem biometria (dado sensível). Guarde em local seguro e privado." };
  for (const c of ["usuarios", "funcionarios", "folgas", "ponto_edicoes", "ajustes_ponto", "config", "consentimentos"]) { aoProgredir(c); saida[c] = await lerColecao(c); }
  saida.registros = {};
  for (const u of saida.usuarios) { aoProgredir(`registros de ${u.nome}`); saida.registros[u.id] = await lerColecao("ponto", u.id, "registros"); }
  return JSON.stringify(saida, null, 1);
}
