"""Generate a dynamic 18s 1280x720 30fps launch PV video for BATTLE SCIENCER."""
from pathlib import Path
import math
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

F_HERO = load_font(FONT_BOLD, 56)
F_QUOTE = load_font(FONT_BOLD, 28)
F_TITLE = load_font(FONT_BOLD, 88)
F_SUB = load_font(FONT_BOLD, 34)
F_TAG = load_font(FONT_EN, 24)
F_URL = load_font(FONT_EN, 30)

def cover_zoom(img_np, zoom=1.0, pan_x=0.0, pan_y=0.0):
    ih, iw = img_np.shape[:2]
    scale = max(W / iw, H / ih) * zoom
    nw, nh = int(iw * scale), int(ih * scale)
    resized = cv2.resize(img_np, (nw, nh), interpolation=cv2.INTER_LINEAR)
    cx = int((nw - W) * (0.5 + pan_x))
    cy = int((nh - H) * (0.5 + pan_y))
    cx = max(0, min(nw - W, cx))
    cy = max(0, min(nh - H, cy))
    return resized[cy:cy + H, cx:cx + W]

def load_img(name):
    im = Image.open(ASSETS / name).convert('RGB')
    return np.array(im)[:, :, ::-1]  # BGR for cv2

def draw_text_pil(frame_bgr, items):
    im = Image.fromarray(frame_bgr[:, :, ::-1])
    draw = ImageDraw.Draw(im, 'RGBA')
    for text, pos, font, fill, anchor, stroke in items:
        draw.text(pos, text, font=font, fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=(5, 12, 26, 230))
    return np.array(im)[:, :, ::-1]

def add_speed_lines(frame, t, color_bgr, alpha=0.22):
    overlay = frame.copy()
    for i in range(18):
        y = int(((i * 97 + t * 420) % (H + 120)) - 60)
        x1 = int(((i * 211 + t * 1400) % (W + 400)) - 200)
        length = 120 + (i % 5) * 65
        cv2.line(overlay, (x1, y), (x1 + length, y - int(length * 0.14)), color_bgr, 1 + (i % 2))
    return cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0)

def hex_bgr(hx):
    hx = hx.lstrip('#')
    return (int(hx[4:6], 16), int(hx[2:4], 16), int(hx[0:2], 16))

def hex_rgba(hx, a=255):
    hx = hx.lstrip('#')
    return (int(hx[0:2], 16), int(hx[2:4], 16), int(hx[4:6], 16), a)

fourcc = cv2.VideoWriter_fourcc(*'mp4v')
vw = cv2.VideoWriter(str(OUT), fourcc, FPS, (W, H))

# 1. Opening (2.6s = 78 frames)
bg_base = np.full((H, W, 3), (30, 14, 7), dtype=np.uint8)
icon = Image.open(ASSETS / 'icon-512.png').convert('RGBA')
for i in range(int(2.6 * FPS)):
    t = i / FPS
    frame = bg_base.copy()
    r = int(90 + t * 140)
    cv2.ellipse(frame, (W // 2, H // 2), (r * 2, int(r * 0.72)), -18 + t * 25, 0, 360, (255, 221, 84), 3)
    cv2.ellipse(frame, (W // 2, H // 2), (int(r * 1.7), int(r * 0.62)), 28 - t * 20, 0, 360, (138, 214, 15), 2)
    frame = add_speed_lines(frame, t, (255, 221, 84), 0.25)
    alpha = int(255 * min(1, t / 0.5))
    items = [
        ('REAL-TIME 3D SCIENCE ARENA', (W // 2, H // 2 - 86), F_TAG, (113, 239, 255, alpha), 'mm', 2),
        ('위대한 과학자들이,' if t < 1.3 else '전장에서 격돌한다!', (W // 2, H // 2), F_HERO, (255, 255, 255, alpha), 'mm', 5),
    ]
    frame = draw_text_pil(frame, items)
    if i < 6:
        frame = cv2.addWeighted(np.full_like(frame, 255), (6 - i) / 6 * 0.7, frame, 1 - (6 - i) / 6 * 0.7, 0)
    vw.write(frame)

# 2. Featured 6 scientists (1.5s each = 9.0s)
featured = [
    ('einstein-cover.png', '알베르트 아인슈타인', '질량을 에너지로 전환한다.', '#54ddff'),
    ('marie-curie-cutin.png', '마리 퀴리', '보이지 않는 빛이 모든 것을 깨뜨린다.', '#9cff32'),
    ('archimedes-cutin.png', '아르키메데스', '받침점만 있다면 지구도 들어 올릴 수 있어!', '#ff6570'),
    ('mendeleev-cutin.png', '드미트리 멘델레예프', '모든 원소의 질서는 이 표 안에 있다!', '#0fd68a'),
    ('heisenberg-cutin.png', '베르너 하이젠베르크', '위치와 운동량, 둘 다 알 수는 없다.', '#b84dff'),
    ('oppenheimer-cutin.png', '로버트 오펜하이머', '나는 이제 죽음이요, 세상의 파괴자가 되었다.', '#ff6a1a'),
]
for idx, (fname, name, quote, col) in enumerate(featured):
    src = load_img(fname)
    bgr = hex_bgr(col)
    rgba = hex_rgba(col)
    n_frames = int(1.5 * FPS)
    for i in range(n_frames):
        p = i / n_frames
        t = idx * 1.5 + i / FPS
        zoom = 1.04 + p * 0.14
        pan = (0.06 - p * 0.12) * (1 if idx % 2 == 0 else -1)
        frame = cover_zoom(src, zoom, pan, -0.02)
        # Bottom dark gradient scrim for readability
        grad = np.zeros((H, W, 3), dtype=np.uint8)
        for yy in range(H // 2, H):
            ratio = (yy - H // 2) / (H // 2)
            grad[yy, :] = (int(28 * ratio), int(14 * ratio), int(6 * ratio))
        frame = cv2.addWeighted(frame, 0.85, grad, 0.55, 0)
        frame = add_speed_lines(frame, t, bgr, 0.28)
        # Accent bar
        bar_w = int(W * 0.42 * min(1, p * 4))
        cv2.rectangle(frame, (64, H - 150), (64 + bar_w, H - 144), bgr, -1)
        items = [
            (name, (64, H - 166), F_HERO, (255, 255, 255, 255), 'ld', 5),
            (quote, (64, H - 104), F_QUOTE, rgba, 'ld', 3),
        ]
        frame = draw_text_pil(frame, items)
        if i < 5:
            flash = (5 - i) / 5 * 0.72
            frame = cv2.addWeighted(np.full_like(frame, 255), flash, frame, 1 - flash, 0)
        vw.write(frame)

# 3. Fast montage of other 9 scientists (0.28s each = 2.52s)
others = [
    'turing-cutin.png', 'bohr-cutin.png', 'newton-cutin.png',
    'darwin-cutin.png', 'hawking-cutin.png', 'tesla-cutin.png',
    'schrodinger-cutin.png', 'galileo-cutin.png', 'pasteur-cutin.png'
]
for idx, fname in enumerate(others):
    src = load_img(fname)
    for i in range(8):
        p = i / 8
        frame = cover_zoom(src, 1.08 + p * 0.08, 0.0, 0.0)
        frame = draw_text_pil(frame, [
            ('15인의 과학자 · 실시간 3D 대전', (W // 2, H // 2 - 22), F_HERO, (255, 255, 255, 255), 'mm', 6),
            ('1:1 · 3:3 온라인 멀티플레이  |  PC · 모바일 지원', (W // 2, H // 2 + 48), F_SUB, (113, 239, 255, 255), 'mm', 4),
        ])
        if i == 0:
            frame = cv2.addWeighted(np.full_like(frame, 255), 0.45, frame, 0.55, 0)
        vw.write(frame)

# 4. Ending title card (3.5s = 105 frames)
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
print('PV DONE:', OUT, OUT.stat().st_size, 'bytes')
