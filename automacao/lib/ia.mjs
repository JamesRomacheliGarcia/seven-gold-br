// Chamadas ao Claude: (1) pesquisa com busca e leitura na web, limitada a domínios
// confiáveis; (2) escrita do artigo em JSON com formato fixo (structured outputs).
// A chave vem só do ambiente (ANTHROPIC_API_KEY, segredo do GitHub). Nunca é gravada nem impressa.

const BETAS = ["server-side-fallback-2026-07-01"]; // se o modelo recusar, o servidor tenta o modelo reserva

export async function criarCliente() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new ErroAutomacao("ANTHROPIC_API_KEY não definida. Cadastre o segredo no GitHub (Settings > Secrets and variables > Actions).", "config");
  }
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  return { tipo: "real", Anthropic, sdk: new Anthropic({ maxRetries: 3, timeout: 15 * 60 * 1000 }) };
}

export class ErroAutomacao extends Error {
  constructor(mensagem, etapa, detalhes) {
    super(mensagem);
    this.etapa = etapa;
    this.detalhes = detalhes;
  }
}

/** Descreve o formato da chave sem revelar nada dela (só prefixo conhecido, tamanho e espaços). */
export function diagnosticoChave(chave = process.env.ANTHROPIC_API_KEY || "") {
  const limpa = chave.trim();
  const tipo = limpa.startsWith("sk-ant-api03-") ? "chave de API (sk-ant-api03-), correto"
    : limpa.startsWith("sk-ant-admin") ? "chave de ADMINISTRADOR (sk-ant-admin...), não serve"
    : limpa.startsWith("sk-ant-oat") ? "token de login (sk-ant-oat...), não serve"
    : limpa.startsWith("sk-ant-") ? "começa com sk-ant- mas não com sk-ant-api03-"
    : limpa.startsWith("sk-or-") ? "chave do OpenRouter, não serve"
    : limpa.startsWith("sk-") ? "chave de outro serviço (sk-...), não serve"
    : "não começa com sk-ant-";
  const extras = [];
  if (chave !== limpa) extras.push("tem espaço ou quebra de linha nas pontas");
  if (/\s/.test(limpa)) extras.push("tem espaço no meio");
  if (/^["']|["']$/.test(limpa)) extras.push("tem aspas");
  return `${tipo}; ${limpa.length} caracteres${extras.length ? "; " + extras.join("; ") : ""}`;
}

/** Traduz erros da API para uma mensagem útil no registro de falhas. */
export function explicarErroApi(e, cliente) {
  const A = cliente?.Anthropic;
  if (A && e instanceof A.AuthenticationError) return `Chave da API inválida ou revogada (401). Gere outra no Console da Anthropic e atualize o segredo ANTHROPIC_API_KEY. Formato da chave cadastrada: ${diagnosticoChave()}.`;
  if (A && e instanceof A.PermissionDeniedError) return "A chave não tem permissão para este modelo ou recurso (403).";
  if (A && e instanceof A.RateLimitError) return "Limite de uso da API atingido (429). A próxima execução tenta de novo.";
  if (A && e instanceof A.BadRequestError) return `Pedido recusado pela API (400): ${e.message}`;
  if (A && e instanceof A.APIConnectionError) return "Sem conexão com a API da Anthropic.";
  if (A && e instanceof A.APIError) return `Erro da API (${e.status}): ${e.message}`;
  return e?.message || String(e);
}

function somarUso(total, uso) {
  if (!uso) return total;
  total.entrada += (uso.input_tokens || 0) + (uso.cache_creation_input_tokens || 0) + (uso.cache_read_input_tokens || 0);
  total.saida += uso.output_tokens || 0;
  total.buscas += uso.server_tool_use?.web_search_requests || 0;
  total.leituras += uso.server_tool_use?.web_fetch_requests || 0;
  return total;
}

function checarParada(msg, etapa) {
  if (msg.stop_reason === "refusal") {
    const cat = msg.stop_details?.category ?? "sem categoria";
    throw new ErroAutomacao(`O modelo recusou a ${etapa} (categoria: ${cat}).`, etapa);
  }
  if (msg.stop_reason === "max_tokens") throw new ErroAutomacao(`A ${etapa} passou do limite de tamanho da resposta.`, etapa);
}

/** Etapa 1: pesquisa. Devolve notas (texto), fontes vistas (URLs reais dos resultados) e trechos lidos. */
export async function pesquisar(cliente, { config, pauta, site, catalogo, uso }) {
  if (cliente.tipo === "simulado") return cliente.pesquisar({ pauta });

  const system = `Você é pesquisador(a) de conteúdo da ${site.nome}, marca de cosméticos capilares de ${site.cidade}-${site.estado}.
Sua tarefa é levantar fatos verificáveis, em português do Brasil, para um artigo de blog. Regras:
- Use as ferramentas de busca e leitura. Prefira órgãos oficiais (Anvisa, Ministério da Saúde, Planalto), sociedades médicas, universidades, artigos científicos revisados e o Sebrae.
- Registre só o que a fonte diz de fato. Nada de números, percentuais, datas ou nomes que você não leu na fonte.
- Leia (web_fetch) as 2 a 4 fontes mais importantes para confirmar o que vai ser citado.
- Não use sites de marcas concorrentes, lojas ou blogs comerciais como fonte.
- Se a evidência for fraca ou inexistente para algo, diga isso explicitamente.`;

  const pedido = `Tema: ${pauta.tema}
Palavra-chave: ${pauta.palavraChave}
Público: ${pauta.publico === "salao" ? "donos de salão e cabeleireiros" : pauta.publico === "casa" ? "consumidoras que cuidam do cabelo em casa" : "cabeleireiros e consumidoras"}
Ângulo pedido: ${pauta.angulo}

Entregue, no fim, NOTAS DE PESQUISA neste formato, uma linha por fato:
- [fato, em suas palavras] | fonte: [URL exata lida] | órgão/veículo e data, se houver
Depois, uma linha "LACUNAS:" com o que não foi possível confirmar.`;

  const tools = [
    { type: "web_search_20260318", name: "web_search", max_uses: config.maxBuscas, allowed_domains: config.dominiosFonte, user_location: { type: "approximate", country: "BR" } },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: config.maxLeituras, allowed_domains: config.dominiosFonte, max_content_tokens: 20000 },
  ];
  const messages = [{ role: "user", content: pedido }];
  const fontes = new Map(); // url -> título
  const trechos = [];
  let container;
  let msg;
  for (let volta = 0; volta < 6; volta++) {
    const params = {
      model: config.modelo,
      max_tokens: 32000,
      betas: BETAS,
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: config.esforcoPesquisa },
      system,
      tools,
      messages,
      ...(container ? { container } : {}),
    };
    msg = await cliente.sdk.beta.messages.stream(params).finalMessage();
    somarUso(uso, msg.usage);
    if (msg.container?.id) container = msg.container.id;
    coletarFontes(msg.content, fontes, trechos);
    if (msg.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: msg.content }); // o servidor continua de onde parou
  }
  if (msg.stop_reason === "pause_turn") throw new ErroAutomacao("A pesquisa não terminou depois de 6 retomadas.", "pesquisa");
  checarParada(msg, "pesquisa");
  const notas = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
  if (!notas) throw new ErroAutomacao("A pesquisa terminou sem notas.", "pesquisa");
  return { notas, fontes, trechos };
}

function coletarFontes(blocos, fontes, trechos) {
  for (const b of blocos || []) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content) if (r.url) fontes.set(r.url, r.title || r.url);
    }
    if (b.type === "web_fetch_tool_result" && b.content?.type === "web_fetch_result") {
      const r = b.content;
      fontes.set(r.url, r.content?.title || r.url);
      const src = r.content?.source;
      if (src?.type === "text" && src.data) trechos.push(src.data);
    }
    if (b.type === "text" && Array.isArray(b.citations)) {
      for (const c of b.citations) {
        if (c.url) fontes.set(c.url, c.title || c.url);
        if (c.cited_text) trechos.push(c.cited_text);
      }
    }
  }
}

/** Formato fixo do artigo (structured outputs). */
export const ESQUEMA_ARTIGO = {
  type: "object",
  additionalProperties: false,
  required: ["slug", "titulo", "tituloSeo", "descricao", "resumo", "categoria", "capa", "palavraChave", "tags", "publico", "produtos", "corpo", "perguntas", "fontes"],
  properties: {
    slug: { type: "string" },
    titulo: { type: "string" },
    tituloSeo: { type: "string" },
    descricao: { type: "string" },
    resumo: { type: "string" },
    categoria: { type: "string", enum: ["escova-progressiva", "tratamentos", "ingredientes", "para-saloes"] },
    capa: { type: "string", enum: ["fio", "salao", "aplicacao", "cliente"] },
    palavraChave: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    publico: { type: "string", enum: ["salao", "casa", "ambos"] },
    produtos: { type: "array", items: { type: "string", enum: ["thermo-plex", "extreme-liss", "result-protect", "b-toox", "h2-seven", "reparacao-maxima", "shampoo-condicionador"] } },
    corpo: { type: "string" },
    perguntas: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["pergunta", "resposta"], properties: { pergunta: { type: "string" }, resposta: { type: "string" } } },
    },
    fontes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["titulo", "veiculo", "data", "url"],
        properties: { titulo: { type: "string" }, veiculo: { type: "string" }, data: { type: "string" }, url: { type: "string" } },
      },
    },
  },
};

export function promptEscrita({ site, catalogo, artigos, pauta, pesquisa, hoje }) {
  const produtos = catalogo.produtos
    .map((p) => `### ${p.id}: ${p.nome}\nPreços: ${p.versoes.map(([v, pr]) => `${v} ${pr}`).join("; ")}\nUso: ${p.uso}\nFatos permitidos:\n${p.fatos.map((f) => `- ${f}`).join("\n")}`)
    .join("\n\n");
  const lista = artigos.map((a) => `- /blog/${a.slug}/ | ${a.titulo} | categoria ${a.categoria} | palavra-chave "${a.palavraChave}"`).join("\n");
  const fontesVistas = [...pesquisa.fontes.entries()].map(([u, t]) => `- ${u} (${t})`).join("\n");

  const system = `Você escreve o blog da ${site.nome}, marca de cosméticos capilares de ${site.cidade}-${site.estado} que vende para salões e para o consumidor final pelo WhatsApp, com frete grátis para todo o Brasil.

VOZ: português do Brasil, claro, direto e elegante, como a marca ("Sofisticação e inovação, fio a fio"). Frases curtas. Fale com "você". Sem jargão de marketing, sem exclamações, sem emojis, sem clichês de IA ("no mundo de hoje", "é importante ressaltar", "em suma", "mergulhar"). Original: nunca copie frases das fontes; explique com suas palavras.

VERDADE (regra mais importante):
- Todo fato externo (número, regra, resultado de estudo, data) precisa estar nas NOTAS DE PESQUISA e ser citado com link para a URL da fonte, no formato [veículo, ano](URL).
- Sobre os produtos Seven Gold, use SOMENTE os "fatos permitidos" e os preços listados. Não invente composição, rendimento, registro, certificação, resultados, depoimentos ou números.
- Proibido: promessas de cura, garantia, "100%", "sem formol"/"livre de formol", "aprovado pela Anvisa", "milagre", "o melhor do mercado", depoimentos de clientes, "estudos mostram" sem link.
- Se a evidência for fraca, diga que é fraca. Saúde (queda, couro cabeludo, gestação): oriente procurar médico.
- Produtos químicos (progressiva, B-Toox): sempre lembrar uso profissional, teste de mecha e as advertências da ficha quando forem citados.

FORMATO DO CORPO (Markdown simples): parágrafos; "## " para 4 a 7 subtítulos; "### " opcional; listas com "- " ou "1. "; "**negrito**" com moderação; "> " para uma nota de atenção; links [texto](url). Sem título "# ", sem HTML, sem tabelas, sem imagens. Comece direto pela resposta à dúvida principal (o primeiro parágrafo deve responder a pergunta do título). Termine com uma seção prática (passo a passo ou resumo) e, se fizer sentido, um convite discreto para tirar dúvidas no WhatsApp.

SEO:
- corpo com 700 a 1.300 palavras; a palavra-chave no título, no primeiro parágrafo e em pelo menos um subtítulo, de forma natural.
- titulo: 40 a 90 caracteres. tituloSeo: até 60 caracteres, diferente de todos os títulos existentes. descricao: 120 a 160 caracteres, única, com a palavra-chave. resumo: 1 a 2 frases (até 300 caracteres).
- slug: minúsculas sem acento, palavras separadas por hífen, até 70 caracteres, diferente dos existentes.
- links internos: inclua de 2 a 4 links para artigos existentes da lista abaixo, no meio do texto, quando forem relevantes (use exatamente as URLs /blog/.../). Pode linkar também /#produtos ou /#saloes.
- links externos: só para URLs que estejam na lista de fontes vistas, e toda URL citada no corpo deve estar em "fontes".
- perguntas: 3 a 5 perguntas frequentes reais do público, terminando com "?", respostas de 2 a 4 frases (40 a 600 caracteres) coerentes com o corpo.
- fontes: 2 a 6 itens, cada um com título da página, veículo/órgão, data (ou "" se não houver) e a URL exata da lista de fontes vistas.
- produtos: 0 a 3 ids da lista, só se o artigo realmente falar deles.
- capa: "fio" (cabelo liso e pente), "salao" (bancada de salão), "aplicacao" (mãos aplicando produto) ou "cliente" (cliente no salão).

PRODUTOS SEVEN GOLD:
${produtos}

LOJA:
${catalogo.loja.map((l) => `- ${l}`).join("\n")}`;

  const user = `Data de hoje: ${hoje}.

PAUTA
Tema: ${pauta.tema}
Palavra-chave: ${pauta.palavraChave}
Categoria sugerida: ${pauta.categoria}
Público: ${pauta.publico}
Produtos sugeridos: ${(pauta.produtos || []).join(", ") || "nenhum"}
Ângulo: ${pauta.angulo}

ARTIGOS JÁ PUBLICADOS (não repita o assunto; use para links internos):
${lista}

FONTES VISTAS NA PESQUISA (as únicas URLs externas aceitas):
${fontesVistas || "(nenhuma)"}

NOTAS DE PESQUISA:
${pesquisa.notas}

Escreva o artigo completo no formato JSON pedido.`;
  return { system, user };
}

/** Etapa 2: escrita. Se `erros` vier preenchido, pede a correção do rascunho anterior. */
export async function escrever(cliente, { config, prompt, anterior, erros, uso }) {
  if (cliente.tipo === "simulado") return cliente.escrever({ anterior, erros });

  const messages = [{ role: "user", content: prompt.user }];
  if (anterior && erros?.length) {
    messages.push({ role: "assistant", content: JSON.stringify(anterior) });
    messages.push({ role: "user", content: `O artigo acima não passou na revisão automática. Corrija TODOS os problemas e devolva o JSON completo de novo:\n- ${erros.join("\n- ")}` });
  }
  const msg = await cliente.sdk.beta.messages
    .stream({
      model: config.modelo,
      max_tokens: 32000,
      betas: BETAS,
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: config.esforcoEscrita, format: { type: "json_schema", schema: ESQUEMA_ARTIGO } },
      system: prompt.system,
      messages,
    })
    .finalMessage();
  somarUso(uso, msg.usage);
  checarParada(msg, "escrita");
  const texto = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroAutomacao("A resposta da escrita não veio em JSON válido.", "escrita", texto.slice(0, 500));
  }
}

/** Quando a fila de pautas acaba, pede novas pautas que não repitam os assuntos existentes. */
export async function proporPautas(cliente, { config, site, artigos, pautas, uso }) {
  if (cliente.tipo === "simulado") return cliente.proporPautas();
  const esquema = {
    type: "object",
    additionalProperties: false,
    required: ["pautas"],
    properties: {
      pautas: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["tema", "palavraChave", "categoria", "publico", "produtos", "angulo"],
          properties: {
            tema: { type: "string" },
            palavraChave: { type: "string" },
            categoria: { type: "string", enum: Object.keys(site.categorias) },
            publico: { type: "string", enum: ["salao", "casa", "ambos"] },
            produtos: { type: "array", items: { type: "string", enum: ["thermo-plex", "extreme-liss", "result-protect", "b-toox", "h2-seven", "reparacao-maxima", "shampoo-condicionador"] } },
            angulo: { type: "string" },
          },
        },
      },
    },
  };
  const existentes = [...artigos.map((a) => a.titulo), ...pautas.map((p) => p.tema)].map((t) => `- ${t}`).join("\n");
  const msg = await cliente.sdk.beta.messages
    .stream({
      model: config.modelo,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema: esquema } },
      system: `Você planeja o blog da ${site.nome}, cosméticos capilares (progressivas Thermo-Plex e Extreme Liss, máscaras B-Toox, Result Protect e H2 Seven, Fluido Reparação Máxima, shampoo e condicionador de lavatório) vendidos a salões e consumidoras de todo o Brasil.`,
      messages: [
        {
          role: "user",
          content: `Proponha 15 pautas novas, cada uma respondendo a uma dúvida real e específica de cabeleireiros ou de clientes, que possa ser respondida com fontes confiáveis (Anvisa, ciência, Sebrae). Distribua entre as categorias ${Object.keys(site.categorias).join(", ")}. NÃO repita nem reformule estes assuntos:\n${existentes}`,
        },
      ],
    })
    .finalMessage();
  somarUso(uso, msg.usage);
  checarParada(msg, "geração de pautas");
  return JSON.parse(msg.content.filter((b) => b.type === "text").map((b) => b.text).join("")).pautas;
}

export function custoEstimado(uso, preco) {
  return (uso.entrada / 1e6) * preco.entradaPorMilhao + (uso.saida / 1e6) * preco.saidaPorMilhao + (uso.buscas / 1000) * preco.buscasPorMil;
}
