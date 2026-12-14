// Foto de conferência do ponto + conversa com o script do Google.
// - A foto NÃO vai para o banco de dados: vai para o Google Drive (pasta privada).
// - Antes de enviar, ela é COMPRIMIDA (WebP ou JPEG, até ~40 KB) e recebe uma impressão digital (hash SHA-256).
// - O banco guarda só o id do arquivo, o hash e o tamanho. O script confere o hash ao receber (foto não alterada).
import { driveConfig } from "./drive-config.js";
import { escolherQualidade, hexDeBytes } from "./core/foto-pura.js";

export const fotoConfigurada = () => !!driveConfig?.url && !String(driveConfig.url).includes("COLE_AQUI");

// Tira o quadro da câmera, carimba e comprime. Devolve { base64, mime, bytes, hash } ou null se a câmera não estiver pronta.
export async function capturarFoto(video, linhas = [], { largura = 480, alvoBytes = 40000 } = {}) {
  if (!video || !video.videoWidth) return null;
  const altura = Math.round((video.videoHeight / video.videoWidth) * largura);
  const c = document.createElement("canvas");
  c.width = largura; c.height = altura;
  const g = c.getContext("2d");
  g.drawImage(video, 0, 0, largura, altura);
  const faixa = 16 + linhas.length * 20;
  g.fillStyle = "rgba(0,0,0,0.62)"; g.fillRect(0, altura - faixa, largura, faixa);
  g.fillStyle = "#FFDBB4"; g.font = "bold 16px sans-serif";
  linhas.forEach((t, i) => g.fillText(t, 10, altura - faixa + 24 + i * 20));
  // WebP é menor; se o aparelho não souber gerar WebP (alguns iPads), usa JPEG
  const gerar = (tipo, q) => new Promise((r) => c.toBlob(r, tipo, q));
  let mime = "image/webp", teste = await gerar(mime, 0.6);
  if (!teste || teste.type !== "image/webp") mime = "image/jpeg";
  const blob = await escolherQualidade((q) => gerar(mime, q), alvoBytes);
  const buf = new Uint8Array(await blob.arrayBuffer());
  const hash = hexDeBytes(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)));
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { base64: btoa(bin), mime, bytes: buf.length, hash };
}

// Chamada genérica ao script (nunca trava a tela: devolve {ok:false, erro} se demorar ou falhar)
export async function chamarScript(dados, timeoutMs = 25000) {
  if (!fotoConfigurada()) return { ok: false, erro: "nao_configurado" };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(driveConfig.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(dados), signal: ctl.signal });
    const txt = await r.text();
    try { return JSON.parse(txt); } catch { return { ok: false, erro: txt.includes("<html") || txt.includes("<!DOCTYPE") ? "pediu_login" : "resposta_invalida" }; }
  } catch (e) {
    return { ok: false, erro: e.name === "AbortError" ? "demorou" : String(e.message || e) };
  } finally { clearTimeout(t); }
}

// Envia a foto comprimida (tablet)
export const enviarFoto = ({ idToken, foto, nome, tipo, dia, hora }) =>
  foto ? chamarScript({ acao: "foto", idToken, imagem: foto.base64, mime: foto.mime, hash: foto.hash, nome, tipo, dia, hora }) : Promise.resolve({ ok: false, erro: "sem_imagem" });

// Fotos para o painel do dono (com cache na memória, para não buscar de novo)
const cache = new Map();
export async function buscarFotos(idToken, ids) {
  const faltam = [...new Set(ids)].filter((id) => id && !cache.has(id));
  if (faltam.length) {
    for (let i = 0; i < faltam.length; i += 8) {
      const r = await chamarScript({ acao: "ver", idToken, fileIds: faltam.slice(i, i + 8) }, 40000);
      if (!r.ok) throw Object.assign(new Error(r.erro || "erro"), { codigo: r.erro, detalhe: r.detalhe });
      for (const [id, f] of Object.entries(r.fotos || {})) cache.set(id, f.erro ? { erro: f.erro } : { src: `data:${f.mime};base64,${f.base64}`, hash: f.hash });
    }
  }
  return Object.fromEntries(ids.filter(Boolean).map((id) => [id, cache.get(id)]));
}

export const redefinirPinRemoto = (idToken, uidAlvo, pin) => chamarScript({ acao: "redefinirPin", idToken, uidAlvo, pin });
export const definirLoginRemoto = (idToken, uidAlvo, login) => chamarScript({ acao: "definirLogin", idToken, uidAlvo, login });

// Mensagens em português para os erros do script
export function motivoScript(e = "") {
  e = String(e || "");
  if (e === "nao_configurado") return "o endereço do script não está configurado";
  if (e === "sem_permissao") return "só o dono pode fazer isso";
  if (e === "faltam_propriedades") return "falta a propriedade PROJECT_ID no script (veja o guia)";
  if (e === "falha_firebase") return "o script não tem permissão no Firebase (veja o guia, passo do appsscript.json)";
  if (e === "demorou") return "o Google demorou demais para responder";
  if (e === "pediu_login" || /Failed to fetch|NetworkError|Load failed/i.test(e)) return "o script não está público: em Implantar, use “Qualquer pessoa”";
  if (e === "hash_diferente") return "a foto chegou alterada e foi recusada";
  if (e === "token_invalido") return "login expirado: entre de novo";
  if (e === "login_em_uso") return "esse usuário já está sendo usado por outra pessoa";
  if (e === "login_invalido") return "usuário inválido (use de 3 a 30 letras ou números, sem espaço)";
  return e || "erro desconhecido";
}
