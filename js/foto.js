// Foto de evidência do registro: tira um quadro da câmera, carimba nome/tipo/hora e envia ao Drive (Apps Script).
import { driveConfig } from "./drive-config.js";

export const fotoConfigurada = () => !!driveConfig?.url && !String(driveConfig.url).includes("COLE_AQUI");

// Devolve a imagem em base64 (JPEG) ou null se a câmera não estiver pronta.
export function tirarFoto(video, linhas = []) {
  if (!video || !video.videoWidth) return null;
  const largura = 640, altura = Math.round((video.videoHeight / video.videoWidth) * largura);
  const c = document.createElement("canvas");
  c.width = largura; c.height = altura;
  const g = c.getContext("2d");
  g.drawImage(video, 0, 0, largura, altura);
  const faixa = 22 + linhas.length * 24;
  g.fillStyle = "rgba(0,0,0,0.6)"; g.fillRect(0, altura - faixa, largura, faixa);
  g.fillStyle = "#FFDBB4"; g.font = "bold 20px sans-serif";
  linhas.forEach((t, i) => g.fillText(t, 12, altura - faixa + 30 + i * 24));
  return c.toDataURL("image/jpeg", 0.7).split(",")[1];
}

// Envia ao Apps Script. Nunca trava o registro: se demorar ou falhar, devolve {ok:false}.
export async function enviarFoto({ idToken, base64, nome, tipo, dia, hora }, timeoutMs = 25000) {
  if (!fotoConfigurada()) return { ok: false, erro: "nao_configurado" };
  if (!base64) return { ok: false, erro: "sem_imagem" };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(driveConfig.url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // evita a checagem extra (CORS) do navegador
      body: JSON.stringify({ idToken, imagem: base64, nome, tipo, dia, hora }),
      signal: ctl.signal,
    });
    const txt = await r.text();
    try { return JSON.parse(txt); } catch { return { ok: false, erro: txt.includes("<html") || txt.includes("<!DOCTYPE") ? "pediu_login" : "resposta_invalida" }; }
  } catch (e) {
    return { ok: false, erro: e.name === "AbortError" ? "demorou" : String(e.message || e) };
  } finally { clearTimeout(t); }
}
