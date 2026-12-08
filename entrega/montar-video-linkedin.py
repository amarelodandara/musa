# Junta as cenas capturadas por gerar-video-linkedin.mjs e duas fotos da banca num vídeo 16:9 (1920 × 1080, 60
# quadros/s). Cada cena fica num cartão de 1472 × 920 com cantos arredondados e sombra leve, centrado sobre o
# neutro-200, com margem em volta (nada encosta na borda). Fusões curtas entre as cenas.
# Fotos: a comemoração (DSC_0317) e as flores (DSC_0345), recortadas na proporção do cartão, com zoom lento.
# Uso: python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
import sys, os, glob, shutil
from PIL import Image, ImageDraw, ImageFilter

TMP, FOTOS = sys.argv[1:3]
L, A, FPS = 1920, 1080, 60
CW, CH, RAIO = 1472, 920, 18
X0, Y0 = (L - CW) // 2, (A - CH) // 2
FUNDO = (0xED, 0xE6, 0xE5)  # neutro-200
FUSAO = 0.3  # s

mascara = Image.new("L", (CW, CH), 0)
ImageDraw.Draw(mascara).rounded_rectangle((0, 0, CW - 1, CH - 1), RAIO, fill=255)
base = Image.new("RGB", (L, A), FUNDO)
sombra = Image.new("L", (L, A), 0)
ImageDraw.Draw(sombra).rounded_rectangle((X0, Y0 + 10, X0 + CW, Y0 + CH + 10), RAIO, fill=40)
sombra = sombra.filter(ImageFilter.GaussianBlur(24))
base.paste(Image.new("RGB", (L, A), (0x5A, 0x40, 0x40)), (0, 0), sombra)

def cartao(q):
    f = base.copy()
    if q.size != (CW, CH):
        q = q.resize((CW, CH), Image.LANCZOS)
    f.paste(q, (X0, Y0), mascara)
    return f

def cena(nome):  # capturas a 30 quadros/s → 60
    return [c for f in sorted(glob.glob(f"{TMP}/{nome}/*.png")) for c in [cartao(Image.open(f).convert("RGB"))] * 2]

def suave(u):
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2

def foto(arquivo, dur, cx, cy, z0, z1):
    im = Image.open(f"{FOTOS}/{arquivo}").convert("RGB")
    W, H = im.size
    n = round(dur * FPS)
    qs = []
    for i in range(n):
        z = z0 + (z1 - z0) * suave(i / (n - 1))
        w = min(W, H * CW / CH) / z
        h = w * CH / CW
        x = min(max(0, cx * W - w / 2), W - w)
        y = min(max(0, cy * H - h / 2), H - h)
        qs.append(cartao(im.resize((CW, CH), Image.LANCZOS, box=(x, y, x + w, y + h))))
    return qs

cenas = [
    cena("1-rodape"),
    cena("2-abertura"),
    cena("3-mapa"),
    foto("DSC_0317.jpg", 3.0, 0.5, 0.5, 1.0, 1.05),
    foto("DSC_0345.jpg", 3.4, 0.5, 0.36, 1.05, 1.0),
]

saida = f"{TMP}/final"
shutil.rmtree(saida, ignore_errors=True); os.makedirs(saida)
nf = round(FUSAO * FPS)
quadros = list(cenas[0])
for c in cenas[1:]:
    cauda, quadros = quadros[-nf:], quadros[:-nf]
    for i in range(nf):
        quadros.append(Image.blend(cauda[i], c[i], suave((i + 1) / (nf + 1))))
    quadros += c[nf:]
for i, q in enumerate(quadros):
    q.save(f"{saida}/{i:05d}.jpg", quality=95)
print(len(quadros), "quadros,", round(len(quadros) / FPS, 1), "s")
