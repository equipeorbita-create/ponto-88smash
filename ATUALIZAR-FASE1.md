# Ponto 88 Smash · Fase 1 (base)

**O que esta fase entrega:** tela de login com a marca, casca do app (menu por perfil), regras do Firestore e a lógica do ponto com testes.
As telas de verdade chegam nas próximas fases (o menu já mostra "chega na Fase X").

---

## Passo 1: criar o projeto no Firebase (grátis)
1. Entre em https://console.firebase.google.com com a conta Google da loja.
2. **Adicionar projeto** > nome: `ponto-88smash` > pode **desligar o Google Analytics** > Criar.
3. No menu da esquerda: **Criação > Authentication > Vamos começar** > **E-mail/senha** > ative a 1ª chave > Salvar.
4. **Criação > Firestore Database > Criar banco de dados**:
   - Local: **southamerica-east1 (São Paulo)**. Não dá para mudar depois.
   - Modo: **produção**.

## Passo 2: publicar as regras ⚠️
1. Firestore Database > aba **Regras**.
2. Apague tudo, cole o conteúdo do arquivo `firestore.rules` e clique em **Publicar**.
3. Se aparecer erro vermelho, me mande um print.

## Passo 3: ligar o site ao Firebase
1. Engrenagem ⚙️ > **Configurações do projeto** > em "Seus apps", clique no ícone **`</>`** (Web).
2. Apelido: `site`. **Não** marque o Firebase Hosting. Clique em Registrar.
3. Vai aparecer um bloco `const firebaseConfig = { apiKey: "...", ... }`.
4. Abra `js/firebase-config.js` (no Bloco de Notas) e troque cada `COLE_AQUI` pelo valor correspondente. Salve.

> Esse arquivo é só seu. As próximas fases **nunca** vão trazê-lo de novo.

## Passo 4: criar o primeiro dono (você)
1. **Authentication > Users > Adicionar usuário**: seu e-mail e uma senha forte.
2. Copie o **UID do usuário** (código comprido na lista).
3. **Firestore Database > Dados > Iniciar coleção**:
   - ID da coleção: `usuarios`
   - ID do documento: **cole o UID**
   - Campos (atenção ao tipo):
     | campo | tipo | valor |
     |---|---|---|
     | nome | string | Seu nome |
     | email | string | seu e-mail |
     | papel | string | `admin` |
     | ativo | boolean | `true` |
4. Salvar. Os outros usuários serão criados pela tela "Usuários" (Fase 2).

## Passo 5: colocar o site no ar
O site **não abre** com dois cliques no arquivo; ele precisa estar hospedado. Use uma das opções:
- **Hostinger:** crie um subdomínio (ex.: `ponto.seudominio.com.br`) > Gerenciador de Arquivos > envie **todo o conteúdo** da pasta (não envie a pasta `tests`).
- **GitHub Pages** (grátis): se preferir este, eu te passo o passo a passo.

Depois, no Firebase: **Authentication > Configurações > Domínios autorizados > Adicionar domínio** > coloque o endereço do site (ex.: `ponto.seudominio.com.br`).

## Passo 6: testar
1. Abra o site, entre com o e-mail e a senha do Passo 4.
2. Deve aparecer o topo marrom com o seu nome e "Dono", e a aba **Usuários** dizendo "chega na Fase 2". ✅
3. Teste também a opção "Esqueci minha senha" (o e-mail pode cair no spam).

---

## O que mudou em relação ao sistema antigo
- **Falha corrigida nas regras:** antes, um funcionário conseguia gravar um ponto "como se fosse do tablet" pelo próprio celular, mesmo com o celular bloqueado. Agora só a conta do tablet grava ponto de tablet.
- Os donos não batem ponto (as regras já impedem isso), e um dono não consegue se desativar por engano.
- **Novo:** bloqueio de batida repetida em menos de 45 segundos (a lógica está pronta e passa a ser usada nas Fases 3 e 4).
- O fuso horário fica num lugar só (`js/core/ponto.js`), no horário de Fortaleza.
- Foi criado o `js/core/rotinas.js`, que faltava.

## O que foi e o que NÃO foi testado (honesto)
- ✅ Lógica do ponto: **27 testes automáticos passando** (sequência, madrugada, intervalo, atraso, hora extra, falta, edições, rosto). Para rodar: `node tests/testar.mjs`.
- ❌ **As regras do Firestore não foram testadas** (não consegui rodar o emulador do Firebase aqui). Vamos testá-las na prática a cada fase.
- ❌ As telas de login e do app não foram abertas no navegador (ainda não há projeto Firebase real). O teste do Passo 6 é a primeira vez.

## Próximas fases
- **Fase 2:** tela Usuários (criar, desativar, definir papel), ficha do funcionário e criação da conta do tablet.
- **Fase 3:** tablet (`ponto.html`): reconhecimento facial, senha, foto de evidência no Drive.
- **Fase 4:** "Meu ponto" no celular: bater ponto, pedir ajuste, histórico.
- **Fase 5:** Equipe: hoje, espelho, escala, frequência, ajustes, folgas.
- **Fase 6:** adicional noturno, fechamento do mês para o contador e comprovante.
