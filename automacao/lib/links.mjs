// Confere se as fontes existem de verdade: responde, e não redireciona para outra página
// (ex.: PDF antigo do Sebrae que hoje cai numa página genérica).

const UA = "Mozilla/5.0 (compatible; SevenGoldBlogBot/1.0; +https://www.sevengoldbr.com/blog/)";

export async function checarUrl(url, { tempo = 20000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), tempo);
  try {
    const r = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA, Accept: "text/html,application/pdf,*/*" } });
    const final = r.url || url;
    try { await r.body?.cancel(); } catch {}
    if ([401, 403, 429].includes(r.status)) return { ok: true, aviso: `fonte bloqueia robôs (${r.status}); conferida só pela pesquisa`, status: r.status };
    if (r.status >= 400) return { ok: false, motivo: `responde ${r.status}`, status: r.status };
    if (mudouDePagina(url, final)) return { ok: false, motivo: `redireciona para outra página (${final})`, status: r.status };
    return { ok: true, status: r.status };
  } catch (e) {
    return { ok: false, motivo: e.name === "AbortError" ? "não respondeu em 20 s" : `falhou: ${e.message}` };
  } finally {
    clearTimeout(t);
  }
}

function mudouDePagina(original, final) {
  try {
    const a = new URL(original), b = new URL(final);
    const caminho = (u) => decodeURIComponent(u.pathname).replace(/\/+$/, "").toLowerCase();
    if (caminho(a) === caminho(b)) return false;
    const segA = caminho(a).split("/").filter(Boolean);
    // página específica que virou página genérica (ou home)
    return segA.length >= 2 && caminho(b).split("/").filter(Boolean).length < segA.length && !caminho(b).startsWith(caminho(a));
  } catch {
    return false;
  }
}

export async function checarFontes(fontes) {
  const res = await Promise.all(fontes.map(async (f) => ({ f, r: await checarUrl(f.url) })));
  return {
    erros: res.filter((x) => !x.r.ok).map((x) => `fonte inacessível: ${x.f.url} (${x.r.motivo})`),
    avisos: res.filter((x) => x.r.ok && x.r.aviso).map((x) => `${x.f.url}: ${x.r.aviso}`),
  };
}
