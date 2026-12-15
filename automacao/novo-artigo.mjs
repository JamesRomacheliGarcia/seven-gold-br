#!/usr/bin/env node
// Automação diária do blog Seven Gold:
//   1. respeita a pausa (variável BLOG_PAUSADO=sim no GitHub ou arquivo conteudo/blog/PAUSADO)
//   2. escolhe a próxima pauta que não repete nenhum artigo publicado
//   3. pesquisa em fontes confiáveis (Claude + busca na web limitada a domínios oficiais e científicos)
//   4. escreve o artigo em JSON, revisa com regras fixas (SEO, links, fontes reais, cópia, promessas proibidas)
//      e pede correção se algo falhar
//   5. grava o artigo, atualiza a fila e o registro, e gera as páginas do blog
// Uso: node automacao/novo-artigo.mjs [--simular] [--forcar] [--sem-rede] [--falhar-primeira]
import fs from "node:fs";
import path from "node:path";
import { RAIZ, PASTA_CONTEUDO, PASTA_ARTIGOS, lerJson, gravarJson, carregarSite, carregarProdutos, carregarArtigos, similaridade, slugificar, hojeBrasilia } from "./lib/util.mjs";
import { validarArtigo, checarCopia, normalizarUrl } from "./lib/validar.mjs";
import { checarFontes } from "./lib/links.mjs";
import { criarCliente, pesquisar, escrever, promptEscrita, proporPautas, custoEstimado, explicarErroApi, ErroAutomacao } from "./lib/ia.mjs";
import { criarClienteSimulado } from "./lib/simulado.mjs";
import { gerarSite } from "./gerar-site.mjs";

const args = new Set(process.argv.slice(2));
const SIMULAR = args.has("--simular");
const FORCAR = args.has("--forcar");
const SEM_REDE = args.has("--sem-rede");
const LIMIAR_REPETIDO = 0.45;

const ARQ_PAUTAS = path.join(PASTA_CONTEUDO, "pautas.json");
const ARQ_REGISTRO = path.join(PASTA_CONTEUDO, "registro.jsonl");
const ARQ_PAUSA = path.join(PASTA_CONTEUDO, "PAUSADO");
const ARQ_LOG = path.join(RAIZ, "automacao", "execucao.log");

// ── registro da execução (vai para o artefato do GitHub e para a issue em caso de falha) ──
const ocultar = (s) => String(s).replace(/sk-ant-[A-Za-z0-9_\-]+/g, "sk-ant-***");
fs.writeFileSync(ARQ_LOG, "");
function log(nivel, msg, dados) {
  const linha = `${new Date().toISOString()} ${nivel.padEnd(5)} ${ocultar(msg)}${dados ? " " + ocultar(JSON.stringify(dados)) : ""}`;
  console.log(linha);
  fs.appendFileSync(ARQ_LOG, linha + "\n");
}
function saidaGithub(chave, valor) {
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${chave}=${String(valor).replace(/\n/g, " ")}\n`);
}

export function estaPausado() {
  const v = String(process.env.BLOG_PAUSADO || "").trim().toLowerCase();
  return ["sim", "true", "1", "pausado", "yes"].includes(v) || fs.existsSync(ARQ_PAUSA);
}

/** Escolhe a 1ª pauta pendente que não se parece com nenhum artigo. Marca as repetidas. */
export function escolherPauta(pautas, artigos) {
  for (const p of pautas) {
    if (p.status !== "pendente") continue;
    const parecido = artigos
      .map((a) => ({ a, s: Math.max(similaridade(`${p.tema} ${p.palavraChave}`, `${a.titulo} ${a.palavraChave}`), similaridade(p.palavraChave, a.palavraChave)) }))
      .sort((x, y) => y.s - x.s)[0];
    if (parecido && parecido.s >= LIMIAR_REPETIDO) {
      p.status = "descartada";
      p.motivo = `parecida com "${parecido.a.slug}" (${parecido.s.toFixed(2)})`;
      log("info", `pauta ${p.id} descartada: ${p.motivo}`);
      continue;
    }
    return p;
  }
  return null;
}

/** Revisão completa: regras do site + fontes reais da pesquisa + cópia + links no ar. */
async function revisar(artigo, { site, catalogo, artigos, pesquisa }) {
  const { erros, avisos } = validarArtigo(artigo, { site, catalogo, artigos: [...artigos, artigo], modo: "automacao" });
  const vistas = new Set([...pesquisa.fontes.keys()].map(normalizarUrl));
  for (const f of artigo.fontes || []) {
    if (!vistas.has(normalizarUrl(f.url))) erros.push(`fonte que não apareceu na pesquisa (possível URL inventada): ${f.url}`);
  }
  const copiados = checarCopia(artigo.corpo || "", pesquisa.trechos || []);
  if (copiados.length) erros.push(`trechos copiados das fontes (reescreva com suas palavras): "${copiados.slice(0, 3).join('", "')}"`);
  if (!SEM_REDE && artigo.fontes?.length) {
    const r = await checarFontes(artigo.fontes);
    erros.push(...r.erros);
    avisos.push(...r.avisos);
  }
  return { erros, avisos };
}

async function principal() {
  const config = lerJson(path.join(RAIZ, "automacao", "config.json"));
  const hoje = hojeBrasilia();
  log("info", `início ${SIMULAR ? "(simulação) " : ""}${hoje}`);

  if (estaPausado()) {
    log("info", "automação PAUSADA (BLOG_PAUSADO=sim ou arquivo conteudo/blog/PAUSADO). Nada foi feito.");
    saidaGithub("resultado", "pausado");
    return;
  }

  const site = carregarSite();
  const catalogo = carregarProdutos();
  const artigos = carregarArtigos();
  if (!FORCAR && artigos.some((a) => a.origem === "automacao" && a.publicado === hoje)) {
    log("info", "já existe artigo automático publicado hoje. Nada a fazer.");
    saidaGithub("resultado", "ja-publicado-hoje");
    return;
  }

  const filaArq = lerJson(ARQ_PAUTAS);
  const uso = { entrada: 0, saida: 0, buscas: 0, leituras: 0 };
  let cliente;

  try {
    cliente = SIMULAR ? criarClienteSimulado({ falharPrimeiraEscrita: args.has("--falhar-primeira") }) : await criarCliente();
    let pauta = escolherPauta(filaArq.pautas, artigos);
    if (!pauta) {
      log("info", "fila de pautas vazia: pedindo novas pautas ao modelo");
      const novas = await proporPautas(cliente, { config, site, artigos, pautas: filaArq.pautas, uso });
      let n = filaArq.pautas.length;
      for (const p of novas) filaArq.pautas.push({ id: `p${String(++n).padStart(3, "0")}`, ...p, status: "pendente", origem: "automacao" });
      pauta = escolherPauta(filaArq.pautas, artigos);
      if (!pauta) throw new ErroAutomacao("Nenhuma pauta nova passou no filtro de assuntos repetidos.", "pautas");
    }
    log("info", `pauta escolhida ${pauta.id}: ${pauta.tema}`);

    const pesquisa = await pesquisar(cliente, { config, pauta, site, catalogo, uso });
    log("info", `pesquisa concluída: ${pesquisa.fontes.size} fontes vistas, ${pesquisa.trechos.length} trechos lidos`, { buscas: uso.buscas, leituras: uso.leituras });

    const prompt = promptEscrita({ site, catalogo, artigos, pauta, pesquisa, hoje });
    let artigo, revisao, tentativa = 0;
    while (tentativa < config.tentativasEscrita) {
      tentativa++;
      artigo = await escrever(cliente, { config, prompt, anterior: artigo, erros: revisao?.erros, uso });
      artigo.slug = slugificar(artigo.slug || artigo.titulo);
      if (artigos.some((a) => a.slug === artigo.slug)) artigo.slug = slugificar(`${artigo.slug}-${hoje}`);
      Object.assign(artigo, { publicado: hoje, atualizado: hoje, hora: new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date()), origem: "automacao", pauta: pauta.id, modelo: SIMULAR ? "simulado" : config.modelo });
      if (!artigo.tituloSeo) delete artigo.tituloSeo;
      revisao = await revisar(artigo, { site, catalogo, artigos, pesquisa });
      log(revisao.erros.length ? "aviso" : "info", `revisão da tentativa ${tentativa}: ${revisao.erros.length} erro(s)`, revisao.erros.length ? revisao.erros : undefined);
      if (!revisao.erros.length) break;
    }
    if (revisao.erros.length) throw new ErroAutomacao(`O artigo não passou na revisão depois de ${tentativa} tentativas.`, "revisao", revisao.erros);
    revisao.avisos.forEach((w) => log("aviso", w));

    // grava tudo de uma vez e gera o site; se o build falhar, desfaz o artigo
    const arqArtigo = path.join(PASTA_ARTIGOS, `${artigo.slug}.json`);
    const ordem = ["slug", "publicado", "atualizado", "hora", "titulo", "tituloSeo", "descricao", "resumo", "categoria", "capa", "palavraChave", "tags", "publico", "produtos", "corpo", "perguntas", "fontes", "origem", "pauta", "modelo"];
    gravarJson(arqArtigo, Object.fromEntries(ordem.filter((k) => artigo[k] !== undefined).map((k) => [k, artigo[k]])));
    try {
      gerarSite({ silencioso: true });
    } catch (e) {
      fs.rmSync(arqArtigo);
      throw new ErroAutomacao(`O site não foi gerado com o novo artigo: ${e.message}`, "build");
    }
    Object.assign(pauta, { status: "publicada", slug: artigo.slug, publicadaEm: hoje });
    gravarJson(ARQ_PAUTAS, filaArq);
    const custo = custoEstimado(uso, config.precoUSD);
    fs.appendFileSync(ARQ_REGISTRO, JSON.stringify({ data: hoje, resultado: "publicado", slug: artigo.slug, titulo: artigo.titulo, pauta: pauta.id, tentativas: tentativa, uso, custoUSD: Number(custo.toFixed(4)), simulado: SIMULAR || undefined }) + "\n");
    log("info", `publicado: /blog/${artigo.slug}/ (${tentativa} tentativa(s), custo estimado US$ ${custo.toFixed(2)})`);
    saidaGithub("resultado", "publicado");
    saidaGithub("slug", artigo.slug);
    saidaGithub("titulo", artigo.titulo);
  } catch (e) {
    gravarJson(ARQ_PAUTAS, filaArq); // guarda pautas descartadas/novas mesmo com falha
    const msg = e instanceof ErroAutomacao ? e.message : explicarErroApi(e, cliente);
    log("ERRO", `etapa ${e.etapa || "api"}: ${msg}`, e.detalhes);
    fs.appendFileSync(ARQ_REGISTRO, JSON.stringify({ data: hoje, resultado: "falha", etapa: e.etapa || "api", erro: ocultar(msg), detalhes: Array.isArray(e.detalhes) ? e.detalhes.map(ocultar).slice(0, 10) : undefined, uso, simulado: SIMULAR || undefined }) + "\n");
    saidaGithub("resultado", "falha");
    saidaGithub("erro", msg);
    process.exitCode = 1;
  }
}

await principal();
