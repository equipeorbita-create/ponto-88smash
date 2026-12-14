# Redesign UX/UI + LGPD + acessibilidade · relatório

Data: 14/12/2026 · Sistema: Ponto 88 Smash (Hamburgueria 88 Smash LTDA)

> **Princípio do redesign:** o ponto do dia a dia é batido no **tablet da loja**, que é a tela principal e recebeu o tratamento mais caprichado (alvos de toque de 64 a 96 px, relógio grande, retorno claro). Todas as outras funções (Início, Meu ponto, Equipe, Usuários, Fechamento) foram pensadas para **celular e notebook**.

## 1. Inventário de telas
| Tela | Quem usa | Finalidade | Ações principais |
|---|---|---|---|
| Login (`index.html`) | todos | entrar | entrar, esqueci a senha, aviso de privacidade |
| **Tablet** (`ponto.html`) | conta do tablet | **registrar o ponto** | tocar no nome → rosto/senha → termo/cadastro → tipo → registrado |
| Início | dono, gerente | ponto de hoje | atualizar, ir para pedidos pendentes |
| Meu ponto | funcionário, gerente | registros próprios | registrar pelo celular, pedir ajuste, histórico, comprovante, privacidade (revogar rosto, termo) |
| Equipe › Espelho | dono (edita), gerente | mês de uma pessoa | corrigir, anular, incluir, planilha |
| Equipe › Escala | dono (edita), gerente | semana da equipe | lançar folga, atestado, férias, dia extra |
| Equipe › Frequência | dono, gerente | mês de todos | planilha, abrir o espelho |
| Equipe › Ajustes | dono (decide), gerente | pedidos "esqueci de bater" | aprovar, recusar |
| Equipe › Fechamento | dono, gerente | relatório do contador | PDF, planilha, dados da empresa, feriados, backup |
| Usuários | dono | pessoas e acessos | criar, editar, ficha, desativar, troca de senha, apagar rosto, ponto pelo celular |
| Aviso de privacidade (`privacidade.html`) | todos | LGPD | ler |

## 2. Problemas encontrados (antes)
- Estilo de botões e cartões **repetido em 5 arquivos**, com pequenas diferenças entre as telas.
- Navegação só por abas no topo, sem ícones. No celular, elas viram uma faixa que precisa ser arrastada.
- **Textos cortados no celular:** a coluna "Situação" do espelho aparecia como "Prese…" e "Atraso…" (veja `comparativos/espelho-celular-375.png`).
- Seletores de pessoa e mês cortados; a Escala exigia 640 px de largura.
- **7 confirmações** com a caixinha padrão do navegador e nenhum aviso de "salvo".
- Carregamento mostrado só como o texto "Carregando…".
- Tailwind, fontes e reconhecimento facial vinham de **servidores de terceiros**: mais lento, aviso no console e envio do IP do usuário a terceiros.
- **Acessibilidade:** contraste de 2,5:1 em textos cinza; horários clicáveis inacessíveis pelo teclado; seletores sem rótulo; sem título principal (`h1`); zoom bloqueado no tablet.

## 3. Identidade visual (design system)
Arquivos: `tailwind.config.cjs` (tokens) + `css/src.css` (componentes) → `css/app.css` (gerado com `npm run css`).

| Token | Valor | Uso |
|---|---|---|
| Primária | `#904113` (marrom do logo) | ação principal, item ativo |
| Primária escura | `#6E310E` | hover |
| Creme | `#FFDBB4` | marca, destaques suaves |
| Fundo | `#F6F3EF` | fundo da aplicação |
| Superfície | `#FFFFFF` + borda `stone-200` | cartões |
| Texto | `stone-900` / secundário `stone-600` (≥ 7:1 no branco) | |
| Sucesso / alerta / erro / info | green-800 / amber-900 / red-700 / sky-800, sobre fundo -50 | selos, avisos |

- **Tipografia:** Inter para a interface (números alinhados nas horas) e Bebas Neue só para a marca e o relógio do tablet. As duas fontes ficam guardadas no próprio site (licença OFL).
- **Medidas:** botões e campos com no mínimo 44 px de altura (64 a 96 px no tablet), raio de 12 a 16 px, sombra discreta e largura máxima de 72 rem.
- **Componentes:** `.btn-primario/secundario/perigo/discreto`, `.cartao`, `.kpi`, `.campo`, `.selo-*`, `.aviso-*`, `.tabela`, `.segmentos`, `.chip`, `.modal` (vira "folha" que sobe de baixo no celular), `.esqueleto`, `.vazio`, `.toast`. Ícones desenhados para o projeto (`js/ui/ui.js`), sem biblioteca externa.
- **Comportamento:** `abrirModal`, `confirmar`, `toast`, `esqueleto`, `vazio` e `ativarTeclado` em `js/ui/ui.js`; a lista de dias é compartilhada entre o Espelho e o Meu histórico (`js/ui/dias.js`).

## 4. Estrutura e responsividade
- **Computador (≥ 1024 px):** menu lateral recolhível, com ícones, item ativo, nome e perfil, Sair. Cabeçalho com o título da página (`h1`) e uma descrição curta.
- **Celular:** cabeçalho compacto e **menu inferior fixo** (2 a 4 itens por perfil), com área de toque de 60 px. As abas da Equipe viram botões de seleção com rolagem. A Escala vira "escolha o dia + lista". A Frequência vira cartões. As janelas sobem de baixo da tela.
- **Tablet:** deitado (1280×800) e em pé (800×1280). Nomes em cartões grandes e centralizados, relógio grande, indicador de internet, aviso permanente da foto de conferência, botão "Como usamos seus dados" e barra de contagem regressiva depois do registro.
- Respeita "reduzir movimento" do sistema operacional.

## 5. Como foi testado (navegador real)
- **Playwright + Chromium** abrindo as telas reais (`tests/visual/capturar.py`), com um **Firebase simulado e dados fictícios** que só existem nos testes (`tests/visual/firebase-simulado.js`, `dados-demo.js`) e nunca são carregados no site publicado.
- Larguras testadas: **1280, 1366, 1440, 1920** (computador), **320, 360, 375, 390, 414** (celular) e tablet deitado e em pé. Foram **12 telas × 9 larguras**, mais o fluxo completo do tablet (`fluxo_tablet.py`, 6 etapas, deitado e em pé).
- Verificações automáticas em todas as capturas: **sem rolagem lateral**, **nenhum elemento fora da tela** e **sem erros no console**. Resultado: nenhum problema.
- **Teclado** (`teclado.py`): Tab até o e-mail, Enter entra, o 1º Tab mostra "Pular para o conteúdo" com foco visível, Enter num horário abre a correção, o foco vai para a janela e Esc fecha. Tudo OK.
- **Lógica:** 46 testes em node (`npm test`), todos passando.
- Capturas: `desktop/`, `mobile/` (o arquivo `-tela.png` mostra o que aparece na tela do celular), `tablet/` e `comparativos/` (antes × depois).

## 6. LGPD e conformidade (o que mudou)
| # | Item | O que foi feito |
|---|---|---|
| 1 | Foto sem aviso para quem usa senha | aviso permanente no tablet + "Como usamos seus dados" |
| 2 | Aviso de privacidade | `privacidade.html` (controlador, encarregado, dados, bases legais, compartilhamento, prazos, direitos, segurança, cookies) + termo **v2** |
| 3 | Revogar o consentimento | botão "Revogar cadastro facial" em Meu ponto (**regra do Firestore nova**) |
| 4 | Base legal | consentimento + prevenção à fraude (art. 11, I e II, "g") no termo e no aviso |
| 5 | Prazo de guarda | fotos: 5 anos, com limpeza automática mensal (`Code.gs`); rosto apagado ao desativar o funcionário |
| 6 | Backup | botão "Baixar backup" no Fechamento (JSON, sem os rostos) |
| 7 | Acessibilidade | contraste, foco visível, teclado, rótulos, `h1`, zoom liberado, alvos de toque |
| 8 | Dados da empresa | razão social e CNPJ no login, no termo, no aviso, no comprovante e no fechamento |
| 9 | Terceiros | fontes e reconhecimento facial guardados no próprio site (Google Fonts e jsDelivr removidos) |

## 7. Pendências e limites (honesto)
- **Não testado com o Firebase real nem com câmera real**: os testes usam o Firebase simulado e uma câmera falsa do Chromium. O reconhecimento facial e a foto no Drive precisam do teste no tablet.
- As **regras do Firestore** não foram testadas no emulador (o download é bloqueado aqui).
- Textos legais revisados com cuidado, mas **não substituem um advogado**. Os feriados locais são sugestões para confirmar com o contador.
- Problema anterior registrado à parte (não corrigido em silêncio): a "criação de contas" precisa ficar ligada no Firebase para a tela Usuários funcionar; contas criadas por fora não têm acesso a nada.
