window.SITE = {
  nome: "Seven Gold BR",

  whatsapp: {
    numero: "5514981336765", // só dígitos, ex.: 5511999998888
    mensagem: "Olá, Seven Gold! Vim pelo site e quero conhecer os produtos. Pode me ajudar?",
  },

  contato: {
    email: "atendimentosevengold@gmail.com",
    // Opcional: chave do Web3Forms (https://web3forms.com). Se vazio, usa FormSubmit.
    web3formsChave: "",
    assunto: "Novo contato pelo site Seven Gold BR",
    sucesso: "Recebemos sua mensagem. A resposta chega pelo WhatsApp ou por e-mail.",
    falha: "Não foi possível enviar agora. Chame a Seven Gold no WhatsApp.",
  },

  frames: {
    total: 160, // valor impresso pelo fatiar_frames.sh
    desktop: "assets/frames/desktop/f_{n}.webp",
    mobile: "assets/frames/mobile/f_{n}.webp",
  },

  // Cena 04 · Close (vídeo do fio com a gota de óleo, 8 s a 12 quadros/s)
  close: {
    total: 96,
    desktop: "assets/close/desktop/f_{n}.webp",
    mobile: "assets/close/mobile/f_{n}.webp",
  },
};
