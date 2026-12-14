# Ponto 88 Smash · Fase 5 (Início do dono + Equipe)

**O que esta fase entrega:**

**Início** (nova tela inicial do dono e do gerente), atualizado sozinho a cada 2 minutos:
- contadores de hoje: na loja, não chegaram, faltaram, atrasaram, já saíram, de folga;
- lista de cada pessoa com a situação, o último registro, a escala e as horas do dia;
- avisos: **ajustes esperando você** (com atalho), **turno sem saída** há mais de 16 h, registros **sem facial** hoje e pessoas **sem horário** na ficha.

**Equipe** (abas):
- **Espelho de ponto:** escolha a pessoa e o mês. Os donos tocam num registro para **corrigir o horário ou o tipo**, ou para **anular**, e usam **+ incluir** para lançar um registro esquecido. O motivo é sempre obrigatório. Mostra 📷 com a foto de conferência e permite **baixar planilha (CSV)** para o contador.
- **Escala:** grade da semana com os horários da ficha. Toque num dia para lançar **folga, atestado, férias ou dia extra**, inclusive vários dias seguidos (ex.: férias).
- **Frequência:** o mês de todos: horas, faltas, atrasos, horas extras, folgas, dias sem saída e registros sem facial. Também baixa em CSV.
- **Ajustes:** aprovar ou recusar os pedidos de "esqueci de bater". Ao aprovar, o registro entra no ponto da pessoa.

**Usuários:** novo botão **Apagar rosto**, para redefinir o cadastro facial (ex.: o rosto mudou ou a pessoa pediu pela LGPD).

O **gerente** vê o Início e a Equipe, mas **não edita** nada: só os donos corrigem, lançam folgas e aprovam ajustes.

> Já está no GitHub. **Regras do Firestore: não mudaram.**

---

## Testar
1. Entre como dono. Deve abrir o **Início** com o funcionário de teste.
2. Se o pedido de ajuste da Fase 4 ainda estiver pendente, deve aparecer o aviso "📝 1 pedido". Toque em **Ver** > **Aprovar**.
   - No funcionário, em "Meus pedidos", deve aparecer **Aprovado**, e no histórico o registro aparece com "ajuste aprovado".
3. **Equipe > Espelho:** toque num registro, mude a hora, escreva o motivo e clique em **Salvar**. Ele fica azul, com "era HH:MM".
   - No funcionário, o histórico mostra a correção com o motivo.
4. Teste também **Anular** e **+ incluir**.
5. **Escala:** preencha antes a ficha do funcionário (horário e dias) e confira a grade. Toque num dia > **Atestado** > Salvar.
6. **Frequência:** confira os números e baixe o CSV (ele abre no Excel).
7. **Usuários > Apagar rosto** no funcionário de teste. No tablet, ele vai pedir senha e cadastrar de novo.

---

## O que foi e o que NÃO foi testado (honesto)
- ✅ **41 testes automáticos passando**: situação de hoje (inclusive turno que vira a meia-noite e registro anulado), frequência e o CSV.
- ✅ Conferido que todos os nomes usados pelas telas existem.
- ❌ As telas não foram abertas no navegador com o Firebase real. O teste acima é o primeiro.
- ℹ️ O CSV é a planilha simples. O **fechamento do mês** em PDF/planilha mais completa para o contador, o adicional noturno e o comprovante ficam para a **Fase 6**.

## Arquivos desta fase
Novos: `js/modules/inicio.js`, `js/modules/equipe.js`, `js/modules/dados-equipe.js`, `js/core/equipe.js`
Alterados: `js/app.js`, `js/modules/usuarios.js`, `tests/testar.mjs`
