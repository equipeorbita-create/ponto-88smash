# Ponto 88 Smash · Redesign + LGPD (o que você precisa fazer)

> Já está tudo no GitHub. Faça os passos abaixo **nesta ordem**.

## 1. Publicar as regras do Firestore ⚠️ (mudaram)
Firebase > Firestore Database > **Regras** > apague tudo > cole o `firestore.rules` do GitHub > **Publicar**.
(Novidade: o funcionário pode **revogar o próprio cadastro facial** pelo celular.)

## 2. Atualizar o script das fotos (limpeza automática de 5 anos)
1. Copie o novo `apps-script/Code.gs` do GitHub (ícone 📋) e cole no script.google.com > 💾 Salvar.
2. **Implantar > Gerenciar implantações > ✏️ > Versão: Nova versão > Implantar.**
3. No menu de funções, escolha **instalarLimpezaMensal** > **Executar** > permita o acesso. Deve aparecer "OK! Limpeza agendada…".
   - A partir daí, todo dia 1º as pastas de fotos com mais de 5 anos vão para a lixeira do Drive.

## 3. Feriados locais (2 minutos)
Equipe > **Fechamento** > Feriados locais > **Adicionar sugestões de Crato/CE**:
25/03 (Data Magna do Ceará) e 01/09 (N. Sra. da Penha, Crato). **Confirme com o contador.**

## 4. Backup mensal
Equipe > Fechamento > **Baixar backup** uma vez por mês. Guarde o arquivo em local seguro e privado.

## 5. Tablet
No tablet, feche o app do ponto e abra de novo (ou recarregue a página). A primeira abertura baixa o reconhecimento facial, cerca de 7 MB.

## O que mudou (resumo)
- **Visual novo**, com a mesma lógica:
  - computador: menu lateral;
  - celular: menu embaixo, tabelas que viram cartões, janelas que sobem de baixo;
  - avisos de "salvo" e indicação de carregamento.
- **Tablet caprichado:** é onde o ponto é batido.
  - Nomes em cartões grandes e relógio grande.
  - Tela de "Registrado!" com a hora em destaque e contagem para voltar.
  - Aviso permanente da foto e "Como usamos seus dados".
- **LGPD:**
  - aviso de privacidade (`privacidade.html`), termo v2 com os dados da empresa;
  - revogar o rosto pelo celular;
  - rosto apagado ao desativar o funcionário;
  - fotos apagadas depois de 5 anos;
  - backup.
- **Acessibilidade:**
  - contraste;
  - uso pelo teclado;
  - foco visível;
  - rótulos;
  - zoom liberado no tablet.
- Fontes e reconhecimento facial agora ficam **no próprio site**, sem depender de outros servidores.
- Quem já tem rosto cadastrado vai ver, no Meu ponto, o convite para ler o **termo atualizado**.

## Testes (honesto)
- ✅ Telas reais abertas no navegador, em 9 larguras (de 320 a 1920 px) e no tablet deitado e em pé: sem rolagem lateral, sem nada fora da tela e sem erros.
- ✅ Uso só com o teclado (Tab, Enter, Esc) ok. 46 testes de lógica ok.
- ❌ Ainda **não testado com o seu Firebase real nem com a câmera do tablet**: faça um ponto de teste no tablet e confira o Início e o Meu ponto.
- Relatório completo e capturas de antes e depois: `docs/ux-ui-review/`.
