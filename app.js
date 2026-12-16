(() => {
  const S = window.SITE || {};
  const raiz = document.documentElement;
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const celular = matchMedia("(max-width: 760px)").matches;
  // quadros verticais da abertura: só para celular em pé (deitado usa os quadros 16:9)
  const celularEmPe = matchMedia("(max-width: 760px) and (orientation: portrait)").matches;
  const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ══ Filme de quadros: a rolagem escolhe o quadro ═══════════════════════
     Os quadros baixam em passadas (1 a cada 8, depois 1 a cada 4…) para cobrir o filme
     inteiro cedo; até lá aparece o pôster. O laço só roda enquanto o filme anda. */
  function filme(canvas, cfg, opcoes = {}) {
    const total = cfg.total;
    const usarCelular = opcoes.quadrosEmPe ? celularEmPe : celular;
    const padrao = usarCelular && cfg.mobile ? cfg.mobile : cfg.desktop;
    const src = (i) => padrao.replace("{n}", String(i + 1).padStart(4, "0"));
    const quadros = new Array(total);
    let ctx, alvo = 0, atual = 0, desenhado = -1, rodando = false, iniciado = false;

    const pronto = (i) => quadros[i] && quadros[i].complete && quadros[i].naturalWidth;
    const maisProximo = (i) => {
      for (let d = 0; d < total; d++) {
        if (pronto(i - d)) return i - d;
        if (pronto(i + d)) return i + d;
      }
      return -1;
    };
    const carregar = (i) => {
      if (quadros[i]) return;
      const img = new Image();
      img.decoding = "async";
      img.src = src(i);
      img.onload = () => { if (Math.round(atual) === i || desenhado === -1) desenhar(i, true); };
      quadros[i] = img;
    };
    function desenhar(i, forcar) {
      if (!ctx) return;
      const j = maisProximo(i);
      if (j < 0 || (j === desenhado && !forcar)) return;
      const img = quadros[j];
      const cw = canvas.width, ch = canvas.height, iw = img.naturalWidth, ih = img.naturalHeight;
      let escala = Math.max(cw / iw, ch / ih); // "cover"
      // Tela em pé: o close vira uma faixa widescreen no meio, em vez de cortar a gota
      if (opcoes.janelaNoCelular && ch > cw) escala = Math.min(escala, (cw * 1.7) / iw);
      const w = iw * escala, h = ih * escala;
      const fx = opcoes.focoX ?? 0.5;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, (cw - w) * fx, (ch - h) / 2, w, h);
      desenhado = j;
      canvas.classList.add("pronto");
    }
    const medir = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      desenhado = -1;
      desenhar(Math.round(atual), true);
    };
    const passo = () => {
      atual += (alvo - atual) * 0.16; // suaviza: sensação de filme, não de slide
      if (Math.abs(alvo - atual) < 0.05) atual = alvo;
      desenhar(Math.round(atual));
      if (atual !== alvo) requestAnimationFrame(passo);
      else rodando = false;
    };
    return {
      iniciar() {
        if (iniciado) return;
        iniciado = true;
        ctx = canvas.getContext("2d");
        const fila = [Math.round(alvo)], vistos = new Set(fila);
        for (const p of [8, 4, 2, 1]) for (let i = 0; i < total; i += p) if (!vistos.has(i)) { vistos.add(i); fila.push(i); }
        let k = 0;
        const lote = () => { for (let n = 0; n < 6 && k < fila.length; n++) carregar(fila[k++]); if (k < fila.length) setTimeout(lote, 45); };
        lote();
        medir();
      },
      ir(p) {
        alvo = p * (total - 1);
        if (iniciado && !rodando) { rodando = true; requestAnimationFrame(passo); }
      },
      medir() { if (iniciado) medir(); },
    };
  }

  /* Momentos: cada texto aparece na sua faixa do progresso da cena */
  const momentos = (cena) => {
    const lista = [...cena.querySelectorAll(".momento")].map((m) => ({ m, de: +m.dataset.de || 0, ate: +(m.dataset.ate || 1) }));
    return (p) => lista.forEach(({ m, de, ate }) => m.classList.toggle("ativo", p >= de && (p < ate || (ate >= 1 && p >= 1))));
  };

  /* ══ O motor: cada [data-p] recebe --p (0 a 1) conforme a rolagem ═══════
     "fixo": cena presa na tela (sticky); 0 quando chega ao topo, 1 quando vai soltar.
     "passagem": 0 quando a seção entra por baixo, 1 quando sai por cima. */
  const cenas = [...document.querySelectorAll("[data-p]")];
  const acoes = new Map();     // elemento → função chamada com o progresso
  const visiveis = new Set();
  let agendado = false;

  const progresso = (el, r, vh) =>
    el.dataset.p === "fixo"
      ? limitar(-r.top / Math.max(1, r.height - vh))
      : limitar((vh - r.top) / (r.height + vh));

  function atualizar() {
    agendado = false;
    const vh = innerHeight;
    // 1) só leituras
    const leituras = [...visiveis].map((el) => [el, progresso(el, el.getBoundingClientRect(), vh)]);
    const altura = raiz.scrollHeight - vh;
    const k = cenaIndice(vh);
    // 2) só escritas
    for (const [el, p] of leituras) {
      if (el._p === p) continue;
      el._p = p;
      el.style.setProperty("--p", p.toFixed(4));
      const f = acoes.get(el);
      if (f) f(p);
    }
    rolo(scrollY / Math.max(1, altura), vh, k);
  }
  const pedir = () => { if (!agendado) { agendado = true; requestAnimationFrame(atualizar); } };

  if (!reduzir) {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? visiveis.add(e.target) : visiveis.delete(e.target)));
      // quem acabou de sair ainda recebe o valor final (rolagem rápida)
      const vh = innerHeight;
      es.forEach((e) => {
        if (e.isIntersecting) return;
        const p = progresso(e.target, e.boundingClientRect, vh);
        e.target._p = p;
        e.target.style.setProperty("--p", p.toFixed(4));
        const f = acoes.get(e.target);
        if (f) f(p);
      });
      pedir();
    }, { rootMargin: "25% 0px" });
    cenas.forEach((el) => io.observe(el));
    addEventListener("scroll", pedir, { passive: true });
  }

  /* Elenco: o pedestal dos cartões só é baixado quando a cena está perto */
  const elencoSecao = document.querySelector(".elenco");
  if (elencoSecao) {
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { elencoSecao.classList.add("perto"); io.disconnect(); }
      }, { rootMargin: "150% 0px" });
      io.observe(elencoSecao);
    } else elencoSecao.classList.add("perto");
  }

  /* ── CENA 01 · Abertura: filme do salão + faixas pretas que fecham ──── */
  const cine = document.querySelector(".cine");
  if (cine && !reduzir) {
    const canvas = cine.querySelector(".cine-canvas");
    const f = S.frames && S.frames.total && canvas ? filme(canvas, S.frames, { quadrosEmPe: true }) : null;
    const textos = momentos(cine);
    acoes.set(cine, (p) => {
      // começa em letterbox (9%), abre um pouco no meio e, no fim, fecha como cortina (50%)
      const t = p < 0.86 ? 9 - p * 4 : 5.6 + ((p - 0.86) / 0.14) * 44.4;
      cine.style.setProperty("--tc", t.toFixed(2));
      textos(p);
      if (f) f.ir(Math.min(1, p / 0.9));
    });
    if (f) {
      // os quadros só baixam na primeira interação: a abertura fica leve
      const gatilhos = ["scroll", "wheel", "touchstart", "pointerdown", "mousemove", "keydown"];
      const iniciar = () => { gatilhos.forEach((t) => removeEventListener(t, iniciar)); f.iniciar(); f.ir(cine._p || 0); };
      gatilhos.forEach((t) => addEventListener(t, iniciar, { passive: true }));
      addEventListener("resize", () => f.medir());
    }
  }

  /* ── CENA 02 · Manifesto: cortina reabre; palavras acendem ─────────── */
  const manifesto = document.querySelector(".manifesto");
  const corpo = document.querySelector("[data-palavras]");
  if (corpo && !reduzir) {
    const palavras = corpo.textContent.trim().split(/\s+/);
    corpo.textContent = "";
    palavras.forEach((w, i) => {
      const s = document.createElement("span");
      s.className = "palavra";
      s.style.setProperty("--i", i);
      s.textContent = w;
      corpo.append(s, " ");
    });
    corpo.style.setProperty("--n", palavras.length);
  }
  if (manifesto && !reduzir) {
    acoes.set(manifesto, (p) => {
      const t = p < 0.16 ? 50 - (p / 0.16) * 41 : p > 0.92 ? 9 - ((p - 0.92) / 0.08) * 9 : 9;
      manifesto.style.setProperty("--tm", t.toFixed(2));
    });
  }

  /* ── CENA 03 · O elenco: a rolagem vertical faz o elenco desfilar ──── */
  const trilho = document.querySelector(".elenco-trilho");
  if (trilho && !reduzir) {
    const palco = trilho.querySelector(".elenco-palco");
    const faixa = trilho.querySelector(".elenco-faixa");
    const cartoes = [...faixa.children];
    let percurso = 0, centros = [], largura = 0;
    const medirElenco = () => {
      faixa.style.setProperty("--x", "0px");
      largura = palco.clientWidth;
      percurso = Math.max(0, faixa.scrollWidth - largura);
      trilho.style.height = `${percurso + innerHeight}px`;
      centros = cartoes.map((c) => c.offsetLeft + c.offsetWidth / 2);
      aplicar(trilho._p || 0);
    };
    const aplicar = (p) => {
      const x = -p * percurso;
      faixa.style.setProperty("--x", `${x.toFixed(1)}px`);
      centros.forEach((c, i) => {
        const d = Math.abs(c + x - largura / 2) / (largura * 0.55);
        cartoes[i].style.setProperty("--foco", limitar(1 - d).toFixed(3));
      });
    };
    acoes.set(trilho, aplicar);
    // Teclado: ao focar um link de um produto fora da tela, a página rola até ele
    faixa.addEventListener("focusin", (e) => {
      const i = cartoes.findIndex((c) => c.contains(e.target));
      if (i < 0 || !percurso) return;
      const p = limitar((centros[i] - largura / 2) / percurso);
      const topo = trilho.getBoundingClientRect().top + scrollY;
      scrollTo({ top: topo + p * (trilho.offsetHeight - innerHeight), behavior: "instant" });
      palco.scrollLeft = 0;
    });
    medirElenco();
    addEventListener("resize", medirElenco);
    addEventListener("load", medirElenco);
  }

  /* ── CENA 04 · Close: janela abre, filme do fio toca, fade para o preto ─ */
  const close = document.querySelector(".close");
  if (close && !reduzir) {
    const canvas = close.querySelector(".close-canvas");
    const f = S.close && S.close.total && canvas ? filme(canvas, S.close, { janelaNoCelular: true, focoX: 0.55 }) : null;
    const textos = momentos(close);
    acoes.set(close, (p) => {
      const a = limitar(p / 0.3); // abertura da janela
      const ease = 1 - Math.pow(1 - a, 3);
      close.style.setProperty("--jy", ((1 - ease) * 14).toFixed(2));
      close.style.setProperty("--jx", ((1 - ease) * 9).toFixed(2));
      close.style.setProperty("--fade", limitar((p - 0.9) / 0.1).toFixed(3));
      textos(p);
      if (f) f.ir(limitar(p / 0.92));
    });
    if (f) {
      new IntersectionObserver(([e], obs) => { if (e.isIntersecting) { f.iniciar(); f.ir(close._p || 0); obs.disconnect(); } }, { rootMargin: "120% 0px" }).observe(close);
      addEventListener("resize", () => f.medir());
    }
  }

  /* ── O rolo: fio de progresso e o nome da cena atual ──────────────────── */
  const roloEl = document.querySelector(".rolo");
  const roloNum = document.querySelector(".rolo-num");
  const roloNome = document.querySelector(".rolo-nome");
  const comCena = [...document.querySelectorAll("[data-cena]")];
  let cenaAtual = -1;
  function cenaIndice(vh) {
    let k = 0;
    comCena.forEach((el, i) => { if (el.getBoundingClientRect().top <= vh * 0.5) k = i; });
    return k;
  }
  function rolo(pg, vh, k) {
    if (!roloEl) return;
    roloEl.style.setProperty("--pg", limitar(pg).toFixed(4));
    roloEl.classList.toggle("visivel", scrollY > vh * 0.5);
    if (k !== cenaAtual) {
      cenaAtual = k;
      roloNome.classList.add("trocando");
      setTimeout(() => {
        roloNum.textContent = String(k + 1).padStart(2, "0");
        roloNome.textContent = comCena[k].dataset.cena;
        roloNome.classList.remove("trocando");
      }, 250);
    }
  }
  if (reduzir) addEventListener("scroll", () => rolo(scrollY / Math.max(1, raiz.scrollHeight - innerHeight), innerHeight, cenaIndice(innerHeight)), { passive: true });
  addEventListener("resize", pedir);
  pedir();

  /* ── Topo, menu do celular, WhatsApp flutuante ────────────────────────── */
  const topo = document.querySelector(".topo");
  const whats = document.querySelector(".whats");
  const formEl = document.querySelector(".form");
  let formNaTela = false; // o botão flutuante some para não cobrir o "Enviar"
  const aoRolar = () => {
    topo && topo.classList.toggle("rolou", scrollY > 40);
    whats && whats.classList.toggle("visivel", scrollY > innerHeight * 0.6 && !formNaTela);
  };
  if (formEl) new IntersectionObserver(([e]) => { formNaTela = e.isIntersecting; aoRolar(); }).observe(formEl);
  else requestAnimationFrame(() => setTimeout(aoRolar));
  addEventListener("scroll", aoRolar, { passive: true });

  const menu = document.querySelector(".menu");
  const menuBotao = document.querySelector(".menu-botao");
  if (menu && menuBotao) {
    const fechar = () => { menu.classList.remove("aberto"); menuBotao.setAttribute("aria-expanded", "false"); menuBotao.textContent = "Menu"; };
    menuBotao.addEventListener("click", () => {
      const abrir = !menu.classList.contains("aberto");
      menu.classList.toggle("aberto", abrir);
      menuBotao.setAttribute("aria-expanded", String(abrir));
      menuBotao.textContent = abrir ? "Fechar" : "Menu";
      if (abrir) topo.classList.add("rolou");
    });
    menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", fechar));
    addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });
  }

  /* ── Entrada das seções (uma vez) ─────────────────────────────────────── */
  const alvos = document.querySelectorAll("[data-revelar]");
  if (reduzir || !("IntersectionObserver" in window)) alvos.forEach((el) => el.classList.add("visto"));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("visto"); io.unobserve(e.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    alvos.forEach((el) => io.observe(el));
  }
  document.querySelectorAll("[data-ano]").forEach((el) => (el.textContent = new Date().getFullYear()));

  /* ── Links de WhatsApp (botão flutuante e qualquer [data-whats]) ──────── */
  if (S.whatsapp) {
    const num = String(S.whatsapp.numero || "").replace(/\D/g, "");
    const link = (msg) => `https://wa.me/${num}?text=${encodeURIComponent(msg || "")}`;
    // data-msg troca a mensagem inicial (ex.: o nome do produto); sem ele, vale a mensagem padrão do config.js
    document.querySelectorAll("[data-whats]").forEach((a) => {
      a.href = link(a.dataset.msg || S.whatsapp.mensagem);
      a.target = "_blank"; a.rel = "noopener";
    });
  }

  /* ── Meta Pixel: clique no WhatsApp = Contact (com o produto, quando houver) ── */
  document.querySelectorAll("[data-whats]").forEach((a) => {
    a.addEventListener("click", () => {
      if (typeof window.fbq !== "function") return;
      const produto = a.closest(".produto");
      const nome = produto ? produto.querySelector("h3").textContent.trim()
        : a.closest("#saloes") ? "Revenda para salões"
        : a.closest("#em-casa") ? "Ritual em casa" : "WhatsApp geral";
      window.fbq("track", "Contact", { content_name: nome });
    });
  });

  /* ── Formulário → e-mail ──────────────────────────────────────────────── */
  if (formEl && S.contato) {
    const status = formEl.querySelector(".form-status");
    const botao = formEl.querySelector("button[type=submit]");
    const avisar = (txt, tipo) => { status.textContent = txt; status.className = `form-status campo--inteiro ${tipo || ""}`; };

    formEl.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (formEl.elements._honey.value) return; // robô
      let valido = true;
      formEl.querySelectorAll("[required]").forEach((c) => {
        const ok = c.type === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value) : c.value.trim().length > 1;
        c.closest(".campo").classList.toggle("erro", !ok);
        c.setAttribute("aria-invalid", String(!ok));
        if (!ok) valido = false;
      });
      if (!valido) return avisar("Confira os campos destacados", "falha");

      const dados = Object.fromEntries(new FormData(formEl));
      delete dados._honey;
      const assunto = S.contato.assunto || `Novo contato pelo site ${S.nome || ""}`;
      let url, corpoEnvio;
      if (S.contato.web3formsChave) {
        url = "https://api.web3forms.com/submit";
        corpoEnvio = { access_key: S.contato.web3formsChave, subject: assunto, from_name: S.nome, ...dados };
      } else {
        url = `https://formsubmit.co/ajax/${encodeURIComponent(S.contato.email)}`;
        corpoEnvio = { _subject: assunto, _template: "table", _captcha: "false", ...dados };
      }

      botao.disabled = true;
      avisar("Enviando");
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(corpoEnvio),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.success === false || j.success === "false") throw new Error(j.message || r.status);
        formEl.reset();
        avisar(S.contato.sucesso || "Recebemos seu contato", "ok");
        if (typeof window.fbq === "function") window.fbq("track", "Lead"); // Meta Pixel: formulário enviado
      } catch (e) {
        console.warn("Falha no envio do formulário:", e);
        avisar(S.contato.falha || "Não foi possível enviar agora", "falha");
      } finally {
        botao.disabled = false;
      }
    });
  }
})();
