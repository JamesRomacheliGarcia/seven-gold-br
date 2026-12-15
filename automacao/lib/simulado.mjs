// Cliente falso para testar o fluxo inteiro sem gastar API: pesquisa e artigo vêm de arquivos de exemplo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "testes", "exemplos");

export function criarClienteSimulado({ falharPrimeiraEscrita = false } = {}) {
  let escritas = 0;
  const artigo = JSON.parse(fs.readFileSync(path.join(PASTA, "artigo-simulado.json"), "utf8"));
  const pesquisa = JSON.parse(fs.readFileSync(path.join(PASTA, "pesquisa-simulada.json"), "utf8"));
  return {
    tipo: "simulado",
    async pesquisar() {
      return { notas: pesquisa.notas, fontes: new Map(pesquisa.fontes.map((f) => [f.url, f.titulo])), trechos: pesquisa.trechos };
    },
    async escrever({ erros }) {
      escritas++;
      // primeira tentativa com um erro proposital, para testar a correção automática
      if (falharPrimeiraEscrita && escritas === 1) return { ...artigo, descricao: "curta demais" };
      return artigo;
    },
    async proporPautas() {
      return [];
    },
  };
}
