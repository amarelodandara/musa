// Gera o GIF do avatar olhando em volta, em loop sem emenda (capa da apresentação).
// O motor do olho (public/brand/musa-eye.js) roda com as molas de verdade; o roteiro do olhar
// começa e termina no olhar de repouso, e a respiração fecha ciclos inteiros dentro do loop.
// Uso: node entrega/gerar-avatar-gif.mjs  (precisa de python3 com Pillow para montar o GIF)
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const FPS = 50, LOOP = 10, PX = 1080;
const src = fs.readFileSync(new URL("../public/brand/musa-eye.js", import.meta.url), "utf8");
let cb = null;
globalThis.requestAnimationFrame = f => { cb = f; };
globalThis.innerHeight = 1000; globalThis.innerWidth = 1000;
new Function(src)();
const { MusaEye } = globalThis;
const C = MusaEye.CONFIG;
C.follow = false; C.glance = 0; C.blinkEvery = 0;
C.breathe = 0.8; C.breathRate = 2 / LOOP; // 2 respirações inteiras por loop

const REPOUSO = [0.6, 1];
// [segundo, olhar] — cada alvo vale até o próximo; o olho chega lá pela mola
const ROTEIRO = [
  [0.0, REPOUSO],
  [1.6, [-0.85, 0.15]],  // esquerda
  [3.2, [-0.55, -0.75]], // cima, esquerda
  [4.7, [0.8, -0.5]],    // cima, direita
  [6.3, [0.95, 0.35]],   // direita
  [7.9, REPOUSO]         // volta ao repouso e segura até fechar o loop
];
const alvo = t => { let g = REPOUSO; for (const [s, v] of ROTEIRO) if (t >= s) g = v; return g; };

const els = {};
const el = () => { const a = {}; return { a, setAttribute: (k, v) => a[k] = v, style: {} }; };
const svg = { ...el(), set innerHTML(v) {}, querySelector: s => els[s] ??= el(), getBoundingClientRect: () => ({ top: 0, bottom: 10, width: 10 }) };
C.restGaze = REPOUSO;
MusaEye.create(svg, { state: 1, quality: 3, logo: { count: 8, pupilR: 3.7, pupilGap: 1.42, weight: 0.624 } });

const N = FPS * LOOP, dt = 1 / FPS;
let ms = 1000; cb(ms);
const quadros = [];
for (let volta = 0; volta < 2; volta++) {   // a 1ª volta só aquece as molas
  for (let i = 0; i < N; i++) {
    C.restGaze = alvo(i * dt);
    ms += 1000 * dt; cb(ms);
    if (volta === 1) quadros.push({ d: els[".eye"].a.d, o: els[".outer"].a.transform, n: els[".inner"].a.transform });
  }
}

// Fundo transparente. GIF só tem transparência de 1 bit, então a borda suavizada é misturada com a cor
// do slide onde o GIF vai ficar (matte): o carmim é para slide branco, o branco é para slide carmim.
const VARIANTES = {
  "carmim-transparente": { tinta: "#930031", matte: "#FFFBFB" },
  "branco-transparente": { tinta: "#FFFBFB", matte: "#930031" }
};
const tmp = fs.mkdtempSync("/tmp/musa-gif-");
await Promise.all(quadros.map(async (q, i) => {
  const s = `<svg width="${PX}" height="${PX}" viewBox="-48 -48 96 96" xmlns="http://www.w3.org/2000/svg"><g transform="${q.o}"><g transform="${q.n}"><path d="${q.d}" fill="#000"/></g></g></svg>`;
  await sharp(Buffer.from(s)).ensureAlpha().extractChannel(3).png().toFile(`${tmp}/${String(i).padStart(4, "0")}.png`);
}));
for (const [nome, { tinta, matte }] of Object.entries(VARIANTES)) {
  const saida = new URL(`avatar-olhar/musa-avatar-olhando-${nome}.gif`, import.meta.url).pathname;
  execFileSync("python3", ["-c", `
import sys, glob
from PIL import Image
dir, saida, dur, tinta, matte = sys.argv[1:]
hx = lambda h: [int(h[i:i+2], 16) for i in (1, 3, 5)]
t, m = hx(tinta), hx(matte)
N = 32  # tons de borda
pal = [0, 0, 0]  # índice 0 = transparente
for k in range(1, N + 1):
    a = k / N
    pal += [round(m[c] + (t[c] - m[c]) * a) for c in range(3)]
pal += [0] * (768 - len(pal))
lut = [0 if v <= 6 else max(1, round(v / 255 * N)) for v in range(256)]
q = []
for f in sorted(glob.glob(dir + "/*.png")):
    im = Image.open(f).convert("L").point(lut)
    im = im.convert("P"); im.putpalette(pal)
    q.append(im)
q[0].save(saida, save_all=True, append_images=q[1:], duration=int(dur), loop=0, transparency=0, disposal=2, optimize=False)
`, tmp, saida, String(1000 / FPS), tinta, matte]);
  console.log(saida, (fs.statSync(saida).size / 1e6).toFixed(1) + " MB");
}
fs.rmSync(tmp, { recursive: true });
