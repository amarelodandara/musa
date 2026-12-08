// Gera as cenas do site para o vídeo curto do LinkedIn (16:9, 1920 × 1080, sem texto e sem som). O site aparece como
// ele é numa janela de 1440 × 900 (cabeçalho, rodapé, textura, tudo), sem cortes nem estilos a mais:
// 1. o rodapé, com o olho olhando em volta e sorrindo; 2. a abertura da página inicial (planta, busca, traço de giz e
// as duas frases com os grifos); 3. o mapa: a introdução fecha no "Entendi" e a grade passa pelas etapas.
// Quadro a quadro, a 30 quadros/s (relógio falso do Playwright ou o relógio da própria abertura). Depois,
// montar-video-linkedin.py põe cada cena e as fotos da banca num cartão com margem e junta tudo.
// Uso: node entrega/gerar-video-linkedin.mjs <pasta-temporária> [url-base]   (servidor de desenvolvimento rodando)
//      python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
//      codificar <pasta-temporária>/final <saida.mp4> <Mbps>
import fs from "node:fs";
import { chromium } from "playwright";

const [TMP, BASE = "http://localhost:4399"] = process.argv.slice(2);
const FPS = 30;
const VP = { width: 1440, height: 900 }, DPR = 920 / 900; // o cartão no vídeo tem 1472 × 920

const navegador = await chromium.launch();
const novaPagina = async () => {
  const p = await navegador.newPage({ viewport: VP, deviceScaleFactor: DPR });
  // sem a barra de anotações de desenvolvimento (só existe no servidor local)
  await p.route(/\/dev\/agentation\.js|esm\.sh/, (r) => r.abort());
  return p;
};
const semFerramentas = (p) => p.addStyleTag({ content: "astro-dev-toolbar { display: none !important; }" });
const pasta = (nome) => { const d = `${TMP}/${nome}`; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); return d; };
const foto = (p, d, i) => p.screenshot({ path: `${d}/${String(i).padStart(4, "0")}.png` });
const suave = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

// 1. Rodapé -----------------------------------------------------------------------------------------------------
{
  const p = await novaPagina();
  await p.clock.install();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await semFerramentas(p);
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  // um item do rodapé que só faz o olho sorrir (sem ir para outra página)
  await p.evaluate(() => { const a = document.querySelector(".rodape-link"); if (a) a.href = "javascript:void 0"; });
  const olho = await p.evaluate(() => { const r = document.querySelector(".rodape-olho").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  // roteiro do cursor (deslocamento a partir do olho): cima à direita, esquerda, de novo para cima e para a câmera
  const pontos = [
    [0.0, 140, -260], [0.6, 140, -260], [1.2, 760, -520], [2.0, 760, -520], [2.6, -260, -60], [3.3, -260, -60],
    [3.8, 380, -380], [4.3, 380, -380], [4.8, 0, 0], [7.0, 0, 0],
  ];
  const cursor = (t) => {
    let i = 0; while (i < pontos.length - 2 && pontos[i + 1][0] <= t) i++;
    const [t0, x0, y0] = pontos[i], [t1, x1, y1] = pontos[i + 1];
    const u = suave(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
    return [olho.x + x0 + (x1 - x0) * u, olho.y + y0 + (y1 - y0) * u];
  };
  await p.mouse.move(...cursor(0));
  await p.clock.runFor(1200); // o olho assenta
  const d = pasta("1-rodape"), DUR = 5.8, SORRI = 4.9;
  let sorriu = false;
  for (let i = 0; i < DUR * FPS; i++) {
    const t = i / FPS;
    await p.mouse.move(...cursor(t));
    if (!sorriu && t >= SORRI) { sorriu = true; await p.evaluate(() => document.querySelector(".rodape-link")?.click()); }
    await p.clock.runFor(1000 / FPS);
    await foto(p, d, i);
  }
  await p.close();
}

// 2. Abertura da página inicial ---------------------------------------------------------------------------------
{
  const p = await novaPagina();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await semFerramentas(p);
  await p.evaluate(() => window.MUSA_ABERTURA.pausar());
  const d = pasta("2-abertura"), INICIO = 0.3, FIM = 7.6, TOCA = 5.4, SEGURA = 1.0;
  let i = 0;
  for (; i < TOCA * FPS; i++) {
    await p.evaluate((t) => window.MUSA_ABERTURA.ir(t), INICIO + (FIM - INICIO) * (i / (TOCA * FPS)));
    await foto(p, d, i);
  }
  await p.evaluate((t) => window.MUSA_ABERTURA.ir(t), FIM);
  for (const n = i + SEGURA * FPS; i < n; i++) await foto(p, d, i);
  await p.close();
}

// 3. Mapa -------------------------------------------------------------------------------------------------------
{
  const p = await novaPagina();
  await p.clock.install();
  await p.goto(`${BASE}/mapa`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await semFerramentas(p);
  await p.clock.runFor(1500);
  const d = pasta("3-mapa"), DUR = 5.0, FECHA = 0.7, ANDA = 1.5, PARA = 4.6;
  let max = 0, fechou = false;
  for (let i = 0; i < DUR * FPS; i++) {
    const t = i / FPS;
    if (!fechou && t >= FECHA) {
      fechou = true;
      await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Entendi")?.click());
      max = await p.evaluate(() => { const r = document.querySelector(".mapa-rolagem"); return r.scrollWidth - r.clientWidth; });
    }
    if (t >= ANDA && max > 0) {
      const u = suave(Math.min(1, (t - ANDA) / (PARA - ANDA)));
      await p.evaluate((x) => { document.querySelector(".mapa-rolagem").scrollLeft = x; }, Math.min(max, 1100) * u);
    }
    await p.clock.runFor(1000 / FPS);
    await foto(p, d, i);
  }
  await p.close();
}

await navegador.close();
console.log("cenas do site capturadas em", TMP);
