// Gera o vídeo curto do LinkedIn (4:5, 1080 × 1350, sem texto e sem som) com momentos do site e duas fotos da banca:
// 1. o olho do rodapé olhando em volta e sorrindo; 2. a abertura da página inicial (planta, busca, traço de giz e as
// duas frases com os grifos); 3. o mapa (vitrine) passando pelas etapas; 4. a comemoração (DSC_0317, panorâmica da
// professora até a dupla); 5. as flores (DSC_0345, zoom lento).
// As cenas do site são capturadas quadro a quadro (relógio falso do Playwright ou o relógio da própria abertura),
// a 30 quadros/s; o Python (Pillow) junta tudo a 60 quadros/s com fusões curtas e o codificador do macOS faz o MP4.
// Uso: node entrega/gerar-video-linkedin.mjs <pasta-temporária> <pasta-das-fotos> [url-base]
//      depois: python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
//      e: codificar <pasta-temporária>/final <saida.mp4> <Mbps>
import fs from "node:fs";
import { chromium } from "playwright";

const [TMP, , BASE = "http://localhost:4399"] = process.argv.slice(2);
const FPS = 30;
const VP = { width: 864, height: 1080 }, DPR = 1080 / 864; // 1080 × 1350 no fim

const navegador = await chromium.launch();
const novaPagina = async () => {
  const p = await navegador.newPage({ viewport: VP, deviceScaleFactor: DPR });
  // sem a barra de anotações de desenvolvimento
  await p.route(/\/dev\/agentation\.js|esm\.sh/, (r) => r.abort());
  return p;
};
const pasta = (nome) => { const d = `${TMP}/${nome}`; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); return d; };
const foto = (p, d, i) => p.screenshot({ path: `${d}/${String(i).padStart(4, "0")}.png` });
const suave = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);

// 1. Olho do rodapé ---------------------------------------------------------------------------------------------
{
  const p = await novaPagina();
  await p.clock.install();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: `
    astro-dev-toolbar { display: none !important; }
    .rodape { position: fixed !important; inset: 0; z-index: 9999; }
    .rodape-dentro { min-height: 100% !important; height: 100%; display: flex !important; align-items: center; justify-content: center; padding: 0 56px !important; }
    .rodape nav { display: none !important; }
    .rodape-marca { translate: none !important; transform: none !important; align-self: center !important; width: 100%; }
  ` });
  // um item do rodapé que só faz o olho sorrir (sem ir para outra página)
  await p.evaluate(() => { const a = document.querySelector(".rodape-link"); if (a) a.href = "javascript:void 0"; });
  const caixa = await p.evaluate(() => { const r = document.querySelector(".rodape-olho").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  // roteiro do olhar (posição do cursor, em px da janela): olha para cima à direita, para a esquerda, para baixo e para a câmera
  const pontos = [
    [0.0, 0, 0], [0.6, 0, 0], [1.1, 520, -380], [1.9, 520, -380], [2.4, -360, -120], [3.1, -360, -120],
    [3.5, 120, 420], [4.0, 120, 420], [4.4, 0, 0], [6.0, 0, 0],
  ];
  const cursor = (t) => {
    let i = 0; while (i < pontos.length - 2 && pontos[i + 1][0] <= t) i++;
    const [t0, x0, y0] = pontos[i], [t1, x1, y1] = pontos[i + 1];
    const u = suave(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
    return [caixa.x + x0 + (x1 - x0) * u, caixa.y + y0 + (y1 - y0) * u];
  };
  await p.mouse.move(caixa.x, caixa.y);
  await p.clock.runFor(800); // o olho assenta
  const d = pasta("1-olho"), DUR = 5.4, SORRI = 4.5;
  let sorriu = false;
  for (let i = 0; i < DUR * FPS; i++) {
    const t = i / FPS;
    const [x, y] = cursor(t);
    await p.mouse.move(x, y);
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
  await p.addStyleTag({ content: `
    astro-dev-toolbar { display: none !important; }
    body > *:not(main), main > *:not(.abertura), .abertura > *:not(#palco), .hero, .palco-quadro { visibility: hidden !important; }
    #palco { transition: none !important; }
  ` });
  await p.evaluate(() => window.MUSA_ABERTURA.pausar());
  await p.evaluate(() => window.MUSA_ABERTURA.ir(7.6));
  // centraliza a cena na altura da janela
  const r = await p.evaluate(() => { const b = document.getElementById("palco").getBoundingClientRect(); return { top: b.top, h: b.height }; });
  await p.addStyleTag({ content: `#palco { translate: 0 ${Math.round((VP.height - r.h) / 2 - r.top)}px; }` });
  const d = pasta("2-giz"), INICIO = 0.5, FIM = 7.6, TOCA = 5.0, SEGURA = 0.9;
  let i = 0;
  for (; i < TOCA * FPS; i++) {
    await p.evaluate((t) => window.MUSA_ABERTURA.ir(t), INICIO + (FIM - INICIO) * (i / (TOCA * FPS)));
    await foto(p, d, i);
  }
  await p.evaluate(() => window.MUSA_ABERTURA.ir(7.6));
  for (const n = i + SEGURA * FPS; i < n; i++) await foto(p, d, i);
  await p.close();
}

// 3. Mapa -------------------------------------------------------------------------------------------------------
{
  const p = await novaPagina();
  await p.clock.install();
  await p.goto(`${BASE}/mapa?vitrine`, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: `astro-dev-toolbar { display: none !important; }` });
  await p.clock.runFor(1500);
  const max = await p.evaluate(() => { const r = document.querySelector(".mapa-rolagem"); return r.scrollWidth - r.clientWidth; });
  const d = pasta("3-mapa"), DUR = 4.2, PARADO = 0.4, DIST = Math.min(max, 860);
  for (let i = 0; i < DUR * FPS; i++) {
    const u = suave(Math.min(1, Math.max(0, (i / FPS - PARADO) / (DUR - 2 * PARADO))));
    await p.evaluate((x) => { document.querySelector(".mapa-rolagem").scrollLeft = x; }, DIST * u);
    await p.clock.runFor(1000 / FPS);
    await foto(p, d, i);
  }
  await p.close();
}

await navegador.close();
console.log("cenas do site capturadas em", TMP);
