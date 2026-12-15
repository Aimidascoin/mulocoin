"""V2: creative animated explainer for /learn.

Male neural voice (en-US-GuyNeural, +15%) with WordBoundary karaoke captions,
lip-synced flat presenter (mouth amplitude from the actual audio), animated
diagrams per scene. Output replaces public/video/learn-staking-explainer.mp4.
Run: python scripts/generate-learn-staking-video-v2.py
"""
import asyncio
import math
import os
import re
import struct
import subprocess
import sys
import tempfile
import wave

import aiohttp
import edge_tts
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "video", "learn-staking-explainer.mp4")
POSTER = os.path.join(ROOT, "public", "video", "learn-staking-explainer-poster.jpg")
W, H, FPS = 1280, 720, 20
BG, GOLD, GOLD_BRIGHT, INK, MUTED, DIM, RED, GREEN = (
    (6, 6, 7), (212, 175, 55), (230, 196, 85), (255, 255, 255),
    (190, 190, 195), (130, 130, 138), (248, 113, 113), (52, 211, 153),
)
F_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
F_REG = r"C:\Windows\Fonts\arial.ttf"
PANEL = (790, 140, 1190, 505)

SCENES = [
    dict(kicker="MULOCOIN LEARN - ABOUT 1 MINUTE", accent=GOLD,
         headline=["Understand staking", "before you sign"],
         bullets=["Simple English, no hype", "No APY. No promised profit"],
         voice="Before you stake SOL, watch this first minute. "
               "Understand staking, before you sign."),
    dict(kicker="1 - WHAT IS STAKING?", accent=GOLD,
         headline=["You lock SOL to help", "the network"],
         bullets=["SOL is the coin of Solana", "You help keep Solana safe"],
         voice="Staking means you lock some SOL to help keep the Solana network safe and working."),
    dict(kicker="2 - YOUR WALLET, YOUR COIN", accent=GOLD,
         headline=["Rewards are", "not promised"],
         bullets=["Your SOL stays in your wallet", "The SOL price can go down"],
         voice="Your SOL stays in your wallet. But rewards are not promised, "
               "and the price of SOL can go down."),
    dict(kicker="3 - YOU ARE IN CONTROL", accent=GOLD,
         headline=["You read.", "You sign yourself."],
         bullets=["Never share your seed phrase", "No one can sign for you"],
         voice="We never ask for your seed phrase. You read the amount, "
               "and you sign yourself. No one can sign for you."),
    dict(kicker="4 - TWO SIMPLE TYPES", accent=GOLD,
         headline=["Native or liquid?"],
         bullets=["Native: direct, slower exit", "Liquid: mSOL / JitoSOL token",
                  "Token price can differ from SOL"],
         voice="There are two simple types. Native staking is direct, but exiting can take time. "
               "Liquid staking gives you a token, like mSOL or JitoSOL, that you can trade."),
    dict(kicker="5 - EXITING TAKES TIME", accent=GOLD,
         headline=["Unstaking can take", "waiting time"],
         bullets=["Waiting time is called epochs", "A fast exit may cost extra"],
         voice="When you unstake, there can be a waiting time. This is called epochs. "
               "A fast exit can cost extra."),
    dict(kicker="6 - PLEASE REMEMBER THE RISKS", accent=RED,
         headline=["There is", "no sure profit"],
         bullets=["Price can fall", "Validator can perform badly", "A contract can fail"],
         voice="Please remember the risks. The price can fall. A validator can perform badly. "
               "A contract can fail. A liquid token price can differ from SOL. There is no sure profit."),
    dict(kicker="START HERE", accent=GOLD,
         headline=["Learn first.", "Sign later."],
         bullets=["Read the short guides below", "mulocoin.online/learn"],
         voice="Learn first. Sign later. Read the short guides at mulocoin dot online slash learn."),
]


def font(path, size):
    return ImageFont.truetype(path, size)


def clamp01(x):
    return max(0.0, min(1.0, x))


def ease_out(x):
    x = clamp01(x)
    return 1 - (1 - x) ** 3


def ease_back(x):
    x = clamp01(x)
    c = 1.70158
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- stage art
def coin(d, cx, cy, r, t, label="SOL"):
    for i in range(2):
        ph = ((t * 0.55) + i * 0.5) % 1.0
        d.ellipse([cx - r - ph * 34, cy - r - ph * 34, cx + r + ph * 34, cy + r + ph * 34],
                  outline=(212, 175, 55, max(0, 110 - int(ph * 110))), width=2)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(198, 158, 44), outline=GOLD_BRIGHT, width=4)
    d.ellipse([cx - r * 0.78, cy - r * 0.78, cx + r * 0.78, cy + r * 0.78],
              fill=(219, 178, 62), outline=(150, 118, 28), width=3)
    # Solana-style stripes
    for k, yy in enumerate((-0.34, 0.0, 0.34)):
        y = cy + yy * r
        off = 0.16 * r if k == 1 else 0.0
        d.polygon([(cx - 0.42 * r + off, y - 0.09 * r), (cx + 0.42 * r + off, y - 0.09 * r),
                   (cx + 0.30 * r + off, y + 0.09 * r), (cx - 0.30 * r + off, y + 0.09 * r)],
                  fill=(40, 36, 10))
    if label:
        d.text((cx, cy + r + 12), label, font=font(F_BOLD, 20), fill=GOLD_BRIGHT, anchor="ma")


def nodes(d, t, ox):
    cx, cy = 990 + ox, 285
    pts = [(0, -95), (-125, -30), (115, -45), (-65, 75), (95, 85), (0, 5)]
    abs_pts = [(cx + x, cy + y) for x, y in pts]
    for a, b in [(5, 0), (5, 1), (5, 2), (5, 3), (5, 4), (0, 1), (0, 2), (1, 3), (2, 4)]:
        d.line([abs_pts[a], abs_pts[b]], fill=(255, 255, 255, 60), width=3)
    for a, b in [(5, 0), (5, 2), (5, 3)]:
        p = (t * 0.7) % 1.0
        x, y = lerp(abs_pts[a][0], abs_pts[b][0], p), lerp(abs_pts[a][1], abs_pts[b][1], p)
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=GOLD_BRIGHT)
    for i, (x, y) in enumerate(abs_pts):
        r = 17 if i == 5 else 11 + 2 * math.sin(t * 3 + i)
        d.ellipse([x - r, y - r, x + r, y + r], fill=GOLD if i == 5 else (70, 60, 30),
                  outline=GOLD_BRIGHT, width=3)


def lock_badge(d, cx, cy, s, t):
    bob = math.sin(t * 2.2) * 3
    cy += bob
    d.ellipse([cx - 30 * s, cy - 34 * s, cx + 30 * s, cy + 26 * s], fill=(32, 32, 38), outline=GOLD, width=5)
    d.arc([int(cx - 20 * s), int(cy - 52 * s), int(cx + 20 * s), int(cy - 12 * s)], 180, 360,
          fill=GOLD_BRIGHT, width=max(1, int(6 * s)))
    d.rectangle([cx - 26 * s, cy - 16 * s, cx + 26 * s, cy + 30 * s], fill=GOLD)
    d.ellipse([cx - 6 * s, cy - 2 * s, cx + 6 * s, cy + 10 * s], fill=(40, 36, 10))
    d.rectangle([cx - 2.5 * s, cy + 6 * s, cx + 2.5 * s, cy + 20 * s], fill=(40, 36, 10))


def chart_down(d, box, t, ox, start=0.9):
    x0, y0, x1, y1 = box[0] + ox, box[1], box[2] + ox, box[3]
    d.line([(x0, y1), (x1, y1)], fill=(255, 255, 255, 50), width=2)
    d.line([(x0, y0), (x0, y1)], fill=(255, 255, 255, 50), width=2)
    noise = [0, 14, 6, 26, 18, 38, 30, 52, 44, 66, 58, 80]
    pts = []
    for i, n in enumerate(noise):
        px = x0 + 14 + (x1 - x0 - 28) * i / (len(noise) - 1)
        py = min(y1 - 14, y0 + 16 + n + (y1 - y0 - 46) * i / (len(noise) - 1))
        pts.append((px, py))
    p = ease_out((t - start) / 2.0)
    upto = max(2, int(len(pts) * p))
    for i in range(1, upto):
        d.line([pts[i - 1], pts[i]], fill=RED, width=5)
    ex, ey = pts[upto - 1]
    d.ellipse([ex - 8, ey - 8, ex + 8, ey + 8], fill=RED)
    d.polygon([(ex - 4, ey + 16), (ex + 18, ey + 4), (ex + 2, ey + 4)], fill=RED)
    d.text((x0 + 4, y0 + 2), "PRICE", font=font(F_BOLD, 16), fill=RED)


def wallet_card(d, box, t, ox):
    x0, y0, x1, y1 = box[0] + ox, box[1], box[2] + ox, box[3]
    d.rounded_rectangle([x0, y0, x1, y1], radius=18, fill=(22, 22, 28), outline=GOLD, width=3)
    d.rounded_rectangle([x0 + 22, y0 + 24, x0 + 66, y0 + 54], radius=8, fill=GOLD)
    d.text((x0 + 84, y0 + 28), "WALLET", font=font(F_BOLD, 24), fill=INK)
    d.text((x0 + 24, y0 + 78), "Your SOL stays here", font=font(F_REG, 22), fill=MUTED)
    cx, cy = x0 + 52, y0 + 132
    d.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=(198, 158, 44), outline=GOLD_BRIGHT, width=3)
    d.text((cx, cy), "S", font=font(F_BOLD, 28), fill=(40, 36, 10), anchor="mm")


def draw_stage(d, idx, t, ox):
    cx, cy = 990 + ox, 315
    if idx == 0:
        for i in range(10):
            a = t * 1.4 + i * (2 * math.pi / 10)
            x, y = cx + 135 * math.cos(a), cy - 20 + 105 * math.sin(a)
            d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=GOLD_BRIGHT)
        coin(d, cx, cy - 15, 82, t)
    elif idx == 1:
        nodes(d, t, ox)
        if t > 1.1:
            p = ease_back((t - 1.1) / 0.5)
            lock_badge(d, cx, 445, max(0.7, p), t)
    elif idx == 2:
        wallet_card(d, (845, 175, 1135, 345), t, ox)
        chart_down(d, (845, 375, 1135, 485), t, ox, start=1.2)
    elif idx == 3:
        # shield + check (left), signing document (right)
        sx, sy = 905 + ox, 285
        shield = [(sx, sy - 105), (sx + 85, sy - 62), (sx + 85, sy + 30),
                  (sx, sy + 110), (sx - 85, sy + 30), (sx - 85, sy - 62)]
        d.polygon(shield, fill=(20, 26, 34), outline=GOLD, width=5)
        chk = [(sx - 38, sy + 2), (sx - 12, sy + 30), (sx + 44, sy - 36)]
        p = ease_out((t - 0.7) / 0.6)
        n = max(2, int(3 * p))
        for i in range(1, n):
            d.line([chk[i - 1], chk[i]], fill=GREEN, width=11)
        dx0, dy0 = 1030 + ox, 195
        d.rounded_rectangle([dx0, dy0, dx0 + 130, dy0 + 190], radius=12,
                            fill=(240, 240, 244), outline=(200, 200, 208), width=2)
        for i in range(4):
            yy = dy0 + 28 + i * 22
            d.line([(dx0 + 16, yy), (dx0 + 96 - (i % 2) * 22, yy)], fill=(175, 175, 185), width=5)
        scribble = [(dx0 + 18 + j * 8, dy0 + 140 + 10 * math.sin(j * 1.4)) for j in range(13)]
        p = clamp01((t - 1.3) / 1.6)
        n = max(2, int(len(scribble) * p))
        for i in range(1, n):
            d.line([scribble[i - 1], scribble[i]], fill=(30, 30, 40), width=4)
        ex, ey = scribble[n - 1]
        d.ellipse([ex - 6, ey - 6, ex + 6, ey + 6], fill=RED)
    elif idx == 4:
        for side, (label, sub) in enumerate([("NATIVE", "direct"), ("LIQUID", "token")]):
            p = ease_back((t - 0.35 - side * 0.45) / 0.5)
            if p <= 0:
                continue
            bx = (812 if side == 0 else 1005) + ox + (1 - ease_out((t - 0.35 - side * 0.45) / 0.5)) * (-90 if side == 0 else 90)
            d.rounded_rectangle([bx, 215, bx + 165, 435], radius=16,
                                fill=(22, 22, 28), outline=GOLD if side else (255, 255, 255, 80), width=3)
            d.text((bx + 82, 242), label, font=font(F_BOLD, 25),
                   fill=GOLD_BRIGHT if side else INK, anchor="ma")
            d.text((bx + 82, 278), sub, font=font(F_REG, 20), fill=MUTED, anchor="ma")
            if side == 1:
                for k, (txt, col) in enumerate([("mSOL", (126, 58, 242)), ("JitoSOL", (18, 168, 120))]):
                    bob = math.sin(t * 2.6 + k * 1.8) * 5
                    py = 325 + k * 52 + bob
                    d.rounded_rectangle([bx + 22, py, bx + 143, py + 40], radius=20, fill=col)
                    d.text((bx + 82, py + 20), txt, font=font(F_BOLD, 21), fill=(255, 255, 255), anchor="mm")
            else:
                coin(d, bx + 82, 360, 34, t, label="")
    elif idx == 5:
        r = 98
        d.ellipse([cx - r, cy - 30 - r, cx + r, cy - 30 + r], fill=(22, 22, 28),
                  outline=GOLD, width=4)
        for k in range(12):
            a = k * math.pi / 6
            x1, y1 = cx + (r - 16) * math.cos(a), cy - 30 + (r - 16) * math.sin(a)
            x2, y2 = cx + (r - 4) * math.cos(a), cy - 30 + (r - 4) * math.sin(a)
            d.line([(x1, y1), (x2, y2)], fill=MUTED, width=3)
        ma = -math.pi / 2 + t * 1.6
        d.line([(cx, cy - 30), (cx + (r - 24) * math.cos(ma), cy - 30 + (r - 24) * math.sin(ma))],
               fill=GOLD_BRIGHT, width=6)
        ha = -math.pi / 2 + 1.1
        d.line([(cx, cy - 30), (cx + (r - 46) * math.cos(ha), cy - 30 + (r - 46) * math.sin(ha))],
               fill=INK, width=9)
        d.ellipse([cx - 8, cy - 38, cx + 8, cy - 22], fill=GOLD)
        for i in range(3):
            on = t > 0.8 + i * (max(1.0, t) * 0.28)
            fx = cx - 70 + i * 70
            d.ellipse([fx - 17, 440, fx + 17, 474], fill=GOLD if i == 0 or on else (40, 40, 46),
                      outline=GOLD_BRIGHT, width=2)
            d.text((fx, 455), str(i + 1), font=font(F_BOLD, 20),
                   fill=(40, 36, 10) if (i == 0 or on) else MUTED, anchor="mm")
        d.text((cx, 482), "EPOCHS", font=font(F_BOLD, 18), fill=MUTED, anchor="ma")
    elif idx == 6:
        s = 1 + 0.05 * math.sin(t * 4)
        top = (cx, 205 - 8 * s)
        tri = [top, (cx - 105 * s, 375), (cx + 105 * s, 375)]
        d.polygon(tri, outline=RED, width=9)
        d.text((cx, 312), "!", font=font(F_BOLD, 64), fill=RED, anchor="mm")
        chart_down(d, (880, 405, 1100, 490), t, ox, start=1.4)
    elif idx == 7:
        coin(d, cx, cy - 35, 72, t)
        p = ease_back((t - 0.9) / 0.5)
        if p > 0:
            bx, by, br = cx + 72, cy + 35, 36 * max(0.5, p)
            d.ellipse([bx - br, by - br, bx + br, by + br], fill=GREEN)
            d.line([(bx - 18, by + 1), (bx - 6, by + 14)], fill=(255, 255, 255), width=8)
            d.line([(bx - 6, by + 14), (bx + 20, by - 16)], fill=(255, 255, 255), width=8)
        pill_w = 330
        d.rounded_rectangle([cx - pill_w / 2, 442, cx + pill_w / 2, 488], radius=23,
                            fill=(212, 175, 55))
        d.text((cx, 465), "mulocoin.online/learn", font=font(F_BOLD, 23),
               fill=(20, 18, 6), anchor="mm")


# ---------------------------------------------------------------- presenter
AV_R = 76
AV_C = (1112, 578)


def presenter(amp, gt, scene_t):
    """Flat vector presenter at 2x supersample; mouth driven by audio amplitude."""
    S = 2
    size = AV_R * 2 * S
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([0, 0, size - 1, size - 1], fill=(24, 24, 30, 255))
    cx = size / 2
    bob = math.sin(gt * 2.0) * 2 * S + (3 * S * math.exp(-scene_t * 3) if scene_t < 0.8 else 0)
    skin, hair_c, blazer = (232, 180, 140), (38, 28, 20), (24, 28, 38)
    # shoulders / blazer
    d.polygon([(cx - 58 * S, size), (cx - 44 * S, size - 52 * S + bob), (cx, size - 30 * S + bob),
               (cx + 44 * S, size - 52 * S + bob), (cx + 58 * S, size)], fill=blazer)
    d.polygon([(cx - 14 * S, size - 34 * S + bob), (cx + 14 * S, size - 34 * S + bob),
               (cx, size - 6 * S + bob)], fill=(240, 240, 244))
    # neck + head
    d.rectangle([cx - 11 * S, size - 72 * S + bob, cx + 11 * S, size - 40 * S + bob], fill=(205, 150, 105))
    hy = size * 0.40 + bob
    hr = 44 * S
    d.ellipse([cx - hr, hy - hr, cx + hr, hy + hr], fill=skin)
    d.chord([cx - hr, hy - hr, cx + hr, hy + hr * 0.55], 180, 360, fill=hair_c)
    d.ellipse([cx - hr, hy - 8 * S, cx - hr + 10 * S, hy + 10 * S], fill=skin)
    d.ellipse([cx + hr - 10 * S, hy - 8 * S, cx + hr, hy + 10 * S], fill=skin)
    # brows (raise briefly at scene start)
    raise_ = 3 * S * math.exp(-scene_t * 2.5)
    for sgn in (-1, 1):
        ex = cx + sgn * 17 * S
        d.line([(ex - 8 * S, hy - 8 * S - raise_), (ex + 8 * S, hy - 9 * S - raise_)], fill=hair_c, width=3 * S)
    blink = (gt % 3.9) < 0.14
    for sgn in (-1, 1):
        ex, ey = cx + sgn * 17 * S, hy
        if blink:
            d.line([(ex - 8 * S, ey), (ex + 8 * S, ey)], fill=(35, 25, 18), width=3 * S)
        else:
            d.ellipse([ex - 5 * S, ey - 6 * S, ex + 5 * S, ey + 6 * S], fill=(35, 25, 18))
            d.ellipse([ex - 2 * S, ey - 4 * S, ex + 1 * S, ey - 1 * S], fill=(255, 255, 255))
    # nose + mouth (amplitude-driven)
    d.line([(cx, hy + 6 * S), (cx - 3 * S, hy + 14 * S)], fill=(195, 140, 95), width=3 * S)
    my = hy + 26 * S
    mh = (2 + amp * 11) * S
    if amp < 0.06:
        d.arc([int(cx - 14 * S), int(my - 16 * S), int(cx + 14 * S), int(my + 6 * S)], 15, 165,
              fill=(140, 70, 55), width=3 * S)
    else:
        d.ellipse([cx - 12 * S, my - mh, cx + 12 * S, my + mh], fill=(130, 55, 48))
    img = img.resize((AV_R * 2, AV_R * 2), Image.LANCZOS)
    mask = Image.new("L", (AV_R * 2, AV_R * 2), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, AV_R * 2 - 1, AV_R * 2 - 1], fill=255)
    return img, mask


# ---------------------------------------------------------------- audio/words
async def make_voice(tmp):
    paths, scenes_words = [], []
    connector = aiohttp.TCPConnector(resolver=aiohttp.ThreadedResolver())
    try:
        for i, s in enumerate(SCENES):
            p = os.path.join(tmp, f"scene{i}.mp3")
            words = []
            comm = edge_tts.Communicate(s["voice"], "en-US-GuyNeural",
                                        rate="+15%", connector=connector,
                                        boundary="WordBoundary")
            with open(p, "wb") as fh:
                async for chunk in comm.stream():
                    if chunk["type"] == "audio":
                        fh.write(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        words.append((chunk["text"], chunk["offset"] / 1e7,
                                      chunk["duration"] / 1e7))
            paths.append(p)
            scenes_words.append(words)
    finally:
        await connector.close()
    return paths, scenes_words


def amps_for(ffmpeg, tmp, mp3s):
    all_amps = []
    for i, mp3 in enumerate(mp3s):
        wavp = os.path.join(tmp, f"amp{i}.wav")
        subprocess.run([ffmpeg, "-y", "-i", mp3, "-ac", "1", "-ar", "16000", wavp],
                       check=True, capture_output=True)
        with wave.open(wavp) as wf:
            raw = wf.readframes(wf.getnframes())
        vals = struct.unpack(f"<{len(raw) // 2}h", raw)
        buckets = []
        step = 800  # 50 ms at 16 kHz
        for j in range(0, len(vals), step):
            seg = vals[j:j + step]
            rms = math.sqrt(sum(v * v for v in seg) / max(1, len(seg))) if seg else 0
            buckets.append(min(1.0, rms / 4500))
        all_amps.append(buckets)
    return all_amps


def probe_duration(ffmpeg, path):
    out = subprocess.run([ffmpeg, "-i", path], capture_output=True, text=True).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", out)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


# ---------------------------------------------------------------- captions
CAP_W = 1040  # widened after presenter avatar removal


def caption_lines(words):
    fnt = font(F_BOLD, 26)  # measure in bold: all caption words render bold
    meas = ImageDraw.Draw(Image.new("RGB", (8, 8)))
    space = meas.textlength(" ", font=fnt)
    lines, cur, cur_w = [], [], 0.0
    for wi, (txt, _, _) in enumerate(words):
        wpx = meas.textlength(txt, font=fnt)
        if cur and cur_w + space + wpx > CAP_W:
            lines.append(cur)
            cur, cur_w = [], 0.0
        cur.append((wi, txt, cur_w, wpx))
        cur_w += wpx + space
    if cur:
        lines.append(cur)
    return lines[-3:]


def draw_karaoke(d, words, lines, t, bottom=660):
    if not lines:
        return
    bar_h = len(lines) * 35 + 22
    top = bottom - bar_h
    d.rounded_rectangle([78, top, 78 + CAP_W + 44, bottom], radius=14, fill=(0, 0, 0, 175))
    f_reg, f_bold = font(F_REG, 26), font(F_BOLD, 26)
    for li, line in enumerate(lines):
        y = top + 13 + li * 35
        for wi, txt, xoff, wpx in line:
            x = 100 + xoff
            _, st, dur = words[wi]
            if st <= t < st + max(dur, 0.05):
                d.rounded_rectangle([x - 5, y - 3, x + wpx + 5, y + 32], radius=8,
                                    fill=(212, 175, 55, 70))
                d.text((x, y), txt, font=f_bold, fill=GOLD_BRIGHT)
            elif t >= st + dur:
                d.text((x, y), txt, font=f_bold, fill=INK)
            else:
                d.text((x, y), txt, font=f_bold, fill=DIM)


# ---------------------------------------------------------------- frame
def base_bg():
    img = Image.new("RGB", (W, H), BG)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W - 620, -430, W + 120, 300], fill=(212, 175, 55, 62))
    gd.ellipse([-260, H - 260, 260, H + 200], fill=(212, 175, 55, 30))
    return Image.alpha_composite(img.convert("RGBA"),
                                 glow.filter(ImageFilter.GaussianBlur(90))).convert("RGB")


BASE = base_bg()


def render(idx, t, gt, words, lines, amp):
    img = BASE.copy()
    d = ImageDraw.Draw(img, "RGBA")
    scene = SCENES[idx]
    accent = scene["accent"]
    d.text((90, 38), "M U L O C O I N  -  LEARN", font=font(F_BOLD, 21), fill=GOLD_BRIGHT)
    label = f"STAKING IN SIMPLE ENGLISH   {idx + 1}/{len(SCENES)}"
    d.text((W - 90 - d.textlength(label, font=font(F_BOLD, 18)), 42), label,
           font=font(F_BOLD, 18), fill=MUTED)
    d.rectangle([90, 78, W - 90, 80], fill=(255, 255, 255, 36))
    d.text((90, 118), scene["kicker"], font=font(F_BOLD, 24), fill=accent)
    y = 158 - (1 - ease_out(t / 0.5)) * 26
    for line in scene["headline"]:
        d.text((88, y), line, font=font(F_BOLD, 56), fill=INK)
        y += 66
    y += 22
    for i, b in enumerate(scene["bullets"]):
        start = 0.55 + i * 0.65
        p = ease_back((t - start) / 0.45)
        if p <= 0:
            continue
        slide = (1 - ease_out((t - start) / 0.45)) * 70
        bx0, bx1 = 90 + slide, 750 + slide
        d.rounded_rectangle([bx0, y, bx1, y + 54], radius=14, fill=(255, 255, 255, 14),
                            outline=(255, 255, 255, 40), width=1)
        d.ellipse([118 + slide, y + 20, 133 + slide, y + 35], fill=accent)
        d.text((150 + slide, y + 12), b, font=font(F_REG, 26), fill=(235, 235, 238))
        y += 68
    # stage panel
    ox = (1 - ease_out(t / 0.55)) * 110
    d.rounded_rectangle([PANEL[0] + ox, PANEL[1], PANEL[2] + ox, PANEL[3]], radius=22,
                        fill=(255, 255, 255, 10), outline=(255, 255, 255, 36), width=2)
    draw_stage(d, idx, t, ox)
    # karaoke captions
    draw_karaoke(d, words, lines, t)
    # presenter avatar removed per request; voice + animation only
    d = ImageDraw.Draw(img, "RGBA")
    # scene fade-in
    if t < 0.22:
        a = int((1 - t / 0.22) * 160)
        d.rectangle([0, 0, W, H], fill=(0, 0, 0, a))
    return img


def main():
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="learn-video-v2-")
    print("workdir:", tmp)
    audios, scenes_words = asyncio.run(make_voice(tmp))
    durations = [probe_duration(ffmpeg, p) + 0.45 for p in audios]
    total = sum(durations)
    print("durations:", [round(x, 1) for x in durations], "total:", round(total, 1))
    print("words/scene:", [len(w) for w in scenes_words])
    all_amps = amps_for(ffmpeg, tmp, audios)

    wav = os.path.join(tmp, "voice.wav")
    inputs = []
    for p in audios:
        inputs += ["-i", p]
    filt = ";".join(f"[{i}:a]aresample=44100,apad=pad_dur={dur:.2f},atrim=0:{dur:.2f}[a{i}]"
                    for i, dur in enumerate(durations))
    filt += ";" + "".join(f"[a{i}]" for i in range(len(audios))) + f"concat=n={len(audios)}:v=0:a=1[out]"
    subprocess.run([ffmpeg, "-y", *inputs, "-filter_complex", filt, "-map", "[out]",
                    "-ac", "1", "-ar", "44100", wav], check=True, capture_output=True, text=True)

    prep = []
    for i, words in enumerate(scenes_words):
        if not words:
            ws = SCENES[i]["voice"].split()
            step = durations[i] / max(1, len(ws))
            words = [(w, k * step, step) for k, w in enumerate(ws)]
        prep.append((words, caption_lines(words)))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    proc = subprocess.Popen(
        [ffmpeg, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
         "-r", str(FPS), "-i", "-", "-i", wav, "-map", "0:v", "-map", "1:a",
         "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", OUT],
        stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    poster_done = False
    gt = 0.0
    smooth = 0.0
    try:
        for si, dur in enumerate(durations):
            words, lines = prep[si]
            frames = int(dur * FPS)
            for f in range(frames):
                t = f / FPS
                bi = min(len(all_amps[si]) - 1, int(t / 0.05)) if all_amps[si] else 0
                raw = all_amps[si][bi] if all_amps[si] else 0.0
                smooth = smooth * 0.55 + raw * 0.45
                frame = render(si, t, gt, words, lines, smooth)
                d = ImageDraw.Draw(frame, "RGBA")
                prog = gt / total
                d.rectangle([90, H - 22, W - 90, H - 15], fill=(255, 255, 255, 46))
                d.rectangle([90, H - 22, 90 + (W - 180) * prog, H - 15], fill=GOLD)
                if si == 0 and not poster_done and t > 1.4:
                    frame.save(POSTER, quality=90)
                    poster_done = True
                proc.stdin.write(frame.tobytes())
                gt += 1 / FPS
    finally:
        if proc.stdin:
            proc.stdin.close()
    proc.wait()
    if proc.returncode != 0:
        sys.exit(f"ffmpeg failed: {proc.returncode}")
    print("written:", OUT, os.path.getsize(OUT), "bytes")
    print("duration:", round(probe_duration(ffmpeg, OUT), 1), "s")


if __name__ == "__main__":
    main()
