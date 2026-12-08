// Grava as cenas do site no ar (usemusa.app) para o vídeo curto do LinkedIn, do jeito que alguém usaria: janela de
// 1440 × 900, rolagem e mouse de verdade, em tempo real (screencast do Chromium), sem mexer em nada da página.
// 1. rodapé: a página já rolada até o fim; o mouse passeia e o olho acompanha;
// 2. traço de giz da página inicial: rola do fim da abertura até a chamada final e o traço acompanha a rolagem;
// 3. mapa: aperta "Entendi" na introdução e rola a grade para o lado pelas etapas.
// Cada cena sai em quadros PNG a 60 quadros/s (o quadro mais recente do screencast em cada instante).
// Uso: node entrega/gerar-video-linkedin.mjs <pasta-temporária> [url-base]   (padrão https://usemusa.app)
//      python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
//      codificar <pasta-temporária>/final <saida.mp4> <Mbps>
import fs from "node:fs";
import { chromium } from "playwright";

const [TMP, BASE = "https://usemusa.app"] = process.argv.slice(2);
const FPS = 60;
const VP = { width: 1440, height: 900 }, DPR = 920 / 900; // o cartão no vídeo tem 1472 × 920

const navegador = await chromium.launch();
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const suave = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

// grava enquanto `acao` roda; devolve quando terminar e escreve os quadros reamostrados a 60 quadros/s
async function gravar(p, nome, acao) {
  const d = `${TMP}/${nome}`;
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  const cdp = await p.context().newCDPSession(p);
  const quadros = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    quadros.push({ t: metadata.timestamp, data });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1472, maxHeight: 920, everyNthFrame: 1 });
  await espera(300);
  const t0 = Date.now() / 1000;
  await acao();
  const t1 = Date.now() / 1000;
  await espera(200);
  await cdp.send("Page.stopScreencast");
  quadros.sort((a, b) => a.t - b.t);
  let j = 0, n = 0;
  for (let t = t0; t < t1; t += 1 / FPS) {
    while (j + 1 < quadros.length && quadros[j + 1].t <= t) j++;
    fs.writeFileSync(`${d}/${String(n++).padStart(5, "0")}.png`, Buffer.from(quadros[j].data, "base64"));
  }
  console.log(nome, n, "quadros de", quadros.length, "capturados");
}

// move o mouse por uma lista de [segundos, x, y], em tempo real
async function passear(p, pontos) {
  const inicio = Date.now();
  for (;;) {
    const t = (Date.now() - inicio) / 1000;
    if (t >= pontos.at(-1)[0]) break;
    let i = 0; while (i < pontos.length - 2 && pontos[i + 1][0] <= t) i++;
    const [a, x0, y0] = pontos[i], [b, x1, y1] = pontos[i + 1];
    const u = suave(Math.min(1, Math.max(0, (t - a) / (b - a))));
    await p.mouse.move(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
    await espera(8);
  }
}

// rola com a roda do mouse, em passos pequenos, seguindo uma curva suave de `dist` px em `dur` s
async function rolar(p, dx, dy, dur) {
  const inicio = Date.now();
  let feito = 0;
  for (;;) {
    const u = Math.min(1, (Date.now() - inicio) / 1000 / dur);
    const alvo = suave(u);
    const passo = alvo - feito;
    if (passo > 0) { await p.mouse.wheel(dx * passo, dy * passo); feito = alvo; }
    if (u >= 1) break;
    await espera(12);
  }
}

const pagina = () => navegador.newPage({ viewport: VP, deviceScaleFactor: DPR });

// 1. Rodapé -----------------------------------------------------------------------------------------------------
{
  const p = await pagina();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.mouse.move(720, 450);
  const altura = await p.evaluate(() => document.documentElement.scrollHeight);
  await rolar(p, 0, altura, 3);
  await espera(2500); // tudo assenta no fim da página
  const o = await p.evaluate(() => { const r = document.querySelector(".rodape-olho").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.move(o.x + 140, o.y - 260);
  await espera(1200);
  await gravar(p, "1-rodape", () => passear(p, [
    [0.0, o.x + 140, o.y - 260], [0.5, o.x + 140, o.y - 260], [1.3, o.x + 820, o.y - 520], [2.1, o.x + 820, o.y - 520],
    [2.8, o.x - 120, o.y - 120], [3.5, o.x - 120, o.y - 120], [4.2, o.x + 460, o.y - 330], [5.4, o.x + 460, o.y - 330],
  ]));
  await p.close();
}

// 2. Traço de giz que acompanha a rolagem -----------------------------------------------------------------------
{
  const p = await pagina();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.mouse.move(1300, 500);
  await espera(10000); // a abertura termina
  // até onde rolar: a chamada final no meio da janela
  const fim = await p.evaluate(() => {
    const el = document.querySelector(".chamada-final, [class*='chamada']") ?? document.querySelector("footer");
    return el.getBoundingClientRect().top + scrollY - innerHeight * 0.35;
  });
  await gravar(p, "2-traco", async () => {
    await espera(500);
    await rolar(p, 0, fim, 8);
    await espera(1400);
  });
  await p.close();
}

// 3. Mapa -------------------------------------------------------------------------------------------------------
{
  const p = await pagina();
  await p.goto(`${BASE}/mapa`, { waitUntil: "networkidle" });
  await espera(2000);
  const b = await p.getByRole("button", { name: "Entendi" }).boundingBox();
  await p.mouse.move(b.x + b.width / 2 + 120, b.y - 140);
  await gravar(p, "3-mapa", async () => {
    await espera(400);
    await passear(p, [[0, b.x + b.width / 2 + 120, b.y - 140], [0.6, b.x + b.width / 2, b.y + b.height / 2], [0.7, b.x + b.width / 2, b.y + b.height / 2]]);
    await p.mouse.down(); await espera(80); await p.mouse.up();
    await espera(700);
    await passear(p, [[0, b.x + b.width / 2, b.y + b.height / 2], [0.5, 900, 520], [0.6, 900, 520]]);
    await rolar(p, 1100, 0, 3);
    await espera(600);
  });
  await p.close();
}

await navegador.close();
