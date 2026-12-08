from PIL import Image, ImageDraw, ImageFont
import os

# 蓝 -> 青 渐变，与应用 BrandLogo 一致：#3b82f6 -> #0ea5e9 -> #06b6d4
STOPS = [(0.0, (59, 130, 246)), (0.5, (14, 165, 233)), (1.0, (6, 182, 212))]

def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))

def grad_color(t):
    for i in range(len(STOPS) - 1):
        t0, c0 = STOPS[i]
        t1, c1 = STOPS[i + 1]
        if t0 <= t <= t1:
            local = (t - t0) / (t1 - t0) if t1 > t0 else 0
            return lerp(c0, c1, local)
    return STOPS[-1][1]

def make(size, path):
    # 4x 超采样后缩小，边缘/文字更平滑
    S = size * 4
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    px = img.load()
    # 对角渐变填充（左上 -> 右下）
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * S - 2)
            r, g, b = grad_color(t)
            px[x, y] = (r, g, b, 255)
    # 圆角遮罩
    radius = int(S * 0.25)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=radius, fill=255)
    img.putalpha(mask)
    # 文字 ON 居中
    draw = ImageDraw.Draw(img)
    fontsize = int(S * 0.42)
    font = None
    for fp in [
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
    ]:
        if os.path.exists(fp):
            try:
                font = ImageFont.truetype(fp, fontsize)
                break
            except Exception:
                pass
    if font is None:
        font = ImageFont.load_default()
    text = "ON"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (S - tw) / 2 - bbox[0]
    ty = (S - th) / 2 - bbox[1]
    draw.text((tx, ty), text, font=font, fill=(255, 255, 255, 255))
    # 缩小到目标尺寸
    final = img.resize((size, size), Image.LANCZOS)
    final.save(path, "PNG")
    print("wrote", path, size)

base = r"D:\my-project\nav\public"
make(32, os.path.join(base, "favicon-32.png"))
make(192, os.path.join(base, "favicon-192.png"))
make(512, os.path.join(base, "favicon-512.png"))
make(180, os.path.join(base, "apple-touch-icon.png"))
# 多尺寸 ico（16/32/48），基于 192 高清图缩放
Image.open(os.path.join(base, "favicon-192.png")).save(
    os.path.join(base, "favicon.ico"), format="ICO",
    sizes=[(16, 16), (32, 32), (48, 48)]
)
print("wrote favicon.ico")
