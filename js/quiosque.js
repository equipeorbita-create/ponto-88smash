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
import { tirarFoto, enviarFoto, fotoConfigurada } from "./foto.js";

const $ = (id) => document.getElementById(id);
const tela = $("tela"), video = $("video");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const btnG = "rounded-2xl px-6 py-5 text-2xl font-semibold shadow-sm active:scale-[.98] transition disabled:opacity-50";
const btnMarca = `${btnG} bg-marca text-creme`;
const btnLinha = `${btnG} bg-white border-2 border-marca text-marca`;

const TEMPO_PARADO = 40e3, TEMPO_FIM = 6e3, TEMPO_VERIFICAR = 15e3, TEMPO_CADASTRO = 25e3;
const FACE_VER = "1.7.15";
const FACE_URL = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FACE_VER}/dist/face-api.esm.js`;
const MODELOS = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FACE_VER}/model/`;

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
  $("data").textContent = new Date(agora).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", weekday: "long", day: "2-digit", month: "long" });
  const on = navigator.onLine;
  $("rede").textContent = on ? "online" : "SEM INTERNET";
  $("rede").className = `text-xs rounded-full px-2 py-1 ${on ? "bg-green-700/70" : "bg-red-600 font-bold"}`;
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
function mensagem(titulo, texto = "", botoes = "") {
  mostrar(`<div class="max-w-xl mx-auto text-center">
    <h2 class="font-titulo text-5xl text-marca tracking-wide">${titulo}</h2>
    ${texto ? `<p class="mt-3 text-xl text-stone-700">${texto}</p>` : ""}
    <div class="mt-6 flex flex-wrap gap-3 justify-center">${botoes}</div></div>`);
}
const bVoltar = `<button class="${btnLinha}" data-a="voltar">Voltar</button>`;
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
  if (!navigator.onLine) return mensagem("Sem internet", "O ponto só pode ser registrado com internet (para valer a hora oficial). Verifique o Wi-Fi.", `<button class="${btnLinha}" data-a="atualizar">Tentar de novo</button>`);
  if (!pessoas.length) return mensagem("Ninguém cadastrado", "O dono precisa cadastrar os funcionários na tela Usuários.", `<button class="${btnLinha}" data-a="atualizar">Atualizar lista</button>`);
  mostrar(`<div class="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
    ${pessoas.map((p) => `<button data-a="pessoa" data-uid="${p.uid}" class="rounded-2xl bg-white border border-creme-escuro shadow-sm p-4 flex flex-col items-center gap-2 active:scale-[.98]">
      <span class="w-16 h-16 rounded-full bg-marca text-creme flex items-center justify-center font-titulo text-3xl">${esc(iniciais(p.nome))}</span>
      <span class="text-xl font-semibold text-center leading-tight">${esc(p.nome)}</span></button>`).join("")}
  </div>
  <div class="text-center mt-6"><button data-a="atualizar" class="text-sm text-marca underline">Atualizar lista</button></div>`);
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
  mensagem(`Olá, ${esc(p.nome.split(" ")[0])}!`, "Um instante…");
  try {
    const [bio, ultimo] = await Promise.all([getDoc(doc(db, "biometria", p.uid)), buscarUltimo(p.uid)]);
    if (g !== geracao) return;
    sess.ultimo = ultimo;
    const falta = esperaBatida(ultimo, Date.now());
    if (falta) return mensagem("Você acabou de registrar", `Último registro: <b>${TIPOS_PONTO[ultimo.tipo]}</b> às ${horaLocal(ultimo.ms)}. Para evitar registro duplicado, aguarde ${falta} segundos.`, bVoltar);
    const d = bio.exists() ? bio.data().descritor : null;
    if (validoModelo(d)) { sess.modelo = d; verificar(); }
    else telaSenha(true);
  } catch (e) { mensagem("Erro", esc(erroAmigavel(e)), bVoltar); }
}

// ---------- 2) reconhecer o rosto ----------
async function verificar() {
  const g = ++geracao;
  mensagem("Olhe para a câmera", "", `<button class="${btnLinha}" data-a="senha">Usar senha</button>${bVoltar}`);
  mostrarCamera(true, "Ligando a câmera…");
  try { await ligarCamera(); } catch { if (g === geracao) { desligarCamera(); telaSenha(false, "Câmera indisponível. Use a sua senha."); } return; }
  let fa;
  try { $("camInfo").textContent = "Preparando o reconhecimento…"; fa = await carregarFace(); }
  catch { if (g === geracao) telaSenha(false, "Não foi possível carregar o reconhecimento facial. Use a sua senha."); return; }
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
  mensagem("Não reconheci", "Fique de frente, perto da câmera e com o rosto bem iluminado. Ou use a sua senha.",
    `<button class="${btnMarca}" data-a="tentar">Tentar de novo</button><button class="${btnLinha}" data-a="senha">Usar senha</button>${bVoltar}`);
}

// ---------- 3) senha (alternativa, e obrigatória para cadastrar o rosto) ----------
function telaSenha(cadastro, aviso = "") {
  ++geracao;
  const p = sess.pessoa;
  mostrar(`<form id="fSenha" class="max-w-md mx-auto text-center" autocomplete="off">
    <h2 class="font-titulo text-5xl text-marca tracking-wide">${esc(p.nome.split(" ")[0])}, digite sua senha</h2>
    ${cadastro ? `<p class="mt-2 text-lg text-stone-700">Você ainda não tem o rosto cadastrado. Depois da senha, vamos te explicar como funciona.</p>` : ""}
    ${aviso ? `<p class="mt-2 text-lg text-amber-800">${esc(aviso)}</p>` : ""}
    <input id="senha" type="password" autocomplete="off" class="mt-5 w-full rounded-2xl border-2 border-stone-300 px-4 py-4 text-2xl text-center focus:outline-none focus:border-marca" />
    <p id="sMsg" class="mt-2 text-lg text-red-700 min-h-[1.75rem]"></p>
    <div class="mt-3 flex gap-3 justify-center"><button class="${btnMarca}" id="sOk">Confirmar</button><button type="button" class="${btnLinha}" data-a="voltar">Voltar</button></div>
  </form>`);
  $("senha").focus();
  $("fSenha").onsubmit = async (ev) => {
    ev.preventDefault();
    const senha = $("senha").value;
    if (!senha) return;
    $("sOk").disabled = true; $("sMsg").textContent = "Conferindo…";
    try {
      const { authP } = secundario();
      const cred = await signInWithEmailAndPassword(authP, p.email, senha);
      if (cred.user.uid !== p.uid) throw { code: "auth/invalid-credential" };
      if (cadastro) return telaTermo(); // continua logado para gravar o rosto como a própria pessoa
      await sairPessoa();
      sess.metodo = "senha"; sess.distancia = null;
      escolherTipo();
    } catch (e) { $("sOk").disabled = false; $("sMsg").textContent = erroAmigavel(e); $("senha").value = ""; $("senha").focus(); }
  };
}

// ---------- 4) termo de consentimento ----------
function telaTermo() {
  mostrar(`<div class="max-w-2xl mx-auto bg-white rounded-2xl border border-creme-escuro p-6">
    <h2 class="font-titulo text-4xl text-marca tracking-wide">Ponto pelo rosto: termo de consentimento</h2>
    <ul class="mt-3 space-y-2 text-lg list-disc pl-5">${TERMO_TEXTO.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
    <div class="mt-6 flex flex-wrap gap-3 justify-center">
      <button class="${btnMarca}" data-a="aceito">Aceito e quero cadastrar</button>
      <button class="${btnLinha}" data-a="recuso">Não aceito (usar só senha)</button>
    </div></div>`);
}

// ---------- 5) cadastrar o rosto ----------
async function cadastrar() {
  const g = ++geracao;
  mensagem("Cadastro do rosto", "Fique parado, de frente, olhando para a câmera.", bVoltar);
  mostrarCamera(true, "Ligando a câmera…");
  const pular = async (txt) => { await sairPessoa(); sess.metodo = "senha"; mensagem("Cadastro não concluído", esc(txt) + " Você pode registrar agora com a senha.", `<button class="${btnMarca}" data-a="tipoSenha">Continuar</button>`); tela.querySelector("[data-a=tipoSenha]").onclick = () => escolherTipo(); };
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
    mostrar(""); mensagem("Vamos tentar de novo?", esc(res.motivo), `<button class="${btnMarca}" data-a="recadastrar">Tentar de novo</button><button class="${btnLinha}" data-a="recuso">Pular (usar senha)</button>`);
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
  mostrar(`<div class="max-w-2xl mx-auto text-center">
    ${aviso ? `<p class="text-lg text-green-800 mb-2">${esc(aviso)}</p>` : ""}
    <h2 class="font-titulo text-5xl text-marca tracking-wide">${esc(sess.pessoa.nome)}</h2>
    <p class="text-stone-600">${ult}${sess.metodo === "senha" ? " · <b>registro sem facial</b>" : ""}</p>
    <div class="mt-6 grid gap-3 ${tipos.length > 1 ? "sm:grid-cols-2" : ""}">
      ${tipos.map((t, i) => `<button data-a="tipo" data-tipo="${t}" class="${i === 0 ? btnMarca : btnLinha} py-8 text-3xl">${TIPOS_PONTO[t]}</button>`).join("")}
    </div>
    <div class="mt-4">${bVoltar}</div></div>`);
}

// ---------- 7) gravar ----------
async function registrar(tipo) {
  if (ocupado) return;
  if (!navigator.onLine) return mensagem("Sem internet", "Não foi possível registrar. Verifique o Wi-Fi e tente de novo.", bVoltar);
  ocupado = true;
  tela.querySelectorAll("button").forEach((b) => (b.disabled = true));
  const p = sess.pessoa, agora = Date.now();
  mensagem("Registrando…", `${TIPOS_PONTO[tipo]}`);
  // foto de evidência (não trava o ponto se falhar)
  let foto = null, fotoErro = fotoConfigurada() ? null : "nao_configurado";
  if (fotoConfigurada()) {
    try {
      if (!stream) { mostrarCamera(true, "Foto de conferência…"); await ligarCamera(); await espera(700); }
      mensagem("Registrando…", `${TIPOS_PONTO[tipo]} · enviando a foto de conferência…`);
      const base64 = tirarFoto(video, carimbo(p.nome, tipo, agora));
      const r = await enviarFoto({ idToken: await auth.currentUser.getIdToken(), base64, nome: p.nome, tipo, dia: diaLocal(agora), hora: horaLocal(agora, true) });
      if (r?.ok) foto = r.url; else { fotoErro = [r?.erro || "desconhecido", r?.recebido, r?.detalhe].filter(Boolean).join(" "); console.warn("foto não enviada", r); }
    } catch (e) { fotoErro = String(e?.message || e); console.warn("foto", e); }
  }
  try {
    const ref = await addDoc(collection(db, "ponto", p.uid, "registros"), {
      tipo, em: serverTimestamp(), origem: "quiosque",
      metodo: sess.metodo, verificacao: sess.metodo, distancia: sess.distancia ?? null,
      foto, semFoto: !foto, ...(fotoErro ? { fotoErro: String(fotoErro).slice(0, 200) } : {}), por: p.uid, porNome: p.nome, quiosque: tablet.uid,
    });
    desligarCamera();
    mensagem("✅ Registrado!", `<b>${esc(p.nome)}</b><br>${TIPOS_PONTO[tipo]} às <b>${horaLocal(Date.now())}</b>${sess.metodo === "senha" ? "<br><span class='text-base text-stone-500'>(registro sem facial)</span>" : ""}${foto ? "" : `<br><span class='text-base text-red-700'>(sem foto de conferência: ${esc(motivoFoto(fotoErro))})</span>`}<br><span class='text-sm text-stone-500'>Comprovante: código ${ref.id.slice(0, 8)} · veja em “Meu ponto” no celular</span>`);
    const g = geracao;
    setTimeout(() => { if (g === geracao) inicio(); }, TEMPO_FIM);
    ocupado = false;
  } catch (e) {
    ocupado = false;
    const txt = e?.code?.includes("permission-denied") ? "O registro foi recusado pelo sistema. Avise o dono (confira se as regras do Firestore foram publicadas)." : erroAmigavel(e);
    mensagem("Não registrado", esc(txt), `<button class="${btnMarca}" data-a="tipo" data-tipo="${tipo}">Tentar de novo</button>${bVoltar}`);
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
$("sairTablet").onclick = async () => { if (confirm("Sair da conta do tablet? Vai precisar da senha do tablet para entrar de novo.")) { inicio(); await sair(); location.replace("index.html"); } };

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
