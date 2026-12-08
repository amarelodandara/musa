# Junta as gravações de gerar-video-linkedin.mjs e duas fotos da banca num vídeo 16:9 (1920 × 1080, 60 quadros/s),
# alternando gravação e foto, com cortes secos (sem fusão). Gravações: num cartão de 1472 × 920 com o mesmo
# arredondamento do site (8 px) e sombra leve, sobre o neutro-200, com margem em volta. Fotos: inteiras, paradas,
# sem corte, sem arredondamento e sem zoom, dentro da mesma área. No mapa, a câmera aproxima devagar na boa prática
# onde o mouse para (posição em 3-mapa.json, gravada junto).
# Uso: python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
import sys, os, glob, shutil, json
from PIL import Image, ImageDraw, ImageFilter

TMP, FOTOS = sys.argv[1:3]
L, A, FPS = 1920, 1080, 60
CW, CH, RAIO = 1472, 920, 8
X0, Y0 = (L - CW) // 2, (A - CH) // 2
FUNDO = (0xED, 0xE6, 0xE5)  # neutro-200
FOTO_S = 2.5

mascara = Image.new("L", (CW, CH), 0)
ImageDraw.Draw(mascara).rounded_rectangle((0, 0, CW - 1, CH - 1), RAIO, fill=255)
base = Image.new("RGB", (L, A), FUNDO)
sombra = Image.new("L", (L, A), 0)
ImageDraw.Draw(sombra).rounded_rectangle((X0, Y0 + 6, X0 + CW, Y0 + CH + 6), RAIO, fill=28)
sombra = sombra.filter(ImageFilter.GaussianBlur(16))
base.paste(Image.new("RGB", (L, A), (0x5A, 0x40, 0x40)), (0, 0), sombra)

def suave(u):
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2

def gravacao(nome, zoom=None):
    for i, f in enumerate(sorted(glob.glob(f"{TMP}/{nome}/*.jpg"))):
        q = Image.open(f).convert("RGB")
        caixa = None
        if zoom:
            u = suave(min(1, max(0, (i - zoom["inicio"]) / zoom["quadros"])))
            if u > 0:
                W, H = q.size
                x0, y0, x1, y1 = zoom["alvo"]
                caixa = (x0 * u, y0 * u, W + (x1 - W) * u, H + (y1 - H) * u)
        q = q.resize((CW, CH), Image.LANCZOS, box=caixa)
        quadro = base.copy(); quadro.paste(q, (X0, Y0), mascara)
        yield quadro

def zoom_mapa():
    z = json.load(open(f"{TMP}/3-mapa.json"))
    p, e = z["pratica"], z["escala"]
    # janela na proporção da tela em volta da prática, com folga; px da captura (2×)
    w = min(1440, max(p["w"] + 260, (p["h"] + 200) * 1440 / 900)); h = w * 900 / 1440
    cx, cy = p["x"] + p["w"] / 2, p["y"] + p["h"] / 2
    x0 = min(max(0, cx - w / 2), 1440 - w); y0 = min(max(0, cy - h / 2), 900 - h)
    return {"inicio": z["zoomInicio"] - 30, "quadros": 66, "alvo": (x0 * e, y0 * e, (x0 + w) * e, (y0 + h) * e)}

def foto(arquivo):
    im = Image.open(f"{FOTOS}/{arquivo}").convert("RGB")
    esc = min(CW / im.width, CH / im.height)
    im = im.resize((round(im.width * esc), round(im.height * esc)), Image.LANCZOS)
    quadro = Image.new("RGB", (L, A), FUNDO)
    quadro.paste(im, ((L - im.width) // 2, (A - im.height) // 2))
    for _ in range(round(FOTO_S * FPS)):
        yield quadro

partes = [gravacao("1-rodape"), foto("DSC_0317.jpg"), gravacao("2-traco"), foto("DSC_0345.jpg"), gravacao("3-mapa", zoom_mapa())]

saida = f"{TMP}/final"
shutil.rmtree(saida, ignore_errors=True); os.makedirs(saida)
n = 0
for parte in partes:
    for q in parte:
        q.save(f"{saida}/{n:05d}.jpg", quality=95); n += 1
print(n, "quadros,", round(n / FPS, 1), "s")
