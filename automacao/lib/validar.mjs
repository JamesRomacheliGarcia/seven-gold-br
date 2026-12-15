// Regras de qualidade e SEO de um artigo. O build recusa artigo inválido; a automação
// também roda as checagens extras (fontes reais, cópia, assunto repetido).
import { contarPalavras, similaridade, shingles } from "./util.mjs";
import { markdownParaTexto, linksDoMarkdown } from "./markdown.mjs";
import { tituloPagina } from "./modelos.mjs";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

// Promessas que a Seven Gold não pode fazer (CDC e Anvisa) e frases que soam a invenção.
export const PROIBIDOS = [
  [/\bcura(r|m|do|da)?\b/i, "promessa de cura"],
  [/\bgarantid[oa]s?\b|\bgarantimos\b|\bgarantia de resultado/i, "promessa de garantia"],
  [/\b100\s?%/i, "percentual absoluto (100%)"],
  [/\b(sem|livre de|zero) formol\b/i, "afirmação sobre ausência de formol (não confirmada pela empresa)"],
  [/aprovad[oa]s? pela anvisa|certificad[oa]s? pela anvisa/i, "afirmação de aprovação pela Anvisa"],
  [/\bmilagr/i, "promessa milagrosa"],
  [/\b(o|a) melhor(es)? do (mercado|brasil)\b|\bn[ºo°]\s?1\b/i, "superlativo comparativo"],
  [/\bestudos (mostram|comprovam)\b(?![^.]*\])/i, "'estudos mostram' sem link para a fonte"],
  [/\bclientes? (disse|contou|relatou|afirma)/i, "depoimento de cliente (não verificável)"],
];

export function linksInternosPermitidos(site, artigos) {
  const ok = new Set(["/", "/#produtos", "/#saloes", "/#duvidas", "/#visita", "/blog/"]);
  for (const id of Object.keys(site.categorias)) ok.add(`/blog/categoria/${id}/`);
  for (const a of artigos) ok.add(`/blog/${a.slug}/`);
  return ok;
}

/** Erros (bloqueiam) e avisos de um artigo, comparando com os demais. */
export function validarArtigo(a, { site, catalogo, artigos = [], modo = "build" }) {
  const erros = [];
  const avisos = [];
  const outros = artigos.filter((b) => b.slug !== a.slug);
  const exigir = (cond, msg) => { if (!cond) erros.push(msg); };

  exigir(typeof a.slug === "string" && SLUG.test(a.slug) && a.slug.length <= 80, `slug inválido: "${a.slug}"`);
  exigir(typeof a.titulo === "string" && a.titulo.length >= 25 && a.titulo.length <= 95, `título deve ter 25 a 95 caracteres (tem ${a.titulo?.length})`);
  if (a.tituloSeo) exigir(a.tituloSeo.length <= 62, `tituloSeo deve ter até 62 caracteres (tem ${a.tituloSeo.length})`);
  else if (a.titulo?.length > 62) avisos.push("título longo sem tituloSeo: o Google pode cortar no resultado");
  exigir(typeof a.descricao === "string" && a.descricao.length >= 110 && a.descricao.length <= 165, `descrição deve ter 110 a 165 caracteres (tem ${a.descricao?.length})`);
  exigir(typeof a.resumo === "string" && a.resumo.length >= 80 && a.resumo.length <= 340, `resumo deve ter 80 a 340 caracteres (tem ${a.resumo?.length})`);
  exigir(site.categorias[a.categoria], `categoria desconhecida: ${a.categoria}`);
  exigir(site.capas[a.capa], `capa desconhecida: ${a.capa}`);
  exigir(DATA.test(a.publicado || ""), "data de publicação inválida");
  if (a.atualizado) exigir(DATA.test(a.atualizado) && a.atualizado >= a.publicado, "data de atualização inválida");
  exigir(typeof a.palavraChave === "string" && a.palavraChave.length >= 3, "falta palavra-chave");
  exigir(Array.isArray(a.produtos) && a.produtos.length <= 3, "produtos: lista de até 3");
  for (const id of a.produtos || []) exigir(catalogo.produtos.some((p) => p.id === id), `produto inexistente: ${id}`);

  // títulos, descrições e slugs únicos no site
  for (const b of outros) {
    if (tituloPagina(b) === tituloPagina(a)) erros.push(`título repetido com "${b.slug}"`);
    if (b.descricao === a.descricao) erros.push(`descrição repetida com "${b.slug}"`);
  }

  // corpo
  const corpo = String(a.corpo || "");
  const texto = markdownParaTexto(corpo);
  // conta o corpo e as perguntas frequentes, que também ficam visíveis na página
  const palavras = contarPalavras(texto) + contarPalavras((a.perguntas || []).map((q) => `${q.pergunta} ${q.resposta}`).join(" "));
  const minimo = modo === "automacao" ? 700 : 550;
  exigir(palavras >= minimo && palavras <= 2600, `texto com ${palavras} palavras (o mínimo é ${minimo} e o máximo 2600)`);
  const h2 = (corpo.match(/^##\s+/gm) || []).length;
  exigir(h2 >= 3, `corpo precisa de pelo menos 3 subtítulos ## (tem ${h2})`);
  exigir(!/^#\s+/m.test(corpo), "o corpo não pode ter título # (o H1 é o título do artigo)");
  exigir(!/<\/?[a-z][^>]*>/i.test(corpo), "o corpo não pode ter HTML");

  const permitidos = linksInternosPermitidos(site, artigos.some((b) => b.slug === a.slug) ? artigos : [...artigos, a]);
  const fontesUrls = new Set((a.fontes || []).map((f) => normalizarUrl(f.url)));
  let internosParaArtigos = 0;
  for (const { url } of linksDoMarkdown(corpo)) {
    if (url.startsWith("/")) {
      if (!permitidos.has(url)) erros.push(`link interno quebrado: ${url}`);
      const alvo = outros.find((b) => url === `/blog/${b.slug}/`);
      if (alvo && alvo.publicado > a.publicado) erros.push(`link para artigo que só sai em ${alvo.publicado}: ${url}`);
      if (url.startsWith("/blog/") && !url.startsWith("/blog/categoria/") && url !== "/blog/" && url !== `/blog/${a.slug}/`) internosParaArtigos++;
    } else if (/^https:\/\//.test(url)) {
      if (!fontesUrls.has(normalizarUrl(url))) erros.push(`link externo que não está nas fontes: ${url}`);
    } else erros.push(`link com formato não aceito: ${url}`);
  }
  const minInternos = Math.min(2, outros.length);
  exigir(internosParaArtigos >= minInternos, `faltam links para outros artigos do blog (tem ${internosParaArtigos}, mínimo ${minInternos})`);

  // perguntas
  exigir(Array.isArray(a.perguntas) && a.perguntas.length >= 2 && a.perguntas.length <= 6, "de 2 a 6 perguntas frequentes");
  for (const q of a.perguntas || []) {
    exigir(/\?$/.test(q.pergunta?.trim() || ""), `pergunta sem "?": ${q.pergunta}`);
    exigir(q.resposta?.length >= 40 && q.resposta.length <= 700, `resposta com tamanho fora de 40 a 700: ${q.pergunta}`);
  }

  // fontes
  const minFontes = modo === "automacao" ? 2 : 1;
  exigir(Array.isArray(a.fontes) && a.fontes.length >= minFontes, `pelo menos ${minFontes} fonte(s)`);
  for (const f of a.fontes || []) {
    exigir(/^https:\/\/[^\s]+$/.test(f.url || ""), `fonte com URL inválida: ${f.url}`);
    exigir(f.titulo?.length >= 5, `fonte sem título: ${f.url}`);
  }

  // promessas proibidas (corpo, título, resumo, perguntas)
  const tudo = [a.titulo, a.descricao, a.resumo, texto, ...(a.perguntas || []).flatMap((q) => [q.pergunta, q.resposta])].join("\n");
  for (const [re, motivo] of PROIBIDOS) {
    const m = tudo.match(re);
    if (m) erros.push(`${motivo}: "${trecho(tudo, m.index)}"`);
  }

  // assunto repetido
  if (modo === "automacao") {
    for (const b of outros) {
      const s = similaridade(`${a.titulo} ${a.palavraChave}`, `${b.titulo} ${b.palavraChave}`);
      if (s >= 0.45) erros.push(`assunto parecido demais com "${b.titulo}" (similaridade ${s.toFixed(2)})`);
      if (b.palavraChave && a.palavraChave && b.palavraChave.toLowerCase() === a.palavraChave.toLowerCase())
        erros.push(`palavra-chave já usada em "${b.slug}"`);
    }
  }
  return { erros, avisos };
}

/** Nenhuma sequência de 8 palavras igual aos trechos lidos nas fontes. */
export function checarCopia(corpo, trechosFontes) {
  const nossos = shingles(markdownParaTexto(corpo), 8);
  const iguais = [];
  for (const t of trechosFontes) for (const s of shingles(t, 8)) if (nossos.has(s)) iguais.push(s);
  return [...new Set(iguais)];
}

export function normalizarUrl(u) {
  try {
    const x = new URL(String(u).trim());
    x.hash = "";
    for (const k of [...x.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(k)) x.searchParams.delete(k);
    return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "") + (x.search || "")).toLowerCase();
  } catch {
    return String(u);
  }
}

const trecho = (t, i) => t.slice(Math.max(0, i - 30), i + 40).replace(/\s+/g, " ").trim();
