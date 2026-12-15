#!/usr/bin/env node
// Gera o blog estático a partir de conteudo/blog/artigos/*.json:
//   blog/index.html, blog/<slug>/index.html, blog/categoria/<id>/index.html, blog/feed.xml,
//   sitemap.xml, robots.txt, 404.html e o bloco "Do blog" da página inicial.
// Artigos com data futura ("publicado" depois de hoje, horário de Brasília) ficam agendados:
// são validados, mas só entram no site no dia marcado.
// Sem dependências. Uso: node automacao/gerar-site.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RAIZ, carregarSite, carregarProdutos, carregarArtigos, hojeBrasilia } from "./lib/util.mjs";
import { paginaArtigo, paginaLista, pagina404, blocoHome, feedRss, sitemap, robots } from "./lib/modelos.mjs";
import { validarArtigo } from "./lib/validar.mjs";

export function gerarSite({ raiz = RAIZ, silencioso = false, hoje = hojeBrasilia() } = {}) {
  const site = carregarSite();
  const catalogo = carregarProdutos();
  const todos = carregarArtigos();
  const log = (...m) => { if (!silencioso) console.log(...m); };

  // 1) Nada sai do ar com erro: valida tudo antes de escrever
  const problemas = [];
  for (const a of todos) {
    const { erros, avisos } = validarArtigo(a, { site, catalogo, artigos: todos, modo: "build" });
    erros.forEach((e) => problemas.push(`${a.slug}: ${e}`));
    avisos.forEach((w) => log(`aviso  ${a.slug}: ${w}`));
  }
  if (problemas.length) throw new Error(`Artigos com erro:\n- ${problemas.join("\n- ")}`);
  const artigos = todos.filter((a) => a.publicado <= hoje); // só o que já chegou a data
  const agendados = todos.filter((a) => a.publicado > hoje).sort((a, b) => a.publicado.localeCompare(b.publicado));

  const escrever = (rel, conteudo) => {
    const arq = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(arq), { recursive: true });
    fs.writeFileSync(arq, conteudo, "utf8");
  };

  // 2) Remove páginas de artigos que não existem mais (só pastas geradas por este script)
  const pastaBlog = path.join(raiz, "blog");
  if (fs.existsSync(pastaBlog)) {
    const slugs = new Set(artigos.map((a) => a.slug));
    for (const nome of fs.readdirSync(pastaBlog)) {
      const p = path.join(pastaBlog, nome);
      if (fs.statSync(p).isDirectory() && nome !== "categoria" && !slugs.has(nome) && fs.existsSync(path.join(p, "index.html"))) {
        fs.rmSync(p, { recursive: true });
        log(`removido blog/${nome}/`);
      }
    }
  }

  // 3) Páginas
  for (const a of artigos) escrever(`blog/${a.slug}/index.html`, paginaArtigo(site, catalogo, a, artigos));
  escrever("blog/index.html", paginaLista(site, artigos));
  for (const id of Object.keys(site.categorias))
    escrever(`blog/categoria/${id}/index.html`, paginaLista(site, artigos.filter((a) => a.categoria === id), { categoria: id }));
  escrever("blog/feed.xml", feedRss(site, artigos));
  escrever("sitemap.xml", sitemap(site, artigos));
  escrever("robots.txt", robots(site));
  escrever("404.html", pagina404(site, artigos));

  // 4) Bloco "Do blog" na página inicial, entre marcadores
  const home = path.join(raiz, "index.html");
  const html = fs.readFileSync(home, "utf8");
  const re = /(<!-- blog:inicio[^>]*-->)[\s\S]*?(<!-- blog:fim -->)/;
  if (!re.test(html)) throw new Error("index.html sem os marcadores <!-- blog:inicio --> e <!-- blog:fim -->");
  const novo = html.replace(re, `$1\n  ${blocoHome(site, artigos)}\n  $2`);
  if (novo !== html) fs.writeFileSync(home, novo, "utf8");

  log(`blog gerado: ${artigos.length} artigos no ar, ${agendados.length} agendados${agendados.length ? ` (próximo em ${agendados[0].publicado}, último em ${agendados.at(-1).publicado})` : ""}`);
  return { artigos: artigos.length, agendados: agendados.length, ultimoAgendado: agendados.at(-1)?.publicado || null, slugsNoAr: artigos.map((a) => a.slug) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    gerarSite();
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
