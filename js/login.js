import { signInWithEmailAndPassword, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, configurado, carregarPerfil, usuarioAtual, sair, erroAmigavel } from "./firebase.js";

const $ = (id) => document.getElementById(id);
window.loginPronto = true; // avisa o index.html que o código carregou
const msg = (texto, erro = true) => { $("msg").textContent = texto; $("msg").className = `text-sm text-center min-h-[1.25rem] ${erro ? "text-red-700" : "text-green-700"}`; };

// Para onde cada perfil vai depois de entrar
function destino(perfil) { return perfil.papel === "quiosque" ? "ponto.html" : "app.html"; }

async function conferirEEntrar(user) {
  const perfil = await carregarPerfil(user.uid);
  if (!perfil) { await sair(); return msg("Seu acesso ainda não foi cadastrado pelo dono."); }
  if (perfil.ativo !== true) { await sair(); return msg("Seu acesso está desativado. Fale com o dono."); }
  location.replace(destino(perfil));
}

if (!configurado) {
  msg("Sistema ainda não configurado: preencha js/firebase-config.js (veja o guia).");
  $("entrar").disabled = true;
} else {
  // já estava logado? vai direto
  usuarioAtual().then((r) => { if (r?.user) conferirEEntrar(r.user).catch((e) => msg(erroAmigavel(e))); });

  $("form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    $("entrar").disabled = true; msg("Entrando…", false);
    try {
      const { user } = await signInWithEmailAndPassword(auth, $("email").value.trim(), $("senha").value);
      await conferirEEntrar(user);
    } catch (e) { msg(erroAmigavel(e)); }
    finally { $("entrar").disabled = false; }
  });

  $("esqueci").addEventListener("click", async () => {
    const email = $("email").value.trim();
    if (!email) return msg("Digite seu e-mail acima e toque de novo em “Esqueci minha senha”.");
    try { await sendPasswordResetEmail(auth, email); msg("Se o e-mail estiver cadastrado, chegará um link para criar nova senha.", false); }
    catch (e) { msg(erroAmigavel(e)); }
  });
}
