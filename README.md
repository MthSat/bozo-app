# Bozó

Marcador auxiliar para o jogo de Bozó. HTML, CSS e JavaScript puro, sem build.

## Rodar o app

Os módulos ES exigem um servidor local (não funcionam abrindo o arquivo direto):

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

## Testes

```bash
npm test                      # regras, persistência (memória), sessão, telas, rotas, histórico (Node 20+)
# IndexedDB real: abra http://localhost:8000/tests/browser/idb-check.html
```

## Estrutura

```
index.html
src/
  core/      regras do jogo (puro, sem DOM)
  storage/   persistência (repositório + adaptadores IndexedDB e memória)
  app/       sessão (regras + persistência), rotas, roteador, regras provisórias de jogador
  ui/        telas e componentes
  share/     texto, cartão de imagem (canvas) e serviço de compartilhamento
  assets/    logotipo provisório (SVG)
  styles/    app.css (paleta provisória nas variáveis do :root)
tests/
```

## Publicar no GitHub Pages

O app é só arquivos estáticos, sem build. Depois de criar um repositório no GitHub:

```bash
git init
git add .
git commit -m "Bozó V1"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/NOME_DO_REPOSITORIO.git
git push -u origin main
```

No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch →
Branch: `main` / `(root)` → Save**. Em 1 a 2 minutos o app fica em
`https://SEU_USUARIO.github.io/NOME_DO_REPOSITORIO/`.

Para atualizar: `git add .`, `git commit -m "mensagem"` e `git push`.

Observação: os dados (partidas e histórico) ficam no navegador de cada aparelho e de cada endereço.
O endereço publicado e o `localhost` guardam dados separados.
