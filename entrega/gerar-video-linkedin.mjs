// Grava as cenas do site no ar (usemusa.app) para o vídeo curto do LinkedIn, do jeito que alguém usaria: janela de
// 1440 × 900, rolagem com a roda do mouse e mouse de verdade, sem mexer em nada da página.
// Para sair liso, a gravação é quadro a quadro, a 60 quadros/s e em 2×: o relógio da página (Date, timers,
// requestAnimationFrame) é falso e anda 1/60 s por quadro, e as animações e transições de CSS são levadas ao mesmo
// instante (domínio Animation do DevTools). Assim nenhum quadro pula, por mais que a captura demore.
// 1. rodapé: a página já rolada até o fim; o mouse passeia e o olho acompanha;
// 2. traço de giz da página inicial: rola do fim da abertura até a chamada final e o traço acompanha a rolagem;
// 3. mapa: aperta "Entendi" na introdução e rola a grade para o lado pelas etapas.
// Uso: node entrega/gerar-video-linkedin.mjs <pasta-temporária> [url-base]   (padrão https://usemusa.app)
//      python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
//      codificar <pasta-temporária>/final <saida.mp4> <Mbps>
import fs from "node:fs";
import { chromium } from "playwright";

const [TMP, BASE = "https://usemusa.app"] = process.argv.slice(2);
const FPS = 60, PASSO = 1000 / FPS;
const CENAS = process.env.CENAS?.split(",") ?? ["1", "2", "3"]; // CENAS=3 grava só o mapa
const VP = { width: 1440, height: 900 };

// sem rolagem suave do navegador: cada passo da roda vale na hora, e a curva da rolagem é a do roteiro
const navegador = await chromium.launch({ args: ["--disable-smooth-scrolling"] });
const suave = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const entre = (pontos, t) => {
  let i = 0; while (i < pontos.length - 2 && pontos[i + 1][0] <= t) i++;
  const [a, ...v0] = pontos[i], [b, ...v1] = pontos[i + 1];
  const u = suave(Math.min(1, Math.max(0, (t - a) / (b - a))));
  return v0.map((v, k) => v + (v1[k] - v) * u);
};

async function abrir(url, assentar) {
  const p = await navegador.newPage({ viewport: VP, deviceScaleFactor: 2 });
  await p.clock.install();
  const cdp = await p.context().newCDPSession(p);
  // animações de CSS paradas e levadas, quadro a quadro, ao tempo do relógio falso
  const anims = new Map();
  let agora = 0;
  await cdp.send("Animation.enable");
  cdp.on("Animation.animationStarted", ({ animation }) => anims.set(animation.id, agora));
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
  await p.goto(url, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  const avancar = async (ms) => {
    for (let feito = 0; feito < ms; feito += PASSO) {
      agora += PASSO;
      await p.clock.runFor(PASSO);
      for (const [id, inicio] of anims) {
        await cdp.send("Animation.seekAnimations", { animations: [id], currentTime: agora - inicio }).catch(() => anims.delete(id));
      }
    }
  };
  await avancar(assentar);
  return { p, avancar };
}

async function gravar({ p, avancar }, nome, dur, quadro) {
  const d = `${TMP}/${nome}`;
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  const n = Math.round(dur * FPS);
  for (let i = 0; i < n; i++) {
    await quadro(i / FPS);
    await avancar(PASSO);
    await p.screenshot({ path: `${d}/${String(i).padStart(5, "0")}.jpg`, type: "jpeg", quality: 95 });
  }
  console.log(nome, n, "quadros");
}

// rolagem pela roda do mouse: em cada quadro, rola o que falta para a posição da curva
function rolagem(p, eixo, curva) {
  let feito = 0;
  return async (t) => {
    const alvo = curva(t), d = alvo - feito;
    if (Math.abs(d) >= 0.5) { await p.mouse.wheel(eixo === "x" ? d : 0, eixo === "y" ? d : 0); feito = alvo; }
  };
}

if (CENAS.includes("1")) // 1. Rodapé -----------------------------------------------------------------------------------------------------
{
  const s = await abrir(`${BASE}/`, 2000);
  const { p } = s;
  await p.mouse.move(720, 450);
  const altura = await p.evaluate(() => document.documentElement.scrollHeight);
  const ir = rolagem(p, "y", (t) => altura * suave(Math.min(1, t / 3)));
  for (let t = 0; t <= 3; t += 1 / FPS) { await ir(t); await s.avancar(PASSO); }
  await s.avancar(2500);
  const o = await p.evaluate(() => { const r = document.querySelector(".rodape-olho").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const pontos = [
    [0.0, o.x + 140, o.y - 260], [0.5, o.x + 140, o.y - 260], [1.3, o.x + 820, o.y - 520], [2.1, o.x + 820, o.y - 520],
    [2.8, o.x - 120, o.y - 120], [3.5, o.x - 120, o.y - 120], [4.2, o.x + 460, o.y - 330], [5.0, o.x + 460, o.y - 330],
  ];
  await p.mouse.move(...entre(pontos, 0));
  await s.avancar(1200);
  await gravar(s, "1-rodape", 5.0, (t) => p.mouse.move(...entre(pontos, t)));
  await p.close();
}

if (CENAS.includes("2")) // 2. Traço de giz que acompanha a rolagem -----------------------------------------------------------------------
{
  const s = await abrir(`${BASE}/`, 11000); // a abertura termina
  const { p } = s;
  await p.mouse.move(1300, 500);
  await s.avancar(500);
  const fim = await p.evaluate(() => document.querySelector(".chamada-final").getBoundingClientRect().top + scrollY - innerHeight * 0.35);
  const INICIO = 0.4, ROLA = 6.6;
  const ir = rolagem(p, "y", (t) => fim * suave(Math.min(1, Math.max(0, (t - INICIO) / ROLA))));
  await gravar(s, "2-traco", INICIO + ROLA + 1.4, ir);
  await p.close();
}

if (CENAS.includes("3")) // 3. Mapa -------------------------------------------------------------------------------------------------------
{
  const s = await abrir(`${BASE}/mapa`, 2500);
  const { p } = s;
  const b = await p.evaluate(() => { const r = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Entendi").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const pontos = [[0, b.x + 140, b.y - 160], [0.3, b.x + 140, b.y - 160], [0.9, b.x, b.y], [1.6, b.x, b.y], [2.2, 900, 520], [6, 900, 520]];
  const CLIQUE = 1.0, ANDA = 2.0, ROLA = 2.8;
  // até o fim da grade (ou 1100 px), para a curva assentar devagar em vez de bater no limite
  // (medido depois do "Entendi", que muda a largura da grade)
  let max = 0;
  const ir = rolagem(p, "x", (t) => Math.min(max - 2, 1100) * suave(Math.min(1, Math.max(0, (t - ANDA) / ROLA))));
  let clicou = false;
  await p.mouse.move(...entre(pontos, 0));
  await gravar(s, "3-mapa", ANDA + ROLA + 0.6, async (t) => {
    await p.mouse.move(...entre(pontos, t));
    if (!clicou && t >= CLIQUE) { clicou = true; await p.mouse.down(); await p.mouse.up(); }
    if (!max && t >= ANDA) max = await p.evaluate(() => { const r = document.querySelector(".mapa-rolagem"); return r.scrollWidth - r.clientWidth; });
    if (max) await ir(t);
  });
  await p.close();
}

await navegador.close();
