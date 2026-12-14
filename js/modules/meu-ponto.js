// Tela "Meu ponto" (funcionário e gerente). O ponto do dia a dia é batido no TABLET da loja;
// aqui a pessoa pode registrar pelo celular (se os donos permitirem), pedir ajuste, ver o histórico,
// os comprovantes e cuidar da própria privacidade (termo e cadastro facial).
import { collection, query, where, orderBy, limit, getDocs, getDoc, doc, addDoc, updateDoc, deleteDoc, setDoc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db, erroAmigavel } from "../firebase.js";
import { TIPOS_PONTO, proximosTipos, esperaBatida, situacao, horaLocal, diaLocal } from "../core/ponto.js";
import { ultimoEfetivo, TERMO_VERSAO, TERMO_TEXTO } from "../core/quiosque.js";
import { mesesDisponiveis, nomeMes, janelaMes, montarMes, validarAjuste, STATUS_AJUSTE, MAX_DIAS_AJUSTE } from "../core/historico.js";
import { analisarLegal, feriadosDoMes, textoComprovante } from "../core/legal.js";
import { esc } from "../core/cadastro.js";
import { carregarEmpresa } from "./dados-equipe.js";
import { icone, ICONE_TIPO, toast, abrirModal, confirmar, esqueleto, vazio, erroBloco, ativarTeclado } from "../ui/ui.js";
import { listaDias, kpisMes } from "../ui/dias.js";

const ms = (t) => (t?.toMillis ? t.toMillis() : null);
const dataBR = (d) => d.split("-").reverse().join("/");
const SIT = { fora: ["Fora do turno", "selo-neutro"], trabalhando: ["Trabalhando", "selo-ok"], intervalo: ["Em intervalo", "selo-info"], esquecido: ["Turno anterior sem saída", "selo-alerta"] };
const SELO_AJ = { pendente: "selo-alerta", aprovado: "selo-ok", recusado: "selo-erro" };

let raiz, eu, empresa = null, regsDoMes = [], mesAtualSel = null;

export async function montar(el, perfil) {
  raiz = el; eu = perfil;
  mesAtualSel = mesesDisponiveis(Date.now())[0];
  raiz.innerHTML = `<div class="space-y-4">
      <div id="agora">${esqueleto(1, "h-40")}</div>
      <div id="privacidade"></div>
      <div id="ajuste">${esqueleto(1, "h-20")}</div>
      <div id="historico">${esqueleto(1, "h-64")}</div>
    </div>`;
  empresa = await carregarEmpresa().catch(() => ({ feriados: [] }));
  await Promise.all([desenharAgora(), desenharAjustes(), desenharPrivacidade()]);
  desenharHistorico(mesAtualSel);
}

// ---------- registrar agora ----------
async function buscarUltimo() {
  const [rs, es] = await Promise.all([
    getDocs(query(collection(db, "ponto", eu.uid, "registros"), orderBy("em", "desc"), limit(5))),
    getDocs(query(collection(db, "ponto_edicoes"), where("uid", "==", eu.uid))),
  ]);
  const regs = rs.docs.map((d) => ({ id: d.id, tipo: d.data().tipo, ms: ms(d.data().em) ?? Date.now() }));
  const eds = es.docs.map((d) => { const x = d.data(); return { id: d.id, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
  return ultimoEfetivo(regs, eds);
}

async function desenharAgora() {
  const box = raiz.querySelector("#agora");
  try {
    const [ultimo, cfg] = await Promise.all([buscarUltimo(), getDoc(doc(db, "config", "ponto"))]);
    const permitido = !cfg.exists() || cfg.data().permitirCelular !== false;
    const agora = Date.now(), sit = situacao(ultimo, agora), falta = esperaBatida(ultimo, agora), tipos = proximosTipos(ultimo, agora);
    const ult = ultimo ? `Último registro: <b>${TIPOS_PONTO[ultimo.tipo]}</b> em ${dataBR(diaLocal(ultimo.ms))} às <b>${horaLocal(ultimo.ms)}</b>` : "Você ainda não tem registros.";
    let acoes;
    if (!permitido) acoes = `<div class="aviso-neutro mt-4">${icone("cadeado")}<div>O ponto pelo celular está <b>desligado</b> pelos donos. Registre no <b>tablet da loja</b>.</div></div>`;
    else if (falta) acoes = `<div class="aviso-info mt-4">${icone("relogio")}<div class="flex-1">Você acabou de registrar. Para evitar duplicado, aguarde <b>${falta} s</b>.</div><button id="recarregar" class="btn-secundario btn-pequeno">Atualizar</button></div>`;
    else acoes = `<div class="mt-4 grid gap-2 ${tipos.length > 1 ? "sm:grid-cols-2" : ""}">${tipos.map((t, i) => `<button data-tipo="${t}" class="${i === 0 ? "btn-primario" : "btn-secundario"} min-h-[56px] text-base">${icone(ICONE_TIPO[t])}${TIPOS_PONTO[t]}</button>`).join("")}</div>`;
    box.innerHTML = `<section class="cartao" aria-labelledby="t-registrar"><div class="cartao-corpo">
      <div class="flex flex-wrap items-center gap-2"><h2 id="t-registrar" class="titulo-secao flex-1">Registrar ponto</h2><span class="${SIT[sit][1]}">${SIT[sit][0]}</span></div>
      <p class="mt-1 text-sm text-stone-600">${ult}</p>
      ${acoes}
      <p class="mt-3 flex items-center gap-1.5 text-xs text-stone-600">${icone("info", "w-4 h-4")}O ponto do dia a dia é batido no tablet da loja.${permitido ? " Use o celular só quando precisar." : ""}</p>
    </div></section>`;
    box.querySelector("#recarregar")?.addEventListener("click", () => desenharAgora());
    box.querySelectorAll("[data-tipo]").forEach((b) => (b.onclick = () => registrar(b.dataset.tipo, b)));
  } catch (e) { box.innerHTML = erroBloco(erroAmigavel(e)); }
}

async function registrar(tipo, botao) {
  if (!navigator.onLine) return toast("Sem internet. O ponto só é registrado com internet.", "erro");
  if (!(await confirmar({ titulo: `Registrar ${TIPOS_PONTO[tipo].toLowerCase()}?`, texto: `Horário: agora (${horaLocal(Date.now())}). A hora oficial é a do servidor.`, ok: "Registrar" }))) return;
  botao.disabled = true;
  try {
    const ref = await addDoc(collection(db, "ponto", eu.uid, "registros"), {
      tipo, em: serverTimestamp(), origem: "ponto", metodo: "celular", verificacao: "login", por: eu.uid, porNome: eu.nome, semFoto: true,
    });
    toast(`${TIPOS_PONTO[tipo]} registrada às ${horaLocal(Date.now())}. Comprovante: ${ref.id.slice(0, 8)}`);
    await desenharAgora();
    desenharHistorico(mesAtualSel);
  } catch (e) {
    botao.disabled = false;
    toast(e?.code?.includes("permission-denied") ? "Registro recusado: o ponto pelo celular pode ter sido desligado. Atualize a página." : erroAmigavel(e), "erro", 6000);
  }
}

// ---------- privacidade (LGPD) ----------
async function desenharPrivacidade() {
  const box = raiz.querySelector("#privacidade");
  try {
    const [bio, cons] = await Promise.all([getDoc(doc(db, "biometria", eu.uid)), getDoc(doc(db, "consentimentos", eu.uid))]);
    const temRosto = bio.exists(), c = cons.exists() ? cons.data() : null;
    const termoAntigo = temRosto && c && c.versao !== TERMO_VERSAO;
    box.innerHTML = `<section class="cartao" aria-labelledby="t-priv"><div class="cartao-corpo flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="flex min-w-0 flex-1 items-start gap-3">
        <div class="rounded-lg bg-stone-100 p-2 text-stone-700">${icone("escudo")}</div>
        <div class="min-w-0">
          <h2 id="t-priv" class="font-semibold">Privacidade</h2>
          <p class="text-sm text-stone-600">Cadastro facial: ${temRosto ? '<b class="text-green-800">ativo</b>' : "<b>não cadastrado</b> (você usa senha no tablet)"}</p>
          <a href="privacidade.html" class="text-sm font-medium text-marca underline">Aviso de privacidade</a>
        </div>
      </div>
      <div class="flex flex-wrap gap-2">
        ${termoAntigo ? '<button id="verTermo" class="btn-primario btn-pequeno flex-1 sm:flex-none">Ler termo atualizado</button>' : ""}
        ${temRosto ? '<button id="revogar" class="btn-perigo btn-pequeno flex-1 sm:flex-none">Revogar cadastro facial</button>' : ""}
      </div>
    </div>${termoAntigo ? `<div class="px-4 pb-4 sm:px-5"><div class="aviso-info">${icone("info")}<div>Atualizamos o termo do ponto pelo rosto com mais informações (empresa, contato, prazo de guarda). Leia e confirme, ou revogue se preferir usar só a senha.</div></div></div>` : ""}</section>`;
    box.querySelector("#verTermo")?.addEventListener("click", () => abrirModal({
      titulo: "Termo do ponto pelo rosto (atualizado)",
      corpo: `<ul class="list-disc space-y-2 pl-5 text-sm text-stone-800">${TERMO_TEXTO.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`,
      acoes: [{ valor: "cancelar", texto: "Agora não" }, { valor: "ok", texto: "Li e concordo", classe: "btn-primario" }],
      aoEnviar: async () => {
        await setDoc(doc(db, "consentimentos", eu.uid), { aceito: true, cadastrada: true, versao: TERMO_VERSAO, metodo: "celular", nome: eu.nome, em: serverTimestamp() }, { merge: true });
        toast("Obrigado! Termo confirmado."); desenharPrivacidade();
      },
    }));
    box.querySelector("#revogar")?.addEventListener("click", async () => {
      if (!(await confirmar({ titulo: "Revogar o cadastro facial?", texto: "O código do seu rosto será apagado agora. No tablet, você passa a usar a sua senha. Os seus registros de ponto continuam guardados (a empresa é obrigada por lei).", ok: "Revogar e apagar", perigo: true }))) return;
      try {
        await deleteDoc(doc(db, "biometria", eu.uid));
        await updateDoc(doc(db, "consentimentos", eu.uid), { cadastrada: false, revogadoEm: serverTimestamp() }).catch(() => {});
        toast("Cadastro facial apagado."); desenharPrivacidade();
      } catch (e) { toast(erroAmigavel(e), "erro", 6000); }
    });
  } catch (e) { box.innerHTML = ""; console.warn(e); }
}

// ---------- pedir ajuste ----------
let ajustes = [];
async function desenharAjustes() {
  const box = raiz.querySelector("#ajuste");
  try {
    const s = await getDocs(query(collection(db, "ajustes_ponto"), where("uid", "==", eu.uid)));
    ajustes = s.docs.map((d) => ({ id: d.id, ...d.data(), ms: ms(d.data().em), criadoMs: ms(d.data().criadoEm) || Date.now() })).sort((a, b) => b.criadoMs - a.criadoMs);
  } catch (e) { box.innerHTML = erroBloco(erroAmigavel(e)); return; }
  const lista = ajustes.slice(0, 8).map((a) => `<li class="flex items-start gap-3 py-2.5">
      <span class="${SELO_AJ[a.status] || "selo-neutro"} mt-0.5">${STATUS_AJUSTE[a.status] || a.status}</span>
      <div class="min-w-0 text-sm"><div><b>${TIPOS_PONTO[a.tipo] || a.tipo}</b> em ${a.ms ? `${dataBR(diaLocal(a.ms))} às ${horaLocal(a.ms)}` : "?"}</div>
      <div class="text-stone-600">“${esc(a.justificativa)}”${a.decididoPorNome ? ` · decidido por ${esc(a.decididoPorNome)}` : ""}</div></div></li>`).join("");
  box.innerHTML = `<section class="cartao" aria-labelledby="t-ajuste"><div class="cartao-corpo">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="min-w-0 flex-1"><h2 id="t-ajuste" class="titulo-secao">Esqueci de bater</h2><p class="subtitulo">Peça aos donos para lançar um registro que faltou (até ${MAX_DIAS_AJUSTE} dias atrás).</p></div>
      <button id="pedir" class="btn-secundario">${icone("mais", "w-4 h-4")}Pedir ajuste</button>
    </div>
    ${ajustes.length ? `<h3 class="mt-4 text-sm font-semibold text-stone-800">Meus pedidos</h3><ul class="divide-y divide-stone-100">${lista}</ul>` : ""}
  </div></section>`;
  box.querySelector("#pedir").onclick = formAjuste;
}

function formAjuste() {
  const hoje = diaLocal(Date.now());
  abrirModal({
    titulo: "Pedir ajuste de ponto", subtitulo: "Um dono vai aprovar ou recusar.",
    corpo: `<label class="rotulo">O que faltou<select name="tipo" class="campo" required><option value="">Escolha…</option>${Object.entries(TIPOS_PONTO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <div class="grid grid-cols-2 gap-3"><label class="rotulo">Dia<input name="dia" type="date" max="${hoje}" value="${hoje}" class="campo" required></label>
      <label class="rotulo">Hora<input name="hora" type="time" class="campo" required></label></div>
      <label class="rotulo">Motivo<input name="justificativa" maxlength="200" class="campo" placeholder="Ex.: esqueci de bater a saída" required></label>`,
    acoes: [{ valor: "cancelar", texto: "Cancelar" }, { valor: "ok", texto: "Enviar pedido", classe: "btn-primario" }],
    aoEnviar: async (form) => {
      const f = Object.fromEntries(new FormData(form));
      const v = validarAjuste(f, Date.now(), ajustes);
      if (v.erro) return v.erro;
      await addDoc(collection(db, "ajustes_ponto"), { uid: eu.uid, nome: eu.nome, tipo: f.tipo, dia: f.dia, em: Timestamp.fromMillis(v.ms), justificativa: v.justificativa, status: "pendente", criadoEm: serverTimestamp() });
      toast("Pedido enviado. Aguarde a decisão do dono.");
      desenharAjustes();
    },
  });
}

// ---------- histórico do mês ----------
async function desenharHistorico(mes) {
  mesAtualSel = mes;
  const box = raiz.querySelector("#historico");
  const opcoes = mesesDisponiveis(Date.now()).map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${nomeMes(m)}</option>`).join("");
  box.innerHTML = `<section class="cartao" aria-labelledby="t-hist">
    <div class="cartao-cabeca"><h2 id="t-hist" class="titulo-secao flex-1">Meu histórico</h2>
      <label class="sr-only" for="mesHist">Mês</label><select id="mesHist" class="seletor">${opcoes}</select></div>
    <div id="hConteudo" class="cartao-corpo">${esqueleto(4)}</div></section>`;
  box.querySelector("#mesHist").onchange = (e) => desenharHistorico(e.target.value);
  const alvo = box.querySelector("#hConteudo");
  try {
    const { ini, fim } = janelaMes(mes);
    const [rs, es, fs, fi] = await Promise.all([
      getDocs(query(collection(db, "ponto", eu.uid, "registros"), where("em", ">=", Timestamp.fromMillis(ini)), where("em", "<", Timestamp.fromMillis(fim)), orderBy("em"))),
      getDocs(query(collection(db, "ponto_edicoes"), where("uid", "==", eu.uid))),
      getDocs(query(collection(db, "folgas"), where("uid", "==", eu.uid))),
      getDoc(doc(db, "funcionarios", eu.uid)),
    ]);
    if (mesAtualSel !== mes) return;
    const registros = rs.docs.map((d) => { const x = d.data(); return { id: d.id, tipo: x.tipo, ms: ms(x.em), origem: x.origem, metodo: x.metodo }; });
    const edicoes = es.docs.map((d) => { const x = d.data(); return { id: d.id, acao: x.acao, registroId: x.registroId, tipo: x.tipo, emNovo: ms(x.emNovo), motivo: x.motivo, porNome: x.porNome, ms: ms(x.em) || 0 }; });
    const r = analisarLegal(montarMes({ registros, edicoes, folgas: fs.docs.map((d) => d.data()), ficha: fi.exists() ? fi.data() : {}, mes, agoraMs: Date.now() }), feriadosDoMes(mes, empresa?.feriados));
    regsDoMes = r.dias.flatMap((d) => d.turnos.flatMap((t) => t.regs));
    const lista = listaDias(r, { comprovante: true });
    alvo.innerHTML = `${kpisMes(r)}
      <div class="mt-4">${lista || vazio({ icone: "calendario", titulo: "Nenhum registro neste mês" })}</div>
      ${lista ? `<p class="mt-3 flex items-center gap-1.5 text-xs text-stone-600">${icone("documento", "w-4 h-4")}Toque num horário para ver o comprovante. Correções dos donos aparecem em azul, com o motivo.</p>` : ""}`;
    alvo.querySelectorAll("[data-comp]").forEach((b) => (b.onclick = (ev) => { if (!ev.target.closest("a")) comprovante(regsDoMes.find((x) => x.id === b.dataset.comp)); }));
    ativarTeclado(alvo);
  } catch (e) { alvo.innerHTML = erroBloco(erroAmigavel(e)); }
}

// ---------- comprovante ----------
function comprovante(r) {
  if (!r) return;
  const texto = r.incluido
    ? `Registro incluído pelo dono (${r.editadoPorNome || "-"}).\nMotivo: ${r.motivoEdicao || "-"}\n${TIPOS_PONTO[r.tipo]} em ${dataBR(diaLocal(r.ms))} às ${horaLocal(r.ms)}.`
    : textoComprovante({ empresa, nome: eu.nome, tipoNome: TIPOS_PONTO[r.tipo], ms: r.msOriginal ?? r.ms, id: r.id, origem: r.origem, metodo: r.metodo })
      + (r.editado ? `\n\nCorrigido pelo dono para ${TIPOS_PONTO[r.tipo]} às ${horaLocal(r.ms)} (${dataBR(diaLocal(r.ms))}). Motivo: ${r.motivoEdicao || "-"}` : "");
  const d = abrirModal({
    titulo: "Comprovante de registro",
    corpo: `<pre class="whitespace-pre-wrap rounded-xl bg-stone-50 p-4 font-mono text-sm text-stone-900 ring-1 ring-inset ring-stone-200">${esc(texto)}</pre>
      <div class="flex flex-wrap gap-2">${navigator.share ? `<button type="button" id="cShare" class="btn-secundario">${icone("compartilhar", "w-4 h-4")}Compartilhar</button>` : ""}
      <button type="button" id="cCopiar" class="btn-secundario">${icone("copiar", "w-4 h-4")}Copiar</button></div>`,
    acoes: [{ valor: "cancelar", texto: "Fechar", classe: "btn-primario" }],
  });
  d.querySelector("#cCopiar").onclick = async () => { try { await navigator.clipboard.writeText(texto); toast("Comprovante copiado."); } catch { toast("Não foi possível copiar.", "erro"); } };
  d.querySelector("#cShare")?.addEventListener("click", () => navigator.share({ title: "Comprovante de ponto", text: texto }).catch(() => {}));
}
