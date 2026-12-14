# Ponto 88 Smash · Fase 6 (fechamento, hora noturna, feriados, comprovante)

**O que esta fase entrega:**

**Equipe > Fechamento do mês** (nova aba):
- documento pronto para o contador: uma **página de resumo** e **uma página por funcionário**, com os registros do mês, os totais e as **linhas de assinatura** (funcionário e empregador);
- botão **Imprimir / Salvar em PDF**: na janela de impressão, escolha "Salvar como PDF";
- **planilha (CSV)** com todos os totais;
- **Dados da empresa** (já preenchidos: Hamburgueria 88 Smash LTDA · CNPJ 46.393.861/0001-88) e **feriados locais**, que você cadastra.

**Nos relatórios (Espelho, Frequência e Fechamento):**
- **Hora noturna:** horas reais entre 22h e 5h, e também as "reduzidas" (hora de 52 min 30 s);
- **Feriados:** os nacionais entram sozinhos (inclusive Sexta-feira Santa e Consciência Negra), mais os locais cadastrados. Mostra as horas trabalhadas em feriado;
- **Alertas ⚠:** intervalo abaixo do mínimo (mais de 6 h de trabalho exigem 1 h; de 4 h a 6 h, 15 min) e menos de **11 h de descanso** entre um turno e outro.

**Comprovante para o funcionário:**
- em **Meu ponto > histórico**, tocar num registro mostra o comprovante (empresa, CNPJ, nome, tipo, data e hora do servidor, origem e código), com os botões **Copiar** e **Compartilhar** (WhatsApp etc.);
- o tablet e o celular mostram o código do comprovante logo depois de registrar.

> Já está no GitHub. **Regras do Firestore: não mudaram.**

---

## O que você precisa fazer
1. **Feriados locais:** Equipe > Fechamento do mês > "Dados da empresa e feriados locais" > adicione os feriados do Ceará e de Fortaleza que a loja segue. **Confirme a lista com o contador.**
2. Mostre ao contador um fechamento de teste (PDF + CSV) e pergunte se precisa de mais alguma informação.

## Testar
1. Equipe > **Fechamento do mês** > escolha o mês atual > confira a prévia > **Imprimir / Salvar em PDF**. Cada funcionário deve sair numa página.
2. Para ver a hora noturna: no Espelho, inclua (com motivo "teste") uma entrada às 18:00 e uma saída às 02:00 do dia seguinte. Deve aparecer "noturno 4h00".
3. No funcionário de teste: Meu ponto > histórico > toque num registro > **Comprovante** > Copiar.

---

## O que foi e o que NÃO foi testado (honesto)
- ✅ **46 testes automáticos passando**: hora noturna (inclusive com pausa e virada da meia-noite), intervalo mínimo, descanso de 11 h, feriados nacionais (Páscoa calculada para 2025, 2026 e 2027) e o comprovante.
- ✅ O documento do fechamento foi montado com dados de exemplo: o nome fica protegido, e o feriado, a correção e o atestado aparecem.
- ❌ A impressão em PDF e as telas não foram abertas num navegador real.
- ⚠️ O sistema **não calcula valores em R$** (adicional noturno de 20%, feriado em dobro, DSR, banco de horas): ele entrega as horas, e o contador calcula.
- ⚠️ Prorrogação da hora noturna depois das 5h (Súmula 60 do TST) **não** é calculada. Se algum turno passar das 5h, avise o contador.
- ⚠️ Continua **não sendo um REP homologado** (Portaria 671/2021). Com até 20 funcionários, a CLT não obriga o controle de ponto, mas o contador deve confirmar o que vale para a empresa.

## Arquivos desta fase
Novos: `js/core/legal.js`, `js/modules/fechamento.js`
Alterados: `js/core/ponto.js` (guarda as pausas do turno), `js/core/equipe.js`, `js/modules/equipe.js`, `js/modules/meu-ponto.js`, `js/modules/dados-equipe.js`, `js/quiosque.js`, `app.html`, `tests/testar.mjs`
