// Modelos HTML do blog. Mesmo topo, rodapé, fontes, cores e Meta Pixel do site principal.
import { escapar, dataPorExtenso, linkWhats, contarPalavras } from "./util.mjs";
import { markdownParaHtml, markdownParaTexto } from "./markdown.mjs";

const jsonLd = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

const pixel = (id) => `  <script>
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];
  var ev=['scroll','wheel','touchstart','pointerdown','mousemove','keydown'],go=function(){if(t)return;
  t=b.createElement(e);t.async=!0;t.src=v;b.head.appendChild(t);
  ev.forEach(function(x){f.removeEventListener(x,go,{passive:!0})})};
  ev.forEach(function(x){f.addEventListener(x,go,{passive:!0})});
  f.addEventListener('load',function(){setTimeout(go,1e4)})}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '${id}');
  fbq('track', 'PageView');
  </script>`;

function cabecaHtml(site, { titulo, descricao, url, imagem, tipo = "website", extra = "", robots = "index, follow, max-image-preview:large" }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>document.documentElement.classList.add("js");if(matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("calmo")</script>
  <title>${escapar(titulo)}</title>
  <meta name="description" content="${escapar(descricao)}">
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${url}">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="${escapar(site.nome)}">
  <meta property="og:type" content="${tipo}">
  <meta property="og:title" content="${escapar(titulo)}">
  <meta property="og:description" content="${escapar(descricao)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${imagem}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#0A0908">
  <link rel="alternate" type="application/rss+xml" title="${escapar(site.blogNome)}" href="${site.dominio}/blog/feed.xml">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="preload" as="font" type="font/woff2" href="/assets/fontes/cormorant-latin.woff2" crossorigin>
  <link rel="preload" as="font" type="font/woff2" href="/assets/fontes/manrope-latin.woff2" crossorigin>
${extra}  <link rel="stylesheet" href="/estilo.css">
  <link rel="stylesheet" href="/blog/blog.css">
${pixel(site.metaPixel)}
</head>`;
}

function topo(site, ativo = "blog") {
  const whats = linkWhats(site, "Olá, Seven Gold! Vim pelo blog e quero conhecer os produtos. Pode me ajudar?");
  return `<body class="pagina-blog">
<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${site.metaPixel}&amp;ev=PageView&amp;noscript=1"></noscript>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo">
  <a href="/" class="marca" aria-label="Seven Gold BR, página inicial">
    <img src="/assets/logo-completo-360.webp" alt="Seven Gold" class="marca-logo" width="360" height="309">
  </a>
  <nav class="menu" id="menu" aria-label="Principal">
    <a href="/#produtos">Produtos</a>
    <a href="/#saloes">Para salões</a>
    <a href="/blog/"${ativo === "blog" ? ' aria-current="page"' : ""}>Blog</a>
    <a href="/#duvidas">Pedido e entrega</a>
  </nav>
  <a class="botao botao--topo" data-whats data-msg="Olá, Seven Gold! Vim pelo blog e quero conhecer os produtos. Pode me ajudar?" href="${whats}" target="_blank" rel="noopener">Comprar pelo WhatsApp</a>
  <button class="menu-botao" type="button" aria-expanded="false" aria-controls="menu">Menu</button>
</header>`;
}

function rodape(site) {
  const whats = linkWhats(site, "Olá, Seven Gold! Vim pelo blog e quero conhecer os produtos. Pode me ajudar?");
  const cats = Object.entries(site.categorias)
    .map(([id, c]) => `<p><a href="/blog/categoria/${id}/">${escapar(c.nome)}</a></p>`)
    .join("\n        ");
  return `<footer class="rodape">
  <div class="contem">
    <img src="/assets/logo-completo.webp" alt="Seven Gold" class="rodape-logo" width="960" height="823" loading="lazy">
    <p class="rodape-slogan">Seu cabelo não é <em>figurante.</em></p>
    <div class="rodape-grade">
      <div>
        <p class="rodape-titulo">Sede</p>
        <p>${escapar(site.cidade)}-${escapar(site.estado)}</p>
        <p>Envio para todo o Brasil</p>
      </div>
      <div>
        <p class="rodape-titulo">Blog</p>
        ${cats}
      </div>
      <div>
        <p class="rodape-titulo">Contato</p>
        <p><a data-whats href="${whats}" target="_blank" rel="noopener">WhatsApp ${escapar(site.whatsappTexto)}</a></p>
        <p><a href="${site.instagram}" target="_blank" rel="noopener">Instagram @sevengoldbr</a></p>
        <p><a href="${site.facebook}" target="_blank" rel="noopener">Facebook</a></p>
      </div>
      <div>
        <p class="rodape-titulo">Seven Gold BR</p>
        <p><a href="/">Página inicial</a></p>
        <p>© <span data-ano>${new Date().getFullYear()}</span></p>
      </div>
    </div>
  </div>
</footer>

<a class="whats" data-whats data-msg="Olá, Seven Gold! Vim pelo blog e quero tirar uma dúvida." target="_blank" rel="noopener" aria-label="Conversar no WhatsApp" href="${linkWhats(site, "Olá, Seven Gold! Vim pelo blog e quero tirar uma dúvida.")}">
  <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.7L3 29l6.9-2.1c1.9 1 4 1.6 6.1 1.6 7 0 12.7-5.6 12.7-12.6S23 3 16 3Zm0 23.1c-1.9 0-3.8-.5-5.4-1.5l-.4-.2-4.1 1.2 1.3-4-.3-.4a10.4 10.4 0 0 1-1.6-5.6C5.5 9.8 10.2 5.2 16 5.2s10.5 4.6 10.5 10.4S21.8 26.1 16 26.1Zm5.8-7.8c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.7 5 .8.4 1.4.6 1.9.7.8.3 1.6.2 2.2.1.7-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4Z"/></svg>
</a>

<script src="/config.js"></script>
<script src="/app.js"></script>
</body>
</html>
`;
}

const urlArtigo = (site, a) => `${site.dominio}/blog/${a.slug}/`;
const urlCategoria = (site, id) => `${site.dominio}/blog/categoria/${id}/`;
export const tituloPagina = (a) => `${a.tituloSeo || a.titulo} | Seven Gold BR`;
export const minutosLeitura = (a) => Math.max(2, Math.round(contarPalavras(markdownParaTexto(a.corpo)) / 200));

function imagemCapa(site, a, { prioridade = false, classe = "artigo-capa-img", tamanhos = "100vw" } = {}) {
  const c = site.capas[a.capa] || site.capas.fio;
  const base = `/assets/blog/${c.arquivo}`;
  return `<img class="${classe}" src="${base}.webp" srcset="${base}-640.webp 640w, ${base}.webp 1200w" sizes="${tamanhos}" width="1200" height="630" alt="${escapar(c.alt)}"${prioridade ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

function cartao(site, a, nivel = "h2") {
  const cat = site.categorias[a.categoria];
  return `<article class="cartao">
        <a class="cartao-foto" href="/blog/${a.slug}/" tabindex="-1" aria-hidden="true">${imagemCapa(site, a, { classe: "", tamanhos: "(max-width: 760px) 100vw, 33vw" })}</a>
        <p class="sobretitulo"><a href="/blog/categoria/${a.categoria}/">${escapar(cat.nome)}</a></p>
        <${nivel} class="cartao-titulo"><a href="/blog/${a.slug}/">${escapar(a.titulo)}</a></${nivel}>
        <p class="cartao-resumo">${escapar(a.resumo)}</p>
        <p class="cartao-meta"><time datetime="${a.publicado}">${dataPorExtenso(a.publicado)}</time> · ${minutosLeitura(a)} min de leitura</p>
      </article>`;
}

/** Artigos mais próximos: mesma categoria, produtos e tags em comum. */
export function relacionados(artigo, todos, n = 3) {
  const pont = (b) => {
    let p = 0;
    if (b.categoria === artigo.categoria) p += 3;
    p += (b.produtos || []).filter((x) => (artigo.produtos || []).includes(x)).length * 2;
    p += (b.tags || []).filter((x) => (artigo.tags || []).includes(x)).length;
    return p;
  };
  return todos
    .filter((b) => b.slug !== artigo.slug)
    .map((b) => ({ b, p: pont(b) }))
    .sort((x, y) => y.p - x.p || y.b.publicado.localeCompare(x.b.publicado))
    .slice(0, n)
    .map((x) => x.b);
}

export function paginaArtigo(site, catalogo, a, todos) {
  const url = urlArtigo(site, a);
  const cat = site.categorias[a.categoria];
  const capa = site.capas[a.capa] || site.capas.fio;
  const imagem = `${site.dominio}/assets/blog/${capa.arquivo}.jpg`;
  const { html: corpo, sumario } = markdownParaHtml(a.corpo, site.dominio);
  const texto = markdownParaTexto(a.corpo);
  const produtos = (a.produtos || []).map((id) => catalogo.produtos.find((p) => p.id === id)).filter(Boolean);
  const rel = relacionados(a, todos);
  const hora = a.hora || "08:00";

  const grafo = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#artigo`,
        headline: a.titulo,
        description: a.descricao,
        image: [imagem],
        datePublished: `${a.publicado}T${hora}:00-03:00`,
        dateModified: `${a.atualizado || a.publicado}T${hora}:00-03:00`,
        inLanguage: "pt-BR",
        articleSection: cat.nome,
        keywords: [a.palavraChave, ...(a.tags || [])].filter(Boolean).join(", "),
        wordCount: contarPalavras(texto),
        mainEntityOfPage: url,
        isPartOf: { "@id": `${site.dominio}/blog/#blog` },
        author: { "@type": "Organization", "@id": `${site.dominio}/#organizacao`, name: site.nome, url: `${site.dominio}/` },
        publisher: { "@id": `${site.dominio}/#organizacao` },
        citation: (a.fontes || []).map((f) => f.url),
      },
      {
        "@type": "Organization",
        "@id": `${site.dominio}/#organizacao`,
        name: site.nome,
        url: `${site.dominio}/`,
        logo: { "@type": "ImageObject", url: `${site.dominio}/assets/icons/icon-512.png`, width: 512, height: 512 },
        sameAs: [site.instagram, site.facebook],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${site.dominio}/` },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${site.dominio}/blog/` },
          { "@type": "ListItem", position: 3, name: cat.nome, item: urlCategoria(site, a.categoria) },
          { "@type": "ListItem", position: 4, name: a.titulo, item: url },
        ],
      },
      ...(a.perguntas?.length
        ? [{
            "@type": "FAQPage",
            "@id": `${url}#perguntas`,
            mainEntity: a.perguntas.map((q) => ({ "@type": "Question", name: q.pergunta, acceptedAnswer: { "@type": "Answer", text: q.resposta } })),
          }]
        : []),
    ],
  };

  const extra = `  <meta property="article:published_time" content="${a.publicado}T${hora}:00-03:00">
  <meta property="article:modified_time" content="${a.atualizado || a.publicado}T${hora}:00-03:00">
  <meta property="article:section" content="${escapar(cat.nome)}">
  <link rel="preload" as="image" href="/assets/blog/${capa.arquivo}-640.webp" media="(max-width: 760px)" fetchpriority="high">
  <link rel="preload" as="image" href="/assets/blog/${capa.arquivo}.webp" media="(min-width: 761px)" fetchpriority="high">
  ${jsonLd(grafo)}
`;

  const msgArtigo = `Olá, Seven Gold! Li no blog o artigo "${a.titulo}" e quero tirar uma dúvida.`;
  const blocoProdutos = produtos.length
    ? `
  <section class="secao secao--clara cta-produtos" aria-labelledby="produtos-titulo">
    <div class="contem">
      <h2 id="produtos-titulo">Produtos citados neste artigo</h2>
      <ul class="cta-lista">
        ${produtos
          .map(
            (p) => `<li class="produto cta-produto">
          <img src="${p.imagem}" alt="${escapar(p.nome)}" width="160" height="160" loading="lazy">
          <div>
            <h3>${escapar(p.nome)}</h3>
            <p>${escapar(p.resumo)}</p>
            <ul class="versoes">${p.versoes.map(([v, pr]) => `<li>${escapar(v)} <strong>${escapar(pr)}</strong></li>`).join("")}</ul>
            <a class="link" data-whats data-msg="${escapar(`Olá, Seven Gold! Vim pelo blog e quero comprar: ${p.nome}.`)}" href="${linkWhats(site, `Olá, Seven Gold! Vim pelo blog e quero comprar: ${p.nome}.`)}" target="_blank" rel="noopener">Pedir pelo WhatsApp</a>
          </div>
        </li>`,
          )
          .join("\n        ")}
      </ul>
      <p class="cta-nota">Pedido pelo WhatsApp ${escapar(site.whatsappTexto)} · cartão de crédito, Pix ou boleto · frete grátis para todo o Brasil.</p>
    </div>
  </section>`
    : "";

  const blocoRel = rel.length
    ? `
  <section class="secao relacionados" aria-labelledby="leia-tambem">
    <div class="contem">
      <h2 id="leia-tambem">Leia também</h2>
      <div class="grade-cartoes">
      ${rel.map((b) => cartao(site, b, "h3")).join("\n      ")}
      </div>
    </div>
  </section>`
    : "";

  return `${cabecaHtml(site, { titulo: tituloPagina(a), descricao: a.descricao, url, imagem, tipo: "article", extra })}
${topo(site)}

<main id="conteudo">
  <article class="artigo">
    <header class="artigo-cabeca contem">
      <nav class="migalhas" aria-label="Você está em">
        <ol>
          <li><a href="/">Início</a></li>
          <li><a href="/blog/">Blog</a></li>
          <li><a href="/blog/categoria/${a.categoria}/">${escapar(cat.nome)}</a></li>
        </ol>
      </nav>
      <h1>${escapar(a.titulo)}</h1>
      <p class="artigo-resumo">${escapar(a.resumo)}</p>
      <p class="artigo-meta">Por ${escapar(site.nome)} · <time datetime="${a.publicado}">${dataPorExtenso(a.publicado)}</time>${a.atualizado && a.atualizado !== a.publicado ? ` · atualizado em <time datetime="${a.atualizado}">${dataPorExtenso(a.atualizado)}</time>` : ""} · ${minutosLeitura(a)} min de leitura</p>
    </header>
    <figure class="artigo-capa">
      ${imagemCapa(site, a, { prioridade: true })}
    </figure>
    <div class="artigo-grade contem">
      ${sumario.length >= 3 ? `<nav class="artigo-sumario" aria-labelledby="sumario-titulo">
        <p id="sumario-titulo" class="artigo-sumario-titulo">Neste artigo</p>
        <ol>
          ${sumario.map((s) => `<li><a href="#${s.id}">${escapar(s.texto)}</a></li>`).join("\n          ")}${a.perguntas?.length ? `\n          <li><a href="#perguntas-frequentes">Perguntas frequentes</a></li>` : ""}
        </ol>
      </nav>` : "<div></div>"}
      <div class="artigo-corpo">
${corpo}
${a.perguntas?.length ? `
        <section class="artigo-perguntas" aria-labelledby="perguntas-frequentes">
          <h2 id="perguntas-frequentes">Perguntas frequentes</h2>
          ${a.perguntas.map((q) => `<details class="pergunta"><summary>${escapar(q.pergunta)}</summary><p>${escapar(q.resposta)}</p></details>`).join("\n          ")}
        </section>` : ""}

        <aside class="artigo-cta">
          <p class="artigo-cta-titulo">Ficou com alguma dúvida?</p>
          <p>Fale com a Seven Gold pelo WhatsApp. A gente ajuda a escolher o produto e a versão certa para você ou para o seu salão.</p>
          <a class="botao" data-whats data-msg="${escapar(msgArtigo)}" href="${linkWhats(site, msgArtigo)}" target="_blank" rel="noopener">Tirar dúvida no WhatsApp</a>
        </aside>

        ${a.fontes?.length ? `<section class="artigo-fontes" aria-labelledby="fontes">
          <h2 id="fontes">Fontes</h2>
          <ol>
            ${a.fontes.map((f) => `<li><a class="link" href="${escapar(f.url)}" target="_blank" rel="noopener">${escapar(f.titulo)}</a>${f.veiculo ? `. ${escapar(f.veiculo)}` : ""}${f.data ? `, ${escapar(f.data)}` : ""}.</li>`).join("\n            ")}
          </ol>
        </section>` : ""}
        <p class="artigo-aviso">Conteúdo informativo. Produtos químicos para o cabelo devem ser usados como manda o rótulo, por profissional habilitado. Em caso de reação, interrompa o uso, enxágue com água corrente e procure um médico.</p>
      </div>
    </div>
  </article>
${blocoProdutos}
${blocoRel}
</main>

${rodape(site)}`;
}

export function paginaLista(site, artigos, { categoria = null } = {}) {
  const cat = categoria ? site.categorias[categoria] : null;
  const url = categoria ? urlCategoria(site, categoria) : `${site.dominio}/blog/`;
  const titulo = cat ? `${cat.nome}: artigos | Blog Seven Gold` : `${site.blogNome}: progressiva, tratamentos e salão`;
  const descricao = cat ? cat.descricao : site.blogDescricao;
  const capa = site.capas[cat ? cat.capa : "fio"];
  const lista = artigos;
  const [destaque, ...resto] = cat ? [null, ...lista] : lista;

  const grafo = {
    "@context": "https://schema.org",
    "@graph": [
      cat
        ? { "@type": "CollectionPage", "@id": `${url}#pagina`, name: `${cat.nome}`, description: descricao, url, isPartOf: { "@id": `${site.dominio}/blog/#blog` }, inLanguage: "pt-BR" }
        : {
            "@type": "Blog",
            "@id": `${site.dominio}/blog/#blog`,
            name: site.blogNome,
            description: descricao,
            url,
            inLanguage: "pt-BR",
            publisher: { "@type": "Organization", name: site.nome, url: `${site.dominio}/`, logo: { "@type": "ImageObject", url: `${site.dominio}/assets/icons/icon-512.png` } },
            blogPost: lista.slice(0, 30).map((a) => ({ "@type": "BlogPosting", headline: a.titulo, url: urlArtigo(site, a), datePublished: a.publicado })),
          },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${site.dominio}/` },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${site.dominio}/blog/` },
          ...(cat ? [{ "@type": "ListItem", position: 3, name: cat.nome, item: url }] : []),
        ],
      },
    ],
  };

  const chips = Object.entries(site.categorias)
    .map(([id, c]) => `<a class="chip" href="/blog/categoria/${id}/"${id === categoria ? ' aria-current="page"' : ""}>${escapar(c.nome)}</a>`)
    .join("\n        ");

  const destaqueHtml = destaque
    ? `
    <article class="destaque contem">
      <a class="destaque-foto" href="/blog/${destaque.slug}/" tabindex="-1" aria-hidden="true">${imagemCapa(site, destaque, { prioridade: true, classe: "", tamanhos: "(max-width: 900px) 100vw, 58vw" })}</a>
      <div class="destaque-texto">
        <p class="sobretitulo"><a href="/blog/categoria/${destaque.categoria}/">${escapar(site.categorias[destaque.categoria].nome)}</a> · mais recente</p>
        <h2><a href="/blog/${destaque.slug}/">${escapar(destaque.titulo)}</a></h2>
        <p>${escapar(destaque.resumo)}</p>
        <p class="cartao-meta"><time datetime="${destaque.publicado}">${dataPorExtenso(destaque.publicado)}</time> · ${minutosLeitura(destaque)} min de leitura</p>
      </div>
    </article>`
    : "";

  return `${cabecaHtml(site, { titulo, descricao, url, imagem: `${site.dominio}/assets/blog/${capa.arquivo}.jpg`, extra: `  ${jsonLd(grafo)}\n` })}
${topo(site)}

<main id="conteudo">
  <header class="blog-cabeca contem">
    <nav class="migalhas" aria-label="Você está em">
      <ol>
        <li><a href="/">Início</a></li>
        <li><a href="/blog/">Blog</a></li>${cat ? `\n        <li><span aria-current="page">${escapar(cat.nome)}</span></li>` : ""}
      </ol>
    </nav>
    <h1>${cat ? escapar(cat.nome) : "Dúvidas sobre cabelo e salão, respondidas com fonte"}</h1>
    <p class="blog-intro">${escapar(descricao)}</p>
    <nav class="chips" aria-label="Categorias do blog">
        ${cat ? `<a class="chip" href="/blog/">Todos</a>\n        ` : ""}${chips}
    </nav>
  </header>
${destaqueHtml}
  <section class="secao lista-artigos" aria-label="${cat ? "Artigos da categoria" : "Todos os artigos"}">
    <div class="contem">
      ${resto.length ? `<div class="grade-cartoes">\n      ${resto.map((a) => cartao(site, a)).join("\n      ")}\n      </div>` : "<p>Os primeiros artigos desta categoria chegam em breve.</p>"}
    </div>
  </section>
</main>

${rodape(site)}`;
}

export function pagina404(site, artigos) {
  return `${cabecaHtml(site, { titulo: "Página não encontrada | Seven Gold BR", descricao: "Esta página não existe. Veja os produtos e o blog da Seven Gold BR.", url: `${site.dominio}/404.html`, imagem: `${site.dominio}/assets/blog/capa-fio.jpg`, robots: "noindex, follow" })}
${topo(site, "")}

<main id="conteudo">
  <header class="blog-cabeca contem">
    <h1>Esta página não existe</h1>
    <p class="blog-intro">O endereço pode ter mudado. Comece pelos produtos ou pelos artigos mais recentes do blog.</p>
    <div class="acoes"><a class="botao" href="/#produtos">Ver produtos e preços</a><a class="botao botao--secundario" href="/blog/">Ir para o blog</a></div>
  </header>
  <section class="secao lista-artigos">
    <div class="contem">
      <div class="grade-cartoes">
      ${artigos.slice(0, 3).map((a) => cartao(site, a)).join("\n      ")}
      </div>
    </div>
  </section>
</main>

${rodape(site)}`;
}

/** Bloco "Do blog" injetado na página inicial (links internos a partir da home). */
export function blocoHome(site, artigos) {
  const ultimos = artigos.slice(0, 3);
  if (!ultimos.length) return "";
  return `<section id="blog" class="secao" data-secao="blog" data-cena="Bastidores em texto" aria-labelledby="home-blog-titulo">
    <div class="contem">
      <div class="home-blog-cabeca" data-revelar>
        <p class="credito">Cena 07 · Bastidores em texto</p>
        <h2 id="home-blog-titulo">Do blog <em>Seven Gold.</em></h2>
        <p>Respostas sobre progressiva, tratamentos e rotina de salão, com fonte.</p>
        <a href="/blog/" class="link">Ver todos os artigos</a>
      </div>
      <ul class="home-blog-lista" data-revelar>
        ${ultimos
          .map(
            (a) => `<li><a href="/blog/${a.slug}/"><span class="home-blog-cat">${escapar(site.categorias[a.categoria].nome)}</span><span class="home-blog-titulo">${escapar(a.titulo)}</span></a></li>`,
          )
          .join("\n        ")}
      </ul>
    </div>
  </section>`;
}

export function feedRss(site, artigos) {
  const itens = artigos
    .slice(0, 30)
    .map(
      (a) => `    <item>
      <title>${escapar(a.titulo)}</title>
      <link>${urlArtigo(site, a)}</link>
      <guid isPermaLink="true">${urlArtigo(site, a)}</guid>
      <pubDate>${new Date(`${a.publicado}T${a.hora || "08:00"}:00-03:00`).toUTCString()}</pubDate>
      <category>${escapar(site.categorias[a.categoria].nome)}</category>
      <description>${escapar(a.descricao)}</description>
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapar(site.blogNome)}</title>
    <link>${site.dominio}/blog/</link>
    <atom:link href="${site.dominio}/blog/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${escapar(site.blogDescricao)}</description>
    <language>pt-BR</language>
${itens}
  </channel>
</rss>
`;
}

export function sitemap(site, artigos) {
  const hoje = artigos[0]?.atualizado || artigos[0]?.publicado;
  const maisRecente = (lista) => lista.map((a) => a.atualizado || a.publicado).sort().pop() || hoje;
  const urls = [
    { loc: `${site.dominio}/`, lastmod: maisRecente(artigos) },
    { loc: `${site.dominio}/blog/`, lastmod: maisRecente(artigos) },
    ...Object.keys(site.categorias).map((id) => ({ loc: urlCategoria(site, id), lastmod: maisRecente(artigos.filter((a) => a.categoria === id)) })),
    ...artigos.map((a) => ({ loc: urlArtigo(site, a), lastmod: a.atualizado || a.publicado })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`;
}

export function robots(site) {
  return `User-agent: *
Allow: /
Disallow: /conteudo/
Disallow: /automacao/

Sitemap: ${site.dominio}/sitemap.xml
`;
}
