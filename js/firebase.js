// Conexão com o Firebase (Auth + Firestore). Versão fixa do SDK para não mudar sozinha.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const configurado = !Object.values(firebaseConfig).some((v) => String(v).includes("COLE_AQUI"));
export const app = configurado ? initializeApp(firebaseConfig) : null;
export const auth = configurado ? getAuth(app) : null;
export const db = configurado ? getFirestore(app) : null;

export const PAPEIS = { admin: "Dono", gerente: "Gerente", funcionario: "Funcionário", quiosque: "Tablet de ponto" };

// Lê usuarios/{uid}. Devolve null se não houver cadastro.
export async function carregarPerfil(uid) {
  const s = await getDoc(doc(db, "usuarios", uid));
  return s.exists() ? { uid, ...s.data() } : null;
}

// Espera o login resolver e devolve {user, perfil} ou null.
export function usuarioAtual() {
  return new Promise((resolve) => {
    const parar = onAuthStateChanged(auth, async (user) => {
      parar();
      if (!user) return resolve(null);
      try { resolve({ user, perfil: await carregarPerfil(user.uid) }); }
      catch (e) { console.error(e); resolve({ user, perfil: null, erro: e }); }
    });
  });
}

export const sair = () => signOut(auth);

// Mensagens do Firebase em português
export function erroAmigavel(e) {
  const c = e?.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found") || c.includes("invalid-email")) return "E-mail ou senha incorretos.";
  if (c.includes("too-many-requests")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (c.includes("network-request-failed") || c.includes("unavailable")) return "Sem internet. Verifique a conexão.";
  if (c.includes("permission-denied")) return "Sem permissão. Confira se as regras do Firestore foram publicadas.";
  if (c.includes("user-disabled")) return "Este acesso foi desativado.";
  if (c.includes("admin-restricted-operation")) return "O Firebase está bloqueando a criação de contas. Firebase > Authentication > Configurações > Ações do usuário > marque “Ativar criação (inscrição)” e salve.";
  return "Algo deu errado. Tente de novo." + (c ? ` (${c})` : "");
}
