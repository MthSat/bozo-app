# Bozó — Especificação consolidada (V1)

**Data:** 12/12/2026 · **Última atualização:** 16/12/2026 (ajustes 7a, revisão após testes no celular)
**Status:** regras de negócio, UX e decisões técnicas aprovadas. Etapas 1 a 5 implementadas e validadas; etapa 6 (offline) adiada para depois do MVP; etapa 7 (acabamento) após a publicação
**Substitui:** `BOZO_REGRAS_E_DEFINICOES.md` e `INTERFACE_E_UX.md` (mescla os dois, sem contradições)
**Referência:** o projeto antigo (GitHub) serve apenas como referência visual e funcional. A V1 é implementada do zero, sem reutilizar código.

> Em caso de dúvida entre apresentação e regra, **prevalecem as regras de negócio** (seções 2 a 6). A interface implementa as regras sem alterá-las.

---

## 1. Visão geral

O Bozó é um **marcador auxiliar** para partidas do jogo físico. Ele não substitui o jogo: registra pontos, controla a sequência de turnos e apresenta o resultado.

**Objetivos da V1**
- Cadastrar e acompanhar jogadores de uma partida.
- Registrar a pontuação por categoria.
- Controlar a ordem dos turnos.
- Permitir corrigir ou remover lançamentos, com confirmação.
- Salvar localmente. (Funcionamento offline: adiado para depois do MVP, ver seção 11.)
- Mostrar resultado final e histórico.
- Compartilhar o resultado em texto e imagem.

---

## 2. Regras da partida

### 2.1 Jogadores
- Mínimo **2**, máximo **20** jogadores.
- A ordem é sequencial e definida na seleção/cadastro.
- O primeiro da ordem começa a partida.
- Não é permitido pular a vez de um jogador.
- Só o jogador da vez pode registrar pontuação nova.

### 2.2 Turnos
- **Rodada** = vez individual de um jogador (turno individual).
- Cada jogador tem **10 turnos** por partida; em cada turno preenche **uma** categoria.
- O turno avança automaticamente após um registro válido.
- Não é possível encerrar a vez sem pontuar.
- O **zero é uma pontuação válida**.
- A ordem dos turnos é fixa (J1, J2, … Jn, J1, …). Não há salto automático de jogadores.

### 2.3 Categorias e valores

Dez categorias, nesta nomenclatura:

| Categoria | Valores permitidos | Observação |
|---|---|---|
| Às | 0, 1, 2, 3, 4, 5 | |
| Duque | 0, 2, 4, 6, 8, 10 | |
| Terno | 0, 3, 6, 9, 12, 15 | |
| Quadra | 0, 4, 8, 12, 16, 20 | |
| Quina | 0, 5, 10, 15, 20, 25 | |
| Sena | 0, 6, 12, 18, 24, 30 | |
| Full | 0, 10, **15** | 15 = "de boca" |
| Seguida | 0, 20, **25** | 25 = "de boca" |
| Quadrada | 0, 30, **35** | 35 = "de boca" |
| General | 0, 40, **45** | 45 = **General de boca** (ver 2.6) |

Valores confirmados. A pontuação é escolhida por botões; não há digitação.

### 2.4 Edição e remoção
- Qualquer lançamento de **qualquer jogador** pode ser editado ou removido, sempre com **confirmação**.
- Editar ou remover **não consome turno** e não conta como nova posição preenchida.
- Remover deixa a categoria vazia.
- **Regra simples da V1:** se um lançamento for removido e o jogador não o refizer em outra categoria, a categoria fica sem pontuar (vale 0 no total). Não há mecanismo para devolver turnos nem para pular jogadores. Quem joga corretamente não é afetado.
- **Backlog:** a possibilidade de refazer em outra categoria depois de remover foi mapeada e adiada (`docs/BACKLOG.md`, item 1). A regra acima permanece em vigor.

### 2.5 Encerramento
- A partida **não pode ser encerrada antecipadamente** (exceto pelo General de boca).
- O encerramento fica disponível quando **todos os jogadores completaram seus 10 turnos**.
- Ao registrar o último lançamento, um **diálogo de confirmação** aparece automaticamente ("Encerrar partida?").
- Se o usuário cancelar, pode corrigir lançamentos e depois encerrar por um **botão "Encerrar partida"**.
- Depois de encerrada, a partida é imutável.
- Nenhum total, ranking ou classificação é exibido **durante** a partida.

> **Ajuste em relação ao documento antigo:** a condição de encerramento passa a ser "todos completaram os turnos" (e não "todas as categorias preenchidas"), para ser coerente com a regra simples de remoção da seção 2.4.

### 2.6 General de boca
- É o General feito na primeira jogada do turno. Ao registrar **45** no General, a partida **termina imediatamente** com vitória do jogador.
- Só um jogador pode fazê-lo, pois a partida acaba na hora.
- Ao escolher 45, o app pede confirmação: *"General de boca! Encerrar a partida agora?"*. O mesmo fluxo vale se o 45 for colocado por **edição**.
- No resultado:
  - o vencedor aparece com **999**, e a **soma real** das categorias fica visível em tamanho menor;
  - os demais jogadores são classificados pela **soma parcial** que tinham no momento do encerramento;
  - categorias ainda não preenchidas contam 0.

---

## 3. Resultado e classificação

- Total do jogador = soma dos valores lançados nas categorias.
- Ranking ordenado pela pontuação final, do maior para o menor.
- **Empate sem desempate artificial.** Posições consecutivas: com 3 empatados em 1º lugar entre 4 jogadores, os três ficam em **1º** e o quarto em **2º**.
- Se o empate for no topo, o resultado é apresentado como **empate**, sem vencedor único.
- O vencedor recebe destaque visual (com animação).

**Ações na tela de resultados**
1. **Jogar novamente:** mesmos participantes, cores e **mesma ordem** (quem começou a partida anterior começa de novo).
2. **Compartilhar:** botão único com as opções texto ou imagem (seção 8).
3. **Ver tabuleiro completo:** consulta somente leitura de todas as pontuações.
4. **Voltar ao início.**

---

## 4. Navegação

- Aplicativo web responsivo, uma tela principal com menu.
- **Desktop:** menu horizontal no topo. **Mobile:** barra fixa na parte inferior (o conteúdo reserva espaço para ela).
- Opções: **Início · Jogar · Histórico · Configurações**.
- **Jogar** leva ao tabuleiro da partida ativa, se houver; senão, ao fluxo de nova partida.

### 4.1 Tela inicial
- Com partida em andamento: o **Início** mostra o cartão **Partida em andamento**, com **Continuar partida** e **Abandonar partida** (com confirmação; a abandonada não entra no histórico). É o único caminho direto para abandonar. Ao **abrir o app sem endereço** (por exemplo, pelo ícone da tela inicial), ele vai direto ao tabuleiro da partida; tocar em Início mostra o cartão.
- Sem partida ativa: um botão grande e centralizado **Nova partida**, sem painel de recentes nem informações extras.
- **Nova partida** leva direto à seleção de jogadores (sem tela de regras).

### 4.2 Partida ativa e nova partida
Se o usuário tentar iniciar nova partida com outra ativa, aparece um aviso com:
- **Continuar partida**
- **Abandonar e iniciar nova** (descarta a anterior só após confirmação).

---

## 5. Seleção de jogadores

- Seleção por **cartões** (nome + cor), que podem ser marcados e desmarcados.
- São sugeridos os jogadores da **última partida iniciada** (mesmo que tenha sido abandonada); nomes e cores são reaproveitados automaticamente.
- Apenas esse grupo é guardado como sugestão; não há cadastro geral de jogadores.
- **Adicionar jogador** abre um formulário **na própria tela** (sem modal nem nova página): nome, cor e ação de adicionar. O novo jogador vira um cartão selecionável.
- A ordem segue a ordem de seleção/cadastro.
- O botão **Iniciar partida** fica na tela; a partida só começa ao tocá-lo, sem tela de resumo.
- Limites: 2 a 20 jogadores; regras de nome e cor conforme as já estabelecidas.

---

## 6. Partida em andamento

### 6.1 Faixa de participantes
Acima do tabuleiro, uma faixa com todos os participantes, cada um na sua cor. O jogador da vez tem destaque por cor com contorno/borda, nome destacado e o texto **"Sua vez"**.

A navegação entre tabuleiros é livre, mas só o jogador da vez registra pontuação nova.

### 6.2 Tabuleiro
Layout inspirado no controle de papel e caneta. A navegação entre os tabuleiros dos jogadores é feita **tocando no nome do jogador** na faixa de participantes (as setas laterais foram removidas em 16/12/2026, pois quase não eram usadas):

| Linha | Coluna 1 | Coluna 2 | Coluna 3 |
|---|---|---|---|
| 1 | Às | Full | Quadra |
| 2 | Duque | Seguida | Quina |
| 3 | Terno | Quadrada | Sena |
| 4 | | General | |

Visual: grade em "#" com a coluna do meio prolongada e fechada em U (como na folha de papel), dentro de uma moldura; o General fica fora das linhas, centralizado embaixo, em uma caixa leve. Selecionada, prévia e General usam um destaque recuado, para as linhas continuarem visíveis.

- Categoria preenchida: mostra só o valor, sem cor de fundo nem ícone.
- Categoria vazia: continua disponível conforme as regras de turno.
- Tocar em categoria preenchida: opções **editar** e **remover** (com confirmação).
- Tocar em categoria vazia (jogador da vez): os valores permitidos aparecem **abaixo do tabuleiro**, em **uma única linha**, com o **zero sempre por último**.
- **Confirmação ao pontuar:** ao tocar no valor, ele aparece como **prévia** na célula (texto vermelho) e o painel mostra **"Marcar X de Y"** com uma barra de contagem de **2 segundos**. **Não há botões**: ao fim da contagem o valor é registrado; tocar na **mesma categoria**, em **outra categoria** ou no **nome de outro jogador** cancela e nada é salvo.
- **Confirmação visível:** depois de registrar, aparece em verde **"✓ <jogador> marcou X de Y"** por cerca de **1,8 s** e então o tabuleiro **sempre** passa ao próximo jogador. Durante essa confirmação, toques nas categorias são ignorados (não cancelam nem adiam a troca). Tocar no nome de outro jogador navega para ele por escolha explícita.
- **General de boca (45)** e **edições** não usam a contagem: pedem confirmação explícita.
- Jogador da vez na faixa: seta ▼, cor cheia e o texto "Sua vez"; os demais ficam levemente apagados. Nomes longos (duplas) quebram em até duas linhas.

---

## 7. Histórico

- Cartões, do **mais recente para o mais antigo** (por data/hora de conclusão), sem filtros.
- Cada cartão mostra: data e hora, participantes com cores, vencedor ou empate, resultado em destaque.
- Ao abrir um cartão: primeiro o **resumo do resultado**, com a ação **Ver tabuleiro completo**.
- O tabuleiro histórico usa a mesma faixa de participantes (sem setas), mas é **somente leitura**.
- **Não há exclusão** individual nem limpeza do histórico.
- Partidas **abandonadas não entram** no histórico.

---

## 8. Compartilhamento

Botão único **Compartilhar** com duas opções.

### 8.1 Texto (formato aprovado)

```
🎲 *BOZÓ* · 12/12/2026
Ana venceu por 23 pontos! 🏆

🥇 *Ana* — 187
🥈 Bruno — 164
🥈 Carla — 164
🥉 Davi — 120

Marcado no Bozó
```

- Medalhas seguem a posição (empatados compartilham a medalha).
- Empate no topo: a frase de destaque vira **"🤝 Empate!"**, sem margem de pontos.
- General de boca: **"🎯 *GENERAL DE BOCA!* Ana venceu na hora!"**, com 999 no lugar do total do vencedor.
- Não lista a matriz de pontos por categoria.

### 8.2 Imagem
- Gerada em retrato **4:5** e enviada direto às opções de compartilhamento do dispositivo, sem prévia.
- Conteúdo: logotipo e identidade do Bozó, data, ranking completo (nome, cor, pontuação), destaque do vencedor, empate quando houver, indicação de **General de boca** quando aplicável.
- Salvar a imagem depende dos recursos do dispositivo e do navegador.

---

## 9. Identidade visual e experiência

- Estilo temático inspirado em **dados e jogos de tabuleiro**; cores marcantes sem prejudicar a leitura; descontraído, mas organizado.
- **Somente tema claro** na V1.
- **Animações em nível intermediário:** transição suave ao trocar de jogador, pequenos efeitos ao registrar pontuação, destaque animado para o vencedor.
- **Sons discretos:** ao registrar pontuação e ao finalizar a partida. Ficam **sempre ativos**, sem controle de silenciar.
- Consistência visual entre tabuleiro, histórico e resultados.

## 10. Configurações

Enxuta: apenas **informações sobre o Bozó** e **versão do aplicativo**. Sem indicadores de armazenamento nem gerenciamento de dados.

---

## 11. Persistência, offline e escopo

- Uso **pelo navegador**. O funcionamento **offline** (Service Worker) foi **adiado para depois do MVP** (decisão de 15/12/2026). Sem ele, o app precisa de conexão para ser aberto, mas os dados salvos continuam no aparelho.
- Dados em **IndexedDB**, atrás de uma camada própria de acesso.
- **Salvar a cada lançamento**; recuperar a partida ao recarregar a página.
- Armazenar: partidas, jogadores, pontuações, histórico e o grupo da última partida iniciada.
- Sem nuvem, sem sincronização e sem instalação como PWA na V1. Hospedagem ainda não definida (desenvolver e testar localmente primeiro).

**Fora do escopo da V1:** funcionamento offline (adiado), nuvem, PWA instalável, tema escuro, controle de som, exclusão/limpeza de histórico, filtros de histórico, configurações de armazenamento, login.

---

## 12. Decisões técnicas (proposta, aguardando aprovação)

| Tema | Proposta |
|---|---|
| Stack | HTML + CSS + JavaScript puro (ES Modules), sem frameworks e sem build |
| Camadas | **Regras do jogo** (JS puro, sem DOM, testável) · **Persistência** (camada sobre IndexedDB) · **Interface** |
| Roteamento | Por hash (`#/jogar`, `#/historico`, …), sem biblioteca |
| Offline | Service Worker com cache dos arquivos estáticos (**adiado** para depois do MVP) |
| Imagem do cartão | `<canvas>` nativo (sem `html2canvas`), proporção 4:5 |
| Compartilhar | Web Share API (com arquivo) e fallback de download/cópia |
| Sons | Web Audio gerado por código ou arquivos curtos locais; liberados após o primeiro toque do usuário |
| Testes | Testes unitários da camada de regras |

**Pontos de atenção:** o Web Share com imagem não funciona em todos os navegadores desktop (o fallback é obrigatório); o áudio em celulares exige gesto prévio do usuário (o toque na pontuação resolve).

---

## 13. Plano de implementação e andamento

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Núcleo de regras (turnos, edição/remoção, resultado, General de boca) com testes | ✅ Concluída |
| 2 | Persistência em IndexedDB (salvar a cada lançamento, recuperar, último grupo) | ✅ Concluída; validada no navegador (14 de 14) |
| 3 | Telas de jogo (seleção de jogadores, tabuleiro, faixa, pontuação, navegação responsiva) | ✅ Concluída |
| 4 | Fim de partida: resultados, histórico, tabuleiro somente leitura, jogar novamente | ✅ Concluída |
| 5 | Compartilhamento em texto e em imagem (cartão 4:5) | ✅ Concluída; falta validar no celular |
| — | Publicação no GitHub Pages | ⏳ Próximo passo |
| 7a | Ajustes funcionais após testes no celular (valores em uma linha, confirmação ao pontuar, Início com partida em andamento, nomes de duplas) | ✅ Concluída; falta validar no celular |
| 7b | Acabamento: sons, animações, confete, ícone da tela inicial, acessibilidade | ⏳ Próxima |
| 6 | Funcionamento offline (Service Worker) | ⏸️ Adiada para depois do MVP |

A programação de cada etapa só avança com a validação da anterior.

---

## 14. Registro de decisões desta rodada

| # | Decisão |
|---|---|
| 1 | General de boca = General de primeira jogada, opção **45**; encerra a partida na hora; apenas um jogador pode fazê-lo |
| 2 | "Jogar novamente" mantém a mesma ordem |
| 3 | Empate com posições consecutivas (1º, 1º, 1º, 2º) |
| 4 | Valores das categorias confirmados; 15, 25, 35 e 45 são os valores "de boca" |
| 5 | Edição/remoção em qualquer tabuleiro, com confirmação, sem consumir turno |
| 6 | Encerramento por diálogo automático; cancelar permite corrigir e encerrar por botão |
| 7 | Sugerir apenas os jogadores da última partida |
| 8 | Compartilhamento em texto no formato aprovado |
| A | Efeitos do General de boca aprovados (confirmação, 999 + soma real, demais pela soma parcial, vale também na edição) |
| B | Remoção sem tratamento especial: categoria removida e não refeita fica sem pontuar |
| C | "Última partida" = a última **iniciada**, mesmo que abandonada |

## 15. Decisões tomadas durante a implementação

Itens que não estavam nos documentos originais e foram definidos (ou assumidos provisoriamente) ao construir:

| Tema | Decisão | Situação |
|---|---|---|
| Condição de encerramento | Encerra quando todos completaram os 10 turnos; categoria removida e não refeita vale 0 | Aprovada |
| Partidas abandonadas | São descartadas, não entram no histórico; o grupo delas continua como sugestão | Aprovada |
| Nome do jogador | Obrigatório, **até 30 letras** (cabe nomes de duplas), sem repetir (ignora maiúsculas) | **Provisória** |
| Cor do jogador | Uma de 20 cores, sem repetir entre os jogadores da partida | **Provisória** |
| Endereços das telas | `#/inicio`, `#/jogar`, `#/jogar/nova`, `#/resultado/:id`, `#/historico`, `#/historico/:id` (e `/tabuleiro`), `#/config` | Implementada |
| Texto compartilhado | Remove `* _ ~` e crase dos nomes para não quebrar a formatação do WhatsApp | Implementada |
| Cartão de imagem | Sem emojis (variam por aparelho); sem a "soma real" no General de boca (mostra 999 e a faixa "GENERAL DE BOCA"); duas colunas acima de 10 jogadores | Implementada |
| Logotipo | Dado de face 5 em vermelho, provisório | **Provisório** |
| Paleta | Vermelho de dado, verde-azulado e amarelo sobre fundo de papel | **Provisória** |

## 16. Pendências

- Publicar no GitHub Pages e validar no celular: compartilhamento de imagem, toques e faixa com muitos jogadores.
- Etapa 7b decidida: mesma identidade visual e logotipo, fonte do sistema, som "dado e madeira", confete para o vencedor e animações em nível intermediário.
- Backlog (itens adiados, com contexto para retomar): `docs/BACKLOG.md`.
- Confirmar as regras reais de nome e cor (ou manter as provisórias).
- Etapa 6 (offline): retomar após o MVP.
