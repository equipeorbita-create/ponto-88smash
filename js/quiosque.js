// Tablet de ponto (conta "quiosque").
// Fluxo: toca no nome -> reconhece o rosto (15 s) -> escolhe o tipo -> foto de evidência -> grava.
// Sem rosto cadastrado: senha -> termo (LGPD) -> cadastro do rosto (opcional) -> registra.
// Rosto não reconhecido / sem câmera: senha -> registra como "senha" (sem facial).
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, orderBy, limit, getDocs, getDoc, doc, setDoc, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { configurado, auth, db, usuarioAtual, sair, erroAmigavel } from "./firebase.js";
import { TIPOS_PONTO, proximosTipos, esperaBatida, horaLocal, diaLocal } from "./core/ponto.js";
import { LIMIAR, distancia, validoModelo, arred4 } from "./core/facial.js";
import { listaDoTablet, ultimoEfetivo, avaliarCadastro, carimbo, iniciais, TERMO_TEXTO, TERMO_VERSAO } from "./core/quiosque.js";
import { esc } from "./core/cadastro.js";
import { capturarFoto, enviarFoto, fotoConfigurada } from "./foto.js";
import { icone, ICONE_TIPO, abrirModal, confirmar } from "./ui/ui.js";
import { EMPRESA } from "./core/empresa.js";

const $ = (id) => document.getElementById(id);
const tela = $("tela"), video = $("video");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const btnG = "inline-flex items-center justify-center gap-3 rounded-2xl px-7 min-h-[64px] text-xl font-semibold transition active:scale-[.98] disabled:opacity-50";
const btnMarca = `${btnG} bg-marca text-white shadow-sm hover:bg-marca-escuro`;
const btnLinha = `${btnG} bg-white text-stone-800 ring-1 ring-inset ring-stone-300 hover:bg-stone-50`;

const TEMPO_PARADO = 40e3, TEMPO_FIM = 6e3, TEMPO_VERIFICAR = 15e3, TEMPO_CADASTRO = 25e3;
// biblioteca de rosto (@vladmandic/face-api 1.7.15, licença MIT) guardada no próprio site: não depende de outro servidor
const FACE_URL = new URL("../vendor/face-api/face-api.esm.js", import.meta.url).href;
const MODELOS = new URL("../vendor/face-api/model/", import.meta.url).href;

let tablet = null;      // perfil da conta do tablet
let pessoas = [];       // quem aparece na lista
let sess = null;        // pessoa em atendimento
let geracao = 0;        // cancela laços antigos quando volta ao início
let ultimoToque = Date.now();
let ocupado = false;    // gravando: não volta ao início no meio
let naLista = true;

// ---------- app secundário: confere a senha da pessoa sem deslogar o tablet ----------
let appP = null, authP = null, dbP = null;
function secundario() {
  if (!appP) {
    appP = getApps().find((a) => a.name === "pessoa") || initializeApp(firebaseConfig, "pessoa");
    authP = initializeAuth(appP, { persistence: inMemoryPersistence });
    dbP = getFirestore(appP);
  }
  return { authP, dbP };
}
const sairPessoa = () => (authP?.currentUser ? signOut(authP).catch(() => {}) : Promise.resolve());

// ---------- reconhecimento facial (carrega em segundo plano) ----------
let faceP = null;
function carregarFace() {
  faceP ||= (async () => {
    const fa = await import(FACE_URL);
    await Promise.all([
      fa.nets.tinyFaceDetector.loadFromUri(MODELOS),
      fa.nets.faceLandmark68Net.loadFromUri(MODELOS),
      fa.nets.faceRecognitionNet.loadFromUri(MODELOS),
    ]);
    return fa;
  })().catch((e) => { faceP = null; throw e; });
  return faceP;
}
async function lerRosto(fa) {
  const r = await fa.detectSingleFace(video, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptor();
  return r ? { descritor: r.descriptor, score: r.detection.score } : null;
}

// ---------- câmera ----------
let stream = null;
async function ligarCamera() {
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("sem_camera");
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = stream;
  await video.play();
}
function desligarCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; mostrarCamera(false); }
function mostrarCamera(sim, texto = "") { $("camBox").classList.toggle("hidden", !sim); $("camInfo").textContent = texto; }

// ---------- relógio, rede, tela ligada, inatividade ----------
function tic() {
  const agora = Date.now();
  $("relogio").textContent = horaLocal(agora);
  const dt = new Date(agora).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "long" });
  $("data").textContent = dt.charAt(0).toUpperCase() + dt.slice(1);
  const on = navigator.onLine;
  if ($("rede").dataset.on !== String(on)) {
    $("rede").dataset.on = String(on);
    $("rede").innerHTML = `${icone(on ? "wifi" : "semWifi", "w-5 h-5")}<span>${on ? "Online" : "Sem internet"}</span>`;
    $("rede").className = `hidden sm:flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-white/15 text-white" : "bg-red-600 text-white"}`;
  }
  if (!naLista && !ocupado && agora - ultimoToque > TEMPO_PARADO) inicio();
}
document.addEventListener("pointerdown", () => { ultimoToque = Date.now(); }, true);
let wake = null;
async function manterLigada() { try { wake = await navigator.wakeLock?.request("screen"); } catch { /* sem suporte */ } }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") manterLigada(); });
window.addEventListener("online", () => naLista && desenharLista());
window.addEventListener("offline", () => naLista && desenharLista());

// ---------- telas ----------
function mostrar(html) { tela.innerHTML = html; }
const COR_ICONE = { ok: "bg-green-100 text-green-800", erro: "bg-red-100 text-red-800", alerta: "bg-amber-100 text-amber-900", info: "bg-marca-50 text-marca" };
function mensagem(titulo, texto = "", botoes = "", ic = "", cor = "info") {
  mostrar(`<div class="mx-auto w-full max-w-2xl rounded-3xl bg-white p-8 text-center shadow-cartao ring-1 ring-stone-200">
    ${ic ? `<div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${COR_ICONE[cor]}">${icone(ic, "w-8 h-8")}</div>` : ""}
    <h2 class="text-3xl font-semibold text-stone-900">${titulo}</h2>
    ${texto ? `<p class="mt-3 text-xl text-stone-700">${texto}</p>` : ""}
    ${botoes ? `<div class="mt-7 flex flex-wrap justify-center gap-3">${botoes}</div>` : ""}</div>`);
}
const bVoltar = `<button class="${btnLinha}" data-a="voltar">${icone("esquerda", "w-6 h-6")}Voltar</button>`;
tela.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]"); if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (a === "voltar") inicio();
  else if (a === "pessoa") escolher(pessoas.find((p) => p.uid === b.dataset.uid));
  else if (a === "tentar") verificar();
  else if (a === "senha") telaSenha(false);
  else if (a === "tipo") registrar(b.dataset.tipo);
  else if (a === "aceito") cadastrar();
  else if (a === "recuso") { sairPessoa(); sess.metodo = "senha"; escolherTipo(); }
  else if (a === "recadastrar") cadastrar();
  else if (a === "atualizar") carregarPessoas();
});

function inicio() {
  geracao++; ocupado = false; naLista = true;
  sairPessoa(); desligarCamera(); sess = null;
  desenharLista();
}

function desenharLista() {
  naLista = true;
  if (!navigator.onLine) return mensagem("Sem internet", "O ponto só pode ser registrado com internet (para valer a hora oficial). Verifique o Wi-Fi.", `<button class="${btnLinha}" data-a="atualizar">Tentar de novo</button>`, "semWifi", "erro");
  if (!pessoas.length) return mensagem("Ninguém cadastrado", "O dono precisa cadastrar os funcionários na tela Usuários.", `<button class="${btnLinha}" data-a="atualizar">Atualizar lista</button>`, "equipe");
  mostrar(`<h2 class="mb-5 text-center text-2xl font-semibold text-stone-900">Toque no seu nome para registrar o ponto</h2>
  <div class="mx-auto flex w-full max-w-6xl flex-wrap justify-center gap-4">
    ${pessoas.map((p) => `<button data-a="pessoa" data-uid="${p.uid}" class="flex min-h-[160px] w-[calc(50%-0.5rem)] flex-col items-center justify-center gap-3 rounded-3xl bg-white p-5 sm:w-52 shadow-cartao ring-1 ring-stone-200 transition hover:ring-2 hover:ring-marca active:scale-[.98]">
      <span class="flex h-20 w-20 items-center justify-center rounded-full bg-marca font-titulo text-4xl tracking-wide text-white" aria-hidden="true">${esc(iniciais(p.nome))}</span>
      <span class="text-xl font-semibold leading-tight text-stone-900">${esc(p.nome)}</span></button>`).join("")}
  </div>
  <div class="mt-6 text-center"><button data-a="atualizar" class="inline-flex min-h-[48px] items-center gap-2 rounded-xl px-4 text-base font-medium text-marca hover:bg-marca-50">${icone("atualizar", "w-5 h-5")}Atualizar lista</button></div>`);
}

async function carregarPessoas() {
  mensagem("Carregando…");
  try { pessoas = listaDoTablet((await getDocs(collection(db, "usuarios"))).docs.map((d) => ({ uid: d.id, ...d.data() }))); desenharLista(); }
  catch (e) { mensagem("Erro ao carregar", esc(erroAmigavel(e)), `<button class="${btnLinha}" data-a="atualizar">Tentar de novo</button>`); }
}

// Último registro valendo (considera as edições dos donos)
async function buscarUltimo(uid) {
  const ms = (t) => (t?.toMillis ? t.toMillis() : null);
  const [rs, es] = await Promise.all([
    getDocs(query(collection(db, "ponto", uid, "registros"), orderBy("em", "desc"), limit(5))),
    getDocs(query(collection(db, "ponto_edicoes"), where("uid", "==", uid))),
  ]);
  const regs = rs.docs.map((d) => ({ id: d.id, tipo: d.data().tipo, ms: ms(d.data().em) ?? Date.now() }));
  const eds = es.docs.map((d) => { const x = d.data(); return { id: d.id, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
  return ultimoEfetivo(regs, eds);
}

// ---------- 1) tocou no nome ----------
async function escolher(p) {
  if (!p) return;
  const g = ++geracao; naLista = false; ultimoToque = Date.now();
  sess = { pessoa: p, ultimo: null, modelo: null, metodo: null, distancia: null };
  mensagem(`Olá, ${esc(p.nome.split(" ")[0])}!`, "Um instante…", "", "usuarios");
  try {
    const [bio, ultimo] = await Promise.all([getDoc(doc(db, "biometria", p.uid)), buscarUltimo(p.uid)]);
    if (g !== geracao) return;
    sess.ultimo = ultimo;
    const falta = esperaBatida(ultimo, Date.now());
    if (falta) return mensagem("Você acabou de registrar", `Último registro: <b>${TIPOS_PONTO[ultimo.tipo]}</b> às ${horaLocal(ultimo.ms)}. Para evitar registro duplicado, aguarde ${falta} segundos.`, bVoltar, "relogio", "alerta");
    const d = bio.exists() ? bio.data().descritor : null;
    if (validoModelo(d)) { sess.modelo = d; verificar(); }
    else telaSenha(true);
  } catch (e) { mensagem("Erro", esc(erroAmigavel(e)), bVoltar, "erro", "erro"); }
}

// ---------- 2) reconhecer o rosto ----------
async function verificar() {
  const g = ++geracao;
  mensagem("Olhe para a câmera", "Fique de frente, perto e com o rosto iluminado.", `<button class="${btnLinha}" data-a="senha">${icone("chave", "w-6 h-6")}Usar PIN</button>${bVoltar}`);
  mostrarCamera(true, "Ligando a câmera…");
  try { await ligarCamera(); } catch { if (g === geracao) { desligarCamera(); telaSenha(false, "Câmera indisponível. Use o seu PIN."); } return; }
  let fa;
  try { $("camInfo").textContent = "Preparando o reconhecimento…"; fa = await carregarFace(); }
  catch { if (g === geracao) telaSenha(false, "Não foi possível carregar o reconhecimento facial. Use o seu PIN."); return; }
  const fim = Date.now() + TEMPO_VERIFICAR;
  let melhor = Infinity;
  while (g === geracao && Date.now() < fim) {
    $("camInfo").textContent = `Procurando o seu rosto… ${Math.ceil((fim - Date.now()) / 1000)} s`;
    const r = await lerRosto(fa).catch(() => null);
    if (g !== geracao) return;
    if (r) {
      const dist = distancia(Array.from(r.descritor), sess.modelo);
      melhor = Math.min(melhor, dist);
      if (dist < LIMIAR) { sess.metodo = "facial"; sess.distancia = arred4(dist); $("camInfo").textContent = "✅ Reconhecido!"; return escolherTipo(); }
    }
    await espera(150);
  }
  if (g !== geracao) return;
  $("camInfo").textContent = melhor === Infinity ? "Nenhum rosto encontrado" : "Rosto não reconhecido";
  mensagem("Não reconheci", "Fique de frente, perto da câmera e com o rosto bem iluminado. Ou use o seu PIN.",
    `<button class="${btnMarca}" data-a="tentar">${icone("atualizar", "w-6 h-6")}Tentar de novo</button><button class="${btnLinha}" data-a="senha">${icone("chave", "w-6 h-6")}Usar PIN</button>${bVoltar}`, "rosto", "alerta");
}

// ---------- 3) PIN (alternativa ao rosto, e obrigatório para cadastrar o rosto) ----------
// Teclado numérico grande na tela (o PIN tem 6 números). "Usar teclado" serve para quem ainda tem senha antiga com letras.
function telaSenha(cadastro, aviso = "") {
  ++geracao;
  const p = sess.pessoa;
  let pin = "", modoTexto = false, enviando = false;
  const tecla = (rot, extra = "", aria = "") => `<button type="button" data-tecla="${rot}" ${aria ? `aria-label="${aria}"` : ""} class="flex min-h-[72px] items-center justify-center rounded-2xl bg-stone-100 text-3xl font-semibold text-stone-900 transition active:scale-95 active:bg-stone-200 ${extra}">${rot === "<" ? icone("esquerda", "w-7 h-7") : rot}</button>`;
  mostrar(`<form id="fSenha" class="mx-auto w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-cartao ring-1 ring-stone-200 sm:p-8" autocomplete="off">
    <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-marca font-titulo text-3xl tracking-wide text-white" aria-hidden="true">${esc(iniciais(p.nome))}</span>
    <h2 class="mt-3 text-2xl font-semibold text-stone-900">${esc(p.nome.split(" ")[0])}, digite seu PIN</h2>
    ${cadastro ? `<p class="mt-1 text-base text-stone-700">Você ainda não tem o rosto cadastrado. Depois do PIN, explicamos como funciona.</p>` : ""}
    ${aviso ? `<p class="mt-3 rounded-xl bg-amber-50 p-3 text-base text-amber-950">${esc(aviso)}</p>` : ""}
    <div id="pontos" class="mt-5 flex justify-center gap-3" aria-live="polite" aria-label="0 de 6 números digitados">${Array.from({ length: 6 }, () => '<span class="h-4 w-4 rounded-full border-2 border-stone-400"></span>').join("")}</div>
    <label for="senhaTexto" class="sr-only">Senha</label>
    <!-- campo de TEXTO com bolinhas (não é "password"): assim o Chrome não oferece salvar senha no tablet -->
    <input id="senhaTexto" type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-lpignore="true" data-1p-ignore style="-webkit-text-security: disc; text-security: disc" hidden class="mt-5 w-full rounded-2xl border-2 border-stone-300 px-4 py-4 text-center text-2xl focus:border-marca focus:outline-none focus:ring-4 focus:ring-marca/20" />
    <p id="sMsg" class="mt-3 min-h-[1.75rem] text-lg text-red-700" role="alert"></p>
    <div id="teclado" class="mt-2 grid grid-cols-3 gap-3">
      ${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => tecla(n)).join("")}
      <button type="button" data-a="voltar" class="flex min-h-[72px] items-center justify-center rounded-2xl text-base font-medium text-stone-700 active:bg-stone-100">Voltar</button>
      ${tecla("0")}${tecla("<", "", "Apagar")}
    </div>
    <div id="acoesTexto" hidden class="mt-4 flex flex-wrap justify-center gap-3"><button type="button" class="${btnLinha}" data-a="voltar">Voltar</button><button class="${btnMarca} min-w-[10rem]" id="sOk">Confirmar</button></div>
    <button type="button" id="modoTexto" class="mt-4 min-h-[44px] text-base font-medium text-marca underline">Minha senha antiga tem letras</button>
  </form>`);
  const pontos = () => {
    $("pontos").innerHTML = Array.from({ length: 6 }, (_, i) => `<span class="h-4 w-4 rounded-full ${i < pin.length ? "bg-marca" : "border-2 border-stone-400"}"></span>`).join("");
    $("pontos").setAttribute("aria-label", `${pin.length} de 6 números digitados`);
  };
  const conferir = async (segredo) => {
    if (enviando) return;
    enviando = true; $("sMsg").className = "mt-3 min-h-[1.75rem] text-lg text-stone-700"; $("sMsg").textContent = "Conferindo…";
    try {
      const { authP } = secundario();
      const cred = await signInWithEmailAndPassword(authP, p.email, segredo);
      if (cred.user.uid !== p.uid) throw { code: "auth/invalid-credential" };
      if (cadastro) return telaTermo(); // continua logado para gravar o rosto como a própria pessoa
      await sairPessoa();
      sess.metodo = "senha"; sess.distancia = null;
      escolherTipo();
    } catch (e) {
      enviando = false; pin = ""; pontos(); $("senhaTexto").value = "";
      $("sMsg").className = "mt-3 min-h-[1.75rem] text-lg text-red-700";
      $("sMsg").textContent = e?.code?.includes("invalid-credential") || e?.code?.includes("wrong-password") ? "PIN incorreto. Tente de novo." : erroAmigavel(e);
      $("pontos").animate?.([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }, { transform: "none" }], { duration: 250 });
    }
  };
  const digitar = (t) => {
    if (enviando) return;
    if (t === "<") pin = pin.slice(0, -1);
    else if (pin.length < 6) pin += t;
    pontos();
    if (pin.length === 6) conferir(pin);
  };
  $("teclado").addEventListener("click", (e) => { const b = e.target.closest("[data-tecla]"); if (b) digitar(b.dataset.tecla); });
  const teclaFisica = (e) => {
    if (!$("fSenha")) return document.removeEventListener("keydown", teclaFisica);
    if (modoTexto) return;
    if (/^\d$/.test(e.key)) digitar(e.key); else if (e.key === "Backspace") digitar("<");
  };
  document.addEventListener("keydown", teclaFisica);
  $("modoTexto").onclick = () => {
    modoTexto = !modoTexto;
    $("teclado").hidden = modoTexto; $("pontos").hidden = modoTexto; $("senhaTexto").hidden = !modoTexto; $("acoesTexto").hidden = !modoTexto;
    $("modoTexto").textContent = modoTexto ? "Usar o teclado de PIN" : "Minha senha antiga tem letras";
    if (modoTexto) $("senhaTexto").focus();
  };
  $("fSenha").onsubmit = (ev) => { ev.preventDefault(); if (modoTexto && $("senhaTexto").value) conferir($("senhaTexto").value); };
}

// ---------- 4) termo de consentimento ----------
function telaTermo() {
  mostrar(`<div class="mx-auto w-full max-w-3xl rounded-3xl bg-white p-8 shadow-cartao ring-1 ring-stone-200">
    <div class="flex items-center gap-3"><div class="flex h-12 w-12 items-center justify-center rounded-full bg-marca-50 text-marca">${icone("escudo", "w-7 h-7")}</div>
      <h2 class="text-2xl font-semibold text-stone-900">Ponto pelo rosto: termo de consentimento</h2></div>
    <ul class="mt-5 max-h-[45vh] list-disc space-y-2.5 overflow-y-auto pl-6 text-lg text-stone-800">${TERMO_TEXTO.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <div class="mt-7 flex flex-wrap justify-center gap-3">
      <button class="${btnLinha}" data-a="recuso">Não aceito (usar só o PIN)</button>
      <button class="${btnMarca}" data-a="aceito">${icone("ok", "w-6 h-6")}Aceito e quero cadastrar</button>
    </div></div>`);
}

// ---------- 5) cadastrar o rosto ----------
async function cadastrar() {
  const g = ++geracao;
  mensagem("Cadastro do rosto", "Fique parado, de frente, olhando para a câmera.", bVoltar, "rosto");
  mostrarCamera(true, "Ligando a câmera…");
  const pular = async (txt) => { await sairPessoa(); sess.metodo = "senha"; mensagem("Cadastro não concluído", esc(txt) + " Você pode registrar agora com o PIN.", `<button class="${btnMarca}" data-a="tipoSenha">Continuar</button>`, "alerta", "alerta"); tela.querySelector("[data-a=tipoSenha]").onclick = () => escolherTipo(); };
  try { await ligarCamera(); } catch { if (g === geracao) { desligarCamera(); pular("Câmera indisponível."); } return; }
  let fa;
  try { $("camInfo").textContent = "Preparando…"; fa = await carregarFace(); } catch { if (g === geracao) pular("Não carregou o reconhecimento facial."); return; }
  const amostras = [], fim = Date.now() + TEMPO_CADASTRO;
  let ultimaMs = 0;
  while (g === geracao && Date.now() < fim && amostras.length < 4) {
    $("camInfo").textContent = `Capturando ${amostras.length}/4… ${Math.ceil((fim - Date.now()) / 1000)} s`;
    const r = await lerRosto(fa).catch(() => null);
    if (g !== geracao) return;
    if (r && r.score >= 0.6 && Date.now() - ultimaMs > 600) { amostras.push(r); ultimaMs = Date.now(); }
    await espera(150);
  }
  if (g !== geracao) return;
  const res = avaliarCadastro(amostras);
  if (!res.ok) {
    $("camInfo").textContent = "Não deu certo";
    mensagem("Vamos tentar de novo?", esc(res.motivo), `<button class="${btnLinha}" data-a="recuso">Pular (usar PIN)</button><button class="${btnMarca}" data-a="recadastrar">${icone("atualizar", "w-6 h-6")}Tentar de novo</button>`, "rosto", "alerta");
    return;
  }
  $("camInfo").textContent = "Salvando…";
  try {
    const { dbP } = secundario(), uid = sess.pessoa.uid;
    await setDoc(doc(dbP, "biometria", uid), { descritor: res.modelo.map((x) => Number(x)), versao: 1, criadoEm: serverTimestamp() });
    await setDoc(doc(dbP, "consentimentos", uid), { aceito: true, cadastrada: true, versao: TERMO_VERSAO, metodo: "tablet", nome: sess.pessoa.nome, em: serverTimestamp() });
    await sairPessoa();
    if (g !== geracao) return;
    sess.metodo = "facial+senha"; sess.distancia = null; sess.modelo = res.modelo;
    $("camInfo").textContent = "✅ Rosto cadastrado!";
    escolherTipo("Rosto cadastrado! Nas próximas vezes, é só olhar para a câmera.");
  } catch (e) { if (g === geracao) pular(erroAmigavel(e)); }
}

// ---------- 6) escolher o tipo ----------
function escolherTipo(aviso = "") {
  ++geracao;
  const tipos = proximosTipos(sess.ultimo, Date.now());
  const ult = sess.ultimo ? `Último registro: ${TIPOS_PONTO[sess.ultimo.tipo]} em ${diaLocal(sess.ultimo.ms).split("-").reverse().join("/")} às ${horaLocal(sess.ultimo.ms)}` : "Primeiro registro";
  mostrar(`<div class="mx-auto w-full max-w-3xl rounded-3xl bg-white p-8 text-center shadow-cartao ring-1 ring-stone-200">
    ${aviso ? `<p class="mb-4 rounded-xl bg-green-50 p-3 text-lg text-green-900">${esc(aviso)}</p>` : ""}
    <span class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-marca font-titulo text-4xl tracking-wide text-white" aria-hidden="true">${esc(iniciais(sess.pessoa.nome))}</span>
    <h2 class="mt-3 text-3xl font-semibold text-stone-900">${esc(sess.pessoa.nome)}</h2>
    <p class="mt-1 text-lg text-stone-600">${ult}</p>
    ${sess.metodo === "senha" ? `<p class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-base font-medium text-amber-900 ring-1 ring-amber-200">${icone("chave", "w-4 h-4")}Registro sem facial (PIN)</p>` : sess.metodo ? `<p class="mt-2 inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-base font-medium text-green-900 ring-1 ring-green-200">${icone("ok", "w-4 h-4")}Rosto reconhecido</p>` : ""}
    <p class="mt-6 text-lg font-medium text-stone-800">O que você vai registrar?</p>
    <div class="mt-3 grid gap-3 ${tipos.length > 1 ? "sm:grid-cols-2" : ""}">
      ${tipos.map((t, i) => `<button data-a="tipo" data-tipo="${t}" class="${i === 0 ? btnMarca : btnLinha} min-h-[96px] text-2xl">${icone(ICONE_TIPO[t], "w-8 h-8")}${TIPOS_PONTO[t]}</button>`).join("")}
    </div>
    <div class="mt-5">${bVoltar}</div></div>`);
}

// ---------- 7) gravar ----------
async function registrar(tipo) {
  if (ocupado) return;
  if (!navigator.onLine) return mensagem("Sem internet", "Não foi possível registrar. Verifique o Wi-Fi e tente de novo.", bVoltar, "semWifi", "erro");
  ocupado = true;
  tela.querySelectorAll("button").forEach((b) => (b.disabled = true));
  const p = sess.pessoa, agora = Date.now();
  mensagem("Registrando…", `${TIPOS_PONTO[tipo]}`, "", "relogio");
  // foto de evidência (não trava o ponto se falhar)
  let foto = null, fotoInfo = null, fotoErro = fotoConfigurada() ? null : "nao_configurado";
  if (fotoConfigurada()) {
    try {
      if (!stream) { mostrarCamera(true, "Foto de conferência…"); await ligarCamera(); await espera(700); }
      mensagem("Registrando…", `${TIPOS_PONTO[tipo]} · enviando a foto de conferência…`, "", "camera");
      const capt = await capturarFoto(video, carimbo(p.nome, tipo, agora)); // comprimida (≈40 KB) + hash SHA-256
      const r = await enviarFoto({ idToken: await auth.currentUser.getIdToken(), foto: capt, nome: p.nome, tipo, dia: diaLocal(agora), hora: horaLocal(agora, true) });
      if (r?.ok) { foto = r.url; fotoInfo = { fotoId: r.id, fotoHash: r.hash || capt.hash, fotoBytes: capt.bytes, fotoMime: capt.mime }; }
      else { fotoErro = [r?.erro || "desconhecido", r?.recebido, r?.detalhe].filter(Boolean).join(" "); console.warn("foto não enviada", r); }
    } catch (e) { fotoErro = String(e?.message || e); console.warn("foto", e); }
  }
  try {
    // no banco vai só a referência da foto (id no Drive + hash + tamanho), nunca a imagem
    const ref = await addDoc(collection(db, "ponto", p.uid, "registros"), {
      tipo, em: serverTimestamp(), origem: "quiosque",
      metodo: sess.metodo, verificacao: sess.metodo, distancia: sess.distancia ?? null,
      foto, ...(fotoInfo || {}), semFoto: !foto, ...(fotoErro ? { fotoErro: String(fotoErro).slice(0, 200) } : {}), por: p.uid, porNome: p.nome, quiosque: tablet.uid,
    });
    desligarCamera();
    mostrar(`<div class="mx-auto w-full max-w-2xl overflow-hidden rounded-3xl bg-white text-center shadow-cartao ring-1 ring-stone-200">
      <div class="p-8">
        <div class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100 text-green-800">${icone("ok", "w-11 h-11")}</div>
        <h2 class="mt-4 text-3xl font-semibold text-stone-900">Registrado!</h2>
        <p class="mt-1 text-2xl text-stone-800">${esc(p.nome)}</p>
        <p class="mt-3 text-xl text-stone-700">${TIPOS_PONTO[tipo]} às</p>
        <p class="font-titulo text-7xl leading-none tracking-wide text-marca tabular-nums">${horaLocal(Date.now())}</p>
        ${sess.metodo === "senha" ? '<p class="mt-3 text-base text-stone-600">Registro sem facial (PIN)</p>' : ""}
        ${foto ? "" : `<p class="mt-3 rounded-xl bg-red-50 p-2 text-base text-red-800">Sem foto de conferência: ${esc(motivoFoto(fotoErro))}</p>`}
        <p class="mt-4 text-base text-stone-600">Comprovante: código <b class="font-mono">${ref.id.slice(0, 8)}</b> · veja em “Meu ponto” no celular</p>
      </div>
      <div class="h-2 bg-stone-100"><div class="h-2 bg-green-600" style="width:100%;transition:width ${TEMPO_FIM}ms linear" id="barraFim"></div></div>
    </div>`);
    requestAnimationFrame(() => requestAnimationFrame(() => { const bf = document.getElementById("barraFim"); if (bf) bf.style.width = "0%"; }));
    const g = geracao;
    setTimeout(() => { if (g === geracao) inicio(); }, TEMPO_FIM);
    ocupado = false;
  } catch (e) {
    ocupado = false;
    const txt = e?.code?.includes("permission-denied") ? "O registro foi recusado pelo sistema. Avise o dono (confira se as regras do Firestore foram publicadas)." : erroAmigavel(e);
    mensagem("Não registrado", esc(txt), `${bVoltar}<button class="${btnMarca}" data-a="tipo" data-tipo="${tipo}">Tentar de novo</button>`, "erro", "erro");
  }
}

// Motivo da foto não salva, em português (aparece na tela de "Registrado")
function motivoFoto(e = "") {
  e = String(e || "");
  if (e === "nao_configurado") return "endereço do script não configurado";
  if (e === "nao_autorizado") return "o script recusou: atualize o Code.gs (Fase 6) para ver o motivo exato";
  if (e.startsWith("uid_diferente")) return `o TABLET_UID nas propriedades do script está errado. O certo é: ${e.split(" ")[1] || "?"}`;
  if (e.startsWith("token_invalido")) return `a API_KEY nas propriedades do script está errada (${e.slice(15)})`;
  if (e === "faltam_propriedades") return "faltam propriedades no script (API_KEY, TABLET_UID ou PASTA_ID)";
  if (e === "demorou") return "o Google Drive demorou mais de 25 s";
  if (e === "pediu_login" || /Failed to fetch|NetworkError|Load failed/i.test(e)) return "o script não está público: em Implantar, use “Qualquer pessoa”";
  if (e === "sem_imagem") return "a câmera não estava pronta";
  if (/PASTA_ID|getFolderById|Folder|not found|não encontrad/i.test(e)) return "o script não achou a pasta: confira PASTA_ID";
  return e || "erro desconhecido";
}

// ---------- início ----------
$("sairTablet").onclick = async () => {
  if (await confirmar({ titulo: "Sair da conta do tablet?", texto: "Vai precisar da senha do tablet para entrar de novo.", ok: "Sair", perigo: true })) { inicio(); await sair(); location.replace("index.html"); }
};
$("avisoFoto").innerHTML = `${icone("camera", "w-5 h-5")}<span>Este tablet tira uma <b>foto de conferência</b> a cada registro, para todos.</span>`;
$("privTablet").onclick = () => abrirModal({
  titulo: "Como usamos seus dados", subtitulo: `${EMPRESA.razao} · CNPJ ${EMPRESA.cnpj}`,
  corpo: `<ul class="list-disc space-y-2 pl-5 text-base text-stone-800">${TERMO_TEXTO.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <p class="text-sm text-stone-600">O aviso completo está em “Aviso de privacidade”, na tela de entrada do sistema.</p>`,
  acoes: [{ valor: "cancelar", texto: "Entendi", classe: "btn-primario" }],
});

(async function iniciar() {
  if (!configurado) return location.replace("index.html");
  const r = await usuarioAtual();
  if (!r?.user || !r.perfil || r.perfil.ativo !== true) { if (r?.user) await sair(); return location.replace("index.html"); }
  if (r.perfil.papel !== "quiosque") return location.replace("app.html");
  tablet = r.perfil;
  tic(); setInterval(tic, 1000);
  manterLigada();
  await carregarPessoas();
  carregarFace().catch(() => {}); // já deixa o reconhecimento pronto
})().catch((e) => mensagem("Erro", esc(e.message || e)));
