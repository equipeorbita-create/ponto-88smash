// Partes da foto que não dependem do navegador (testáveis em node).

// Tenta qualidades decrescentes até a imagem ficar no tamanho alvo. gerar(q) -> Promise<Blob|{size}>
export async function escolherQualidade(gerar, alvoBytes = 40000, qualidades = [0.72, 0.62, 0.52, 0.42, 0.34]) {
  let ultimo = null;
  for (const q of qualidades) {
    ultimo = await gerar(q);
    if (ultimo && ultimo.size <= alvoBytes) return ultimo;
  }
  return ultimo; // mesmo acima do alvo, usa a menor gerada
}

export const hexDeBytes = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

// id do arquivo do Drive: campo fotoId (novo) ou tirado do endereço antigo (…/file/d/<id>/view)
export function idDaFoto(reg = {}) {
  if (reg.fotoId) return reg.fotoId;
  const m = /\/d\/([A-Za-z0-9_-]{10,})/.exec(reg.foto || "") || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(reg.foto || "");
  return m ? m[1] : null;
}

export const tamanhoLegivel = (b) => (b == null ? "" : b < 1024 ? `${b} B` : `${(b / 1024).toFixed(b < 10240 ? 1 : 0).replace(".", ",")} KB`);
