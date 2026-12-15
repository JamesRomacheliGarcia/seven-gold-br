// Markdown mínimo e seguro para o corpo dos artigos.
// Aceita: ## e ### (títulos), parágrafos, listas (- e 1.), > (nota), **negrito**, *itálico*, [texto](url).
// Todo o resto é escapado: o texto que vem da IA nunca vira HTML/JS cru.
import { escapar, slugificar } from "./util.mjs";

const URL_OK = /^(https:\/\/[^\s"'<>]+|\/[^\s"'<>]*|#[a-z0-9-]+)$/i;

export function inline(texto, dominio = "") {
  let s = escapar(texto);
  // links primeiro (o texto do link já está escapado)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, rotulo, url) => {
    const u = url.replace(/&amp;/g, "&");
    if (!URL_OK.test(u)) return rotulo;
    const externo = /^https:\/\//i.test(u) && !(dominio && u.startsWith(dominio));
    const href = escapar(u);
    return externo
      ? `<a class="link" href="${href}" target="_blank" rel="noopener">${rotulo}</a>`
      : `<a class="link" href="${href}">${rotulo}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return s;
}

/** Converte o corpo em HTML. Devolve também os títulos ## para o sumário. */
export function markdownParaHtml(md, dominio = "") {
  const linhas = String(md).replace(/\r\n?/g, "\n").split("\n");
  const html = [];
  const sumario = [];
  const usados = new Set();
  let par = [];
  let lista = null; // {tipo, itens}
  let nota = [];

  const fecharPar = () => {
    if (par.length) html.push(`<p>${inline(par.join(" "), dominio)}</p>`);
    par = [];
  };
  const fecharLista = () => {
    if (lista) html.push(`<${lista.tipo}>${lista.itens.map((i) => `<li>${inline(i, dominio)}</li>`).join("")}</${lista.tipo}>`);
    lista = null;
  };
  const fecharNota = () => {
    if (nota.length) html.push(`<aside class="nota"><p>${inline(nota.join(" "), dominio)}</p></aside>`);
    nota = [];
  };
  const fecharTudo = () => { fecharPar(); fecharLista(); fecharNota(); };

  for (const bruta of linhas) {
    const l = bruta.trim();
    let m;
    if (!l) { fecharTudo(); continue; }
    if ((m = l.match(/^(#{2,3})\s+(.+)$/))) {
      fecharTudo();
      const nivel = m[1].length;
      let id = slugificar(m[2]) || "secao";
      while (usados.has(id)) id += "-2";
      usados.add(id);
      if (nivel === 2) sumario.push({ id, texto: m[2].replace(/\*\*/g, "") });
      html.push(`<h${nivel} id="${id}">${inline(m[2], dominio)}</h${nivel}>`);
      continue;
    }
    if ((m = l.match(/^>\s?(.*)$/))) { fecharPar(); fecharLista(); nota.push(m[1]); continue; }
    if ((m = l.match(/^[-*]\s+(.+)$/))) {
      fecharPar(); fecharNota();
      if (!lista || lista.tipo !== "ul") { fecharLista(); lista = { tipo: "ul", itens: [] }; }
      lista.itens.push(m[1]);
      continue;
    }
    if ((m = l.match(/^\d+[.)]\s+(.+)$/))) {
      fecharPar(); fecharNota();
      if (!lista || lista.tipo !== "ol") { fecharLista(); lista = { tipo: "ol", itens: [] }; }
      lista.itens.push(m[1]);
      continue;
    }
    if (lista && /^\s{2,}/.test(bruta)) { lista.itens[lista.itens.length - 1] += " " + l; continue; }
    fecharLista(); fecharNota();
    par.push(l);
  }
  fecharTudo();
  return { html: html.join("\n"), sumario };
}

/** Texto puro do Markdown (para contar palavras e comparar). */
export function markdownParaTexto(md) {
  return String(md)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/^\s*(\d+[.)]|-)\s+/gm, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Links do corpo: [{texto, url}] */
export function linksDoMarkdown(md) {
  return [...String(md).matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => ({ texto: m[1], url: m[2] }));
}
