# Ponto 88 Smash · Fase 4 ("Meu ponto" no celular)

**O que esta fase entrega:** a aba **Meu ponto** (funcionário e gerente):
- **Registrar ponto** pelo celular: mostra só o botão certo (Entrada, Intervalo, Volta ou Saída), pede confirmação e bloqueia duplicado em menos de 45 s. Se os donos bloquearam o celular, avisa para usar o tablet;
- **Esqueci de bater:** pedido de ajuste com dia, hora e motivo (até 31 dias atrás) e a lista "Meus pedidos" (aguardando, aprovado ou recusado);
- **Meu histórico:** escolha qualquer mês dos últimos 5 anos e veja os registros de cada dia, as horas, os atrasos, as faltas, as horas extras e as folgas. Correções dos donos aparecem **em azul, com o motivo**, e registros anulados aparecem **riscados**.

Também: o endereço das fotos (Apps Script) foi colocado no sistema.

> Já está no GitHub. **Regras do Firestore: não mudaram** nesta fase.

---

## ⚠️ Antes: corrigir o acesso do Apps Script (fotos)
Testei o endereço que você mandou: ele **pede login do Google**. Do jeito que está, o tablet não consegue enviar as fotos (o ponto funciona, mas fica "sem foto").
1. https://script.google.com > abra **Fotos Ponto 88 Smash**.
2. **Implantar > Gerenciar implantações** > clique no ✏️ (lápis).
3. **Quem pode acessar:** troque para **Qualquer pessoa** (não "Qualquer pessoa com conta do Google").
4. Versão: **Nova versão** > **Implantar**.
5. Para conferir: abra o endereço `/exec` numa **janela anônima**. Deve aparecer `{"ok":true,"servico":"fotos ponto 88 Smash"}`.
   - Se o endereço mudar, me mande o novo.

## Testar a Fase 4 (com o funcionário de teste, de preferência no celular)
1. Entre com o funcionário de teste. Deve abrir a aba **Meu ponto**.
2. Toque em **Entrada** > Confirmar. Deve aparecer "✅ Registrado", e o estado passa a "Trabalhando".
3. O aviso "aguarde X segundos" deve aparecer logo em seguida. Depois de 45 segundos, aparecem "Início do intervalo" e "Saída".
4. **Esqueci de bater:** abra a seção, escolha "Saída", ontem às 23:00, motivo "teste" > Enviar. O pedido aparece como "Aguardando o dono" (a aprovação chega na Fase 5).
5. **Meu histórico:** o registro de hoje deve aparecer na tabela. Troque o mês para ver o seletor funcionando.
6. **Bloqueio:** como dono, em Usuários > "Bloquear celular". No funcionário, atualize: deve aparecer "bloqueado, use o tablet". Depois, libere de novo.

> Faltas, atrasos e horas extras só aparecem para quem tem **horário e dias preenchidos na Ficha**. Sem horário, mostra só os registros e as horas.

---

## O que foi e o que NÃO foi testado (honesto)
- ✅ **38 testes automáticos passando**: meses, montagem do mês com edições e virada da meia-noite, validação do ajuste.
- ✅ Conferido que todos os nomes usados pela tela existem nos arquivos de lógica.
- ❌ A tela não foi aberta no navegador com o Firebase real. O teste acima é o primeiro.
- ℹ️ O ponto pelo celular não usa localização (GPS). Se quiser exigir que o funcionário esteja na loja, isso pode entrar numa fase futura.

## Arquivos desta fase
Novos: `js/modules/meu-ponto.js`, `js/core/historico.js`
Alterados: `js/app.js`, `js/drive-config.js` (endereço das fotos), `tests/testar.mjs`
