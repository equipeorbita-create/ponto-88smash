// PIN da própria pessoa, dentro do sistema (não depende de e-mail):
// - trocarPin(): quando a pessoa quiser;
// - exigirPin(): no primeiro acesso (ou depois que o dono redefiniu), a pessoa cria o PIN dela.
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db, erroAmigavel, sair } from "../firebase.js";
import { validarTrocaPin } from "../core/cadastro.js";
import { abrirModal, toast } from "./ui.js";

const campoPin = (nome, rotulo, ajuda = "") => `<label class="rotulo">${rotulo}
  <input name="${nome}" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" class="campo text-lg tracking-[0.5em]" required>
  ${ajuda ? `<span class="ajuda block font-normal">${ajuda}</span>` : ""}</label>`;

function formularioPin({ titulo, subtitulo, obrigatorio, perfil }) {
  return new Promise((resolve) => {
    let feito = false;
    const d = abrirModal({
      titulo, subtitulo, fixo: !!obrigatorio,
      corpo: `<input type="text" name="usuario" value="${auth.currentUser?.email || ""}" autocomplete="username" class="hidden" tabindex="-1" aria-hidden="true">
        <label class="rotulo">${obrigatorio ? "PIN ou senha que você recebeu" : "PIN ou senha atual"}
          <input name="atual" type="password" autocomplete="current-password" class="campo" required></label>
        ${campoPin("nova", "Novo PIN (6 números)", "Evite datas de aniversário e sequências como 123456.")}
        ${campoPin("repetir", "Repita o novo PIN")}
        <label class="flex items-center gap-2 text-sm text-stone-800"><input type="checkbox" id="mostrarPin" class="h-4 w-4 accent-marca"> Mostrar</label>`,
      acoes: [...(obrigatorio ? [{ valor: "sair", texto: "Sair", extra: "sm:mr-auto" }] : [{ valor: "cancelar", texto: "Cancelar" }]), { valor: "ok", texto: obrigatorio ? "Criar meu PIN" : "Trocar PIN", classe: "btn-primario" }],
      aoEnviar: async (form, botao) => {
        if (botao === "sair") { await sair(); location.replace("index.html"); return; }
        const f = Object.fromEntries(new FormData(form));
        const erro = validarTrocaPin(f);
        if (erro) return erro;
        const u = auth.currentUser;
        if (!u?.email) return "Entre de novo no sistema e tente outra vez.";
        try {
          await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, f.atual));
          await updatePassword(u, f.nova);
          await updateDoc(doc(db, "usuarios", u.uid), { pinDefinido: true, pinEm: serverTimestamp() }).catch((e) => console.warn("pinDefinido", e));
          if (perfil) perfil.pinDefinido = true;
          feito = true;
          toast(obrigatorio ? "PIN criado! Use-o para entrar e no tablet." : "PIN trocado. Use o novo PIN para entrar e no tablet.");
        } catch (e) {
          const c = e?.code || "";
          if (c.includes("invalid-credential") || c.includes("wrong-password")) return "PIN ou senha atual incorretos.";
          return erroAmigavel(e);
        }
      },
    });
    d.querySelectorAll("input[name=nova],input[name=repetir]").forEach((i) => i.addEventListener("input", () => { i.value = i.value.replace(/\D/g, "").slice(0, 6); }));
    d.querySelector("#mostrarPin").onchange = (e) => d.querySelectorAll("input[name=atual],input[name=nova],input[name=repetir]").forEach((i) => (i.type = e.target.checked ? "text" : "password"));
    d.addEventListener("close", () => resolve(feito));
  });
}

export const trocarPin = () => formularioPin({ titulo: "Trocar meu PIN", subtitulo: "O PIN tem 6 números e vale para entrar no sistema e no tablet." });
export const trocarSenha = trocarPin; // nome antigo

// Primeiro acesso: a pessoa cria o próprio PIN antes de usar o sistema.
export async function exigirPin(perfil) {
  if (perfil.pinDefinido === true || perfil.papel === "quiosque") return;
  while (!(await formularioPin({ titulo: "Crie o seu PIN", subtitulo: "Antes de continuar, troque o PIN ou a senha que você recebeu por um PIN só seu, de 6 números.", obrigatorio: true, perfil }))) { /* repete até criar */ }
}
