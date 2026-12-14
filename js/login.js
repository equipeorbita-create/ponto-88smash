// Login com USUÁRIO + PIN de 6 números (aceita também e-mail e as senhas antigas com letras).
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, configurado, carregarPerfil, usuarioAtual, sair, erroAmigavel } from "./firebase.js";
import { normalizarLogin, emailInterno } from "./core/cadastro.js";

const $ = (id) => document.getElementById(id);
window.loginPronto = true; // avisa o index.html que o código carregou
const msg = (texto, erro = true) => { $("msg").textContent = texto; $("msg").className = `text-sm text-center min-h-[1.25rem] ${erro ? "text-red-700" : "text-stone-700"}`; };

// Para onde cada perfil vai depois de entrar
function destino(perfil) { return perfil.papel === "quiosque" ? "ponto.html" : "app.html"; }

async function conferirEEntrar(user) {
  const perfil = await carregarPerfil(user.uid);
  if (!perfil) { await sair(); return msg("Seu acesso ainda não foi cadastrado pelo dono."); }
  if (perfil.ativo !== true) { await sair(); return msg("Seu acesso está desativado. Fale com o dono."); }
  location.replace(destino(perfil));
}

// "Minha senha antiga tem letras": troca o teclado numérico por um teclado normal
let modoSenha = false;
function aplicarModo() {
  const c = $("senha");
  c.inputMode = modoSenha ? "text" : "numeric";
  c.maxLength = modoSenha ? 128 : 6;
  c.placeholder = modoSenha ? "Sua senha" : "••••••";
  c.classList.toggle("tracking-[0.5em]", !modoSenha);
  $("rotuloSenha").textContent = modoSenha ? "Senha" : "PIN (6 números)";
  $("trocarModo").textContent = modoSenha ? "Usar PIN de 6 números" : "Ainda tenho uma senha com letras";
}
$("trocarModo").onclick = () => { modoSenha = !modoSenha; aplicarModo(); $("senha").value = ""; $("senha").focus(); };
$("senha").addEventListener("input", (e) => { if (!modoSenha) e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); });
aplicarModo();

if (!configurado) {
  msg("Sistema ainda não configurado: preencha js/firebase-config.js (veja o guia).");
  $("entrar").disabled = true;
} else {
  usuarioAtual().then((r) => { if (r?.user) conferirEEntrar(r.user).catch((e) => msg(erroAmigavel(e))); }); // já estava logado? vai direto

  $("form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const email = normalizarLogin($("email").value), pin = $("senha").value;
    if (!email) return msg("Digite o seu usuário (ex.: bruno.lima) ou o seu e-mail completo.");
    if (!pin) return msg(modoSenha ? "Digite a sua senha." : "Digite o seu PIN de 6 números.");
    $("entrar").disabled = true; msg("Entrando…", false);
    try {
      const { user } = await signInWithEmailAndPassword(auth, email, pin);
      await conferirEEntrar(user);
    } catch (e) {
      msg(e?.code?.includes("invalid-credential") || e?.code?.includes("wrong-password") || e?.code?.includes("user-not-found") ? "Usuário/e-mail ou PIN incorretos." : erroAmigavel(e));
    } finally { $("entrar").disabled = false; }
  });

  $("esqueci").addEventListener("click", async () => {
    const email = normalizarLogin($("email").value);
    if (email && !emailInterno(email)) { // e-mail de verdade: dá para mandar o link
      try { await sendPasswordResetEmail(auth, email); return msg("Se o e-mail estiver cadastrado, chegará um link para criar uma nova senha.", false); }
      catch (e) { return msg(erroAmigavel(e)); }
    }
    msg("Esqueceu o PIN? Peça ao dono: em Usuários › Mais › Redefinir PIN ele cria um PIN novo para você.", false);
  });
}
