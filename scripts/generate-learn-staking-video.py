"""Generate the 60s simple-English staking explainer for /learn.

Slides (Pillow) + slow zoom -> raw frames to ffmpeg (imageio-ffmpeg binary),
voice per scene via edge-tts. Output: public/video/learn-staking-explainer.mp4
Run: python scripts/generate-learn-staking-video.py
"""
import asyncio
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "video", "learn-staking-explainer.mp4")
POSTER = os.path.join(ROOT, "public", "video", "learn-staking-explainer-poster.jpg")
W, H, FPS = 1280, 720, 20
BG, GOLD, GOLD_BRIGHT, INK, MUTED, RED = (
    (6, 6, 7), (212, 175, 55), (230, 196, 85), (255, 255, 255),
    (180, 180, 185), (248, 113, 113),
)
F_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
F_REG = r"C:\Windows\Fonts\arial.ttf"

SCENES = [
    dict(kicker="MULOCOIN LEARN - ABOUT 1 MINUTE", accent=GOLD,
         headline=["Understand staking", "before you sign"],
         bullets=["Simple English, no hype", "No APY. No promised profit"],
         voice="Before you stake SOL, watch this first minute. "
               "Understand staking, before you sign."),
    dict(kicker="1 - WHAT IS STAKING?", accent=GOLD,
         headline=["You lock SOL to help", "the network"],
         bullets=["SOL is the coin of Solana", "You help keep Solana safe and working"],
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
         bullets=["Native: direct, slower to exit",
                  "Liquid: get mSOL or JitoSOL, a token you can trade",
                  "That token's price can differ from SOL"],
         voice="There are two simple types. Native staking is direct, but exiting can take time. "
               "Liquid staking gives you a token, like mSOL or JitoSOL, that you can trade."),
    dict(kicker="5 - EXITING TAKES TIME", accent=GOLD,
         headline=["Unstaking can take", "waiting time"],
         bullets=["Waiting time is called epochs", "A fast exit may cost extra"],
         voice="When you unstake, there can be a waiting time. This is called epochs. "
               "A fast exit can cost extra."),
    dict(kicker="6 - PLEASE REMEMBER THE RISKS", accent=RED,
         headline=["There is", "no sure profit"],
         bullets=["Price can fall - validator can perform badly",
                  "A contract can fail",
                  "A liquid token can trade below SOL"],
         voice="Please remember the risks. The price can fall. A validator can perform badly. "
               "A contract can fail. A liquid token price can differ from SOL. There is no sure profit."),
    dict(kicker="START HERE", accent=GOLD,
         headline=["Learn first.", "Sign later."],
         bullets=["Read the short guides below", "mulocoin.online/learn"],
         voice="Learn first. Sign later. Read the short guides at mulocoin dot online slash learn."),
]


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, max_w):
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def slide(scene, idx, total):
    img = Image.new("RGB", (W, H), BG)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W // 2 - 520, -420, W // 2 + 520, 340], fill=(212, 175, 55, 70))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(90))).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")
    accent = scene["accent"]
    # header
    d.text((90, 38), "M U L O C O I N  -  LEARN", font=font(F_BOLD, 21), fill=GOLD_BRIGHT)
    label = f"STAKING IN SIMPLE ENGLISH   {idx + 1}/{total}"
    d.text((W - 90 - d.textlength(label, font=font(F_BOLD, 18)), 42), label,
           font=font(F_BOLD, 18), fill=MUTED)
    d.rectangle([90, 78, W - 90, 80], fill=(255, 255, 255, 36))
    # kicker + headline
    d.text((90, 118), scene["kicker"], font=font(F_BOLD, 24), fill=accent)
    y = 158
    for line in scene["headline"]:
        d.text((88, y), line, font=font(F_BOLD, 66), fill=INK)
        y += 76
    # bullets in glass cards
    y += 18
    for b in scene["bullets"]:
        d.rounded_rectangle([90, y, W - 90, y + 58], radius=14,
                            fill=(255, 255, 255, 13), outline=(255, 255, 255, 38), width=1)
        d.ellipse([118, y + 21, 134, y + 37], fill=accent)
        d.text((152, y + 13), b, font=font(F_REG, 29), fill=(235, 235, 238))
        y += 72
    # caption bar (exact spoken words)
    cap_h = 86
    d.rounded_rectangle([90, H - 126, W - 90, H - 126 + cap_h], radius=14, fill=(0, 0, 0, 165))
    cy = H - 126 + 14
    for line in wrap(d, scene["voice"], font(F_REG, 25), W - 230)[:2]:
        d.text((115, cy), line, font=font(F_REG, 25), fill=INK)
        cy += 32
    return img


def probe_duration(ffmpeg, path):
    out = subprocess.run([ffmpeg, "-i", path], capture_output=True, text=True).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", out)
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


async def make_voice(tmp):
    """Neural human-like voice via edge-tts (en-US-AriaNeural).

    ThreadedResolver is forced: aiohttp's default aiodns/c-ares resolver
    fails on this machine ('Could not contact DNS servers') while the
    system resolver works fine.
    """
    import aiohttp
    import edge_tts

    paths = []
    connector = aiohttp.TCPConnector(resolver=aiohttp.ThreadedResolver())
    try:
        for i, s in enumerate(SCENES):
            p = os.path.join(tmp, f"scene{i}.mp3")
            await edge_tts.Communicate(
                s["voice"], "en-US-AriaNeural", rate="+5%", connector=connector
            ).save(p)
            paths.append(p)
    finally:
        await connector.close()
    return paths


def main():
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    tmp = tempfile.mkdtemp(prefix="learn-video-")
    print("workdir:", tmp)
    audios = asyncio.run(make_voice(tmp))
    durations = [probe_duration(ffmpeg, p) + 0.5 for p in audios]
    total = sum(durations)
    print("scene durations:", [round(d, 1) for d in durations], "total:", round(total, 1))

    slides = [slide(s, i, len(SCENES)) for i, s in enumerate(SCENES)]
    slides[0].save(POSTER, quality=90)

    # audio: pad each scene to its slide duration, then concat
    wav = os.path.join(tmp, "voice.wav")
    inputs = []
    for p in audios:
        inputs += ["-i", p]
    filt = ";".join(
        f"[{i}:a]aresample=44100,apad=pad_dur={dur:.2f},atrim=0:{dur:.2f}[a{i}]"
        for i, dur in enumerate(durations))
    filt += ";" + "".join(f"[a{i}]" for i in range(len(audios))) + f"concat=n={len(audios)}:v=0:a=1[out]"
    subprocess.run([ffmpeg, "-y", *inputs, "-filter_complex", filt,
                    "-map", "[out]", "-ac", "1", "-ar", "44100", wav], check=True,
                   capture_output=True, text=True)

    # video: stream zoomed frames into ffmpeg, mux voice
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    proc = subprocess.Popen(
        [ffmpeg, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
         "-r", str(FPS), "-i", "-", "-i", wav, "-map", "0:v", "-map", "1:a",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", OUT],
        stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    elapsed, n = 0.0, len(SCENES)
    try:
        for si, (img, dur) in enumerate(zip(slides, durations)):
            frames = int(dur * FPS)
            for f in range(frames):
                t = f / max(frames - 1, 1)
                z = 1.0 + 0.06 * t
                cw, ch = int(W / z), int(H / z)
                frame = img.crop(((W - cw) // 2, (H - ch) // 2,
                                  (W - cw) // 2 + cw, (H - ch) // 2 + ch)).resize((W, H), Image.LANCZOS)
                dr = ImageDraw.Draw(frame, "RGBA")
                prog = (elapsed + f / FPS) / total
                dr.rectangle([90, H - 22, W - 90, H - 15], fill=(255, 255, 255, 46))
                dr.rectangle([90, H - 22, 90 + (W - 180) * prog, H - 15], fill=GOLD)
                if f < 6:
                    frame = frame.point(lambda v, a=f: int(v * (a + 1) / 7))
                proc.stdin.write(frame.tobytes())
            elapsed += dur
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
