// "Trocar minha senha" dentro do sistema: confirma a senha atual e grava a nova (não depende de e-mail).
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, erroAmigavel } from "../firebase.js";
import { validarTrocaSenha } from "../core/cadastro.js";
import { abrirModal, toast } from "./ui.js";

export function trocarSenha() {
  const d = abrirModal({
    titulo: "Trocar minha senha", subtitulo: "Use pelo menos 6 caracteres. Não use a mesma senha de outros lugares.",
    corpo: `<input type="email" name="usuario" value="${auth.currentUser?.email || ""}" autocomplete="username" class="hidden" tabindex="-1" aria-hidden="true">
      <label class="rotulo">Senha atual<input name="atual" type="password" autocomplete="current-password" class="campo" required></label>
      <label class="rotulo">Nova senha<input name="nova" type="password" autocomplete="new-password" minlength="6" class="campo" required></label>
      <label class="rotulo">Repita a nova senha<input name="repetir" type="password" autocomplete="new-password" minlength="6" class="campo" required></label>
      <label class="flex items-center gap-2 text-sm text-stone-800"><input type="checkbox" id="mostrarSenhas" class="h-4 w-4 accent-marca"> Mostrar senhas</label>`,
    acoes: [{ valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: "Trocar senha", classe: "btn-primario" }],
    aoEnviar: async (form) => {
      const f = Object.fromEntries(new FormData(form));
      const erro = validarTrocaSenha(f);
      if (erro) return erro;
      const u = auth.currentUser;
      if (!u?.email) return "Entre de novo no sistema e tente outra vez.";
      try {
        await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, f.atual));
        await updatePassword(u, f.nova);
        toast("Senha trocada. Use a nova senha na próxima vez que entrar.");
      } catch (e) {
        const c = e?.code || "";
        if (c.includes("invalid-credential") || c.includes("wrong-password")) return "Senha atual incorreta.";
        if (c.includes("weak-password")) return "Senha fraca: use pelo menos 6 caracteres.";
        return erroAmigavel(e);
      }
    },
  });
  d.querySelector("#mostrarSenhas").onchange = (e) => d.querySelectorAll("input[name=atual],input[name=nova],input[name=repetir]").forEach((i) => (i.type = e.target.checked ? "text" : "password"));
}
