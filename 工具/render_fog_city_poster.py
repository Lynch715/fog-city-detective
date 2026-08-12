from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
PROMO = ROOT / "promo"
FONT_REGULAR = "/System/Library/Fonts/STHeiti Light.ttc"
FONT_MEDIUM = "/System/Library/Fonts/STHeiti Medium.ttc"


def font(size: int, medium: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_MEDIUM if medium else FONT_REGULAR, size=size)


def build_qr(raw: Image.Image, module_px: int) -> Image.Image:
    # CoreImage emits ten pixels per module. Keep all resizing on integer module
    # boundaries and add the QR-standard four-module quiet zone.
    modules = raw.width // 10
    body = raw.resize((modules * module_px, modules * module_px), Image.Resampling.NEAREST)
    quiet = module_px * 4
    qr = Image.new("L", (body.width + quiet * 2, body.height + quiet * 2), 255)
    qr.paste(body, (quiet, quiet))
    return qr.convert("RGB")


background = Image.open(PROMO / "fog-city-key-art.png").convert("RGBA")
if background.size != (1024, 1536):
    background = background.resize((1024, 1536), Image.Resampling.LANCZOS)

w, h = background.size
poster = background.copy()

# Reinforce the two reserved copy zones without hiding the generated key art.
shade = Image.new("RGBA", poster.size, (0, 0, 0, 0))
shade_draw = ImageDraw.Draw(shade)
for y in range(0, 430):
    alpha = int(182 * (1 - y / 430))
    shade_draw.rectangle((0, y, w, y + 1), fill=(2, 7, 11, alpha))
for y in range(1080, h):
    alpha = int(35 + 175 * ((y - 1080) / (h - 1080)))
    shade_draw.rectangle((0, y, w, y + 1), fill=(2, 6, 9, min(alpha, 210)))
poster = Image.alpha_composite(poster, shade)

draw = ImageDraw.Draw(poster)


def centered(text: str, y: int, fnt: ImageFont.FreeTypeFont, fill, stroke=0, glow=None):
    if glow:
        layer = Image.new("RGBA", poster.size, (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        ld.text((w // 2, y), text, font=fnt, anchor="mm", fill=glow)
        layer = layer.filter(ImageFilter.GaussianBlur(13))
        poster.alpha_composite(layer)
    ImageDraw.Draw(poster).text(
        (w // 2, y), text, font=fnt, anchor="mm", fill=fill,
        stroke_width=stroke, stroke_fill=(0, 0, 0, 230)
    )


# Small dossier-style label.
label = "随机谜案生成器"
label_font = font(23, medium=True)
lb = draw.textbbox((0, 0), label, font=label_font)
lw = lb[2] - lb[0]
draw.rounded_rectangle(
    (w / 2 - lw / 2 - 24, 66, w / 2 + lw / 2 + 24, 112),
    radius=8, fill=(75, 18, 20, 215), outline=(198, 94, 83, 210), width=2
)
draw.text((w // 2, 88), label, font=label_font, anchor="mm", fill=(248, 226, 209, 255))

centered("雾城档案", 182, font(94, medium=True), (244, 232, 210, 255), 2, (185, 84, 62, 100))
centered("每一宗案件，都只有一个真相", 264, font(31), (215, 223, 224, 255), 1)

rule_y = 316
draw.line((214, rule_y, 810, rule_y), fill=(173, 75, 60, 180), width=2)
centered("口供会撒谎  ·  证据不会", 352, font(25, medium=True), (192, 201, 203, 255), 1)

# Left-side bottom copy block.
draw.text((56, 1214), "翻开卷宗", font=font(27, medium=True), fill=(191, 91, 73, 255))
draw.text((56, 1268), "锁定凶手、凶器与时间", font=font(35, medium=True), fill=(244, 232, 210, 255),
          stroke_width=1, stroke_fill=(0, 0, 0, 220))
draw.text((56, 1322), "每局随机生成  ·  每案唯一解", font=font(23), fill=(204, 211, 211, 255))
draw.text((56, 1362), "标准调查 / 有人说谎", font=font(23), fill=(204, 211, 211, 255))
draw.text((56, 1467), "你能在第几条线索前抓到凶手？", font=font(25, medium=True),
          fill=(238, 225, 204, 255), stroke_width=1, stroke_fill=(0, 0, 0, 230))

# Deterministic QR compositing. The model never sees or redraws the QR.
raw_qr = Image.open(PROMO / "qr-raw.png").convert("L")
standalone_qr = build_qr(raw_qr, 20)
standalone_qr.save(PROMO / "fog-city-qr.png", optimize=True)

poster_qr = build_qr(raw_qr, 4).convert("RGBA")
panel = (702, 1165, 990, 1508)
draw.rounded_rectangle(panel, radius=22, fill=(8, 12, 14, 242), outline=(177, 87, 70, 230), width=3)
draw.text(((panel[0] + panel[2]) // 2, panel[1] + 35), "扫码即玩", font=font(28, medium=True),
          anchor="mm", fill=(244, 232, 210, 255))
qx = (panel[0] + panel[2] - poster_qr.width) // 2
qy = panel[1] + 65
draw.rounded_rectangle(
    (qx - 7, qy - 7, qx + poster_qr.width + 7, qy + poster_qr.height + 7),
    radius=9, fill=(255, 255, 255, 255)
)
poster.alpha_composite(poster_qr, (qx, qy))
draw.text(((panel[0] + panel[2]) // 2, panel[3] - 28), "手机浏览器直接开案", font=font(17),
          anchor="mm", fill=(190, 201, 202, 255))

poster.convert("RGB").save(PROMO / "fog-city-poster.png", quality=96, optimize=True)
print(PROMO / "fog-city-qr.png")
print(PROMO / "fog-city-poster.png")
