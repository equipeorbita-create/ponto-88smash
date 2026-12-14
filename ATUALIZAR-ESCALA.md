# Ponto 88 Smash · Escala livre por dia + dia extra

> Já está no GitHub.

## ⚠️ Publique as regras do Firestore (mudaram)
Firebase > Firestore Database > **Regras** > apague tudo > cole o `firestore.rules` do GitHub > **Publicar**.
Sem isso, o lançamento "Horário diferente" é recusado.

## Como usar
**1. Horário de cada dia da semana**: Usuários > **Ficha** da pessoa.
- Marque os dias em que ela trabalha e preencha a entrada e a saída de **cada dia**. Por exemplo: Seg 17:00–23:00, Sex 18:00–02:00, Sáb 16:00–00:00.
- O botão "Usar o horário do 1º dia marcado em todos" ajuda quando quase todos os dias são iguais.
- As fichas antigas continuam valendo e são convertidas sozinhas.

**2. Mudar só um dia**: Equipe > **Escala** > toque no dia da pessoa.
- **✎ Horário diferente:** a pessoa trabalha naquele dia, mas noutro horário. O atraso e a hora extra são calculados por esse horário.
- **★ Dia extra:** a pessoa trabalha **num dia de folga**. Informe o horário, e **todas as horas daquele dia contam como hora extra**.
- Folga, atestado e férias continuam como antes.
- Em "Até o dia", você repete o lançamento para vários dias seguidos.

**3. Se alguém trabalhar numa folga sem lançamento**, o sistema também conta as horas como extra e mostra "Trabalhou fora da escala", para você conferir.

## Onde aparece
- **Espelho e Meu histórico:** selo "Dia extra" e horário do dia.
- **Frequência:** coluna "Dias extras".
- **Fechamento** (PDF e planilha): dias extras, horas extras e dias fora da escala.

## Testes (honesto)
- ✅ 51 testes de lógica passando: escala diferente por dia, turno que passa da meia-noite, horário diferente num dia, dia extra (todas as horas como extra), falta em dia extra lançado e trabalho na folga sem lançamento.
- ✅ Telas abertas no navegador (computador e celular), sem nada fora da tela e sem erros.
- 🐞 Corrigido também um problema que já existia: depois de lançar uma folga, a grade só mostrava a mudança ao recarregar a página.
- ❌ Não testado com o seu Firebase real: faça um lançamento de teste depois de publicar as regras.
