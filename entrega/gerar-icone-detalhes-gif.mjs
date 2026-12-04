// Gera o GIF dos níveis de detalhe do ícone: os três saem de trás uns dos outros e se alinham lado a lado, na
// horizontal. Ícones em carmim, fundo transparente. Para 1/4 de uma página 16:9 da apresentação (exposta na
// parede): 1920 × 1080.
// Os três níveis (public/brand/musa-geometry.js):
//   1. completo: símbolo com a moldura e os 8 anéis (RING_PRESETS.lockup)
//   2. pequeno: só o ícone, sem moldura, 3 anéis (RING_PRESETS.pequeno, o da barra de navegação e do favicon)
//   3. menor ainda: o ícone com 2 anéis (mesma pupila e espessura do pequeno)
// Empilhados, cada peça esconde por inteiro as de trás (os vazados da peça da frente continuam transparentes, sem
// mostrar o carmim de trás). Roteiro do loop mais abaixo.
// GIF só tem transparência de 1 bit: a borda suavizada é misturada com a cor do slide (MATTE).
// Uso: node entrega/gerar-icone-detalhes-gif.mjs  (precisa de python3 com Pillow)
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

new Function(fs.readFileSync(new URL("../public/brand/musa-geometry.js", import.meta.url), "utf8"))();
const { COLORS, SPEC, RING_PRESETS, VARIANTS, svg } = globalThis.MUSA;
const MATTE = COLORS.offwhite; // fundo do slide onde o GIF vai ficar

const W = 1920, H = 1080, FPS = 50;
const LADO = 360, VAO = 130; // px do ícone (o quadrado do tile) e espaço entre as peças
const escala = LADO / SPEC.tile.size;
const FOLGA = 6; // px transparentes em volta de cada peça empilhada: sem isso, duas peças carmim sobrepostas viram um bloco só

// peças da esquerda para a direita; "frente" = ordem na pilha (maior na frente)
const PECAS = [
  { variante: "symbol", params: RING_PRESETS.lockup, frente: 2 },
  { variante: "tile", params: RING_PRESETS.pequeno, frente: 1 },
  { variante: "tile", params: { ...RING_PRESETS.pequeno, count: 2 }, frente: 0 }
].map((p) => {
  const [bx, by, bw, bh] = VARIANTS[p.variante].box;
  const corpo = svg(p.variante, { color: COLORS.crimson, params: p.params, title: false }).replace(/^<svg[^>]*>|<\/svg>$/g, "");
  return { ...p, bx, by, bw, bh, w: bw * escala, h: bh * escala, corpo };
});
// fila centrada pelos quadrados dos tiles; a moldura do completo sobra para fora do quadrado dele
const largura = PECAS.length * LADO + (PECAS.length - 1) * VAO;
const cxDestino = PECAS.map((_, i) => (W - largura) / 2 + LADO / 2 + i * (LADO + VAO));
// Roteiro (s): o completo aparece sozinho no lugar dele (à esquerda da fila) e fica parado o tempo todo; o de 3 anéis
// sai de trás dele para o lugar do meio (levando o de 2 escondido atrás); depois o de 2 sai de trás do de 3 para a
// direita. Seguram alinhados e voltam em leque, na ordem inversa: o de 2 para trás do de 3, os dois para trás do
// completo. O completo some e o loop recomeça.
const T = { vazio: 0.3, aparece: 0.5, sozinho: 0.6, sai: 0.9, entre: 0.25, fila: 2.6, volta: 0.8, junto: 0.6, some: 0.4 };
const M = {}; // marcos
M.sai1 = T.vazio + T.aparece + T.sozinho;
M.sai2 = M.sai1 + T.sai + T.entre;
M.volta2 = M.sai2 + T.sai + T.fila;
M.volta1 = M.volta2 + T.volta + T.entre;
M.some = M.volta1 + T.volta + T.junto;
const LOOP = M.some + T.some;
function bezier(x1, y1, x2, y2) {
  const c = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => { let lo = 0, hi = 1; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; c(x1, x2, m) < x ? lo = m : hi = m; } return c(y1, y2, (lo + hi) / 2); };
}
const abre = bezier(0.23, 1, 0.32, 1), fecha = bezier(0.77, 0, 0.175, 1);
const clamp = (v) => Math.min(1, Math.max(0, v));
const fase = (t, ini, dur, curva) => curva(clamp((t - ini) / dur));
// avanço de cada trecho: 0 = atrás de quem está na frente, 1 = no lugar dele
const passo1 = (t) => fase(t, M.sai1, T.sai, abre) - fase(t, M.volta1, T.volta, fecha); // completo → meio
const passo2 = (t) => fase(t, M.sai2, T.sai, abre) - fase(t, M.volta2, T.volta, fecha); // meio → direita
const cx = (i, t) => {
  if (i === 0) return cxDestino[0];
  const meio = cxDestino[0] + (cxDestino[1] - cxDestino[0]) * passo1(t);
  return i === 1 ? meio : meio + (cxDestino[2] - cxDestino[1]) * passo2(t);
};
// o completo aparece e some só em opacidade, com um leve crescer (0,96 → 1)
const surge = (t) => fase(t, T.vazio, T.aparece, abre) - fase(t, M.some, T.some, abre);

const N = Math.round(LOOP * FPS);
const tmp = fs.mkdtempSync("/tmp/musa-icones-");
await Promise.all(Array.from({ length: N }, async (_, f) => {
  const t = f / FPS;
  const lugar = PECAS.map((p, i) => {
    // o centro do quadrado do tile fica em (cx, H/2); a caixa da peça é posicionada a partir dele
    const ox = cx(i, t) - (SPEC.tile.x + SPEC.tile.size / 2 - p.bx) * escala;
    const oy = H / 2 - (SPEC.tile.y + SPEC.tile.size / 2 - p.by) * escala;
    return { p, x: ox, y: oy };
  }).sort((a, b) => a.p.frente - b.p.frente); // de trás para a frente
  let mascaras = "", acc = "";
  lugar.forEach(({ p, x, y }, k) => {
    if (acc) { // a peça k esconde o que já foi desenhado atrás dela, na caixa inteira dela
      mascaras += `<mask id="m${k}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${x - FOLGA}" y="${y - FOLGA}" width="${p.w + 2 * FOLGA}" height="${p.h + 2 * FOLGA}" fill="#000"/></mask>`;
      acc = `<g mask="url(#m${k})">${acc}</g>`;
    }
    let peca = `<svg x="${x}" y="${y}" width="${p.w}" height="${p.h}" viewBox="${p.bx} ${p.by} ${p.bw} ${p.bh}">${p.corpo}</svg>`;
    if (p.frente === 2) { const o = surge(t), e = 0.96 + 0.04 * o, mx = x + p.w / 2, my = y + p.h / 2;
      peca = `<g opacity="${o.toFixed(3)}" transform="translate(${mx} ${my}) scale(${e}) translate(${-mx} ${-my})">${peca}</g>`; }
    acc += peca;
  });
  const s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${mascaras}</defs>${acc}</svg>`;
  await sharp(Buffer.from(s)).ensureAlpha().extractChannel(3).png().toFile(`${tmp}/${String(f).padStart(4, "0")}.png`);
}));

fs.mkdirSync(new URL("icone-detalhes/", import.meta.url), { recursive: true });
const arquivo = new URL("icone-detalhes/musa-icone-detalhes-carmim-transparente.gif", import.meta.url).pathname;
execFileSync("python3", ["-c", `
import sys, glob
from PIL import Image
dir, saida, dur, tinta, matte = sys.argv[1:]
hx = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]
t, m = hx(tinta), hx(matte)
N = 32
pal = [0, 0, 0]
for k in range(1, N + 1):
    a = k / N
    pal += [round(m[c] + (t[c] - m[c]) * a) for c in range(3)]
pal += [0] * (768 - len(pal))
lut = [0 if v <= 6 else max(1, round(v / 255 * N)) for v in range(256)]
q = []
for f in sorted(glob.glob(dir + "/*.png")):
    im = Image.open(f).convert("L").point(lut).convert("P"); im.putpalette(pal); q.append(im)
q[0].save(saida, save_all=True, append_images=q[1:], duration=int(dur), loop=0, transparency=0, disposal=2, optimize=False)
`, tmp, arquivo, String(1000 / FPS), COLORS.crimson, MATTE]);
console.log(arquivo, N, "quadros,", LOOP.toFixed(2), "s,", (fs.statSync(arquivo).size / 1e6).toFixed(1) + " MB");
for (const [nome, s] of [["fila", M.sai2 + T.sai + 0.5], ["meio", M.sai2 + 0.25]])
  await sharp(`${tmp}/${String(Math.round(s * FPS)).padStart(4, "0")}.png`).negate().flatten({ background: "#ffffff" }).toFile(`/tmp/musa-icones-${nome}.png`);
fs.rmSync(tmp, { recursive: true });
