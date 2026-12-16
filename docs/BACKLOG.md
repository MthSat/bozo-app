# Bozó — Backlog

Itens mapeados e **deliberadamente adiados**. Cada um traz o contexto para ser retomado sem precisar redescobrir a conversa.

---

## 1. Remover um lançamento e refazer em outra categoria

**Origem:** teste no celular, 15/12/2026.
**Decisão:** manter a regra atual (opção A). Retomar se virar problema real.

### Situação atual (opção A, em vigor)
Remover um lançamento esvazia a categoria, **não devolve a vez** e não cria turno novo. Se o jogador não refizer a pontuação em outra categoria, a categoria fica vazia e vale 0. A partida encerra quando todos usaram os 10 turnos. Quem joga corretamente não é afetado.

### Opções mapeadas

| Opção | Como funciona | Prós | Contras |
|---|---|---|---|
| **B. Remover só na própria vez** | Só quem está na vez pode remover o próprio lançamento e já preenche outra categoria | Simples | O erro costuma ser percebido **depois** que a vez passou |
| **C. Rodízio que pula quem completou** | A categoria removida volta a ser "devida"; o jogador a preenche na próxima vez dele. A partida termina quando **todas** as categorias de **todos** estão preenchidas | Cobre qualquer momento; volta à regra original do documento ("encerra com tudo preenchido") | Mexe no motor de turnos |
| **D. C + desfazer imediato** *(recomendada na conversa)* | Igual a C; se a categoria removida for a **última jogada feita**, a vez volta na hora para quem jogou | Resolve o erro mais comum (perceber logo depois de pontuar) | Um pouco mais de lógica |

### Onde mexer (para quando for implementar)
- `src/core/game.js`: `currentPlayerId` passaria a escolher o próximo jogador, a partir do último que jogou, que **ainda tenha categoria vazia**; `canFinish` passaria a ser "todos completos"; `turnsTaken` deixa de ser a fonte da verdade (derivar da quantidade de categorias preenchidas). Há um marcador `TODO(backlog #1)` em `removeScore`.
- Para a opção D: guardar `lastMove: { playerId, categoryId }` no estado da partida.
- **Compatibilidade:** o estado salvo já contém as pontuações, então partidas em andamento continuam abrindo; é preciso um passo de migração leve para o campo novo.
- `tests/core.test.js`: revisar os testes "remoção sem refazer" e "encerramento".
- Interface: o contador "jogada n/10" passaria a contar categorias preenchidas.
- Especificação: seções 2.4 e 2.5.

### Sinal para retomar
Quando a regra atual causar partidas com categoria vazia por engano de digitação com frequência perceptível.

---

## 2. Funcionamento offline (antiga etapa 6)
Service Worker com cache dos arquivos estáticos e aviso de "nova versão disponível". Fora do MVP por decisão de 15/12/2026. Exige HTTPS ou `localhost` (já atendido pelo GitHub Pages).

## 3. Etapa 7b — acabamento (próxima)
- Sons "dado e madeira" gerados por código: ao pontuar e ao encerrar, sempre ligados.
- Animações em nível intermediário: troca de jogador, "pulo" do valor ao pontuar, destaque do vencedor, respeitando "reduzir movimento".
- Confete curto para o vencedor.
- Ícone de tela inicial (`apple-touch-icon`) e ajustes de barra de status.
- Revisão de acessibilidade e de uso no celular.
- Remover o que ficou provisório (ver tabela da seção 15 da especificação).

## 4. Ajustes finos a observar no uso real
- Tempo da contagem de confirmação (hoje 2 s) e da confirmação verde antes de trocar de jogador (hoje 1,8 s): `CONFIRM_MS` e `SETTLE_MS` em `src/ui/game-view.js`.
- Dica "Toque em uma categoria para cancelar." no painel de contagem: foi mantida por descobribilidade (não há botões); pode ser removida se parecer redundante.
- Intensidade do "apagado" dos jogadores que não estão na vez (`.chip.is-dim` no CSS).
- Quebra de linha dos nomes de duplas na faixa de jogadores.

## 5. Teste mobile pendente
- Android: botão voltar do sistema, teclado cobrindo o formulário, barra de gestos sobre o menu, compartilhamento de imagem.
