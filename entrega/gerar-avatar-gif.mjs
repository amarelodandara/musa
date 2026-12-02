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

const VARIANTES = {
  "carmim-no-papel": { tinta: "#930031", fundo: "#FFFBFB" },
  "papel-no-carmim": { tinta: "#FFFBFB", fundo: "#930031" }
};
const tmp = fs.mkdtempSync("/tmp/musa-gif-");
for (const [nome, { tinta, fundo }] of Object.entries(VARIANTES)) {
  const dir = `${tmp}/${nome}`; fs.mkdirSync(dir);
  await Promise.all(quadros.map(async (q, i) => {
    const s = `<svg width="${PX}" height="${PX}" viewBox="-48 -48 96 96" xmlns="http://www.w3.org/2000/svg"><rect x="-48" y="-48" width="96" height="96" fill="${fundo}"/><g transform="${q.o}"><g transform="${q.n}"><path d="${q.d}" fill="${tinta}"/></g></g></svg>`;
    await sharp(Buffer.from(s)).png().toFile(`${dir}/${String(i).padStart(4, "0")}.png`);
  }));
  const saida = new URL(`avatar-olhar/musa-avatar-olhando-${nome}.gif`, import.meta.url).pathname;
  execFileSync("python3", ["-c", `
import sys, glob
from PIL import Image
fs = sorted(glob.glob(sys.argv[1] + "/*.png"))
im = [Image.open(f).convert("RGB") for f in fs]
pal = im[0].quantize(colors=32, method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in im]
q[0].save(sys.argv[2], save_all=True, append_images=q[1:], duration=int(sys.argv[3]), loop=0, optimize=True, disposal=1)
`, dir, saida, String(1000 / FPS)]);
  console.log(saida, (fs.statSync(saida).size / 1e6).toFixed(1) + " MB");
}
fs.rmSync(tmp, { recursive: true });
