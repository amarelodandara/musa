// Glossário público (texto em src/data/glossario.md): "## Grupo" > "### Termo" > parágrafos > "#### Subtermo" > parágrafos. Usado na página
// /guia/glossario e na grade de grupos da entrada do Guia. Cada grupo tem um ícone do Iconoir (ICONES_GRUPO).
import texto from "../data/glossario.md?raw";
import { conteudo } from "./conteudo";
// o comentário do topo do arquivo, para o playground /dev/guia-glossario-lista manter ao reescrever
export const cabecalhoGlossario = texto.match(/^<!--[\s\S]*?-->/)?.[0] ?? "";

export const ancora = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const italico = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*([^*]+)\*/g, "<em>$1</em>");

// Ícones dos grupos, sem repetir os das pills de pontos de contato (src/lib/pontos-contato.ts) nem os dos controles do mapa:
// as colunas do mapa (ViewColumns3), as fases da visita (Calendar), as pessoas das funções (Community), a pesquisa (DocMagnifyingGlass)
export const ICONES_GRUPO: Record<string, string> = {
  "o-mapa": "ViewColumns3",
  "a-visita": "Calendar",
  "fase": "Calendar",
  "as-funcoes": "Community",
  "de-onde-vem-o-conteudo": "DocMagnifyingGlass"
};

const paragrafosDe = (corpo: string) => corpo.trim().split(/\n\s*\n/).map((p) => italico(p.replace(/\n/g, " ").trim())).filter(Boolean);

// Cada grupo tem poucos termos principais ("### "), os que aparecem no cartão da entrada do Guia; cada um pode ter
// subtermos ("#### "), que só aparecem na página do glossário, embaixo dele.
export const gruposGlossario = texto.replace(/<!--[\s\S]*?-->/g, "").split(/^## /m).slice(1).map((bloco) => {
  let [titulo, ...resto] = bloco.split("\n");
  const [abertura, ...blocosTermos] = resto.join("\n").split(/^### /m);
  const termos = blocosTermos.map((t) => {
    const [nome, ...corpo] = t.split("\n");
    const [proprio, ...subs] = corpo.join("\n").split(/^#### /m);
    const subtermos = subs.map((st) => {
      const [subnome, ...subcorpo] = st.split("\n");
      return { nome: subnome.trim(), id: ancora(subnome), paragrafos: paragrafosDe(subcorpo.join("\n")) };
    });
    // texto: o markdown cru do termo, com os subtermos (o playground /dev/guia-glossario-lista reescreve o arquivo com ele)
    // "### Nome {#ancora}": âncora fixa (Etapas / Colunas segue em #etapa, Conteúdo / Linhas em #camada)
    const fixa = nome.match(/\s*\{#([a-z0-9-]+)\}\s*$/);
    const nomeLimpo = fixa ? nome.slice(0, fixa.index) : nome;
    return { nome: nomeLimpo.trim(), id: fixa ? fixa[1] : ancora(nome), paragrafos: paragrafosDe(proprio), subtermos, texto: corpo.join("\n").trim() };
  });
  // "## Título {#ancora}": âncora fixa da seção (As fases segue em #fase, a âncora do antigo termo Fase)
  const fixaSecao = titulo.match(/\s*\{#([a-z0-9-]+)\}\s*$/);
  if (fixaSecao) titulo = titulo.slice(0, fixaSecao.index);
  const id = fixaSecao ? fixaSecao[1] : ancora(titulo);
  // As funções (03/12/2026): os termos vêm da aba Funções da planilha (conteudo.json), com a descrição de lá, na ordem de lá
  if (id === "as-funcoes") termos.push(...conteudo.funcoes.filter((f) => f.descricao).map((f) => ({
    nome: f.nome, id: f.id, paragrafos: paragrafosDe(f.descricao!), subtermos: [], texto: f.descricao!
  })));
  // intro: parágrafos entre o "## " e o primeiro "### " (abertura da seção, embaixo do título)
  return { titulo: titulo.trim(), id, icone: ICONES_GRUPO[id] ?? "Book", intro: paragrafosDe(abertura), termos };
});
