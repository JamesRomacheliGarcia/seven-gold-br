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

### Automação diária

O GitHub Actions (`.github/workflows/blog-diario.yml`) roda todo dia às 07:00 (Brasília): pesquisa o
assunto em fontes oficiais e científicas, escreve o artigo com o Claude (Anthropic), revisa com as regras
acima, confere se as fontes existem e não foram copiadas, publica e confere se a página está no ar.

- **Chave da API**: segredo `ANTHROPIC_API_KEY` em Settings > Secrets and variables > Actions. Nunca no código.
- **Pausar**: variável `BLOG_PAUSADO` = `sim` (Settings > Secrets and variables > Actions > Variables).
  Para voltar, apague a variável ou troque para `nao`. Outra forma: aba Actions > Blog diário > Disable workflow.
- **Falhas**: a execução fica vermelha, uma issue "Automação do blog falhou" (rótulo `blog-automacao`) é
  aberta ou comentada, o log fica nos Artifacts da execução e a falha entra no `registro.jsonl`.
  Quando volta a funcionar, a issue é fechada sozinha.
- **Testar**: aba Actions > Blog diário > Run workflow > modo `simular` (fluxo inteiro, sem API e sem publicar).
  No computador: `cd automacao && npm install && npm test`.
- **Publicar um extra agora**: Run workflow > modo `publicar`.
