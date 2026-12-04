// Exporta os traços de giz de cera do site como SVGs soltos, para montar a apresentação (elemento visual da marca).
// Tira cada traço da página de verdade (servidor de desenvolvimento no ar), já desenhado por inteiro, com o mesmo filtro
// de giz (ondulação da borda + grão do papel), as cores dos tokens convertidas para hex e, nos grifos (sublinhar,
// circular, riscar), a palavra junto, como texto editável. Também salva um PNG transparente em 3× de cada um, porque
// alguns programas de apresentação ignoram filtros SVG.
// Uso: node entrega/gerar-giz.mjs [url-base]   (padrão http://localhost:4399)
import fs from "node:fs";
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:4399";
const SAIDA = new URL("giz/", import.meta.url).pathname;
fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(SAIDA + "png", { recursive: true });

// [página, nome do arquivo, seletor dos traços (todos os encontrados vão juntos num SVG), seletor da palavra grifada, índice]
const PECAS = [
  ["/", "caminho-da-visita", ".palco-svg path.caminho"],
  ["/", "planta-do-museu", ".palco-svg path.planta-traco"],
  ["/", "sublinhado-titulo", ".grifo-hero path", ".grifo-hero"],
  ["/", "riscado-nota", ".fe-nao-nome", ".fe-nao-nome", 0],
  ["/", "riscado-regras", ".fe-nao-nome", ".fe-nao-nome", 1],
  ["/", "circulo-professor", "svg.circulo path", "mark:has(svg.circulo)"],
  ["/", "seta-a4", ".folha-giz[data-formato='a4'] > g"],
  ["/", "seta-a2", ".folha-giz[data-formato='a2'] > g"],
  ["/", "sublinhado-chamada", ".chamada-giz .chamada-grifo", ".chamada-final h2 .grifo"],
  ["/", "traco-da-pagina", "path.traco-pagina-caminho"],
  ["/sobre", "sobre-grifo-1", ".grifo", ".grifo", 0],
  ["/sobre", "sobre-grifo-2", ".grifo", ".grifo", 1],
  ["/sobre", "sobre-grifo-3", ".grifo", ".grifo", 2],
  ["/sobre", "hachura", ".rabisco-esq rect"],
  ["/sobre", "linha-horizontal", ".guia-topo line"],
  ["/sobre", "linha-vertical", ".guia-esq line"],
  ["/mapa", "linha-nivel-de-desafio", "path.desafio-caminho"]
];

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
let atual = null;
for (const [url, nome, sel, selTexto, indice] of PECAS) {
  if (url !== atual) {
    await pagina.goto(BASE + url, { waitUntil: "networkidle" });
    await pagina.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } scrollTo(0, 0); });
    await pagina.waitForTimeout(2500);
    atual = url;
  }
  const svg = await pagina.evaluate(([sel, selTexto, indice]) => {
    // cor CSS qualquer (oklch, var resolvida) → hex, lendo um pixel
    const cv = document.createElement("canvas"); cv.width = cv.height = 1; const cx = cv.getContext("2d", { willReadFrequently: true });
    const hex = (c) => { if (!c || c === "none" || c.startsWith("url(")) return c; cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data; if (a === 0) return "none"; return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join(""); };
    let alvos = [...document.querySelectorAll(sel)];
    if (indice !== undefined && indice !== null) {
      // o índice conta os grifos (selTexto); os traços são os de dentro dele
      const dono = [...document.querySelectorAll(selTexto)][indice];
      alvos = [...dono.querySelectorAll("path, line, rect, g[filter]")].filter((e) => !e.closest("defs, pattern, filter, mask"));
    }
    // só os elementos mais de fora (um g com filtro leva os filhos junto)
    alvos = alvos.filter((e) => !alvos.some((o) => o !== e && o.contains(e)));
    const defs = new Map();
    const PROPS = ["stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "fill", "fill-rule"];
    const TEXTO = ["font-family", "font-size", "font-weight", "letter-spacing"];
    const resolver = (orig, copia) => {
      const cs = getComputedStyle(orig);
      for (const p of orig.tagName === "text" || orig.tagName === "tspan" ? PROPS.concat(TEXTO) : PROPS) { let v = cs.getPropertyValue(p); if (!v) continue; if (p === "stroke" || p === "fill") v = hex(v); copia.setAttribute(p, v); }
      copia.removeAttribute("class"); copia.removeAttribute("style"); [...copia.attributes].filter((a) => a.name.startsWith("data-")).forEach((a) => copia.removeAttribute(a.name)); copia.removeAttribute("clip-path"); copia.removeAttribute("mask");
      copia.removeAttribute("stroke-dasharray"); copia.removeAttribute("stroke-dashoffset"); copia.removeAttribute("pathLength"); copia.removeAttribute("opacity");
      // referências (filtro, padrão) viram defs próprias
      for (const a of ["filter", "fill"]) {
        const m = (copia.getAttribute(a) || (a === "filter" ? cs.filter : "") || "").match(/url\(["']?#([^)"']+)/);
        if (!m) continue;
        const def = document.getElementById(m[1]);
        if (def && !defs.has(m[1])) { const d = def.cloneNode(true); defs.set(m[1], { d, orig: def }); }
        copia.setAttribute(a, `url(#${m[1]})`);
      }
      [...orig.children].forEach((f, i) => copia.children[i] && resolver(f, copia.children[i]));
    };
    let caixa = null;
    const junta = (r) => { caixa = caixa ? { l: Math.min(caixa.l, r.left), t: Math.min(caixa.t, r.top), r: Math.max(caixa.r, r.right), b: Math.max(caixa.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const partes = alvos.map((e) => {
      const c = e.cloneNode(true); resolver(e, c);
      junta(e.getBoundingClientRect());
      const m = e.getScreenCTM();
      // região do filtro: a caixa do traço no espaço dele, com folga (as regiões em % dependiam da página)
      const f = c.getAttribute("filter")?.match(/#([^)]+)/)?.[1];
      if (f) { const bb = e.getBBox(), sw = parseFloat(getComputedStyle(e).strokeWidth) || 4, k = sw * 4 + 6; const d = defs.get(f).d.cloneNode(true);
        const novo = `${f}-${Math.random().toString(36).slice(2, 6)}`; d.id = novo; d.setAttribute("filterUnits", "userSpaceOnUse");
        d.setAttribute("x", bb.x - k); d.setAttribute("y", bb.y - k); d.setAttribute("width", bb.width + 2 * k); d.setAttribute("height", bb.height + 2 * k);
        defs.set(novo, { d }); c.setAttribute("filter", `url(#${novo})`); }
      return { c, m };
    });
    // a palavra grifada, como texto (uma linha por retângulo de linha)
    const textos = [];
    if (selTexto) {
      const dono = indice !== undefined && indice !== null ? [...document.querySelectorAll(selTexto)][indice] : document.querySelector(selTexto);
      const cs = getComputedStyle(dono);
      const nos = []; const w = document.createTreeWalker(dono, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement.closest("svg") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      while (w.nextNode()) nos.push(w.currentNode);
      cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const met = cx.measureText("Hg");
      for (const n of nos) {
        // quebra por linha: caractere a caractere, agrupando pelo topo do retângulo
        const r = document.createRange(); let linha = null;
        for (let i = 0; i < n.length; i++) { r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getClientRects()[0]; if (!q) continue;
          if (!linha || Math.abs(q.top - linha.top) > 2) { linha = { top: q.top, left: q.left, right: q.right, bottom: q.bottom, s: "" }; textos.push(linha); }
          linha.s += n.data[i]; linha.right = Math.max(linha.right, q.right); }
      }
      for (const l of textos) { l.s = l.s.replace(/\s+$/, ""); junta({ left: l.left, top: l.top, right: l.right, bottom: l.bottom });
        const meio = (l.top + l.bottom) / 2; l.base = meio + (met.fontBoundingBoxAscent - met.fontBoundingBoxDescent) / 2; }
      textos.forEach((l) => { l.cor = hex(cs.color); l.font = cs; });
    }
    const P = 24, x0 = caixa.l - P, y0 = caixa.t - P, W = caixa.r - caixa.l + 2 * P, H = caixa.b - caixa.t + 2 * P;
    const ser = new XMLSerializer();
    const corpo = partes.map(({ c, m }) => `<g transform="matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e - x0} ${m.f - y0})">${ser.serializeToString(c)}</g>`).join("");
    const letras = textos.map((l) => `<text x="${(l.left - x0).toFixed(2)}" y="${(l.base - y0).toFixed(2)}" fill="${l.cor}" font-family="${l.font.fontFamily.replace(/"/g, "'")}" font-size="${l.font.fontSize}" font-weight="${l.font.fontWeight}" letter-spacing="${l.font.letterSpacing === "normal" ? 0 : l.font.letterSpacing}">${l.s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`).join("");
    const d = [...defs.values()].filter((v) => !v.orig || v.d.tagName !== "filter").map((v) => { const c = v.d.cloneNode(true); if (v.orig) resolver(v.orig, c); return ser.serializeToString(c); }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(1)}" height="${H.toFixed(1)}" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}"><defs>${d}</defs>${corpo}${letras}</svg>`
      .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"(?=[^>]*>)/g, (m, o) => o === 0 ? m : "").replace(/<svg([^>]*)>/, (m) => m);
  }, [sel, selTexto ?? null, indice ?? null]);
  const limpo = svg.replace(/(<(?!svg)[a-zA-Z]+[^>]*?) xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, "$1");
  fs.writeFileSync(`${SAIDA}musa-giz-${nome}.svg`, limpo);
  console.log(nome, (limpo.length / 1024).toFixed(1) + " kB");
}
// PNG transparente em 3× de cada SVG (renderizado pelo Chrome, com o filtro)
const p2 = await navegador.newPage({ deviceScaleFactor: 3 });
for (const f of fs.readdirSync(SAIDA).filter((f) => f.endsWith(".svg"))) {
  const s = fs.readFileSync(SAIDA + f, "utf8");
  const [, w, h] = s.match(/width="([\d.]+)" height="([\d.]+)"/);
  await p2.setViewportSize({ width: Math.ceil(+w), height: Math.ceil(+h) });
  await p2.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,100..1000&family=Inter:opsz,wght@14..32,100..900&family=Inter+Tight:wght@100..900&display=block"><style>html,body{margin:0;background:transparent}</style></head><body>${s}</body></html>`, { waitUntil: "networkidle" });
  await p2.evaluate(() => document.fonts.ready);
  await p2.screenshot({ path: `${SAIDA}png/${f.replace(".svg", ".png")}`, omitBackground: true });
}
await navegador.close();
