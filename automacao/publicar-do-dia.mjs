#!/usr/bin/env node
// Publicação diária SEM custo: coloca no ar os artigos agendados cuja data chegou
// (campo "publicado" <= hoje, horário de Brasília) e regenera blog, sitemap, feed e home.
// Não usa API nem chave. Respeita a pausa (BLOG_PAUSADO=sim ou arquivo conteudo/blog/PAUSADO).
// Uso: node automacao/publicar-do-dia.mjs [--hoje=AAAA-MM-DD]
import fs from "node:fs";
import path from "node:path";
import { RAIZ, PASTA_CONTEUDO, hojeBrasilia } from "./lib/util.mjs";
import { gerarSite } from "./gerar-site.mjs";

const ARQ_LOG = path.join(RAIZ, "automacao", "execucao.log");
const ARQ_REGISTRO = path.join(PASTA_CONTEUDO, "registro.jsonl");
const FILA_MINIMA = 7; // avisa quando restarem 7 dias ou menos de artigos agendados

fs.writeFileSync(ARQ_LOG, "");
const log = (msg) => {
  const linha = `${new Date().toISOString()} ${msg}`;
  console.log(linha);
  fs.appendFileSync(ARQ_LOG, linha + "\n");
};
const saida = (k, v) => process.env.GITHUB_OUTPUT && fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${String(v).replace(/\n/g, " ")}\n`);

const hoje = process.argv.find((a) => a.startsWith("--hoje="))?.slice(7) || hojeBrasilia();
const pausado = ["sim", "true", "1", "pausado", "yes"].includes(String(process.env.BLOG_PAUSADO || "").trim().toLowerCase()) || fs.existsSync(path.join(PASTA_CONTEUDO, "PAUSADO"));

if (pausado) {
  log("automação PAUSADA (BLOG_PAUSADO=sim ou arquivo conteudo/blog/PAUSADO). Nada foi publicado.");
  saida("resultado", "pausado");
} else {
  try {
    const pastaBlog = path.join(RAIZ, "blog");
    const antes = new Set(fs.existsSync(pastaBlog) ? fs.readdirSync(pastaBlog).filter((n) => fs.existsSync(path.join(pastaBlog, n, "index.html"))) : []);
    const r = gerarSite({ silencioso: true, hoje });
    const novos = r.slugsNoAr.filter((s) => !antes.has(s));
    log(`hoje ${hoje}: ${r.artigos} artigos no ar, ${r.agendados} agendados${r.ultimoAgendado ? ` (último em ${r.ultimoAgendado})` : ""}`);
    log(novos.length ? `publicados agora: ${novos.join(", ")}` : "nenhum artigo novo para hoje");
    saida("resultado", novos.length ? "publicado" : "nada-novo");
    saida("novos", novos.join(" "));
    saida("agendados", r.agendados);
    saida("ultimo", r.ultimoAgendado || "");
    saida("fila_baixa", r.agendados <= FILA_MINIMA ? "sim" : "nao");
    if (novos.length) fs.appendFileSync(ARQ_REGISTRO, JSON.stringify({ data: hoje, resultado: "publicado", modo: "agendado", slugs: novos, agendadosRestantes: r.agendados }) + "\n");
  } catch (e) {
    log(`ERRO ${e.message}`);
    saida("resultado", "falha");
    saida("erro", e.message.split("\n")[0]);
    fs.appendFileSync(ARQ_REGISTRO, JSON.stringify({ data: hoje, resultado: "falha", modo: "agendado", erro: e.message.slice(0, 500) }) + "\n");
    process.exitCode = 1;
  }
}
