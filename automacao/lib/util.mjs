// Utilidades sem dependências: caminhos, leitura dos dados, texto e similaridade.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PASTA_CONTEUDO = path.join(RAIZ, "conteudo", "blog");
export const PASTA_ARTIGOS = path.join(PASTA_CONTEUDO, "artigos");

export const lerJson = (arquivo) => JSON.parse(fs.readFileSync(arquivo, "utf8"));
export const gravarJson = (arquivo, dados) =>
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2) + "\n", "utf8");

export function carregarSite() {
  return lerJson(path.join(PASTA_CONTEUDO, "site.json"));
}
export function carregarProdutos() {
  return lerJson(path.join(PASTA_CONTEUDO, "produtos.json"));
}

/** Artigos em ordem: mais novo primeiro (data, depois título). */
export function carregarArtigos(pasta = PASTA_ARTIGOS) {
  if (!fs.existsSync(pasta)) return [];
  return fs
    .readdirSync(pasta)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const a = lerJson(path.join(pasta, f));
      if (`${a.slug}.json` !== f) throw new Error(`Arquivo ${f} tem slug "${a.slug}": o nome do arquivo deve ser o slug.`);
      return a;
    })
    .sort((a, b) => (b.publicado + (b.hora || "")).localeCompare(a.publicado + (a.hora || "")) || a.titulo.localeCompare(b.titulo));
}

export const escapar = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function slugificar(texto) {
  return String(texto)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const PARADAS = new Set(
  ("a o e os as de da do das dos um uma uns umas para por com sem em no na nos nas que qual quais como quando " +
    "ao aos se seu sua seus suas mais menos ou e é ser ter tem cada sobre entre depois antes até isso esse essa " +
    "este esta o que pra pro vs x saiba tudo guia completo").split(" "),
);

/** Palavras significativas, sem acento, para comparar assuntos. */
export function termos(texto) {
  return String(texto)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 2 && !PARADAS.has(p))
    .map((p) => p.replace(/(oes|aes|ais|eis|s)$/, "")); // plural simples
}

/** Similaridade de Jaccard entre dois textos (0 a 1). */
export function similaridade(a, b) {
  const A = new Set(termos(a));
  const B = new Set(termos(b));
  if (!A.size || !B.size) return 0;
  let comum = 0;
  for (const t of A) if (B.has(t)) comum++;
  return comum / (A.size + B.size - comum);
}

/** Sequências de n palavras (para detectar trechos copiados). */
export function shingles(texto, n = 8) {
  const p = String(texto)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const out = new Set();
  for (let i = 0; i + n <= p.length; i++) out.add(p.slice(i, i + n).join(" "));
  return out;
}

export const contarPalavras = (texto) => String(texto).split(/\s+/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;

export function dataPorExtenso(iso) {
  const meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const [a, m, d] = iso.split("-").map(Number);
  return `${d} de ${meses[m - 1]} de ${a}`;
}

/** Data de hoje no fuso de Brasília (AAAA-MM-DD). */
export function hojeBrasilia(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

export function linkWhats(site, mensagem) {
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(mensagem)}`;
}
