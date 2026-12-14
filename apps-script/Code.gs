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
