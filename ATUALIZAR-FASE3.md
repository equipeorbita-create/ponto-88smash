# Ponto 88 Smash · Fase 3 (tablet de ponto)

**O que esta fase entrega:** a tela do tablet (`ponto.html`):
- toque no nome → o tablet **reconhece o rosto** (15 s) → aparecem os botões do próximo registro;
- não reconheceu ou está sem câmera → **senha** (o registro fica marcado "sem facial");
- primeira vez → senha → **termo de consentimento (LGPD)** → cadastro do rosto. A pessoa pode recusar e usar só a senha;
- **bloqueia batida repetida** em menos de 45 segundos;
- tira **foto de conferência** com nome, tipo e hora e guarda no seu Google Drive, em pasta privada;
- exige internet, mantém a tela ligada e volta para a lista após 40 s parado (ou 6 s depois de registrar).

Também: a tela de login agora **mostra um aviso** se o sistema não carregar, em vez de só recarregar.

> Os arquivos já foram enviados ao GitHub. Você **não** precisa subir nada.

---

## Parte A: publicar as regras ⚠️ (mudaram)
Firebase > Firestore Database > **Regras** > apague tudo > cole o `firestore.rules` do GitHub > **Publicar**.
(Mudança: o tablet passa a ler as edições dos donos, para saber o último registro valendo.)

## Parte B: fotos no Google Drive (15 minutos, uma vez só)
Sem esta parte, o ponto funciona normalmente, só que **sem foto** de conferência.

1. **Pasta:** no Google Drive da loja, crie a pasta `Ponto 88 Smash - Fotos` e **não compartilhe** com ninguém.
   Abra a pasta e copie o código do endereço, depois de `/folders/` (ex.: `1AbC...xyz`). Esse é o **PASTA_ID**.
2. **Script:** acesse https://script.google.com > **Novo projeto**. Clique em "Projeto sem título" e renomeie para `Fotos Ponto 88 Smash`.
   Apague o que estiver escrito, cole o conteúdo de `apps-script/Code.gs` (no GitHub) e clique em 💾 Salvar.
3. **Propriedades:** clique na ⚙️ (Configurações do projeto) > lá embaixo, **Adicionar propriedade do script**. Adicione 3:
   | Propriedade | Valor |
   |---|---|
   | `API_KEY` | o `apiKey` do seu `js/firebase-config.js` |
   | `TABLET_UID` | Firebase > Authentication > copie o **UID** da conta do tablet |
   | `PASTA_ID` | o código da pasta (passo 1) |
4. **Autorizar:** volte ao editor (`< >`). No menu de cima, escolha a função **autorizar** > **Executar** > Revisar permissões > escolha a conta > **Avançado > Acessar (não seguro)** > Permitir.
   Embaixo deve aparecer: `OK! Pasta encontrada…`
5. **Publicar o script:** **Implantar > Nova implantação** > ⚙️ ao lado de "Tipo" > **App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - **Implantar** > copie o **URL do app da Web** (termina em `/exec`).
6. **Me mande esse endereço** que eu coloco no sistema e envio ao GitHub.
   (Pode ficar público: o script só aceita fotos enviadas pela conta do tablet.)

> Se um dia o `Code.gs` mudar: Implantar > Gerenciar implantações > ✏️ > Versão: **Nova versão** > Implantar (o endereço continua o mesmo).

## Parte C: preparar o tablet
1. No tablet, abra o **Chrome** e acesse `https://equipeorbita-create.github.io/ponto-88smash/`.
2. Entre com a **conta do tablet**. Deve abrir a tela com a lista de nomes.
3. Quando pedir, **permita a câmera**.
4. Menu ⋮ do Chrome > **Adicionar à tela inicial**: o ponto vira um ícone de app.
5. Deixe o tablet no carregador. Nas configurações do Android, aumente o tempo para a tela apagar (o sistema também tenta mantê-la ligada).

## Parte D: testar (com um funcionário de teste)
1. Toque no nome. Como ele ainda não tem rosto: **senha** > **Aceito** > fique parado olhando a câmera > deve aparecer "Rosto cadastrado!" > toque em **Entrada** > "✅ Registrado!".
2. Toque no nome de novo logo em seguida: deve pedir para **aguardar** (proteção contra duplicado).
3. Depois de 45 segundos, toque no nome: deve **reconhecer o rosto** e mostrar "Início do intervalo" e "Saída".
4. Teste o erro: com **outra pessoa** na frente da câmera, deve dizer "Não reconheci". Use **Usar senha** e o registro sai como "sem facial".
5. Para conferir os registros (as telas de relatório chegam na Fase 5): Firebase > Firestore > `ponto` > uid da pessoa > `registros`.
6. Se você fez a Parte B: confira a foto na pasta do Drive, dentro da pasta do mês.

---

## O que foi e o que NÃO foi testado (honesto)
- ✅ Lógica do tablet: **35 testes automáticos passando** (lista, último registro com edições, cadastro do rosto, carimbo).
- ❌ **Câmera, reconhecimento facial, foto e Apps Script não foram testados**: não há câmera nem Google Drive aqui. O teste da Parte D é o primeiro.
- ❌ As regras não foram testadas no emulador (bloqueado aqui).
- ⚠️ O primeiro uso do reconhecimento baixa uns 7 MB (só na primeira vez; depois fica guardado no tablet).
- ⚠️ Sem prova de vida: uma foto do rosto em outra tela pode enganar. A foto de conferência e a marca "sem facial" servem para checar.

## Arquivos desta fase
Novos: `js/quiosque.js`, `js/core/quiosque.js`, `js/foto.js`, `js/drive-config.js` (configuração: depois de preenchido, não será mais alterado), `apps-script/Code.gs`
Alterados: `ponto.html`, `index.html`, `js/login.js`, `firestore.rules`, `tests/testar.mjs`
