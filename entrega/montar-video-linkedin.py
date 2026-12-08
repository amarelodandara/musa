# Junta as gravações de gerar-video-linkedin.mjs e duas fotos da banca num vídeo 16:9 (1920 × 1080, 60 quadros/s),
# alternando gravação e foto, com cortes secos (sem fusão). Gravações: num cartão de 1472 × 920 com o mesmo
# arredondamento do site (8 px) e sombra leve, sobre o neutro-200, com margem em volta. Fotos: inteiras, paradas,
# sem corte, sem arredondamento e sem zoom, dentro da mesma área.
# Uso: python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
import sys, os, glob, shutil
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

def gravacao(nome):
    for f in sorted(glob.glob(f"{TMP}/{nome}/*.jpg")):
        q = Image.open(f).convert("RGB").resize((CW, CH), Image.LANCZOS)
        quadro = base.copy(); quadro.paste(q, (X0, Y0), mascara)
        yield quadro

def foto(arquivo):
    im = Image.open(f"{FOTOS}/{arquivo}").convert("RGB")
    esc = min(CW / im.width, CH / im.height)
    im = im.resize((round(im.width * esc), round(im.height * esc)), Image.LANCZOS)
    quadro = Image.new("RGB", (L, A), FUNDO)
    quadro.paste(im, ((L - im.width) // 2, (A - im.height) // 2))
    for _ in range(round(FOTO_S * FPS)):
        yield quadro

partes = [gravacao("1-rodape"), foto("DSC_0317.jpg"), gravacao("2-traco"), foto("DSC_0345.jpg"), gravacao("3-mapa")]

saida = f"{TMP}/final"
shutil.rmtree(saida, ignore_errors=True); os.makedirs(saida)
n = 0
for parte in partes:
    for q in parte:
        q.save(f"{saida}/{n:05d}.jpg", quality=95); n += 1
print(n, "quadros,", round(n / FPS, 1), "s")
