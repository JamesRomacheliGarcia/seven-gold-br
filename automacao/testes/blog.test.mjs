// Testes da automação do blog. Rodar: cd automacao && npm test   (ou node --test testes/*.test.mjs)
// O fluxo completo roda numa CÓPIA do site em pasta temporária: nada do site real é alterado.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { markdownParaHtml } from "../lib/markdown.mjs";
import { validarArtigo, checarCopia } from "../lib/validar.mjs";
import { similaridade, carregarSite, carregarProdutos, carregarArtigos } from "../lib/util.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const site = carregarSite();
const catalogo = carregarProdutos();
const artigos = carregarArtigos();
const exemplo = () => JSON.parse(fs.readFileSync(path.join(RAIZ, "automacao/testes/exemplos/artigo-simulado.json"), "utf8"));

test("markdown escapa HTML e scripts vindos do modelo", () => {
  const { html } = markdownParaHtml('Texto <script>alert(1)</script> e [x](javascript:alert(1)) e [ok](/blog/)');
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("javascript:"));
  assert.ok(html.includes('<a class="link" href="/blog/">ok</a>'));
});

test("todos os artigos publicados passam na validação", () => {
  for (const a of artigos) {
    const { erros } = validarArtigo(a, { site, catalogo, artigos });
    assert.deepEqual(erros, [], a.slug);
  }
});

test("títulos, descrições e slugs são únicos", () => {
  for (const campo of ["slug", "titulo", "descricao"]) {
    const v = artigos.map((a) => a[campo]);
    assert.equal(new Set(v).size, v.length, campo);
  }
});

test("validação barra promessas proibidas, links quebrados e fonte fora da lista", () => {
  const a = { ...exemplo(), publicado: "2026-12-15" };
  a.corpo += "\nEste produto é 100% garantido e sem formol. Veja [isto](/blog/nao-existe/) e [aquilo](https://exemplo.com/x).\n";
  const { erros } = validarArtigo(a, { site, catalogo, artigos: [...artigos, a], modo: "automacao" });
  const texto = erros.join("\n");
  assert.match(texto, /100%/);
  assert.match(texto, /garantia/);
  assert.match(texto, /formol/);
  assert.match(texto, /link interno quebrado/);
  assert.match(texto, /link externo que não está nas fontes/);
});

test("validação barra assunto repetido", () => {
  const base = artigos.find((a) => a.slug === "cuidados-depois-da-progressiva");
  const a = { ...exemplo(), publicado: "2026-12-15", slug: "cuidados-apos-a-progressiva", titulo: "Cuidados depois da progressiva: o que fazer no dia e nas semanas seguintes", palavraChave: base.palavraChave };
  const { erros } = validarArtigo(a, { site, catalogo, artigos: [...artigos, a], modo: "automacao" });
  assert.ok(erros.some((e) => /parecido demais|palavra-chave já usada/.test(e)), erros.join("\n"));
});

test("similaridade separa assuntos diferentes", () => {
  assert.ok(similaridade("Pontas duplas: o que resolve", "Formol na progressiva: o que a Anvisa permite") < 0.2);
  assert.ok(similaridade("cuidados depois da progressiva", "Cuidados depois da progressiva: dia a dia") > 0.45);
});

test("detector de cópia acha trecho igual ao da fonte", () => {
  const fonte = "o fio de cabelo é protegido por uma camada externa de escamas chamada cutícula que se desgasta com o tempo";
  assert.ok(checarCopia(`Intro. ${fonte}. Fim.`, [fonte]).length > 0);
  assert.equal(checarCopia("Texto totalmente diferente, escrito do zero sobre outro assunto qualquer.", [fonte]).length, 0);
});

// ── fluxo completo, em cópia do site ──
function copiaDoSite() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "blog-sg-"));
  for (const item of ["index.html", "conteudo", "automacao/lib", "automacao/testes", "automacao/config.json", "automacao/gerar-site.mjs", "automacao/novo-artigo.mjs", "automacao/publicar-do-dia.mjs"])
    fs.cpSync(path.join(RAIZ, item), path.join(tmp, item), { recursive: true });
  return tmp;
}
const rodar = (tmp, args, env = {}) =>
  spawnSync(process.execPath, [path.join(tmp, "automacao/novo-artigo.mjs"), ...args], { cwd: tmp, encoding: "utf8", env: { ...process.env, ANTHROPIC_API_KEY: "", BLOG_PAUSADO: "", ...env } });

test("fluxo simulado: corrige, publica, atualiza fila, registro e sitemap", () => {
  const tmp = copiaDoSite();
  const r = rodar(tmp, ["--simular", "--sem-rede", "--falhar-primeira"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /revisão da tentativa 1: [1-9]/); // erro proposital na 1ª tentativa
  assert.match(r.stdout, /revisão da tentativa 2: 0/);
  assert.ok(fs.existsSync(path.join(tmp, "blog/reparador-de-pontas-como-usar/index.html")));
  const html = fs.readFileSync(path.join(tmp, "blog/reparador-de-pontas-como-usar/index.html"), "utf8");
  assert.match(html, /"@type":"BlogPosting"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/www.sevengoldbr.com\/blog\/reparador-de-pontas-como-usar\/">/);
  assert.match(fs.readFileSync(path.join(tmp, "sitemap.xml"), "utf8"), /reparador-de-pontas-como-usar/);
  const fila = JSON.parse(fs.readFileSync(path.join(tmp, "conteudo/blog/pautas.json"), "utf8"));
  assert.equal(fila.pautas.find((p) => p.slug === "reparador-de-pontas-como-usar")?.status, "publicada");
  const reg = fs.readFileSync(path.join(tmp, "conteudo/blog/registro.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(reg.at(-1).resultado, "publicado");

  // 2ª execução no mesmo dia: não publica de novo
  const r2 = rodar(tmp, ["--simular", "--sem-rede"]);
  assert.equal(r2.status, 0);
  assert.match(r2.stdout, /já existe artigo automático publicado hoje/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("pausa: variável BLOG_PAUSADO e arquivo PAUSADO impedem a publicação", () => {
  const tmp = copiaDoSite();
  const r = rodar(tmp, ["--simular", "--sem-rede"], { BLOG_PAUSADO: "sim" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /PAUSADA/);
  fs.writeFileSync(path.join(tmp, "conteudo/blog/PAUSADO"), "");
  const r2 = rodar(tmp, ["--simular", "--sem-rede"]);
  assert.match(r2.stdout, /PAUSADA/);
  assert.ok(!fs.existsSync(path.join(tmp, "blog/reparador-de-pontas-como-usar")));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("falha sem chave da API: sai com erro, registra a falha e não vaza segredo", () => {
  const tmp = copiaDoSite();
  const r = rodar(tmp, [], { ANTHROPIC_API_KEY: "" });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /ANTHROPIC_API_KEY não definida/);
  const reg = fs.readFileSync(path.join(tmp, "conteudo/blog/registro.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(reg.at(-1).resultado, "falha");
  fs.rmSync(tmp, { recursive: true, force: true });
});

// ── publicação agendada (sem API) ──
const publicarDia = (tmp, args, env = {}) =>
  spawnSync(process.execPath, [path.join(tmp, "automacao/publicar-do-dia.mjs"), ...args], { cwd: tmp, encoding: "utf8", env: { ...process.env, BLOG_PAUSADO: "", ...env } });

function artigoFuturo(tmp, data) {
  const a = { ...exemplo(), publicado: data, atualizado: data, origem: "teste" };
  fs.writeFileSync(path.join(tmp, "conteudo/blog/artigos", `${a.slug}.json`), JSON.stringify(a, null, 2));
  return a.slug;
}

test("agendamento: artigo com data futura só entra no site no dia marcado", () => {
  const tmp = copiaDoSite();
  const slug = artigoFuturo(tmp, "2099-01-01");
  const antes = publicarDia(tmp, ["--hoje=2098-12-31"]);
  assert.equal(antes.status, 0, antes.stdout + antes.stderr);
  assert.ok(!fs.existsSync(path.join(tmp, `blog/${slug}/index.html`)), "não pode aparecer antes do dia");
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, "sitemap.xml"), "utf8"), new RegExp(slug));
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, "blog/feed.xml"), "utf8"), new RegExp(slug));
  assert.doesNotMatch(fs.readFileSync(path.join(tmp, "index.html"), "utf8"), new RegExp(slug));

  const dia = publicarDia(tmp, ["--hoje=2099-01-01"]);
  assert.equal(dia.status, 0, dia.stdout + dia.stderr);
  assert.match(dia.stdout, new RegExp(`publicados agora: .*${slug}`));
  assert.ok(fs.existsSync(path.join(tmp, `blog/${slug}/index.html`)));
  assert.match(fs.readFileSync(path.join(tmp, "sitemap.xml"), "utf8"), new RegExp(slug));
  const reg = fs.readFileSync(path.join(tmp, "conteudo/blog/registro.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(reg.at(-1).modo, "agendado");
  assert.ok(reg.at(-1).slugs.includes(slug));

  const deNovo = publicarDia(tmp, ["--hoje=2099-01-01"]);
  assert.match(deNovo.stdout, /nenhum artigo novo para hoje/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("agendamento: a pausa também vale para a publicação diária", () => {
  const tmp = copiaDoSite();
  const slug = artigoFuturo(tmp, "2099-01-01");
  const r = publicarDia(tmp, ["--hoje=2099-01-01"], { BLOG_PAUSADO: "sim" });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /PAUSADA/);
  assert.ok(!fs.existsSync(path.join(tmp, `blog/${slug}/index.html`)));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("agendamento: artigo não pode linkar para outro que ainda não saiu", () => {
  const futuro = { ...exemplo(), slug: "artigo-do-futuro", titulo: "Um artigo que só sai no futuro distante do blog", publicado: "2099-01-01", descricao: "x".repeat(120) };
  const hoje = { ...exemplo(), publicado: "2026-12-15" };
  hoje.corpo += "\nVeja também [o artigo do futuro](/blog/artigo-do-futuro/).\n";
  const { erros } = validarArtigo(hoje, { site, catalogo, artigos: [...artigos, futuro, hoje] });
  assert.ok(erros.some((e) => /só sai em 2099-01-01/.test(e)), erros.join("\n"));
});

test("lote agendado: cada artigo só linka para artigos publicados até a data dele", () => {
  for (const a of artigos) {
    const { erros } = validarArtigo(a, { site, catalogo, artigos });
    assert.ok(!erros.some((e) => /só sai em/.test(e)), `${a.slug}: ${erros.join("; ")}`);
  }
});
