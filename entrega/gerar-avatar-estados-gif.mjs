// Gera o GIF do avatar: o símbolo da marca se reduz à forma base do avatar, passa pelos estados do site (neutro,
// feliz, triste) e volta ao logo. Carmim sobre fundo transparente, 1920 × 1080 (1/4 de uma página 16:9).
// O roteiro e o desenho são os do playground /dev/avatar-gif (motor de verdade, public/brand/musa-eye.js): esta
// página é aberta com ?render e avançada quadro a quadro. Precisa do servidor de desenvolvimento no ar.
// Uso: node entrega/gerar-avatar-estados-gif.mjs [url-base]   (padrão http://localhost:4399; python3 com Pillow)
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import sharp from "sharp";

const BASE = process.argv[2] ?? "http://localhost:4399";
const FPS = 50, W = 1920, H = 1080;
const TINTA = "#930031", MATTE = "#FFFBFB"; // GIF só tem transparência de 1 bit: a borda suavizada é misturada com o slide

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: W, height: H } });
await pagina.goto(`${BASE}/dev/avatar-gif?render`, { waitUntil: "networkidle" });
// a barra de ferramentas do Astro (só em desenvolvimento) não pode sair nos quadros
await pagina.evaluate(() => document.querySelector("astro-dev-toolbar")?.remove());
const N = Math.round((await pagina.evaluate(() => window.DURACAO)) * FPS);
const tmp = fs.mkdtempSync("/tmp/musa-avatar-");
for (let i = 0; i < N; i++) {
  await pagina.evaluate(([i, f]) => window.irPara(i, f), [i, FPS]);
  const png = await pagina.screenshot({ omitBackground: true });
  await sharp(png).ensureAlpha().extractChannel(3).png().toFile(`${tmp}/${String(i).padStart(4, "0")}.png`);
}
await navegador.close();

fs.mkdirSync(new URL("avatar-estados/", import.meta.url), { recursive: true });
const arquivo = new URL("avatar-estados/musa-avatar-estados-carmim-transparente.gif", import.meta.url).pathname;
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
`, tmp, arquivo, String(1000 / FPS), TINTA, MATTE]);
fs.rmSync(tmp, { recursive: true });
console.log(arquivo, N, "quadros,", (N / FPS).toFixed(1), "s,", (fs.statSync(arquivo).size / 1e6).toFixed(1) + " MB");
