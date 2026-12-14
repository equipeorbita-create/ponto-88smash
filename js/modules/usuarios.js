// Tela "Usuários" (só donos): pessoas, conta do tablet, fichas, cadastro facial e a chave "ponto pelo celular".
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeAuth, inMemoryPersistence, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";
import { db, auth, PAPEIS, erroAmigavel } from "../firebase.js";
import { validarUsuario, validarFicha, normalizarFicha, ordenarUsuarios, gerarSenha, esc, BATEM_PONTO } from "../core/cadastro.js";
import { iniciais } from "../core/quiosque.js";
import { NOMES_DIAS } from "../core/rotinas.js";
import { escalaSemanal, duracaoHoras, hm } from "../core/escala.js";
import { icone, toast, abrirModal, confirmar, esqueleto, vazio, erroBloco } from "../ui/ui.js";

// App Firebase "secundário": cria a conta da pessoa sem deslogar o dono.
let authSec = null;
function authSecundario() {
  if (authSec) return authSec;
  const app2 = getApps().find((a) => a.name === "cadastro") || initializeApp(firebaseConfig, "cadastro");
  authSec = initializeAuth(app2, { persistence: inMemoryPersistence });
  return authSec;
}

const ROTULO = { ...PAPEIS, admin: "Dono" };
const SELO_PAPEL = { admin: "selo-marca", gerente: "selo-info", funcionario: "selo-neutro", quiosque: "selo-neutro" };
let raiz, eu, usuarios = [], comRosto = new Set();

export async function montar(el, perfil) {
  raiz = el; eu = perfil;
  raiz.innerHTML = `<div class="space-y-4">
    <div id="cfg">${esqueleto(1, "h-20")}</div>
    <section class="cartao" aria-labelledby="t-usuarios">
      <div class="cartao-cabeca flex-col items-stretch sm:flex-row sm:items-center">
        <div class="min-w-0 flex-1"><h2 id="t-usuarios" class="titulo-secao">Pessoas e acessos</h2><p class="subtitulo">Donos, gerente, funcionários e a conta do tablet da loja.</p></div>
        <button id="novo" class="btn-primario">${icone("mais", "w-4 h-4")}Novo usuário</button>
      </div>
      <div id="lista" class="cartao-corpo">${esqueleto(4, "h-16")}</div>
    </section></div>`;
  raiz.querySelector("#novo").onclick = () => formUsuario(null);
  await Promise.all([carregarConfig(), carregar()]);
}

// ---------- chave do celular ----------
async function carregarConfig() {
  const box = raiz.querySelector("#cfg");
  try {
    const s = await getDoc(doc(db, "config", "ponto"));
    const permitido = !s.exists() || s.data().permitirCelular !== false;
    box.innerHTML = `<section class="cartao"><div class="cartao-corpo flex items-center gap-4">
      <div class="rounded-lg bg-stone-100 p-2 text-stone-700">${icone("relogio")}</div>
      <div class="min-w-0 flex-1">
        <h2 class="font-semibold" id="t-celular">Ponto pelo celular</h2>
        <p class="text-sm text-stone-600">${permitido ? "Ligado: funcionários também podem registrar pelo celular." : "Desligado: o ponto vale só no tablet da loja."}</p>
      </div>
      <button id="celular" role="switch" aria-checked="${permitido}" aria-labelledby="t-celular"
        class="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${permitido ? "bg-marca" : "bg-stone-300"}">
        <span class="inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${permitido ? "translate-x-7" : "translate-x-1"}"></span>
      </button></div></section>`;
    box.querySelector("#celular").onclick = async () => {
      try {
        await setDoc(doc(db, "config", "ponto"), { permitirCelular: !permitido, alteradoPor: eu.uid, alteradoEm: serverTimestamp() }, { merge: true });
        toast(permitido ? "Ponto pelo celular desligado." : "Ponto pelo celular ligado."); carregarConfig();
      } catch (e) { toast(erroAmigavel(e), "erro"); }
    };
  } catch (e) { box.innerHTML = erroBloco(erroAmigavel(e)); }
}

// ---------- lista ----------
async function carregar() {
  const lista = raiz.querySelector("#lista");
  try {
    const [s, bios] = await Promise.all([getDocs(collection(db, "usuarios")), lerRostos()]);
    usuarios = ordenarUsuarios(s.docs.map((d) => ({ uid: d.id, ...d.data() })));
    comRosto = bios;
    if (!usuarios.length) { lista.innerHTML = vazio({ icone: "usuarios", titulo: "Nenhum usuário" }); return; }
    lista.innerHTML = `<ul class="divide-y divide-stone-100">${usuarios.map((u) => {
      const souEu = u.uid === eu.uid, bate = BATEM_PONTO.includes(u.papel);
      return `<li class="flex flex-wrap items-center gap-3 py-3 ${u.ativo ? "" : "opacity-70"}">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${u.ativo ? "bg-marca-50 text-marca-escuro" : "bg-stone-100 text-stone-600"} text-sm font-semibold" aria-hidden="true">${u.papel === "quiosque" ? icone("camera", "w-5 h-5") : esc(iniciais(u.nome))}</span>
        <div class="min-w-0 flex-1 basis-48">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="font-semibold">${esc(u.nome)}</span>${souEu ? '<span class="text-xs text-stone-600">(você)</span>' : ""}
            <span class="${SELO_PAPEL[u.papel] || "selo-neutro"}">${esc(ROTULO[u.papel] || u.papel)}</span>
            ${u.ativo ? "" : '<span class="selo-neutro">Desativado</span>'}
            ${bate && comRosto.has(u.uid) ? `<span class="selo-ok">${icone("rosto", "w-3.5 h-3.5")}Rosto cadastrado</span>` : ""}</div>
          <div class="truncate text-sm text-stone-600">${esc(u.email || "")}</div>
        </div>
        <div class="flex flex-wrap gap-2">
          ${bate ? `<button class="btn-secundario btn-pequeno" data-acao="ficha" data-uid="${u.uid}">${icone("documento", "w-4 h-4")}Ficha</button>` : ""}
          <button class="btn-secundario btn-pequeno" data-acao="editar" data-uid="${u.uid}">${icone("lapis", "w-4 h-4")}Editar</button>
          ${souEu ? "" : `<details class="relative">
            <summary class="btn-secundario btn-pequeno list-none cursor-pointer" aria-label="Mais ações para ${esc(u.nome)}">Mais</summary>
            <div class="absolute right-0 z-10 mt-1 w-56 rounded-xl border border-stone-200 bg-white p-1 shadow-elevado">
              ${u.papel !== "quiosque" && u.email ? `<button class="btn-discreto w-full justify-start text-stone-800" data-acao="senha" data-uid="${u.uid}">${icone("chave", "w-4 h-4")}Enviar troca de senha</button>` : ""}
              ${bate && comRosto.has(u.uid) ? `<button class="btn-discreto w-full justify-start text-stone-800" data-acao="rosto" data-uid="${u.uid}">${icone("rosto", "w-4 h-4")}Apagar rosto</button>` : ""}
              <button class="btn-discreto w-full justify-start ${u.ativo ? "text-red-700" : "text-stone-800"}" data-acao="ativo" data-uid="${u.uid}">${icone(u.ativo ? "cadeado" : "ok", "w-4 h-4")}${u.ativo ? "Desativar acesso" : "Reativar acesso"}</button>
            </div></details>`}
        </div></li>`;
    }).join("")}</ul>`;
    lista.onclick = (ev) => {
      const b = ev.target.closest("button[data-acao]"); if (!b) return;
      b.closest("details")?.removeAttribute("open");
      const u = usuarios.find((x) => x.uid === b.dataset.uid);
      ({ editar: formUsuario, ficha: formFicha, ativo: alternarAtivo, senha: enviarTrocaSenha, rosto: apagarRosto })[b.dataset.acao](u);
    };
  } catch (e) { lista.innerHTML = erroBloco(erroAmigavel(e)); }
}
async function lerRostos() {
  // usa o termo (consentimentos), que os donos podem ler; a biometria em si só o tablet e a própria pessoa leem
  try { return new Set((await getDocs(collection(db, "consentimentos"))).docs.filter((d) => d.data().cadastrada === true).map((d) => d.id)); } catch { return new Set(); }
}

// ---------- criar / editar usuário ----------
function formUsuario(u) {
  const novo = !u, souEu = u?.uid === eu.uid;
  const opcoes = Object.entries(ROTULO).map(([k, v]) => `<option value="${k}" ${u?.papel === k ? "selected" : ""}>${v}</option>`).join("");
  const d = abrirModal({
    titulo: novo ? "Novo usuário" : "Editar usuário", subtitulo: novo ? "A pessoa entra com este e-mail e a senha inicial." : esc(u.email || ""),
    corpo: `<label class="rotulo">Nome<input name="nome" class="campo" value="${esc(u?.nome || "")}" required maxlength="60" autocomplete="off"></label>
      ${novo ? `<label class="rotulo">E-mail<input name="email" type="email" class="campo" required autocomplete="off"></label>` : ""}
      <label class="rotulo">Perfil<select name="papel" class="campo" ${souEu ? "disabled" : ""}>${novo ? '<option value="">Escolha…</option>' : ""}${opcoes}</select>
        <span class="ajuda block font-normal">Dono: tudo · Gerente: vê a equipe e bate ponto · Funcionário: bate ponto · Tablet: a conta do tablet da loja.</span></label>
      ${novo ? `<label class="rotulo">Senha inicial
        <div class="flex gap-2"><input name="senha" class="campo font-mono" value="${gerarSenha()}" minlength="6" required autocomplete="off"><button type="button" id="gerar" class="btn-secundario mt-1">Gerar</button></div>
        <span class="ajuda block font-normal">Anote e passe para a pessoa. Depois ela mesma troca dentro do sistema, no botão “Trocar senha” (ícone de chave). Para o tablet, use uma senha forte e guarde bem.</span></label>` : ""}`,
    acoes: [{ valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: novo ? "Criar usuário" : "Salvar", classe: "btn-primario" }],
    aoEnviar: async (form) => {
      const f = Object.fromEntries(new FormData(form));
      const dados = { nome: (f.nome || "").trim(), email: (f.email || u?.email || "").trim().toLowerCase(), papel: souEu ? "admin" : f.papel, senha: f.senha };
      const erro = validarUsuario(dados, novo);
      if (erro) return erro;
      try {
        if (novo) {
          const a2 = authSecundario();
          const { user } = await createUserWithEmailAndPassword(a2, dados.email, dados.senha);
          await signOut(a2);
          await setDoc(doc(db, "usuarios", user.uid), { nome: dados.nome, email: dados.email, papel: dados.papel, ativo: true, criadoPor: eu.uid, criadoEm: serverTimestamp() });
          senhaCriada(dados);
        } else {
          await updateDoc(doc(db, "usuarios", u.uid), { nome: dados.nome, papel: dados.papel, ativo: u.ativo === true, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
          toast("Alterações salvas.");
        }
        carregar();
      } catch (e) {
        if (e?.code === "auth/email-already-in-use") return "Este e-mail já tem conta. Se a pessoa ficou cadastrada pela metade, apague-a em Firebase › Authentication e tente de novo.";
        if (e?.code === "auth/weak-password") return "Senha fraca: use pelo menos 6 caracteres.";
        return erroAmigavel(e);
      }
    },
  });
  d.querySelector("#gerar")?.addEventListener("click", () => { d.querySelector("[name=senha]").value = gerarSenha(); });
}

// Mostra a senha inicial numa janela própria (o toast some rápido demais)
function senhaCriada(dados) {
  abrirModal({
    titulo: `${esc(dados.nome)} foi criado`,
    corpo: `<div class="aviso-ok">${icone("ok")}<div>Anote e entregue à pessoa. Esta senha não será mostrada de novo. No primeiro acesso, peça para ela trocar no botão “Trocar senha” (ícone de chave).</div></div>
      <dl class="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm"><dt class="text-stone-600">E-mail</dt><dd class="font-medium break-all">${esc(dados.email)}</dd>
      <dt class="text-stone-600">Senha</dt><dd class="font-mono text-lg font-semibold">${esc(dados.senha)}</dd></dl>`,
    acoes: [{ valor: "cancelar", texto: "Anotei", classe: "btn-primario" }],
  });
}

async function alternarAtivo(u) {
  const desativar = u.ativo;
  const ok = await confirmar({
    titulo: desativar ? `Desativar ${esc(u.nome)}?` : `Reativar ${esc(u.nome)}?`,
    texto: desativar ? "A pessoa não consegue mais entrar nem bater ponto. Os registros de ponto ficam guardados (5 anos, por lei). O cadastro do rosto é apagado, pois deixa de ser necessário." : "A pessoa volta a entrar e bater ponto. Se usar o rosto, vai precisar cadastrar de novo no tablet.",
    ok: desativar ? "Desativar" : "Reativar", perigo: desativar,
  });
  if (!ok) return;
  try {
    await updateDoc(doc(db, "usuarios", u.uid), { nome: u.nome, papel: u.papel, ativo: !u.ativo, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
    if (desativar && BATEM_PONTO.includes(u.papel)) await apagarRostoDe(u.uid).catch(() => {});
    toast(`${u.nome} ${desativar ? "desativado" : "reativado"}.`); carregar();
  } catch (e) { toast(erroAmigavel(e), "erro"); }
}

async function enviarTrocaSenha(u) {
  if (!(await confirmar({ titulo: "Enviar troca de senha?", texto: `Um link para criar nova senha será enviado para <b>${esc(u.email)}</b>.`, ok: "Enviar" }))) return;
  try { await sendPasswordResetEmail(auth, u.email); toast(`Link enviado para ${u.email} (pode cair no spam).`); }
  catch (e) { toast(erroAmigavel(e), "erro"); }
}

// ---------- apagar o cadastro do rosto (LGPD) ----------
async function apagarRostoDe(uid) {
  await deleteDoc(doc(db, "biometria", uid));
  try { await updateDoc(doc(db, "consentimentos", uid), { cadastrada: false, resetadoPor: eu.uid, resetadoEm: serverTimestamp() }); } catch { /* sem termo registrado */ }
}
async function apagarRosto(u) {
  if (!(await confirmar({ titulo: `Apagar o rosto de ${esc(u.nome)}?`, texto: "No próximo ponto no tablet, a pessoa digita a senha e pode cadastrar de novo (ou usar só a senha).", ok: "Apagar rosto", perigo: true }))) return;
  try { await apagarRostoDe(u.uid); toast(`Cadastro do rosto de ${u.nome} apagado.`); carregar(); } catch (e) { toast(erroAmigavel(e), "erro"); }
}

// ---------- ficha do funcionário ----------
async function formFicha(u) {
  let f = {};
  try { const s = await getDoc(doc(db, "funcionarios", u.uid)); if (s.exists()) f = s.data(); } catch (e) { toast(erroAmigavel(e), "erro"); return; }
  const sem = escalaSemanal(f), ordem = [1, 2, 3, 4, 5, 6, 0];
  const linhaDia = (i) => `<div class="grid grid-cols-[4.5rem,1fr,1fr] items-center gap-2" data-linha="${i}">
      <label class="relative"><input type="checkbox" name="t${i}" ${sem[i] ? "checked" : ""} class="peer sr-only" aria-label="Trabalha ${NOMES_DIAS[i]}">
        <span class="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-stone-300 text-sm font-semibold text-stone-700 peer-checked:border-marca peer-checked:bg-marca peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-marca">${NOMES_DIAS[i]}</span></label>
      <label class="sr-only" for="e${i}">Entrada ${NOMES_DIAS[i]}</label><input id="e${i}" name="e${i}" type="time" value="${sem[i]?.entrada || ""}" class="campo mt-0">
      <label class="sr-only" for="s${i}">Saída ${NOMES_DIAS[i]}</label><input id="s${i}" name="s${i}" type="time" value="${sem[i]?.saida || ""}" class="campo mt-0">
      <p class="col-span-3 -mt-1 text-xs text-stone-600" data-info="${i}"></p></div>`;
  const d = abrirModal({
    titulo: `Ficha · ${esc(u.nome)}`, subtitulo: "Horário de cada dia da semana. Usado para faltas, atrasos e horas extras.",
    largura: "sm:w-[min(40rem,calc(100vw-2rem))]",
    corpo: `<div class="grid grid-cols-1 gap-3 xs:grid-cols-2">
        <label class="rotulo">Cargo<input name="cargo" class="campo" value="${esc(f.cargo || "")}" maxlength="40"></label>
        <label class="rotulo">Telefone<input name="telefone" type="tel" class="campo" value="${esc(f.telefone || "")}" maxlength="20"></label>
        <label class="rotulo">Admissão<input name="admissao" type="date" class="campo" value="${esc(f.admissao || "")}"></label>
        <label class="rotulo">Jornada fixa (h/dia) <span class="font-normal text-stone-600">opcional</span><input name="jornada" inputmode="decimal" class="campo" value="${f.jornada ?? ""}" placeholder="usa o horário de cada dia"></label>
      </div>
      <fieldset class="space-y-2"><legend class="rotulo">Escala da semana</legend>
        <div class="grid grid-cols-[4.5rem,1fr,1fr] gap-2 text-xs font-medium text-stone-600"><span>Dia</span><span>Entrada</span><span>Saída</span></div>
        ${ordem.map(linhaDia).join("")}
        <button type="button" id="copiar" class="btn-discreto -ml-3">${icone("copiar", "w-4 h-4")}Usar o horário do 1º dia marcado em todos os marcados</button>
      </fieldset>
      <p class="ajuda">Dia desmarcado = folga fixa. Saída menor que a entrada = turno que passa da meia-noite. Para mudar só um dia específico (ex.: um sábado), use Equipe › Escala.</p>
      <label class="rotulo">Observações<textarea name="obs" rows="2" class="campo" maxlength="500">${esc(f.obs || "")}</textarea></label>`,
    acoes: [{ valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: "Salvar ficha", classe: "btn-primario" }],
    aoEnviar: async (form) => {
      const x = ler(form), erro = validarFicha(x);
      if (erro) return erro;
      await setDoc(doc(db, "funcionarios", u.uid), { ...x, nome: u.nome, alteradoPor: eu.uid, alteradoEm: serverTimestamp() });
      toast(`Ficha de ${u.nome} salva.`);
    },
  });
  const form = d.querySelector("form");
  const ler = (fm) => {
    const fd = new FormData(fm), escala = {};
    for (let i = 0; i < 7; i++) escala[i] = fd.get(`t${i}`) ? { entrada: fd.get(`e${i}`) || "", saida: fd.get(`s${i}`) || "" } : null;
    return normalizarFicha({ ...Object.fromEntries(fd), escala });
  };
  const info = () => {
    const x = ler(form);
    for (let i = 0; i < 7; i++) {
      const di = x.escala[i], p = d.querySelector(`[data-info="${i}"]`), linha = d.querySelector(`[data-linha="${i}"]`);
      linha.querySelectorAll("input[type=time]").forEach((el) => { el.disabled = !di; });
      p.textContent = di && hm(di.entrada) && hm(di.saida) && di.entrada !== di.saida ? `${String(+(x.jornada || duracaoHoras(di.entrada, di.saida)).toFixed(2)).replace(".", ",")} h${di.saida <= di.entrada ? " · passa da meia-noite" : ""}` : "";
      p.hidden = !p.textContent;
    }
  };
  d.querySelector("#copiar").onclick = () => {
    const marcados = [1, 2, 3, 4, 5, 6, 0].filter((i) => form.querySelector(`[name=t${i}]`).checked);
    if (!marcados.length) return;
    const e = form.querySelector(`[name=e${marcados[0]}]`).value, s2 = form.querySelector(`[name=s${marcados[0]}]`).value;
    marcados.forEach((i) => { form.querySelector(`[name=e${i}]`).value = e; form.querySelector(`[name=s${i}]`).value = s2; });
    info();
  };
  form.addEventListener("input", info); form.addEventListener("change", info); info();
}
