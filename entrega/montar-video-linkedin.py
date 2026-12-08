# Junta as cenas capturadas por gerar-video-linkedin.mjs e as duas fotos da banca em quadros JPEG de 1080 × 1350 a
# 60 quadros/s, com fusões curtas entre as cenas. A abertura é recortada na cena (planta, busca, caminho, frases) e
# ampliada; a comemoração (DSC_0317) faz uma panorâmica da professora até a dupla; as flores (DSC_0345) aproximam devagar.
# Uso: python3 entrega/montar-video-linkedin.py <pasta-temporária> <pasta-das-fotos>
import sys, os, glob, shutil
from PIL import Image, ImageChops

TMP, FOTOS = sys.argv[1:3]
L, A, FPS = 1080, 1350, 60
FUSAO = 0.3  # s

def cena(nome):
    return [Image.open(f).convert("RGB") for f in sorted(glob.glob(f"{TMP}/{nome}/*.png"))]

def dobra(qs):  # capturas a 30 quadros/s → 60
    return [q for q in qs for _ in (0, 1)]

# abertura: recorta a cena pela área que muda (último quadro contra o papel) e amplia para quase toda a largura
giz = cena("2-giz")
fundo = giz[0].getpixel((4, 4))
liso = Image.new("RGB", giz[-1].size, fundo)
caixa = ImageChops.difference(giz[-1], liso).convert("L").point(lambda v: 255 if v > 18 else 0).getbbox()
m = 40
caixa = (max(0, caixa[0] - m), max(0, caixa[1] - m), min(L, caixa[2] + m), min(A, caixa[3] + m))
cw, ch = caixa[2] - caixa[0], caixa[3] - caixa[1]
esc = min((L - 40) / cw, (A - 200) / ch)
nw, nh = round(cw * esc), round(ch * esc)
def amplia(q):
    f = Image.new("RGB", (L, A), fundo)
    f.paste(q.crop(caixa).resize((nw, nh), Image.LANCZOS), ((L - nw) // 2, (A - nh) // 2))
    return f
giz = [amplia(q) for q in giz]

def suave(u):
    return 4 * u ** 3 if u < 0.5 else 1 - (-2 * u + 2) ** 3 / 2

def panoramica(arquivo, dur, x0, x1, z0, z1, cy=0.5):
    im = Image.open(f"{FOTOS}/{arquivo}").convert("RGB")
    W, H = im.size
    qs = []
    n = round(dur * FPS)
    for i in range(n):
        u = suave(i / (n - 1))
        z = z0 + (z1 - z0) * u
        h = min(H, W * A / L) / z
        w = h * L / A
        cx = (x0 + (x1 - x0) * u) * W
        x = min(max(0, cx - w / 2), W - w)
        y = min(max(0, cy * H - h / 2), H - h)
        qs.append(im.resize((L, A), Image.LANCZOS, box=(x, y, x + w, y + h)))
    return qs

cenas = [
    dobra(cena("1-olho")),
    dobra(giz),
    dobra(cena("3-mapa")),
    panoramica("DSC_0317.jpg", 2.8, 0.15, 0.80, 1.22, 1.22, cy=0.6),
    panoramica("DSC_0345.jpg", 3.2, 0.52, 0.52, 1.06, 1.0, cy=0.5),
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
