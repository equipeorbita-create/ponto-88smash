// Tela "Usuários" (só donos): criar pessoas e a conta do tablet, editar, desativar, ficha do funcionário,
// e a chave "ponto pelo celular".
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeAuth, inMemoryPersistence, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";
import { db, auth, PAPEIS, erroAmigavel } from "../firebase.js";
import { validarUsuario, validarFicha, normalizarFicha, ordenarUsuarios, gerarSenha, esc, BATEM_PONTO } from "../core/cadastro.js";
import { NOMES_DIAS } from "../core/rotinas.js";
import { jornadaHoras } from "../core/escala.js";

// App Firebase "secundário": cria a conta da pessoa sem deslogar o dono.
let authSec = null;
function authSecundario() {
  if (authSec) return authSec;
  const app2 = getApps().find((a) => a.name === "cadastro") || initializeApp(firebaseConfig, "cadastro");
  authSec = initializeAuth(app2, { persistence: inMemoryPersistence });
  return authSec;
}

const btn = "rounded-lg px-3 py-1.5 text-sm font-medium";
const btnMarca = `${btn} bg-marca text-creme hover:bg-marca-escuro disabled:opacity-60`;
const btnLinha = `${btn} border border-marca text-marca hover:bg-creme-claro`;
const campo = "mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-marca";
const ROTULO = { ...PAPEIS, admin: "Dono" };

let raiz, eu, usuarios = [];

export async function montar(el, perfil) {
  raiz = el; eu = perfil;
  raiz.innerHTML = `
    <section id="cfg" class="bg-white rounded-2xl border border-creme-escuro p-4 mb-4"></section>
    <section class="bg-white rounded-2xl border border-creme-escuro p-4">
      <div class="flex items-center gap-3 flex-wrap">
        <h2 class="font-titulo text-3xl text-marca tracking-wide flex-1">Usuários</h2>
        <button id="novo" class="${btnMarca}">+ Novo usuário</button>
      </div>
      <p id="aviso" class="text-sm mt-2 min-h-[1.25rem]" role="status"></p>
      <div id="lista" class="mt-2 divide-y divide-stone-200">Carregando…</div>
    </section>
    <dialog id="dlg" class="rounded-2xl p-0 w-[min(32rem,95vw)] backdrop:bg-black/40"></dialog>`;
  raiz.querySelector("#novo").onclick = () => formUsuario(null);
  await Promise.all([carregarConfig(), carregar()]);
}

const aviso = (t, erro = false) => { const a = raiz.querySelector("#aviso"); a.textContent = t; a.className = `text-sm mt-2 min-h-[1.25rem] ${erro ? "text-red-700" : "text-green-700"}`; };

// ---------- chave do celular ----------
async function carregarConfig() {
  const box = raiz.querySelector("#cfg");
  try {
    const s = await getDoc(doc(db, "config", "ponto"));
    const permitido = !s.exists() || s.data().permitirCelular !== false;
    box.innerHTML = `
      <div class="flex items-center gap-3 flex-wrap">
        <div class="flex-1 min-w-[12rem]">
          <div class="font-semibold">Ponto pelo celular</div>
          <div class="text-sm text-stone-600">${permitido ? "Permitido: funcionários podem bater pelo celular." : "Bloqueado: vale só o tablet da loja."}</div>
        </div>
        <button id="celular" class="${permitido ? btnLinha : btnMarca}">${permitido ? "Bloquear celular" : "Permitir celular"}</button>
      </div>`;
    box.querySelector("#celular").onclick = async () => {
      try { await setDoc(doc(db, "config", "ponto"), { permitirCelular: !permitido, alteradoPor: eu.uid, alteradoEm: serverTimestamp() }, { merge: true }); await carregarConfig(); }
      catch (e) { aviso(erroAmigavel(e), true); }
    };
  } catch (e) { box.textContent = erroAmigavel(e); }
}

// ---------- lista ----------
async function carregar() {
  const lista = raiz.querySelector("#lista");
  try {
    const s = await getDocs(collection(db, "usuarios"));
    usuarios = ordenarUsuarios(s.docs.map((d) => ({ uid: d.id, ...d.data() })));
    if (!usuarios.length) { lista.textContent = "Nenhum usuário."; return; }
    lista.innerHTML = usuarios.map((u) => {
      const souEu = u.uid === eu.uid;
      return `
      <div class="py-3 flex items-center gap-3 flex-wrap ${u.ativo ? "" : "opacity-60"}">
        <div class="flex-1 min-w-[12rem]">
          <div class="font-semibold">${esc(u.nome)} ${souEu ? '<span class="text-xs text-stone-500">(você)</span>' : ""}</div>
          <div class="text-sm text-stone-600">${esc(u.email || "")}</div>
        </div>
        <span class="text-xs rounded-full px-2 py-0.5 bg-creme text-marca-escuro">${esc(ROTULO[u.papel] || u.papel)}</span>
        <span class="text-xs rounded-full px-2 py-0.5 ${u.ativo ? "bg-green-100 text-green-800" : "bg-stone-200 text-stone-700"}">${u.ativo ? "Ativo" : "Desativado"}</span>
        <div class="flex gap-2 flex-wrap">
          <button class="${btnLinha}" data-acao="editar" data-uid="${u.uid}">Editar</button>
          ${BATEM_PONTO.includes(u.papel) ? `<button class="${btnLinha}" data-acao="ficha" data-uid="${u.uid}">Ficha</button><button class="${btnLinha}" data-acao="rosto" data-uid="${u.uid}">Apagar rosto</button>` : ""}
          ${souEu ? "" : `<button class="${btnLinha}" data-acao="ativo" data-uid="${u.uid}">${u.ativo ? "Desativar" : "Reativar"}</button>`}
          ${u.papel !== "quiosque" && u.email ? `<button class="${btnLinha}" data-acao="senha" data-uid="${u.uid}">Trocar senha</button>` : ""}
        </div>
      </div>`;
    }).join("");
    lista.onclick = (ev) => {
      const b = ev.target.closest("button[data-acao]"); if (!b) return;
      const u = usuarios.find((x) => x.uid === b.dataset.uid);
      ({ editar: formUsuario, ficha: formFicha, ativo: alternarAtivo, senha: enviarTrocaSenha, rosto: apagarRosto })[b.dataset.acao](u);
    };
  } catch (e) { lista.textContent = erroAmigavel(e); }
}

function abrirDialogo(html) {
  const d = raiz.querySelector("#dlg");
  d.innerHTML = `<form method="dialog" class="p-5 space-y-3">${html}
    <p id="dmsg" class="text-sm text-red-700 min-h-[1.25rem]"></p>
    <div class="flex justify-end gap-2"><button value="cancelar" class="${btnLinha}" formnovalidate>Cancelar</button><button id="salvar" value="ok" class="${btnMarca}">Salvar</button></div></form>`;
  d.showModal();
  return d;
}

// ---------- criar / editar usuário ----------
function formUsuario(u) {
  const novo = !u, souEu = u?.uid === eu.uid;
  const opcoes = Object.entries(ROTULO).map(([k, v]) => `<option value="${k}" ${u?.papel === k ? "selected" : ""}>${v}</option>`).join("");
  const d = abrirDialogo(`
    <h3 class="font-titulo text-2xl text-marca">${novo ? "Novo usuário" : "Editar usuário"}</h3>
    <label class="block text-sm font-medium">Nome<input name="nome" class="${campo}" value="${esc(u?.nome || "")}" required maxlength="60"></label>
    <label class="block text-sm font-medium">E-mail<input name="email" type="email" class="${campo} ${novo ? "" : "bg-stone-100"}" value="${esc(u?.email || "")}" ${novo ? "required" : "disabled"}></label>
    ${novo ? "" : '<p class="text-xs text-stone-500 -mt-2">O e-mail não pode ser trocado aqui.</p>'}
    <label class="block text-sm font-medium">Perfil<select name="papel" class="${campo}" ${souEu ? "disabled" : ""}>${novo ? '<option value="">Escolha…</option>' : ""}${opcoes}</select></label>
    <p class="text-xs text-stone-500 -mt-2">Dono: tudo · Gerente: vê a equipe e bate ponto · Funcionário: bate ponto · Tablet: a conta do tablet da loja.</p>
    ${novo ? `<label class="block text-sm font-medium">Senha inicial
      <div class="flex gap-2"><input name="senha" class="${campo}" value="${gerarSenha()}" minlength="6" required><button type="button" id="gerar" class="${btnLinha} mt-1">Gerar</button></div></label>
      <p class="text-xs text-stone-500 -mt-2">Anote e passe para a pessoa. Depois ela pode trocar pelo “Esqueci minha senha”.</p>` : ""}`);
  d.querySelector("#gerar")?.addEventListener("click", () => { d.querySelector("[name=senha]").value = gerarSenha(); });
  d.querySelector("form").onsubmit = async (ev) => {
    if (ev.submitter?.value !== "ok") return;
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    const dados = { nome: (f.nome || "").trim(), email: (f.email || u?.email || "").trim().toLowerCase(), papel: souEu ? "admin" : f.papel, senha: f.senha };
    const erro = validarUsuario(dados, novo);
    const dmsg = d.querySelector("#dmsg");
    if (erro) { dmsg.textContent = erro; return; }
    d.querySelector("#salvar").disabled = true; dmsg.textContent = "Salvando…";
    try {
      if (novo) {
        const a2 = authSecundario();
        const { user } = await createUserWithEmailAndPassword(a2, dados.email, dados.senha);
        await signOut(a2);
        await setDoc(doc(db, "usuarios", user.uid), { nome: dados.nome, email: dados.email, papel: dados.papel, ativo: true, criadoPor: eu.uid, criadoEm: serverTimestamp() });
        aviso(`${dados.nome} criado. Senha inicial: ${dados.senha} (anote agora).`);
      } else {
        await updateDoc(doc(db, "usuarios", u.uid), { nome: dados.nome, papel: dados.papel, ativo: u.ativo === true, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
        aviso("Alterações salvas.");
      }
      d.close(); await carregar();
    } catch (e) {
      d.querySelector("#salvar").disabled = false;
      dmsg.textContent = e?.code === "auth/email-already-in-use"
        ? "Este e-mail já tem conta. Se a pessoa ficou cadastrada pela metade, apague-a em Firebase > Authentication e tente de novo."
        : e?.code === "auth/weak-password" ? "Senha fraca: use pelo menos 6 caracteres." : erroAmigavel(e);
    }
  };
}

async function alternarAtivo(u) {
  const acao = u.ativo ? "desativar" : "reativar";
  if (!confirm(`Deseja ${acao} ${u.nome}?${u.ativo ? "\n\nA pessoa não consegue mais entrar nem bater ponto. O histórico de ponto fica guardado." : ""}`)) return;
  try {
    await updateDoc(doc(db, "usuarios", u.uid), { nome: u.nome, papel: u.papel, ativo: !u.ativo, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
    aviso(`${u.nome} ${u.ativo ? "desativado" : "reativado"}.`); await carregar();
  } catch (e) { aviso(erroAmigavel(e), true); }
}

async function enviarTrocaSenha(u) {
  if (!confirm(`Enviar para ${u.email} um link para criar nova senha?`)) return;
  try { await sendPasswordResetEmail(auth, u.email); aviso(`Link enviado para ${u.email} (pode cair no spam).`); }
  catch (e) { aviso(erroAmigavel(e), true); }
}

// ---------- ficha do funcionário ----------
async function formFicha(u) {
  let f = {};
  try { const s = await getDoc(doc(db, "funcionarios", u.uid)); if (s.exists()) f = s.data(); } catch (e) { aviso(erroAmigavel(e), true); return; }
  const dias = f.dias || [];
  const d = abrirDialogo(`
    <h3 class="font-titulo text-2xl text-marca">Ficha · ${esc(u.nome)}</h3>
    <div class="grid grid-cols-2 gap-3">
      <label class="block text-sm font-medium">Cargo<input name="cargo" class="${campo}" value="${esc(f.cargo || "")}" maxlength="40"></label>
      <label class="block text-sm font-medium">Telefone<input name="telefone" class="${campo}" value="${esc(f.telefone || "")}" maxlength="20"></label>
      <label class="block text-sm font-medium">Admissão<input name="admissao" type="date" class="${campo}" value="${esc(f.admissao || "")}"></label>
      <label class="block text-sm font-medium">Jornada (h/dia)<input name="jornada" inputmode="decimal" class="${campo}" value="${f.jornada ?? ""}" placeholder="automática"></label>
      <label class="block text-sm font-medium">Entrada<input name="horaEntrada" type="time" class="${campo}" value="${esc(f.horaEntrada || "")}"></label>
      <label class="block text-sm font-medium">Saída<input name="horaSaida" type="time" class="${campo}" value="${esc(f.horaSaida || "")}"></label>
    </div>
    <p class="text-xs text-stone-500">Horário ainda não definido? Deixe entrada e saída vazias: a pessoa bate ponto normalmente, só não conta falta/atraso. Saída menor que a entrada = turno que passa da meia-noite.</p>
    <div class="text-sm font-medium">Dias de trabalho</div>
    <div class="flex gap-1 flex-wrap">${NOMES_DIAS.map((n, i) => `<label class="flex items-center gap-1 rounded-lg border px-2 py-1 text-sm"><input type="checkbox" name="dias" value="${i}" ${dias.includes(i) ? "checked" : ""}>${n}</label>`).join("")}</div>
    <label class="block text-sm font-medium">Observações<textarea name="obs" rows="2" class="${campo}" maxlength="500">${esc(f.obs || "")}</textarea></label>
    <p id="jinfo" class="text-xs text-stone-600"></p>`);
  const form = d.querySelector("form");
  const ler = () => normalizarFicha({ ...Object.fromEntries(new FormData(form)), dias: new FormData(form).getAll("dias") });
  const info = () => { const x = ler(); const j = jornadaHoras(x); d.querySelector("#jinfo").textContent = j ? `Jornada considerada: ${String(+j.toFixed(2)).replace(".", ",")} h por dia.` : ""; };
  form.oninput = info; info();
  form.onsubmit = async (ev) => {
    if (ev.submitter?.value !== "ok") return;
    ev.preventDefault();
    const x = ler(), erro = validarFicha(x), dmsg = d.querySelector("#dmsg");
    if (erro) { dmsg.textContent = erro; return; }
    try {
      await setDoc(doc(db, "funcionarios", u.uid), { ...x, nome: u.nome, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
      d.close(); aviso(`Ficha de ${u.nome} salva.`);
    } catch (e) { dmsg.textContent = erroAmigavel(e); }
  };
}

// ---------- apagar o cadastro do rosto (LGPD / redefinir) ----------
async function apagarRosto(u) {
  if (!confirm(`Apagar o cadastro do rosto de ${u.nome}?\n\nNo próximo ponto no tablet, a pessoa vai digitar a senha e poderá cadastrar de novo (ou usar só a senha).`)) return;
  try {
    await deleteDoc(doc(db, "biometria", u.uid));
    try { await updateDoc(doc(db, "consentimentos", u.uid), { cadastrada: false, resetadoPor: eu.uid, resetadoEm: serverTimestamp() }); } catch { /* sem termo registrado */ }
    aviso(`Cadastro do rosto de ${u.nome} apagado.`);
  } catch (e) { aviso(erroAmigavel(e), true); }
}
