// Gera o GIF do ícone em vários níveis de detalhe (1 a 8 anéis): os ícones saem de trás uns dos outros e se
// alinham lado a lado, na horizontal, sobre o carmim da marca. Para 1/4 de uma página 16:9 da apresentação
// (exposta na parede): 1920 × 1080, 16:9. Loop: empilhados (só o de 8 anéis à vista) → abrem → seguram → voltam.
// Os ícones são o tile da marca (src: public/brand/musa-geometry.js), com os anéis pintados de carmim em vez de
// vazados, para o ícone da frente cobrir de fato os de trás.
// Uso: node entrega/gerar-icone-detalhes-gif.mjs  (precisa de python3 com Pillow)
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

new Function(fs.readFileSync(new URL("../public/brand/musa-geometry.js", import.meta.url), "utf8"))();
const G = globalThis.MusaGeometry ?? globalThis.MUSA;
const { COLORS, SPEC, RING_PRESETS, rings, circle } = G;

const W = 1920, H = 1080, FPS = 50;
const CONTAGENS = [1, 2, 3, 4, 5, 6, 7, 8];       // da esquerda (menos detalhe) para a direita (o logo completo)
const LADO = 180, VAO = 36;                         // px; com 180 px os vãos do de 8 anéis ainda ficam com ~1,4 px
const larguraFila = CONTAGENS.length * LADO + (CONTAGENS.length - 1) * VAO;
const x0 = (W - larguraFila) / 2, y = (H - LADO) / 2;
const destino = CONTAGENS.map((_, i) => x0 + i * (LADO + VAO));
const pilha = (W - LADO) / 2;                        // todos começam no centro, atrás do de 8 anéis

// roteiro (s): segura empilhado, abre, segura alinhado, fecha
const T = { pilha: 0.9, abre: 1.3, escalona: 0.06, fila: 2.6, fecha: 1.1 };
const ESCALONA_TOTAL = T.escalona * (CONTAGENS.length - 1);
const LOOP = T.pilha + T.abre + ESCALONA_TOTAL + T.fila + T.fecha + ESCALONA_TOTAL;

function bezier(x1, y1, x2, y2) {
  const c = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => { let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; c(x1, x2, m) < x ? lo = m : hi = m; } return c(y1, y2, (lo + hi) / 2); };
}
const saida = bezier(0.23, 1, 0.32, 1);      // abrir: ease-out forte
const volta = bezier(0.77, 0, 0.175, 1);     // fechar: ease-in-out forte
const clamp = (v) => Math.min(1, Math.max(0, v));

// posição de cada ícone no instante t
function posicoes(t) {
  const n = CONTAGENS.length;
  return CONTAGENS.map((_, i) => {
    // o da frente (8 anéis, que vai para a direita) sai primeiro e revela os de trás, um a um; na volta,
    // o de 1 anel (esquerda) volta primeiro e o da frente fecha a pilha por último
    const ordem = n - 1 - i;
    const ta = t - T.pilha - ordem * T.escalona;
    const tf = t - (T.pilha + T.abre + ESCALONA_TOTAL + T.fila) - i * T.escalona;
    let p = saida(clamp(ta / T.abre));
    if (tf > 0) p = 1 - volta(clamp(tf / T.fecha));
    return pilha + (destino[i] - pilha) * p;
  });
}

// um ícone: quadrado off-white com os anéis em carmim por cima (desenhado na escala do tile)
const { tile, center } = SPEC;
// filete carmim por fora de cada ícone: quando se sobrepõem, cada um continua lendo como uma peça (6 px na tela)
const BORDA = 2 * 6 * tile.size / LADO;
const icone = (contagem) => {
  const p = { ...RING_PRESETS.lockup, count: contagem };
  const g = rings(p);
  const d = g.bands.map((b) => circle(center.x, center.y, b.outer) + circle(center.x, center.y, b.inner)).join("") + circle(center.x, center.y, g.pupil);
  return `<rect x="${tile.x}" y="${tile.y}" width="${tile.size}" height="${tile.size}" fill="${COLORS.offwhite}" stroke="${COLORS.crimson}" stroke-width="${BORDA}" paint-order="stroke"/><path d="${d}" fill-rule="evenodd" fill="${COLORS.crimson}"/>`;
};
const ICONES = CONTAGENS.map(icone);
const escala = LADO / tile.size;

const N = Math.round(LOOP * FPS);
const tmp = fs.mkdtempSync("/tmp/musa-icones-");
await Promise.all(Array.from({ length: N }, async (_, f) => {
  const xs = posicoes(f / FPS);
  // ordem de desenho: menos detalhe atrás, o de 8 anéis na frente
  const corpo = CONTAGENS.map((_, i) => `<g transform="translate(${xs[i].toFixed(3)} ${y}) scale(${escala}) translate(${-tile.x} ${-tile.y})">${ICONES[i]}</g>`).join("");
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${COLORS.crimson}"/>${corpo}</svg>`;
  await sharp(Buffer.from(s)).removeAlpha().png().toFile(`${tmp}/${String(f).padStart(4, "0")}.png`);
}));

fs.mkdirSync(new URL("icone-detalhes/", import.meta.url), { recursive: true });
const arquivo = new URL("icone-detalhes/musa-icone-detalhes-carmim-1920x1080.gif", import.meta.url).pathname;
execFileSync("python3", ["-c", `
import sys, glob
from PIL import Image
dir, saida, dur, a, b = sys.argv[1:]
hx = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]
A, B = hx(a), hx(b)
N = 64  # tons entre carmim e off-white (bordas suavizadas)
pal = []
for k in range(N):
    t = k / (N - 1)
    pal += [round(A[c] + (B[c] - A[c]) * t) for c in range(3)]
pal += [0] * (768 - len(pal))
ref = Image.new("P", (1, 1)); ref.putpalette(pal)
q = [Image.open(f).convert("RGB").quantize(palette=ref, dither=Image.Dither.NONE) for f in sorted(glob.glob(dir + "/*.png"))]
q[0].save(saida, save_all=True, append_images=q[1:], duration=int(dur), loop=0, optimize=True)
`, tmp, arquivo, String(1000 / FPS), COLORS.crimson, COLORS.offwhite]);
console.log(arquivo, N, "quadros,", LOOP.toFixed(2), "s,", (fs.statSync(arquivo).size / 1e6).toFixed(1) + " MB");
// quadro parado do fim da abertura, para conferir
fs.copyFileSync(`${tmp}/${String(Math.round((T.pilha + T.abre + ESCALONA_TOTAL + 0.5) * FPS)).padStart(4, "0")}.png`, "/tmp/musa-icones-fila.png");
fs.copyFileSync(`${tmp}/${String(Math.round((T.pilha + 0.35) * FPS)).padStart(4, "0")}.png`, "/tmp/musa-icones-meio.png");
fs.rmSync(tmp, { recursive: true });
