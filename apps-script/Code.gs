/**
 * Ponto 88 Smash · script do Google (fotos de conferência + PIN).
 *  - acao "foto" (padrão): recebe a foto do TABLET, confere a impressão digital (hash SHA-256) e salva numa pasta PRIVADA do Drive.
 *  - acao "ver": devolve fotos para o painel do DONO (perfil admin conferido no Firebase).
 *  - acao "redefinirPin": o DONO cria um PIN novo para quem esqueceu (o e-mail das pessoas é inventado).
 *  - acao "definirLogin": o DONO troca o login de alguém (ou o próprio) por um usuário curto (ex.: davi).
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   API_KEY    = apiKey do Firebase (a mesma do js/firebase-config.js)
 *   TABLET_UID = UID da conta do tablet (Firebase > Authentication)
 *   PASTA_ID   = ID da pasta do Drive (o código no fim do endereço da pasta)
 *   PROJECT_ID = projectId do Firebase (o mesmo do js/firebase-config.js)  <- novo
 */

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!prop('API_KEY') || !prop('TABLET_UID') || !prop('PASTA_ID')) return saida({ ok: false, erro: 'faltam_propriedades' });
    if (d.acao === 'ver') return saida(verFotos(d));
    if (d.acao === 'redefinirPin') return saida(redefinirPin(d));
    if (d.acao === 'definirLogin') return saida(definirLogin(d));
    return saida(salvarFoto(d));
  } catch (err) {
    return saida({ ok: false, erro: String(err) });
  }
}

// ---------- quem está chamando ----------
function uidDoToken(idToken) {
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(prop('API_KEY')), {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true
  });
  var j = JSON.parse(r.getContentText());
  if (j.error) return { erro: 'token_invalido', detalhe: String(j.error.message || '') };
  var uid = j.users && j.users[0] && j.users[0].localId;
  return uid ? { uid: uid } : { erro: 'token_invalido' };
}
// lê usuarios/{uid} no Firestore COM o login de quem chamou (as regras do Firestore continuam valendo)
function lerUsuario(uid, idToken) {
  var r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + prop('PROJECT_ID') + '/databases/(default)/documents/usuarios/' + encodeURIComponent(uid), {
    headers: { Authorization: 'Bearer ' + idToken }, muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return null;
  var f = JSON.parse(r.getContentText()).fields || {};
  return { papel: f.papel && f.papel.stringValue, ativo: f.ativo && f.ativo.booleanValue === true };
}
function exigirDono(d) {
  if (!prop('PROJECT_ID')) return { erro: 'faltam_propriedades', detalhe: 'PROJECT_ID' };
  var q = uidDoToken(d.idToken); if (q.erro) return q;
  var u = lerUsuario(q.uid, d.idToken);
  if (!u || u.papel !== 'admin' || !u.ativo) return { erro: 'sem_permissao' };
  return { uid: q.uid };
}

// ---------- 1) salvar a foto do tablet ----------
function salvarFoto(d) {
  var q = uidDoToken(d.idToken); if (q.erro) return { ok: false, erro: q.erro, detalhe: q.detalhe };
  if (q.uid !== prop('TABLET_UID')) return { ok: false, erro: 'uid_diferente', recebido: q.uid };
  if (typeof d.imagem !== 'string' || d.imagem.length > 2000000 || !/^[A-Za-z0-9+\/=]+$/.test(d.imagem)) return { ok: false, erro: 'imagem_invalida' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dia || '') || !/^\d{2}:\d{2}(:\d{2})?$/.test(d.hora || '')) return { ok: false, erro: 'data_invalida' };
  var mime = d.mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
  var bytes = Utilities.base64Decode(d.imagem);
  var hash = hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
  if (d.hash && String(d.hash).toLowerCase() !== hash) return { ok: false, erro: 'hash_diferente' }; // a foto chegou alterada
  var pasta = pastaDoMes(DriveApp.getFolderById(prop('PASTA_ID')), d.dia.slice(0, 7));
  var nome = [d.dia, d.hora.replace(/:/g, 'h'), limpar(d.nome), limpar(d.tipo), hash.slice(0, 12)].join('_') + (mime === 'image/webp' ? '.webp' : '.jpg');
  var arq = pasta.createFile(Utilities.newBlob(bytes, mime, nome));
  arq.setDescription('sha256:' + hash);
  return { ok: true, id: arq.getId(), url: arq.getUrl(), hash: hash, bytes: bytes.length };
}

// ---------- 2) mostrar fotos ao dono ----------
function verFotos(d) {
  var dono = exigirDono(d); if (dono.erro) return { ok: false, erro: dono.erro, detalhe: dono.detalhe };
  var ids = (d.fileIds || []).slice(0, 8), fotos = {};
  ids.forEach(function (id) {
    try {
      var arq = DriveApp.getFileById(String(id));
      if (!dentroDaPasta(arq)) { fotos[id] = { erro: 'fora_da_pasta' }; return; }
      var desc = String(arq.getDescription() || '');
      fotos[id] = { mime: arq.getMimeType(), base64: Utilities.base64Encode(arq.getBlob().getBytes()), hash: desc.indexOf('sha256:') === 0 ? desc.slice(7) : '' };
    } catch (err) { fotos[id] = { erro: 'nao_encontrada' }; }
  });
  return { ok: true, fotos: fotos };
}
function dentroDaPasta(arq) {
  var alvo = prop('PASTA_ID'), fila = [], it = arq.getParents();
  while (it.hasNext()) fila.push({ p: it.next(), n: 0 });
  while (fila.length) {
    var x = fila.shift();
    if (x.p.getId() === alvo) return true;
    if (x.n < 3) { var up = x.p.getParents(); while (up.hasNext()) fila.push({ p: up.next(), n: x.n + 1 }); }
  }
  return false;
}

// ---------- 3) dono redefine o PIN de alguém ----------
function redefinirPin(d) {
  var dono = exigirDono(d); if (dono.erro) return { ok: false, erro: dono.erro, detalhe: dono.detalhe };
  if (!/^\d{6}$/.test(String(d.pin || ''))) return { ok: false, erro: 'pin_invalido' };
  var alvo = lerUsuario(String(d.uidAlvo || ''), d.idToken);
  if (!alvo) return { ok: false, erro: 'usuario_nao_encontrado' };
  if (alvo.papel === 'quiosque') return { ok: false, erro: 'tablet_nao' };
  var projeto = prop('PROJECT_ID');
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + projeto + '/accounts:update', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': projeto },
    payload: JSON.stringify({ localId: String(d.uidAlvo), password: String(d.pin) })
  });
  if (r.getResponseCode() !== 200) return { ok: false, erro: 'falha_firebase', detalhe: r.getContentText().slice(0, 300) };
  return { ok: true };
}

// ---------- 4) dono troca o login (e-mail) de alguém por um usuário curto ----------
function definirLogin(d) {
  var dono = exigirDono(d); if (dono.erro) return { ok: false, erro: dono.erro, detalhe: dono.detalhe };
  var login = String(d.login || '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(login)) return { ok: false, erro: 'login_invalido' };
  if (!lerUsuario(String(d.uidAlvo || ''), d.idToken)) return { ok: false, erro: 'usuario_nao_encontrado' };
  var email = login + '@ponto88smash.app', projeto = prop('PROJECT_ID');
  var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + projeto + '/accounts:update', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': projeto },
    payload: JSON.stringify({ localId: String(d.uidAlvo), email: email })
  });
  var txt = r.getContentText();
  if (r.getResponseCode() !== 200) return { ok: false, erro: txt.indexOf('EMAIL_EXISTS') >= 0 ? 'login_em_uso' : 'falha_firebase', detalhe: txt.slice(0, 300) };
  return { ok: true, email: email };
}

function hex(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }

// Abrir o endereço no navegador mostra se está no ar
function doGet() { return saida({ ok: true, servico: 'fotos ponto 88 Smash' }); }

function pastaDoMes(raiz, mes) {
  var it = raiz.getFoldersByName(mes);
  return it.hasNext() ? it.next() : raiz.createFolder(mes);
}
// lê a propriedade ignorando espaços e aspas coladas por engano
function prop(nome) { return String(PropertiesService.getScriptProperties().getProperty(nome) || '').replace(/["'\s]/g, ''); }
function limpar(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40); }
function saida(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// Rode esta função pelo editor (botão Executar) para dar as permissões e conferir a configuração.
function autorizar() {
  var pasta = DriveApp.getFolderById(prop('PASTA_ID'));
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  Logger.log('Pasta: ' + pasta.getName() + ' | TABLET_UID: ' + prop('TABLET_UID') + ' | API_KEY: ' + (prop('API_KEY') ? 'ok' : 'FALTA') + ' | PROJECT_ID: ' + (prop('PROJECT_ID') || 'FALTA'));
  if (prop('PROJECT_ID')) { // testa se o script consegue redefinir PIN (sem mudar nada)
    var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + prop('PROJECT_ID') + '/accounts:lookup', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': prop('PROJECT_ID') },
      payload: JSON.stringify({ localId: ['teste-inexistente'] })
    });
    Logger.log(r.getResponseCode() === 200 ? 'OK! Redefinir PIN vai funcionar.' : 'Redefinir PIN ainda NÃO funciona (' + r.getResponseCode() + '): ' + r.getContentText().slice(0, 300));
  }
}

// ---------- prazo de guarda (LGPD) ----------
// As fotos são guardadas por 5 anos (prazo trabalhista, CF art. 7º, XXIX) e depois vão para a lixeira do Drive
// (que apaga de vez em 30 dias). Rode instalarLimpezaMensal() UMA vez para agendar a limpeza todo dia 1º.
var ANOS_GUARDA = 5;

function limparFotosAntigas() {
  var raiz = DriveApp.getFolderById(prop('PASTA_ID'));
  var hoje = new Date(), limite = (hoje.getFullYear() - ANOS_GUARDA) * 12 + hoje.getMonth(); // meses
  var it = raiz.getFolders(), apagadas = [];
  while (it.hasNext()) {
    var p = it.next(), m = /^(\d{4})-(\d{2})$/.exec(p.getName());
    if (!m) continue;
    if (Number(m[1]) * 12 + Number(m[2]) - 1 < limite) { p.setTrashed(true); apagadas.push(p.getName()); }
  }
  Logger.log(apagadas.length ? 'Pastas enviadas para a lixeira: ' + apagadas.join(', ') : 'Nenhuma pasta com mais de ' + ANOS_GUARDA + ' anos.');
}

function instalarLimpezaMensal() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'limparFotosAntigas') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('limparFotosAntigas').timeBased().onMonthDay(1).atHour(4).create();
  Logger.log('OK! Limpeza agendada para todo dia 1º, às 4h.');
}
