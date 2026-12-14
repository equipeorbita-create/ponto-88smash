# Ponto 88 Smash · App (PWA) + PIN + fotos com hash

> Já está no GitHub. Faça os passos abaixo **nesta ordem**.

## 1. Publicar as regras do Firestore ⚠️ (mudaram)
Firebase > Firestore Database > **Regras** > apague tudo > cole o `firestore.rules` do GitHub > **Publicar**.
(Novidade: cada pessoa consegue marcar que já criou o próprio PIN.)

## 2. Atualizar o script do Google (fotos + redefinir PIN) · cerca de 10 minutos
1. **Código:** copie o novo `apps-script/Code.gs` do GitHub e cole no script.google.com > 💾 Salvar.
2. **Permissões:** ⚙️ Configurações do projeto > marque **"Mostrar arquivo de manifesto appsscript.json no editor"**.
   Volte ao editor, abra o `appsscript.json`, apague tudo, cole o conteúdo de `apps-script/appsscript.json` do GitHub e salve.
3. **Nova propriedade:** ⚙️ Configurações do projeto > Propriedades do script > **Adicionar**:
   `PROJECT_ID` = o valor de `projectId` do seu `js/firebase-config.js`.
4. **Autorizar e conferir:** no editor, escolha a função **autorizar** > **Executar** > permita tudo.
   - O registro deve terminar com **"OK! Redefinir PIN vai funcionar."**
   - Se aparecer "ainda NÃO funciona", me mande a mensagem. Em geral, ela indica que a conta Google do script precisa ser a dona do projeto Firebase, ou traz um link para ativar uma API.
5. **Publicar:** Implantar > Gerenciar implantações > ✏️ > Versão: **Nova versão** > Implantar. O endereço continua o mesmo.

## 3. O que muda para a equipe
- **Entrar:** no lugar do e-mail e da senha, usa-se **usuário + PIN de 6 números**. Quem tem e-mail de verdade pode continuar usando o e-mail.
- **Primeiro acesso:** o sistema pede para a pessoa **criar o próprio PIN**, trocando o PIN ou a senha que recebeu. O PIN vale para o celular e para o tablet.
- **Quem ainda tem senha com letras:** no login e no tablet existe o link "Minha senha antiga tem letras". Depois de entrar, a pessoa cria o PIN.
- **Esqueceu o PIN?** O dono vai em Usuários > Mais > **Redefinir PIN**. Aparece um PIN novo para entregar, e a pessoa cria o dela no próximo acesso.
- **Novos usuários:** o dono informa o **usuário** (sugerido a partir do nome, ex.: `bruno.lima`) e o sistema gera o PIN.
- **Conta do tablet:** continua com **senha forte**, porque ela registra o ponto de todos.
- PINs fáceis (123456, 000000, 111111…) são recusados.

## 4. Instalar como app (PWA)
- **Android e computador (Chrome/Edge):** toque em **"Instalar app"** no login ou no menu.
- **iPhone/iPad:** no Safari, Compartilhar > **Adicionar à Tela de Início**. O botão "Instalar app" mostra esse passo a passo.
- **Tablet da loja:** use o link "Instalar como app" no rodapé. O app abre em tela cheia, sem a barra do navegador.
- Sem internet, as telas abrem (por exemplo, o login e o aviso de privacidade), mas **o ponto só é registrado com internet**, para valer a hora do servidor.

## 5. Fotos: compressão, hash e conferência
- **Compressão:** o tablet comprime cada foto (WebP; JPEG nos aparelhos que não geram WebP), com alvo de **até 40 KB**.
- **Onde ficam:** **a foto nunca vai para o banco de dados.** Ela vai para a pasta privada do Drive. O banco guarda só o **id do arquivo**, a **impressão digital (hash SHA-256)** e o tamanho.
- **Conferência ao salvar:** o script recalcula o hash ao receber a foto. Se a foto chegar alterada, ela é recusada. O hash também fica gravado no próprio arquivo do Drive.
- **Painel do dono:**
  - Equipe > Espelho > botão **Fotos** no dia;
  - Início > ícone da câmera ao lado da pessoa.
- **O que a conferência mostra:** **Entrada e Saída lado a lado**, a hora, como a pessoa foi conferida (rosto reconhecido ou PIN), o hash e o link do Drive. Os intervalos aparecem abaixo. Toque na foto para ampliar.
- **Quem vê:** só o **dono** (o gerente não vê, como diz o termo de privacidade).

## Testes (honesto)
- ✅ 56 testes de lógica:
  - PIN: formato, PINs fáceis e geração;
  - login com usuário;
  - escolha da compressão, hash e id do Drive.
- ✅ No navegador (Playwright):
  - PWA: manifesto, ícones, service worker e telas abrindo **sem internet**;
  - criação obrigatória do PIN, que não fecha com Esc e recusa PIN fácil;
  - teclado de PIN do tablet, que envia sozinho ao chegar a 6 números;
  - registro guardando só o id, o hash e o tamanho da foto: no teste, **4,9 KB em WebP** (com a câmera falsa do teste; com uma câmera real, de 20 a 40 KB);
  - janela de fotos no computador e no celular;
  - "Redefinir PIN" pelo dono;
  - nenhuma tela com rolagem lateral.
- ❌ **Não testado com o Google real:** o "Redefinir PIN" e a exibição das fotos dependem dos passos 2.2 a 2.4. O teste usou um script simulado. Faça um teste depois de configurar.
- ⚠️ Um PIN de 6 números é mais simples, mas menos forte que uma senha. O Firebase bloqueia tentativas seguidas ("muitas tentativas").
