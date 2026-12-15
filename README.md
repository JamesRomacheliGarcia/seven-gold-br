# Seven Gold BR

Site da Seven Gold BR, cosméticos capilares de Marília-SP.

Site estático (HTML, CSS e JavaScript), publicado pelo GitHub Pages.

- `index.html`: a página
- `estilo.css`: cores, fontes e layout
- `config.js`: WhatsApp, e-mail do formulário e quadros do vídeo
- `app.js`: vídeo que toca com a rolagem, menu, WhatsApp e formulário
- `assets/`: quadros do vídeo, fotos, produtos e logo

Para ver no computador: `python -m http.server 4173` nesta pasta e abra http://localhost:4173.

## Blog (https://www.sevengoldbr.com/blog/)

Os artigos ficam em `conteudo/blog/artigos/*.json` (um arquivo por artigo, texto em Markdown simples).
As páginas em `blog/`, o `sitemap.xml`, o `robots.txt`, o `404.html`, o feed `blog/feed.xml` e o bloco
"Do blog" da home são **gerados**: não edite à mão. Depois de mudar um artigo, rode:

    node automacao/gerar-site.mjs

O gerador recusa artigo com problema (título ou descrição repetidos, link interno quebrado, link externo
fora das fontes, promessa proibida como "cura", "100%" ou "sem formol", texto curto etc.).

- `conteudo/blog/site.json`: nome, contatos, categorias e capas
- `conteudo/blog/produtos.json`: os únicos fatos e preços de produto que os artigos podem usar
- `conteudo/blog/pautas.json`: fila de assuntos da automação (acrescente itens com status `pendente`)
- `conteudo/blog/registro.jsonl`: histórico de cada execução (publicado ou falha, custo estimado)

### Publicação diária (sem custo)

Os artigos ficam prontos em `conteudo/blog/artigos/*.json`, cada um com a data em `publicado`. Artigo com
data futura fica **agendado**: passa pela revisão, mas só entra no site, no sitemap, no feed e na home no dia
marcado. Um artigo nunca linka para outro que ainda não saiu (o gerador recusa).

O GitHub Actions (`.github/workflows/blog-diario.yml`) roda todo dia às 07:00 (Brasília), coloca no ar o
artigo do dia, faz o commit, pede a atualização do GitHub Pages e confere se a página respondeu.
Não usa API nem chave.

- **Fila acabando**: quando restam 7 artigos agendados ou menos, abre a issue "Fila do blog acabando"
  (rótulo `blog-fila`). É a hora de pedir um novo lote de artigos ao Claude. A issue fecha sozinha quando a
  fila é reabastecida.
- **Pausar**: variável `BLOG_PAUSADO` = `sim` (Settings > Secrets and variables > Actions > Variables).
  Para voltar, apague a variável. Outra forma: aba Actions > Blog diário > Disable workflow.
- **Falhas**: a execução fica vermelha, a issue "Automação do blog falhou" (rótulo `blog-automacao`) é aberta
  ou comentada, o log fica nos Artifacts da execução e a falha entra no `registro.jsonl`. Fecha sozinha
  quando volta a funcionar.
- **Testar**: Actions > Blog diário > Run workflow > `simular` (mostra o que mudaria, sem publicar).
  No computador: `cd automacao && npm test`. Para ver como o site fica num dia futuro:
  `node automacao/publicar-do-dia.mjs --hoje=2027-01-10` (depois rode `node automacao/gerar-site.mjs`
  para voltar ao dia de hoje; não faça commit disso).
- **Novo lote**: cada artigo é um JSON em `conteudo/blog/artigos/`, com `publicado` no dia desejado.
  Rode `node automacao/gerar-site.mjs` para validar e faça commit. Marque as pautas usadas em `pautas.json`.

### Opcional: gerar artigos com IA (pago)

`automacao/novo-artigo.mjs` escreve um artigo novo com o Claude (Anthropic): pesquisa em fontes oficiais e
científicas, escreve, revisa (fontes reais, sem cópia, sem promessas proibidas) e publica. Só roda pelo
modo `gerar-com-ia` do workflow e exige o segredo `ANTHROPIC_API_KEY` (uma chave de API do Console da
Anthropic, que começa com `sk-ant-api03-`; o uso é cobrado à parte da assinatura do Claude).
