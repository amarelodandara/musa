// Painel DialKit do playground /dev/glossario-niveis (desenvolvimento): os níveis de conteúdo do glossário.
// Cada nível: fonte, tamanho, peso, cor, espaço entre letras, entrelinha e os espaços dele.
//   titulo (h1) · abertura (os parágrafos embaixo do título) · secao (O mapa, A visita, As funções) · introDaSecao
//   (a abertura de As funções) · legenda (embaixo das figuras) · termo · texto · subtermo · textoDoSubtermo · espacos.
// Tudo vira variável --gn-* no .glossario de dentro do quadro (o glossário de verdade). Opções em classes do Tailwind.
// Para levar ao código: Copy parameters, colar na conversa com o Claude.
import { createDialKit, createDialRoot } from "dialkit/vanilla";
import "dialkit/vanilla/styles.css";

const quadro = document.querySelector(".state-stage iframe") as HTMLIFrameElement;

// Todas as cores do tema, sempre
const PASSOS = ["coral-50", "coral-100", "coral-200", "coral-300", "coral-400", "coral-500", "coral-600", "coral-700", "coral-800", "coral-900", "carmim-100", "carmim-200", "carmim-300", "carmim-400", "carmim-500", "carmim-600", "carmim-700", "carmim-800", "carmim-900", "carmim-950", "neutro-50", "neutro-100", "neutro-200", "neutro-300", "neutro-400", "neutro-500", "neutro-600", "neutro-700", "neutro-800", "neutro-900", "neutro-950", "texto-950", "texto-900", "texto-700", "texto-600", "texto-400", "texto-50"];
const TEXTO = ["text-transparente", ...PASSOS.map((p) => `text-${p}`)];
const BORDA = ["border-transparente", ...PASSOS.map((p) => `border-${p}`)];
const cor = (c: string) => { const t = c.replace(/^(text|border)-/, ""); return t === "transparente" ? "transparent" : `var(--${t})`; };
const FONTES: Record<string, string> = { "font-dm-sans": "var(--fonte-dm-sans)", "font-inter": "var(--fonte-inter)", "font-inter-tight": "var(--fonte-inter-tight)" };
const TAMANHOS = ["text-2xs", "text-xs", "text-sm", "text-md", "text-lg", "text-xl", "text-2xl", "text-3xl", "text-4xl"];
const tamanho = (c: string) => `var(--tamanho-${c.replace(/^text-/, "")})`;
const PESOS: Record<string, string> = { "font-light": "300", "font-normal": "400", "font-medium": "500", "font-semibold": "600", "font-bold": "700" };
const TRACKING: Record<string, string> = { "tracking-tighter": "-0.05em", "tracking-tight": "-0.025em", "tracking-[-0.01em]": "-0.01em", "tracking-normal": "0em", "tracking-wide": "0.025em", "tracking-wider": "0.05em", "tracking-widest": "0.1em" };
const LEADING: Record<string, string> = { "leading-none": "1", "leading-[1.15]": "1.15", "leading-[1.2]": "1.2", "leading-tight": "1.25", "leading-[1.3]": "1.3", "leading-snug": "1.375", "leading-[1.4]": "1.4", "leading-normal": "1.5", "leading-[1.55]": "1.55", "leading-relaxed": "1.625", "leading-loose": "2" };
const ESPACOS = ["0", "0.5", "1", "1.5", "2", "3", "4", "5", "6", "8", "10", "12", "14", "16", "20", "24", "28", "32"];
const esp = (prefixo: string) => ESPACOS.map((n) => `${prefixo}-${n}`);
const px = (c: string) => `${parseFloat(c.replace(/^[a-z]+-/, "")) * 4}px`;
const sel = (options: string[], def: string) => ({ type: "select" as const, options, default: def });

type Tipo = { fonte: string; tamanho: string; peso: string; cor: string; tracking: string; entrelinha: string };
const tipo = (d: Tipo) => ({
  fonte: sel(Object.keys(FONTES), d.fonte), tamanho: sel(TAMANHOS, d.tamanho), peso: sel(Object.keys(PESOS), d.peso),
  cor: sel(TEXTO, d.cor), espacoEntreLetras: sel(Object.keys(TRACKING), d.tracking), entrelinha: sel(Object.keys(LEADING), d.entrelinha)
});

// partida: os valores do playground levados a src/pages/guia/glossario.astro em 03/12/2026 (espaço entre seções: 96 px)
const config: Record<string, any> = {
  titulo: { _collapsed: false, ...tipo({ fonte: "font-dm-sans", tamanho: "text-2xl", peso: "font-semibold", cor: "text-texto-950", tracking: "tracking-tight", entrelinha: "leading-none" }),
    espacoEmbaixo: sel(esp("mb"), "mb-4") },
  abertura: { _collapsed: true, ...tipo({ fonte: "font-inter-tight", tamanho: "text-lg", peso: "font-normal", cor: "text-texto-600", tracking: "tracking-wide", entrelinha: "leading-relaxed" }),
    larguraCh: [60, 30, 90, 1], entreParagrafos: sel(esp("mb"), "mb-4"), espacoEmbaixo: sel(esp("mb"), "mb-12") },
  secao: { _collapsed: true, ...tipo({ fonte: "font-dm-sans", tamanho: "text-xl", peso: "font-semibold", cor: "text-texto-950", tracking: "tracking-normal", entrelinha: "leading-normal" }),
    espacoEmbaixo: sel(esp("mb"), "mb-6") },
  introDaSecao: { _collapsed: true, ...tipo({ fonte: "font-inter-tight", tamanho: "text-lg", peso: "font-normal", cor: "text-texto-700", tracking: "tracking-normal", entrelinha: "leading-relaxed" }),
    larguraCh: [60, 30, 90, 1], entreParagrafos: sel(esp("mb"), "mb-2"), espacoEmbaixo: sel(esp("mb"), "mb-12") },
  legenda: { _collapsed: true, ...tipo({ fonte: "font-inter", tamanho: "text-sm", peso: "font-normal", cor: "text-texto-600", tracking: "tracking-normal", entrelinha: "leading-[1.4]" }) },
  termo: { _collapsed: true, ...tipo({ fonte: "font-dm-sans", tamanho: "text-md", peso: "font-semibold", cor: "text-carmim-800", tracking: "tracking-normal", entrelinha: "leading-[1.3]" }),
    espacoAteOTexto: sel(esp("mb"), "mb-1.5") },
  texto: { _collapsed: true, ...tipo({ fonte: "font-inter", tamanho: "text-md", peso: "font-normal", cor: "text-texto-700", tracking: "tracking-normal", entrelinha: "leading-normal" }),
    entreParagrafos: sel(esp("mb"), "mb-2") },
  subtermo: { _collapsed: true, ...tipo({ fonte: "font-dm-sans", tamanho: "text-sm", peso: "font-semibold", cor: "text-carmim-800", tracking: "tracking-normal", entrelinha: "leading-[1.3]" }),
    espacoAteOTexto: sel(esp("mb"), "mb-1.5") },
  textoDoSubtermo: { _collapsed: true, ...tipo({ fonte: "font-inter", tamanho: "text-md", peso: "font-normal", cor: "text-texto-700", tracking: "tracking-normal", entrelinha: "leading-normal" }) },
  espacos: { _collapsed: true,
    entreSecoes: sel(esp("gap"), "gap-24"), entreTermos: sel(esp("gap"), "gap-8"), ateOsSubtermos: sel(esp("mt"), "mt-3"), entreSubtermos: sel(esp("gap"), "gap-4"),
    recuoDoSubtermo: sel(esp("pl"), "pl-4"), linhaDoSubtermo: sel(BORDA, "border-neutro-200"), espessuraDaLinha: [1, 0, 3, 0.5] }
};

createDialRoot({ position: "bottom-right", theme: "light", defaultOpen: true });
const kit = createDialKit("Glossário: níveis", config, { id: "musa-glossario-niveis-v2", persist: true } as any);

const NIVEIS: [string, string][] = [["titulo", "titulo"], ["abertura", "abertura"], ["secao", "secao"], ["introDaSecao", "intro"], ["legenda", "legenda"],
  ["termo", "termo"], ["texto", "texto"], ["subtermo", "subtermo"], ["textoDoSubtermo", "subtexto"]];
let ultimo: any = kit.getValues();
function aplicar(v: any) {
  ultimo = v;
  const g = quadro.contentDocument?.querySelector<HTMLElement>(".glossario");
  if (!g) return;
  const vars: Record<string, string> = {};
  for (const [grupo, k] of NIVEIS) {
    const n = v[grupo];
    vars[`--gn-${k}-fonte`] = FONTES[n.fonte]; vars[`--gn-${k}-tamanho`] = tamanho(n.tamanho); vars[`--gn-${k}-peso`] = PESOS[n.peso];
    vars[`--gn-${k}-cor`] = cor(n.cor); vars[`--gn-${k}-tracking`] = TRACKING[n.espacoEntreLetras]; vars[`--gn-${k}-entrelinha`] = LEADING[n.entrelinha];
  }
  const { titulo: T, abertura: A, secao: S, introDaSecao: I, termo: Te, subtermo: St, texto: Tx, espacos: E } = v;
  Object.assign(vars, {
    "--gn-titulo-depois": px(T.espacoEmbaixo),
    "--gn-abertura-largura": `${A.larguraCh}ch`, "--gn-abertura-entre": px(A.entreParagrafos), "--gn-abertura-depois": px(A.espacoEmbaixo),
    "--gn-entre-secoes": px(E.entreSecoes), "--gn-secao-depois": px(S.espacoEmbaixo),
    "--gn-intro-largura": `${I.larguraCh}ch`, "--gn-intro-entre": px(I.entreParagrafos), "--gn-intro-depois": px(I.espacoEmbaixo),
    "--gn-termo-depois": px(Te.espacoAteOTexto), "--gn-subtermo-depois": px(St.espacoAteOTexto), "--gn-texto-entre": px(Tx.entreParagrafos),
    "--gn-entre-termos": px(E.entreTermos), "--gn-ate-subtermos": px(E.ateOsSubtermos), "--gn-entre-subtermos": px(E.entreSubtermos),
    "--gn-subtermo-recuo": px(E.recuoDoSubtermo), "--gn-subtermo-linha": cor(E.linhaDoSubtermo), "--gn-subtermo-linha-espessura": `${E.espessuraDaLinha}px`
  });
  for (const [k, val] of Object.entries(vars)) g.style.setProperty(k, val);
}
// a cada carga do quadro (troca de estado): aplica e rola até o trecho do estado
function aoCarregar() {
  const doc = quadro.contentDocument; if (!doc) return;
  const t = doc.querySelector<HTMLElement>(quadro.dataset.alvo || "h1"); if (!t) return;
  aplicar(ultimo);
  quadro.contentWindow!.scrollTo(0, t.getBoundingClientRect().top + quadro.contentWindow!.scrollY - 96);
}
quadro.addEventListener("load", aoCarregar);
addEventListener("palco-pronto", aoCarregar);
kit.subscribe((novo: any) => aplicar(novo));
