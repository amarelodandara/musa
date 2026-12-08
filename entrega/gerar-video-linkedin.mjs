// Grava as cenas do site no ar (usemusa.app) para o vídeo curto do LinkedIn, do jeito que alguém usaria: janela de
// 1440 × 900, rolagem com a roda do mouse e mouse de verdade, sem mexer em nada da página.
// Para sair liso, a gravação é quadro a quadro, a 60 quadros/s e em 2×: o relógio da página (Date, timers,
// requestAnimationFrame) é falso e anda 1/60 s por quadro, e as animações e transições de CSS são levadas ao mesmo
// instante (domínio Animation do DevTools). Assim nenhum quadro pula, por mais que a captura demore.
// 1. rodapé: a página já rolada até o fim; o mouse passeia devagar pelos links e o olho acompanha;
// 2. traço de giz da página inicial: rola da metade da página até a chamada final e espera o traço chegar no grifo;
// 3. mapa (visitante que já fechou a introdução): passa o mouse numa etapa, abre pelo "Ver mais" e para numa boa
//    prática (a posição dela vai para 3-mapa.json, onde a montagem aproxima a câmera).
// Uso: node entrega/gerar-video-linkedin.mjs <pasta-temporária> [url-base]   (padrão https://usemusa.app)
//      CENAS=1,3 grava só essas cenas
//      python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
//      codificar <pasta-temporária>/final <saida.mp4> <Mbps>
import fs from "node:fs";
import { chromium } from "playwright";

const [TMP, BASE = "https://usemusa.app"] = process.argv.slice(2);
const FPS = 60, PASSO = 1000 / FPS;
const CENAS = process.env.CENAS?.split(",") ?? ["1", "2", "3"];
const VP = { width: 1440, height: 900 };

// sem rolagem suave do navegador: cada passo da roda vale na hora, e a curva da rolagem é a do roteiro
const navegador = await chromium.launch({ args: ["--disable-smooth-scrolling"] });
const suave = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(url, { antes } = {}) {
  const p = await navegador.newPage({ viewport: VP, deviceScaleFactor: 2 });
  if (antes) await p.addInitScript(antes);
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
  const s = { p, x: 720, y: 450, pasta: null, n: 0, gravando: false };
  // um quadro de tempo: anda o relógio, leva as animações, fotografa se estiver gravando
  s.quadro = async () => {
    agora += PASSO;
    await p.clock.runFor(PASSO);
    await espera(0); // deixa chegar os eventos de animações novas
    for (const [id, inicio] of anims) {
      await cdp.send("Animation.seekAnimations", { animations: [id], currentTime: agora - inicio }).catch(() => anims.delete(id));
    }
    if (s.gravando) await p.screenshot({ path: `${s.pasta}/${String(s.n++).padStart(5, "0")}.jpg`, type: "jpeg", quality: 95 });
  };
  s.parar = async (seg) => { for (let i = 0; i < Math.round(seg * FPS); i++) await s.quadro(); };
  // mouse de pessoa: vai até (x, y) num arco leve, acelerando e freando
  s.mover = async (x, y, seg) => {
    const x0 = s.x, y0 = s.y, n = Math.max(1, Math.round(seg * FPS));
    const dx = x - x0, dy = y - y0, curva = 0.12 * (n % 2 ? 1 : -1);
    for (let i = 1; i <= n; i++) {
      const u = suave(i / n), arco = Math.sin(Math.PI * u) * curva;
      s.x = x0 + dx * u - dy * arco; s.y = y0 + dy * u + dx * arco;
      await p.mouse.move(s.x, s.y);
      await s.quadro();
    }
  };
  // rola com a roda do mouse `dist` px no eixo, numa curva suave
  s.rolar = async (eixo, dist, seg) => {
    let feito = 0;
    const n = Math.round(seg * FPS);
    for (let i = 1; i <= n; i++) {
      const alvo = dist * suave(i / n), d = alvo - feito;
      if (Math.abs(d) >= 0.5) { await p.mouse.wheel(eixo === "x" ? d : 0, eixo === "y" ? d : 0); feito = alvo; }
      await s.quadro();
    }
  };
  s.clicar = async () => { await p.mouse.down(); await s.quadro(); await s.quadro(); await s.quadro(); await p.mouse.up(); await s.quadro(); };
  s.gravar = (nome) => {
    s.pasta = `${TMP}/${nome}`;
    fs.rmSync(s.pasta, { recursive: true, force: true }); fs.mkdirSync(s.pasta, { recursive: true });
    s.n = 0; s.gravando = true;
  };
  s.fim = async () => { console.log(s.pasta, s.n, "quadros"); await p.close(); };
  s.caixa = (sel) => p.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, sel);
  await p.mouse.move(s.x, s.y);
  return s;
}

// 1. Rodapé -----------------------------------------------------------------------------------------------------
if (CENAS.includes("1")) {
  const s = await abrir(`${BASE}/`);
  await s.parar(2);
  const altura = await s.p.evaluate(() => document.documentElement.scrollHeight);
  await s.rolar("y", altura, 3);
  await s.parar(2);
  // pontos dos links do rodapé, para o mouse passar por eles como quem lê
  const links = await s.p.evaluate(() => [...document.querySelectorAll(".rodape-link, .rodape-pendente")].map((a) => { const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }));
  const o = await s.caixa(".rodape-olho");
  await s.mover(links[0][0] + 40, links[0][1] + 120, 0.01);
  await s.parar(1.5);
  s.gravar("1-rodape");
  await s.parar(0.4);
  await s.mover(links[0][0], links[0][1], 0.9);          // Veja o mapa
  await s.parar(0.5);
  await s.mover(links.at(-1)[0], links.at(-1)[1], 1.0);  // Glossário
  await s.parar(0.4);
  await s.mover(o.cx + 380, o.cy - 220, 1.2);            // desce para perto do olho
  await s.parar(0.5);
  await s.mover(o.cx + 140, o.cy - 330, 0.9);
  await s.parar(0.8);
  await s.fim();
}

// 2. Traço de giz que acompanha a rolagem -----------------------------------------------------------------------
if (CENAS.includes("2")) {
  const s = await abrir(`${BASE}/`);
  await s.p.evaluate(() => { window.__chegou = false; document.addEventListener("traco:chegou", () => { window.__chegou = true; }); });
  await s.mover(1300, 520, 0.01);
  await s.parar(11); // a abertura termina
  // antes de gravar, rola (de verdade) até o meio do caminho: o vídeo começa no meio do traço
  const bento = await s.p.evaluate(() => { const el = document.querySelector(".bento, [class*='bento']"); return el ? el.getBoundingClientRect().top + scrollY - 140 : document.documentElement.scrollHeight * 0.45; });
  await s.rolar("y", bento, 2.5);
  await s.parar(2.5); // o traço alcança a rolagem
  // fim: o grifo da chamada final a 40% da altura da janela (a ponta do traço segue 62%)
  const alvo = await s.p.evaluate(() => { const g = document.querySelector(".chamada-grifos") ?? document.querySelector(".chamada-final"); const r = g.getBoundingClientRect(); return r.top + r.height / 2 - innerHeight * 0.4; });
  s.gravar("2-traco");
  await s.parar(0.3);
  await s.rolar("y", alvo, 4.2);
  // segura até o traço encostar no grifo e o grifo terminar de desenhar
  for (let i = 0; i < 6 * FPS && !(await s.p.evaluate(() => window.__chegou)); i++) await s.quadro();
  console.log("traço chegou:", await s.p.evaluate(() => window.__chegou));
  await s.parar(2.2);
  await s.fim();
}

// 3. Mapa -------------------------------------------------------------------------------------------------------
if (CENAS.includes("3")) {
  // visitante que já apertou "Entendi" numa visita anterior: a introdução não abre sozinha
  const s = await abrir(`${BASE}/mapa`, { antes: () => { try { localStorage.setItem("musa:guia-entendido", "sim"); } catch {} } });
  await s.mover(560, 380, 0.01);
  await s.parar(2.5);
  s.gravar("3-mapa");
  await s.parar(0.4);
  // passa pela etapa aberta e vai para a terceira, onde aparece o "Ver mais"
  const etapa = await s.caixa('.etapa[data-indice="2"] .etapa-topo');
  await s.mover(etapa.cx, etapa.y + etapa.h + 160, 1.3);
  await s.parar(0.35);
  const ver = await s.caixa('.etapa[data-indice="2"] .etapa-ver');
  await s.mover(ver.cx, ver.cy, 0.6);
  await s.parar(0.25);
  await s.clicar();
  await s.parar(0.9); // a etapa abre
  // uma boa prática da etapa aberta, com exemplo, que caiba inteira na tela
  const pr = await s.p.evaluate(() => {
    const els = [...document.querySelectorAll('.etapa[data-indice="2"] .pratica[data-tipo="boa"]')];
    const caixas = els.map((el) => el.getBoundingClientRect()).filter((r) => r.bottom < innerHeight - 20 && r.height > 40);
    const r = caixas.find((r) => r.height > 90) ?? caixas[0];
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  await s.mover(pr.x + pr.w * 0.62, pr.y + Math.min(pr.h * 0.5, 40), 1.1);
  const zoomInicio = s.n;
  await s.parar(3.2);
  fs.writeFileSync(`${TMP}/3-mapa.json`, JSON.stringify({ pratica: pr, zoomInicio, escala: 2 }));
  await s.fim();
}

await navegador.close();
