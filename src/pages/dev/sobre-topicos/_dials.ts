// Painel DialKit do playground /dev/sobre-topicos (desenvolvimento): os tópicos da Sobre.
//   grade: espaço entre as colunas e entre as linhas (e entre os tópicos no celular).
//   rotulo / titulo / texto: fonte, tamanho, peso, cor, espaço entre letras, entrelinha e o espaço embaixo;
//   o rótulo também em caixa alta; o texto também largura (ch) e espaço entre parágrafos.
// Tudo vira variável --tp-* no .topicos de dentro do quadro (a /sobre de verdade). Opções em classes do Tailwind.
// Para levar ao código: Copy parameters, colar na conversa com o Claude.
import { createDialKit, createDialRoot } from "dialkit/vanilla";
import "dialkit/vanilla/styles.css";

const quadro = document.querySelector(".state-stage iframe") as HTMLIFrameElement;

// Todas as cores do tema, sempre
const PASSOS = ["coral-50", "coral-100", "coral-200", "coral-300", "coral-400", "coral-500", "coral-600", "coral-700", "coral-800", "coral-900", "carmim-100", "carmim-200", "carmim-300", "carmim-400", "carmim-500", "carmim-600", "carmim-700", "carmim-800", "carmim-900", "carmim-950", "neutro-50", "neutro-100", "neutro-200", "neutro-300", "neutro-400", "neutro-500", "neutro-600", "neutro-700", "neutro-800", "neutro-900", "neutro-950", "texto-950", "texto-900", "texto-700", "texto-600", "texto-400", "texto-50"];
const TEXTO = ["text-transparente", ...PASSOS.map((p) => `text-${p}`)];
const cor = (c: string) => { const t = c.replace(/^text-/, ""); return t === "transparente" ? "transparent" : `var(--${t})`; };
const FONTES: Record<string, string> = { "font-dm-sans": "var(--fonte-dm-sans)", "font-inter": "var(--fonte-inter)", "font-inter-tight": "var(--fonte-inter-tight)" };
const TAMANHOS = ["text-2xs", "text-xs", "text-sm", "text-md", "text-lg", "text-xl", "text-2xl", "text-3xl"];
const tamanho = (c: string) => `var(--tamanho-${c.replace(/^text-/, "")})`;
const PESOS: Record<string, string> = { "font-light": "300", "font-normal": "400", "font-medium": "500", "font-semibold": "600", "font-bold": "700" };
const TRACKING: Record<string, string> = { "tracking-tighter": "-0.05em", "tracking-tight": "-0.025em", "tracking-normal": "0em", "tracking-wide": "0.025em", "tracking-wider": "0.05em", "tracking-widest": "0.1em" };
const LEADING: Record<string, string> = { "leading-none": "1", "leading-[1.2]": "1.2", "leading-tight": "1.25", "leading-snug": "1.375", "leading-normal": "1.5", "leading-[1.6]": "1.6", "leading-relaxed": "1.625", "leading-loose": "2" };
const DEPOIS = ["mb-0", "mb-0.5", "mb-1", "mb-1.5", "mb-2", "mb-3", "mb-4", "mb-5", "mb-6", "mb-8", "mb-10", "mb-12"];
const espaco = (c: string) => `${parseFloat(c.replace(/^m[tb]-/, "")) * 4}px`;
const sel = (options: string[], def: string) => ({ type: "select" as const, options, default: def });

function nivel(d: { fonte: string; tamanho: string; peso: string; cor: string; tracking: string; entrelinha: string; depois: string }) {
  return {
    _collapsed: false,
    fonte: sel(Object.keys(FONTES), d.fonte), tamanho: sel(TAMANHOS, d.tamanho), peso: sel(Object.keys(PESOS), d.peso),
    cor: sel(TEXTO, d.cor), espacoEntreLetras: sel(Object.keys(TRACKING), d.tracking), entrelinha: sel(Object.keys(LEADING), d.entrelinha),
    espacoEmbaixo: sel(DEPOIS, d.depois)
  };
}

// partida: os valores de sobre.astro hoje (03/12/2026)
const config: Record<string, any> = {
  grade: { _collapsed: false, entreColunas: [128, 0, 240, 4], entreLinhas: [72, 0, 200, 4], entreTopicosNoCelular: [48, 0, 120, 4] },
  rotulo: { ...nivel({ fonte: "font-inter", tamanho: "text-xs", peso: "font-light", cor: "text-texto-400", tracking: "tracking-normal", entrelinha: "leading-none", depois: "mb-1.5" }),
    caixa: sel(["normal-case", "uppercase"], "normal-case") },
  titulo: nivel({ fonte: "font-inter", tamanho: "text-md", peso: "font-medium", cor: "text-texto-950", tracking: "tracking-normal", entrelinha: "leading-[1.2]", depois: "mb-3" }),
  texto: { ...nivel({ fonte: "font-inter", tamanho: "text-md", peso: "font-normal", cor: "text-texto-900", tracking: "tracking-normal", entrelinha: "leading-[1.6]", depois: "mb-4" }),
    larguraCh: [44, 24, 80, 1] }
};
// no texto, "espaço embaixo" é o espaço entre os parágrafos
config.texto.entreParagrafos = config.texto.espacoEmbaixo; delete config.texto.espacoEmbaixo;

createDialRoot({ position: "bottom-right", theme: "light", defaultOpen: true });
const kit = createDialKit("Sobre: tópicos", config, { id: "musa-sobre-topicos-v1", persist: true });

let ultimo: any = kit.getValues();
function aplicar(v: any) {
  ultimo = v;
  const doc = quadro.contentDocument;
  const alvo = doc?.querySelector<HTMLElement>(".topicos");
  if (!alvo) return;
  const vars: Record<string, string> = {
    "--tp-entre-colunas": `${v.grade.entreColunas}px`, "--tp-entre-linhas": `${v.grade.entreLinhas}px`, "--tp-entre-linhas-celular": `${v.grade.entreTopicosNoCelular}px`,
    "--tp-n-caixa": v.rotulo.caixa === "uppercase" ? "uppercase" : "none",
    "--tp-p-largura": `${v.texto.larguraCh}ch`, "--tp-p-entre": espaco(v.texto.entreParagrafos)
  };
  for (const [g, k] of [["rotulo", "n"], ["titulo", "h"], ["texto", "p"]] as const) {
    const n = v[g];
    vars[`--tp-${k}-fonte`] = FONTES[n.fonte]; vars[`--tp-${k}-tamanho`] = tamanho(n.tamanho); vars[`--tp-${k}-peso`] = PESOS[n.peso];
    vars[`--tp-${k}-cor`] = cor(n.cor); vars[`--tp-${k}-tracking`] = TRACKING[n.espacoEntreLetras]; vars[`--tp-${k}-entrelinha`] = LEADING[n.entrelinha];
    if (n.espacoEmbaixo) vars[`--tp-${k}-depois`] = espaco(n.espacoEmbaixo);
  }
  for (const [k, val] of Object.entries(vars)) alvo.style.setProperty(k, val);
}
// a cada carga do quadro (troca de estado): aplica e rola até os tópicos
function aoCarregar() {
  const doc = quadro.contentDocument; if (!doc) return;
  const t = doc.querySelector<HTMLElement>(".topicos"); if (!t) return;
  aplicar(ultimo);
  quadro.contentWindow!.scrollTo(0, t.getBoundingClientRect().top + quadro.contentWindow!.scrollY - 80);
}
quadro.addEventListener("load", aoCarregar);
addEventListener("palco-pronto", aoCarregar);
kit.subscribe((novo: any) => aplicar(novo));
