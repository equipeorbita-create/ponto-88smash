# Ponto 88 Smash · Fase 2 (usuários e ficha)

**O que esta fase entrega:** a tela **Usuários** (só para donos):
- criar funcionário, gerente, outro dono e a **conta do tablet**;
- editar nome e perfil, **desativar ou reativar** (o histórico de ponto fica guardado);
- enviar link de "trocar senha";
- **ficha do funcionário**: cargo, telefone, admissão, horário, dias de trabalho, jornada e observações. O horário pode ficar **vazio** enquanto o dono não define;
- chave **"Ponto pelo celular"**: permitir ou bloquear.

**Regras do Firestore:** não mudaram nesta fase. Se você ainda não publicou as da Fase 1, publique agora.

---

## Parte A: colocar o site no ar no GitHub Pages (grátis)

### A1. Criar a conta e o repositório
1. Crie uma conta em https://github.com (grátis).
2. No canto superior direito, clique em **+ > New repository**.
   - Nome: `ponto-88smash`
   - Marque **Public** (o GitHub Pages grátis exige repositório público, veja o aviso no fim).
   - Clique em **Create repository**.

### A2. Enviar os arquivos
1. No computador, monte **uma pasta** com tudo junto:
   - o conteúdo do zip da **Fase 1**, com o seu `js/firebase-config.js` **já preenchido**;
   - por cima, o conteúdo do zip da **Fase 2** (quando perguntar, escolha **substituir**).
2. No repositório recém-criado, clique em **uploading an existing file**.
3. Abra a pasta e **arraste o conteúdo dela** (index.html, app.html, ponto.html, as pastas `js` e `img` etc.) para a página. Arraste o que está **dentro** da pasta, não a pasta em si.
4. Embaixo, clique em **Commit changes** e espere terminar.

### A3. Ligar o site
1. No repositório: **Settings > Pages** (no menu da esquerda).
2. Em **Source**, escolha **Deploy from a branch**. Em Branch, escolha **main** e **/(root)** e clique em **Save**.
3. Espere de 1 a 3 minutos e recarregue a página. Vai aparecer o endereço:
   `https://SEU-USUARIO.github.io/ponto-88smash/`

### A4. Autorizar o endereço no Firebase
Firebase Console > **Authentication > Configurações > Domínios autorizados > Adicionar domínio**
e coloque: `SEU-USUARIO.github.io` (sem https e sem /ponto-88smash).

### Nas próximas fases (atualizar)
No repositório: **Add file > Upload files**. Arraste os arquivos do zip novo, mantendo as pastas, e clique em **Commit changes**. O site se atualiza sozinho em 1 ou 2 minutos.
Se a tela não mudar, aperte **Ctrl+Shift+R** para recarregar sem o cache.

> ⚠️ **Aviso sobre o repositório público:** qualquer pessoa consegue ver o código, incluindo o `firebase-config.js`. Isso é **normal e seguro**: esses dados não são senha. O que protege os dados são as **regras do Firestore**. Nunca coloque senhas em nenhum arquivo.

---

## Parte B: testar a Fase 2
1. Entre como dono e abra a aba **Usuários**.
2. **Ponto pelo celular:** clique em "Bloquear" e depois em "Permitir". A frase deve mudar.
3. **+ Novo usuário:** crie um funcionário de teste (pode ser um e-mail seu, ex.: `seunome+teste@gmail.com`).
   - **Anote a senha** que aparece na mensagem verde.
4. Clique em **Ficha** desse funcionário, preencha alguns campos (pode deixar o horário vazio) e salve.
5. Abra uma **janela anônima** e entre com o funcionário de teste: deve aparecer só a aba "Meu ponto" (chega na Fase 4).
6. Volte como dono, clique em **Desativar** e tente entrar de novo com o funcionário: deve aparecer "acesso desativado". ✅

## Parte C: criar a conta do tablet
1. **+ Novo usuário**
   - Nome: `Tablet da loja`
   - E-mail: um e-mail inventado, ex.: `tablet@ponto88smash.com` (não precisa existir)
   - Perfil: **Tablet**
   - Senha: clique em **Gerar** e **guarde a senha em local seguro**. Quem tem essa senha consegue registrar ponto pelo tablet.
2. Teste: entre com essa conta. O sistema deve abrir a tela marrom "Tela do tablet: chega na Fase 3". ✅

---

## O que foi e o que NÃO foi testado (honesto)
- ✅ Validações de cadastro e ficha: **31 testes automáticos passando**, contando os da Fase 1.
- ✅ Os arquivos não têm erro de escrita (conferido em node).
- ❌ A tela não foi aberta no navegador com o Firebase real. A Parte B será o primeiro teste: se algo der erro, me mande um print.
- ⚠️ Se a criação da conta funcionar mas a gravação do perfil falhar (por exemplo, regras não publicadas), a pessoa fica "pela metade". A tela avisa: é só apagá-la em Firebase > Authentication e criar de novo.
- ℹ️ "Desativar" bloqueia o acesso ao sistema. Se quiser bloquear também no Firebase: Authentication > usuário > ⋮ > **Desativar conta**. É opcional.

## Arquivos desta fase
Novos: `js/modules/usuarios.js`, `js/core/cadastro.js`, `.nojekyll` (arquivo oculto e opcional: se não aparecer no seu computador, pode ignorar)
Alterados: `js/app.js`, `tests/testar.mjs`
**Não vem:** `js/firebase-config.js` (o seu continua valendo).
