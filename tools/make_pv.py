"""Generate a dynamic VS-battle launch PV video for BATTLE SCIENCER (no fixed hero count)."""
from pathlib import Path
import math
import random
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
OUT = ASSETS / 'battle-sciencer-pv.mp4'

W, H, FPS = 1280, 720, 30
FONT_BOLD = r'C:\Windows\Fonts\malgunbd.ttf'
FONT_EN = r'C:\Windows\Fonts\arialbd.ttf'

def load_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

F_VS = load_font(FONT_EN, 96)
F_HERO = load_font(FONT_BOLD, 54)
F_NAME_SM = load_font(FONT_BOLD, 34)
F_QUOTE = load_font(FONT_BOLD, 24)
F_TITLE = load_font(FONT_BOLD, 88)
F_SUB = load_font(FONT_BOLD, 32)
F_TAG = load_font(FONT_EN, 24)
F_URL = load_font(FONT_EN, 30)

def cover_zoom(img_np, zoom=1.0, pan_x=0.0, pan_y=0.0, tw=W, th=H):
    ih, iw = img_np.shape[:2]
    scale = max(tw / iw, th / ih) * zoom
    nw, nh = int(iw * scale), int(ih * scale)
    resized = cv2.resize(img_np, (nw, nh), interpolation=cv2.INTER_LINEAR)
    cx = max(0, min(nw - tw, int((nw - tw) * (0.5 + pan_x))))
    cy = max(0, min(nh - th, int((nh - th) * (0.5 + pan_y))))
    return resized[cy:cy + th, cx:cx + tw]

def load_img(name):
    return np.array(Image.open(ASSETS / name).convert('RGB'))[:, :, ::-1]

def hex_bgr(hx):
    hx = hx.lstrip('#')
    return (int(hx[4:6], 16), int(hx[2:4], 16), int(hx[0:2], 16))

def hex_rgba(hx, a=255):
    hx = hx.lstrip('#')
    return (int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16), a)

def draw_text_pil(frame_bgr, items):
    im = Image.fromarray(frame_bgr[:, :, ::-1])
    draw = ImageDraw.Draw(im, 'RGBA')
    for text, pos, font, fill, anchor, stroke in items:
        draw.text(pos, text, font=font, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(5, 12, 26, 235))
    return np.array(im)[:, :, ::-1]

def add_speed_lines(frame, t, color_bgr, alpha=0.28):
    ov = frame.copy()
    for i in range(20):
        y = int(((i * 89 + t * 500) % (H + 120)) - 60)
        x1 = int(((i * 197 + t * 1800) % (W + 400)) - 200)
        length = 140 + (i % 5) * 75
        cv2.line(ov, (x1, y), (x1 + length, y - int(length * 0.12)), color_bgr, 1 + (i % 2))
    return cv2.addWeighted(ov, alpha, frame, 1 - alpha, 0)

def shake_frame(frame, amp):
    if amp < 1:
        return frame
    dx = random.randint(-int(amp), int(amp))
    dy = random.randint(-int(amp), int(amp))
    M = np.float32([[1, 0, dx], [0, 1, dy]])
    return cv2.warpAffine(frame, M, (W, H), borderMode=cv2.BORDER_REPLICATE)

def draw_clash(frame, p, c1_bgr, c2_bgr, kind='beam'):
    """Render an explosive energy clash across the diagonal center."""
    cx, cy = W // 2, H // 2
    ov = np.zeros_like(frame)
    # Opposing beams racing toward center
    if p < 0.35:
        k = p / 0.35
        lx = int(k * cx)
        rx = W - int(k * cx)
        cv2.line(ov, (0, cy), (lx, cy), c1_bgr, 28)
        cv2.line(ov, (0, cy), (lx, cy), (255, 255, 255), 10)
        cv2.line(ov, (W, cy), (rx, cy), c2_bgr, 28)
        cv2.line(ov, (W, cy), (rx, cy), (255, 255, 255), 10)
    else:
        cp = (p - 0.35) / 0.65
        # Expanding shockwave rings
        for rad_m, col, w in [(520, c1_bgr, 14), (420, c2_bgr, 10), (310, (255, 255, 255), 6)]:
            r = int(20 + rad_m * (1 - (1 - cp) ** 3))
            cv2.ellipse(ov, (cx, cy), (r, int(r * 0.72)), -12, 0, 360, col, max(2, int(w * (1 - cp))))
        # Central core flare
        cr = int(125 * (1 - cp * 0.6))
        cv2.circle(ov, (cx, cy), cr, c1_bgr, -1)
        cv2.circle(ov, (cx, cy), int(cr * 0.7), c2_bgr, -1)
        cv2.circle(ov, (cx, cy), int(cr * 0.42), (255, 255, 255), -1)
        # Slash / lightning / debris streaks
        for j in range(18):
            a = j * (2 * math.pi / 18) + cp * 0.8
            l0 = int(40 + cp * 180)
            l1 = int(120 + cp * 420 + (j % 4) * 55)
            p0 = (int(cx + math.cos(a) * l0), int(cy + math.sin(a) * l0))
            p1 = (int(cx + math.cos(a) * l1), int(cy + math.sin(a) * l1))
            cv2.line(ov, p0, p1, c1_bgr if j % 2 == 0 else c2_bgr, 3)
            cv2.line(ov, p0, p1, (255, 255, 255), 1)
        if kind == 'slash':
            for ang in [-0.45, 0.45, 0.0]:
                dx, dy = int(math.cos(ang) * 480), int(math.sin(ang) * 260)
                cv2.line(ov, (cx - dx, cy - dy), (cx + dx, cy + dy), (255, 255, 255), max(1, int(8 * (1 - cp))))
    return cv2.add(frame, ov)

fourcc = cv2.VideoWriter_fourcc(*'mp4v')
vw = cv2.VideoWriter(str(OUT), fourcc, FPS, (W, H))

# Pre-build diagonal mask for VS split-screen
yy, xx = np.mgrid[0:H, 0:W]
split_line = (W // 2) + (yy - H // 2) * (-0.18)
left_mask = (xx < split_line)

# 1. Opening (2.2s)
bg_base = np.full((H, W, 3), (30, 14, 7), dtype=np.uint8)
icon = Image.open(ASSETS / 'icon-512.png').convert('RGBA')
for i in range(int(2.2 * FPS)):
    t = i / FPS
    frame = bg_base.copy()
    r = int(85 + t * 170)
    cv2.ellipse(frame, (W // 2, H // 2), (r * 2, int(r * 0.7)), -18 + t * 30, 0, 360, (255, 221, 84), 3)
    cv2.ellipse(frame, (W // 2, H // 2), (int(r * 1.65), int(r * 0.6)), 26 - t * 24, 0, 360, (138, 214, 15), 2)
    frame = add_speed_lines(frame, t, (255, 221, 84), 0.28)
    frame = draw_text_pil(frame, [
        ('REAL-TIME 3D SCIENCE ARENA', (W // 2, H // 2 - 84), F_TAG, (113, 239, 255, 255), 'mm', 2),
        ('위대한 과학자들이,' if t < 1.1 else '전장에서 격돌한다!', (W // 2, H // 2), F_HERO, (255, 255, 255, 255), 'mm', 6),
    ])
    if i < 5:
        frame = cv2.addWeighted(np.full_like(frame, 255), (5 - i) / 5 * 0.75, frame, 1 - (5 - i) / 5 * 0.75, 0)
    vw.write(frame)

# 2. Animated VS Clash Scenes (3 battles x 2.8s = 8.4s)
battles = [
    ('einstein-cover.png', '아인슈타인', '#54ddff', 'marie-curie-cutin.png', '마리 퀴리', '#9cff32', 'beam'),
    ('mendeleev-cutin.png', '멘델레예프', '#0fd68a', 'heisenberg-cutin.png', '하이젠베르크', '#b84dff', 'slash'),
    ('oppenheimer-cutin.png', '오펜하이머', '#ff6a1a', 'archimedes-cutin.png', '아르키메데스', '#ff6570', 'beam'),
]
for bidx, (f1, n1, c1, f2, n2, c2, kind) in enumerate(battles):
    img1 = load_img(f1)
    img2 = load_img(f2)
    b1, b2 = hex_bgr(c1), hex_bgr(c2)
    nf = int(2.8 * FPS)
    for i in range(nf):
        p = i / nf
        # Characters charge inward toward the split line
        charge = min(1.0, p / 0.35)
        z = 1.06 + p * 0.16
        l_frame = cover_zoom(img1, z, -0.18 + charge * 0.24, -0.02)
        r_frame = cover_zoom(img2, z, 0.24 - charge * 0.22, -0.02)
        frame = np.where(left_mask[:, :, None], l_frame, r_frame)
        # Glowing diagonal divider
        cv2.line(frame, (int(W // 2 + H * 0.09), 0), (int(W // 2 - H * 0.09), H), (255, 255, 255), 8)
        cv2.line(frame, (int(W // 2 + H * 0.09), 0), (int(W // 2 - H * 0.09), H), b1, 4)

        # Energy clash sequence
        clash_p = max(0.0, (p - 0.22) / 0.78)
        frame = draw_clash(frame, clash_p, b1, b2, kind)
        frame = add_speed_lines(frame, bidx * 3 + i / FPS, b1 if i % 2 == 0 else b2, 0.22)

        # Labels
        items = [
            (n1, (48, 72), F_NAME_SM, hex_rgba(c1), 'lm', 4),
            (n2, (W - 48, H - 72), F_NAME_SM, hex_rgba(c2), 'rm', 4),
        ]
        if p < 0.45:
            items.append(('VS', (W // 2, H // 2), F_VS, (255, 255, 255, 255), 'mm', 8))
        frame = draw_text_pil(frame, items)

        # Hit-stop white flash & camera shake on impact
        if 0.48 <= p <= 0.56:
            flash = 1.0 - abs(p - 0.50) / 0.06
            frame = cv2.addWeighted(np.full_like(frame, 255), max(0, min(0.85, flash)), frame, 1 - max(0, min(0.85, flash)), 0)
        amp = 22 * max(0.0, 1.0 - abs(p - 0.54) / 0.28) if p >= 0.48 else 0
        frame = shake_frame(frame, amp)
        vw.write(frame)

# 3. High-speed montage (NO fixed character count!)
others = [
    'turing-cutin.png', 'bohr-cutin.png', 'newton-cutin.png',
    'darwin-cutin.png', 'hawking-cutin.png', 'tesla-cutin.png',
    'schrodinger-cutin.png', 'galileo-cutin.png', 'pasteur-cutin.png'
]
for idx, fname in enumerate(others):
    src = load_img(fname)
    for i in range(9):
        p = i / 9
        frame = cover_zoom(src, 1.08 + p * 0.1, 0.04 * (1 if idx % 2 else -1), 0.0)
        frame = draw_text_pil(frame, [
            ('실시간 3D 과학 대전', (W // 2, H // 2 - 22), F_HERO, (255, 255, 255, 255), 'mm', 6),
            ('1:1 · 3:3 온라인 멀티플레이  |  PC · 모바일 지원', (W // 2, H // 2 + 48), F_SUB, (113, 239, 255, 255), 'mm', 4),
        ])
        if i == 0:
            frame = cv2.addWeighted(np.full_like(frame, 255), 0.5, frame, 0.5, 0)
        vw.write(frame)

# 4. Ending title card (3.5s)
banner = load_img('og-banner.png')
for i in range(int(3.5 * FPS)):
    p = i / (3.5 * FPS)
    frame = cover_zoom(banner, 1.0 + p * 0.07, 0.0, 0.0)
    frame = cv2.addWeighted(frame, 0.72, np.full_like(frame, (26, 12, 5)), 0.28, 0)
    im = Image.fromarray(frame[:, :, ::-1]).convert('RGBA')
    ic_size = int(170 * (0.9 + 0.1 * min(1, p * 3)))
    ic_r = icon.resize((ic_size, ic_size), Image.LANCZOS)
    im.paste(ic_r, (W // 2 - ic_size // 2, 110), ic_r)
    draw = ImageDraw.Draw(im, 'RGBA')
    draw.text((W // 2, 345), '배틀 싸이언서', font=F_TITLE, fill=(255, 255, 255, 255), anchor='mm', stroke_width=6, stroke_fill=(5, 12, 26, 240))
    draw.text((W // 2, 425), 'BATTLE SCIENCER', font=F_SUB, fill=(255, 211, 102, 255), anchor='mm', stroke_width=3, stroke_fill=(5, 12, 26, 240))
    draw.text((W // 2, 535), 'NOW PLAYABLE  ·  battle-sciencer.vercel.app', font=F_URL, fill=(113, 239, 255, 255), anchor='mm', stroke_width=3, stroke_fill=(5, 12, 26, 240))
    out_bgr = np.array(im.convert('RGB'))[:, :, ::-1]
    if p > 0.82:
        fade = (p - 0.82) / 0.18
        out_bgr = cv2.addWeighted(out_bgr, 1 - fade, np.zeros_like(out_bgr), fade, 0)
    vw.write(out_bgr)

vw.release()
print('PV v2 DONE:', OUT, OUT.stat().st_size, 'bytes')
