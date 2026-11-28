"""Genera los íconos de la app (PNG) en public/icons. Uso: python3 scripts/generar_iconos.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
FONDO = (217, 93, 26)      # naranjo seguridad
BLANCO = (255, 255, 255)
FUENTE = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def icono(tam, margen_seguro=0.0, redondeado=False):
    s = tam * 4  # dibujar grande y reducir (antialias)
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if redondeado:
        d.rounded_rectangle([0, 0, s, s], radius=int(s * 0.22), fill=FONDO)
    else:
        d.rectangle([0, 0, s, s], fill=FONDO)
    m = s * margen_seguro
    w = s - 2 * m
    # escudo
    cx, top, bot = s / 2, m + w * 0.12, m + w * 0.72
    half = w * 0.26
    escudo = [(cx - half, top + w * 0.06), (cx, top), (cx + half, top + w * 0.06),
              (cx + half, top + w * 0.34), (cx, bot), (cx - half, top + w * 0.34)]
    d.polygon(escudo, fill=BLANCO)
    # visto bueno
    t = int(w * 0.055)
    d.line([(cx - w * 0.12, top + w * 0.27), (cx - w * 0.03, top + w * 0.37), (cx + w * 0.13, top + w * 0.17)],
           fill=FONDO, width=t, joint="curve")
    # texto HSE
    f = ImageFont.truetype(FUENTE, int(w * 0.12))
    d.text((cx, m + w * 0.92), "HSE", font=f, fill=BLANCO, anchor="md")
    return img.resize((tam, tam), Image.LANCZOS)


icono(180).convert("RGB").save(OUT / "apple-touch-icon.png")   # iOS aplica su propio redondeo
icono(192).convert("RGB").save(OUT / "icon-192.png")
icono(512).convert("RGB").save(OUT / "icon-512.png")
icono(512, margen_seguro=0.1).convert("RGB").save(OUT / "icon-maskable-512.png")
icono(64, redondeado=True).save(OUT / "favicon.png")
print("Íconos generados en", OUT)
