// Gera o GIF da abertura da página inicial até as duas frases estarem na tela ("Onde você acha que começa a jornada do
// seu visitante" e "Onde realmente começa e termina…", com os grifos): planta, busca digitando, caminho de giz.
// Para antes da agenda e do quadro do mapa. Fundo transparente, loop infinito: toca, segura, esmaece e recomeça.
// Usa a abertura de verdade (public/scripts/abertura-mapa.js) pelo relógio dela (window.MUSA_ABERTURA.ir), quadro a
// quadro, na página inicial do servidor de desenvolvimento.
// Uso: node entrega/gerar-abertura-gif.mjs [url-base]   (padrão http://localhost:4399; python3 com Pillow)
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:4399";
const FPS = 30;
const INICIO = 0.5, FIM = 7.6;        // trecho da abertura (s): da planta até os grifos da segunda frase (a agenda entra em 8,1)
const SEGURA = 2.4, ESMAECE = 0.6, VAZIO = 0.3;
const MATTE = "#FFFBFB";              // GIF só tem transparência de 1 bit: bordas e sombras são misturadas com o slide
// recorte da cena em px de uma janela de 1440 × 900 (frases, busca, planta e caminho), ampliado 1,6× → 1920 px de largura
const RECORTE = { x: 120, y: 118, width: 1200, height: 490 }, ESCALA = 1.6;

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESCALA });
await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
await pagina.evaluate(() => document.fonts.ready);
// só a cena da abertura, sem fundo, textura, barra, texto de entrada, quadro do mapa nem ferramentas de desenvolvimento
await pagina.addStyleTag({ content: `
  html, body { background: transparent !important; }
  body::before, body::after { display: none !important; }
  body > *:not(main), main > *:not(.abertura), .abertura > *:not(#palco), .hero, .palco-quadro, astro-dev-toolbar { visibility: hidden !important; }
  #palco { transition: none !important; }
` });
await pagina.evaluate(() => { document.querySelector("astro-dev-toolbar")?.remove(); window.MUSA_ABERTURA.pausar(); });

const tmp = fs.mkdtempSync("/tmp/musa-abertura-");
const quadros = [];
for (let t = INICIO; t < FIM; t += 1 / FPS) quadros.push({ t, o: 1 });
for (let s = 0; s < SEGURA; s += 1 / FPS) quadros.push({ t: FIM, o: 1 });
for (let s = 0; s < ESMAECE; s += 1 / FPS) { const u = s / ESMAECE; quadros.push({ t: FIM, o: 1 - (1 - (1 - u) ** 3) }); }
for (let s = 0; s < VAZIO; s += 1 / FPS) quadros.push({ t: FIM, o: 0 });
for (let i = 0; i < quadros.length; i++) {
  const { t, o } = quadros[i];
  await pagina.evaluate(([t, o]) => { window.MUSA_ABERTURA.ir(t); document.getElementById("palco").style.opacity = String(o); document.querySelector(".abertura").style.opacity = String(o); }, [t, o]);
  await pagina.screenshot({ path: `${tmp}/${String(i).padStart(4, "0")}.png`, omitBackground: true, clip: RECORTE });
}
await navegador.close();

fs.mkdirSync(new URL("abertura/", import.meta.url), { recursive: true });
const arquivo = new URL("abertura/musa-abertura-transparente.gif", import.meta.url).pathname;
execFileSync("python3", ["-c", `
import sys, glob
from PIL import Image
dir, saida, dur, matte = sys.argv[1:]
m = tuple(int(matte[i:i+2], 16) for i in (1, 3, 5))
q = []
for f in sorted(glob.glob(dir + "/*.png")):
    im = Image.open(f).convert("RGBA")
    fundo = Image.new("RGBA", im.size, m + (255,)); fundo.alpha_composite(im)
    p = fundo.convert("RGB").quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = p.getpalette()[:765] + [0, 0, 0]; p.putpalette(pal)
    transp = im.getchannel("A").point(lambda a: 255 if a < 10 else 0)
    p.paste(255, mask=transp)
    q.append(p)
q[0].save(saida, save_all=True, append_images=q[1:], duration=int(round(float(dur))), loop=0, transparency=255, disposal=2, optimize=False)
`, tmp, arquivo, String(1000 / FPS), MATTE]);
fs.rmSync(tmp, { recursive: true });
console.log(arquivo, quadros.length, "quadros,", (quadros.length / FPS).toFixed(1), "s,", (fs.statSync(arquivo).size / 1e6).toFixed(1) + " MB");
