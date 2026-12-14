/**
 * Ponto 88 Smash · fotos de evidência no Google Drive.
 * Recebe a foto do tablet, confere que veio MESMO da conta do tablet (pelo login do Firebase)
 * e salva numa pasta PRIVADA do Drive, separada por mês.
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   API_KEY    = apiKey do Firebase (a mesma do js/firebase-config.js)
 *   TABLET_UID = UID da conta do tablet (Firebase > Authentication)
 *   PASTA_ID   = ID da pasta do Drive (o código no fim do endereço da pasta)
 */

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var apiKey = prop('API_KEY'), tabletUid = prop('TABLET_UID');
    if (!apiKey || !tabletUid || !prop('PASTA_ID')) return saida({ ok: false, erro: 'faltam_propriedades' });

    // 1) Só aceita a conta do tablet
    var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(apiKey), {
      method: 'post', contentType: 'application/json',
      payload: JSON.stringify({ idToken: d.idToken }), muteHttpExceptions: true
    });
    var j = JSON.parse(r.getContentText());
    if (j.error) return saida({ ok: false, erro: 'token_invalido', detalhe: String(j.error.message || '') });
    var uid = j.users && j.users[0] && j.users[0].localId;
    if (!uid || uid !== tabletUid) return saida({ ok: false, erro: 'uid_diferente', recebido: uid || '' });

    // 2) Confere os dados
    if (typeof d.imagem !== 'string' || d.imagem.length > 2000000 || !/^[A-Za-z0-9+\/=]+$/.test(d.imagem)) return saida({ ok: false, erro: 'imagem_invalida' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dia || '') || !/^\d{2}:\d{2}(:\d{2})?$/.test(d.hora || '')) return saida({ ok: false, erro: 'data_invalida' });

    // 3) Salva em <pasta>/<AAAA-MM>/
    var pasta = pastaDoMes(DriveApp.getFolderById(prop('PASTA_ID')), d.dia.slice(0, 7));
    var nome = [d.dia, d.hora.replace(/:/g, 'h'), limpar(d.nome), limpar(d.tipo)].join('_') + '.jpg';
    var arq = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(d.imagem), 'image/jpeg', nome));
    return saida({ ok: true, id: arq.getId(), url: arq.getUrl() });
  } catch (err) {
    return saida({ ok: false, erro: String(err) });
  }
}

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

// Rode esta função UMA vez pelo editor (botão Executar) para dar as permissões de Drive e internet.
function autorizar() {
  var pasta = DriveApp.getFolderById(prop('PASTA_ID'));
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  Logger.log('OK! Pasta encontrada: ' + pasta.getName() + ' | TABLET_UID: ' + prop('TABLET_UID') + ' | API_KEY definida: ' + !!prop('API_KEY'));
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
