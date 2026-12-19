#!/usr/bin/env python3
"""
Gerçek canlı Chrome kliplerini (kepenk açılması, vapur yanaşması, müşteriler,
zıplayan altınlar, kasaya uçan paralar, grafik modları, 8 platform ve bahşiş kutusu)
sarkastik başlık katmanları ve 8-bit ses ile birleştirerek:
- 8 dil x iOS (886x1920) & macOS (1920x1080) App Store Preview videoları (~20s)
- TR & EN X.com sarkastik tanıtım videoları (1920x1080, ~24s yüksek tempo)
- App Review kullanım videosu (review-assets/ios-review-usage-video.mp4)
üretir.
"""
import math
import os
import struct
import subprocess
import tempfile
import wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "dist" / "videos" / "raw"
OUT = ROOT / "dist" / "videos"
REVIEW = ROOT / "review-assets"

BG = (14, 37, 46)
CARD = (21, 50, 60)
INK = (243, 241, 228)
INK2 = (169, 192, 193)
COIN = (255, 201, 74)
COIN_DARK = (42, 29, 5)

FONT_LATIN = "/System/Library/Fonts/SFNSRounded.ttf"
FONT_FALLBACK = "/System/Library/Fonts/HelveticaNeue.ttc"
FONT_JA = "/System/Library/Fonts/Hiragino Sans GB.ttc"
FONT_KO = "/System/Library/Fonts/AppleSDGothicNeo.ttc"

def get_font(lang, size):
    p = FONT_JA if lang == "ja" else FONT_KO if lang == "ko" else FONT_LATIN
    if not os.path.exists(p):
        p = FONT_FALLBACK
    return ImageFont.truetype(p, size)

def wrap_text(draw, text, font, max_w):
    words = text.split(" ") if " " in text else list(text)
    sep = " " if " " in text else ""
    lines, cur = [], ""
    for w in words:
        cand = (cur + sep + w).strip() if sep else cur + w
        if draw.textlength(cand, font=font) <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines

def gen_audio(wav_path, duration, cues):
    sr = 44100
    n = int(sr * duration)
    notes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63, 293.66, 392.00]
    bass = [130.81, 130.81, 146.83, 196.00]
    frames = bytearray()
    for i in range(n):
        t = i / sr
        beat = int(t * 4)
        bt = (t * 4) - beat
        freq = notes[beat % len(notes)]
        bfreq = bass[(beat // 2) % len(bass)]
        env = math.exp(-bt * 6.0)
        mel = (0.09 * env) * (1.0 if math.sin(2 * math.pi * freq * t) >= 0 else -1.0) * 0.45 + 0.08 * env * math.sin(2 * math.pi * freq * t)
        bs = 0.08 * math.sin(2 * math.pi * bfreq * t)
        coin = 0.0
        for ct in cues:
            dt = t - ct
            if 0.0 <= dt < 0.28:
                cf = 987.77 if dt < 0.08 else 1318.51
                coin += 0.22 * math.exp(-dt * 12.0) * math.sin(2 * math.pi * cf * dt)
        fade = min(1.0, t / 0.35, (duration - t) / 0.5)
        val = int(max(-0.95, min(0.95, (mel + bs + coin) * fade)) * 32767)
        frames += struct.pack("<hh", val, val)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(frames)

def make_overlay(png_path, width, height, lang, tag, title, sub):
    portrait = height > width
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    hdr_h = 330 if portrait else 210
    draw.rectangle([0, 0, width, hdr_h], fill=(*BG, 255))
    draw.rectangle([0, hdr_h - 4, width, hdr_h], fill=(*COIN, 255))

    f_tag = get_font(lang, 24 if portrait else 24)
    f_h1 = get_font(lang, 48 if portrait else 52)
    f_sub = get_font(lang, 28 if portrait else 28)

    tw = int(draw.textlength(tag, font=f_tag)) + 32
    tx0 = (width - tw) // 2
    ty0 = 36 if portrait else 20
    draw.rectangle([tx0, ty0, tx0 + tw, ty0 + 40], fill=(*COIN, 255))
    draw.text((tx0 + 16, ty0 + 6), tag, font=f_tag, fill=(*COIN_DARK, 255))

    y = ty0 + (54 if portrait else 48)
    for line in wrap_text(draw, title, f_h1, width - 80)[:2]:
        lw = draw.textlength(line, font=f_h1)
        draw.text(((width - lw) / 2, y), line, font=f_h1, fill=(*INK, 255))
        y += 56 if portrait else 58

    y += 6
    for line in wrap_text(draw, sub, f_sub, width - 90)[:2]:
        lw = draw.textlength(line, font=f_sub)
        draw.text(((width - lw) / 2, y), line, font=f_sub, fill=(*INK2, 255))
        y += 36

    img.save(png_path)
    return hdr_h

def compose(out_mp4, width, height, lang, raw_prefix, scenes):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="kp-comp-") as td:
        td = Path(td)
        seg_files = []
        cues = []
        t_acc = 0.0
        for idx, (clip_name, dur, tag, title, sub, extra_cues) in enumerate(scenes):
            raw_mp4 = RAW / f"{raw_prefix}-{clip_name}.mp4"
            ov_png = td / f"ov_{idx}.png"
            hdr_h = make_overlay(ov_png, width, height, lang, tag, title, sub)
            body_h = height - hdr_h
            seg = td / f"seg_{idx}.mp4"
            # Canlı videoyu başlık altındaki alana oranını bozmadan sığdır + koyu arka plan + üst başlık katmanı
            fc = (
                f"color=c=#0e252e:s={width}x{height}:r=30:d={dur}[bg];"
                f"[0:v]trim=duration={dur},setpts=PTS-STARTPTS,"
                f"scale={width - 36}:{body_h - 24}:force_original_aspect_ratio=decrease,"
                f"fps=30[vid];"
                f"[bg][vid]overlay=(W-w)/2:{hdr_h}+({body_h}-h)/2[base];"
                f"[base][1:v]overlay=0:0[out]"
            )
            r = subprocess.run([
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(raw_mp4), "-i", str(ov_png),
                "-filter_complex", fc, "-map", "[out]",
                "-t", str(dur), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-preset", "veryfast", "-crf", "20", str(seg),
            ])
            if r.returncode != 0:
                raise RuntimeError(f"Segment failed: {raw_mp4}")
            seg_files.append(seg)
            cues.append(t_acc + 0.05)
            for ec in extra_cues:
                cues.append(t_acc + ec)
            t_acc += dur

        concat_txt = td / "list.txt"
        concat_txt.write_text("\n".join(f"file '{p}'" for p in seg_files))
        wav = td / "audio.wav"
        gen_audio(wav, t_acc, cues)

        r = subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_txt),
            "-i", str(wav),
            "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
            "-movflags", "+faststart", "-shortest", str(out_mp4),
        ])
        if r.returncode != 0:
            raise RuntimeError(f"Final mux failed: {out_mp4}")
    print(f"OK {out_mp4.relative_to(ROOT)} ({t_acc:.1f}s)", flush=True)

COPY = {
    "tr": [
        ("01-bazaar", 5.2, "KEPENK AÇILIYOR • VAPUR YANAŞIYOR", "Zengin Oldun Mu?", "Kepenk açılır, vapur gelir, müşteriler dükkânına yürür.", [2.5, 4.2]),
        ("02-collect", 3.8, "ALTINLARI TOPLA", "Tıkla, Kasaya Uçsun!", "Zıplayan altınları tek tek veya hepsini bir arada topla.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "GRAFİK & AY SONU TAHMİNİ", "7g Ortalama & Kümülatif", "Sütun, hareketli ortalama, kümülatif ve dükkân defteri.", []),
        ("04-shop-settings", 4.2, "8 PLATFORM TEK EKRANDA", "Dükkân Detayı & Ayarlar", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "%100 ÜCRETSİZ • BAHŞİŞ KUTUSU", "Abonelik Yok, Kilit Yok", "İstersen geliştiriciye gönüllü kahve ısmarla.", [0.6]),
    ],
    "en-US": [
        ("01-bazaar", 5.2, "SHUTTERS UP • FERRY ARRIVING", "Rich Yet?", "Shutters open, the ferry docks, pixel customers rush in.", [2.5, 4.2]),
        ("02-collect", 3.8, "TAP TO COLLECT COINS", "Watch Coins Fly To The Till!", "Tap bouncing coins one by one or collect them all at once.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "CHARTS & MONTH-END PACE", "7d Average & Cumulative", "Stacked bars, moving average, cumulative mode & ledger.", []),
        ("04-shop-settings", 4.2, "8 SOURCES IN ONE BAZAAR", "Shop Details & 8 APIs", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "100% FREE • OPTIONAL TIP JAR", "No Subs. No Paywalls.", "Only a tip jar in case the indie dev runs out of coffee.", [0.6]),
    ],
    "de-DE": [
        ("01-bazaar", 5.2, "ROLLLÄDEN AUF • FÄHRE LEGT AN", "Schon Reich?", "Läden öffnen, Kunden strömen von der Fähre in deinen Basar.", [2.5, 4.2]),
        ("02-collect", 3.8, "MÜNZEN EINSAMMELN", "Klick — Ab In Die Kasse!", "Sammle hüpfende Goldmünzen einzeln oder alle auf einmal.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "CHARTS & PROGNOSE", "7T-Schnitt & Kumuliert", "Balken, Durchschnitt, kumulierte Ansicht & Ladenbuch.", []),
        ("04-shop-settings", 4.2, "8 EINNAHMEQUELLEN", "Shop-Details & 8 APIs", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "100% KOSTENLOS • TRINKGELDGLAS", "Keine Abos. Kein Limit.", "Nur ein freiwilliges Trinkgeldglas für Kaffee.", [0.6]),
    ],
    "fr-FR": [
        ("01-bazaar", 5.2, "RIDEAUX OUVERTS • FERRY À QUAI", "Déjà Riche ?", "Les boutiques s’ouvrent, les clients débarquent du ferry.", [2.5, 4.2]),
        ("02-collect", 3.8, "RÉCOLTEZ VOS PIÈCES", "Directement Dans La Caisse !", "Touchez les pièces bondissantes ou récoltez tout d’un coup.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "GRAPHIQUES & PRÉVISION", "Moyenne 7j & Cumulé", "Barres, moyenne mobile, cumul et registre des boutiques.", []),
        ("04-shop-settings", 4.2, "8 SOURCES DE REVENUS", "Détails & 8 Plateformes", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "100% GRATUIT • POURBOIRE", "Zéro Abonnement", "Un bocal à pourboire facultatif pour le café du dev.", [0.6]),
    ],
    "es-ES": [
        ("01-bazaar", 5.2, "PERSIANAS ARRIBA • LLEGA EL FERRY", "¿Ya Eres Rico?", "Se abren las tiendas, llegan clientes en ferry y saltan monedas.", [2.5, 4.2]),
        ("02-collect", 3.8, "RECOGE LAS MONEDAS", "¡Vuelan A Tu Caja!", "Toca cada moneda o recógelas todas de una vez.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "GRÁFICOS Y ESTIMACIÓN", "Media 7d Y Acumulado", "Barras, media móvil, acumulado y libro de tiendas.", []),
        ("04-shop-settings", 4.2, "8 FUENTES EN UN BAZAR", "Detalle Y 8 Plataformas", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "100% GRATIS • PROPINA OPCIONAL", "Sin Suscripciones", "Solo un bote de propinas por si falta café.", [0.6]),
    ],
    "pt-BR": [
        ("01-bazaar", 5.2, "PORTAS ABERTAS • BARCA CHEGANDO", "Já Ficou Rico?", "As lojas abrem, clientes descem da barca e moedas pulam.", [2.5, 4.2]),
        ("02-collect", 3.8, "COLETE AS MOEDAS", "Voam Direto Pro Caixa!", "Toque nas moedas pulando ou colete tudo de uma vez.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "GRÁFICOS E PREVISÃO", "Média 7d E Acumulado", "Barras, média móvel, acumulado e livro das lojas.", []),
        ("04-shop-settings", 4.2, "8 FONTES NO MESMO BAZAR", "Detalhes E 8 Plataformas", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "100% GRÁTIS • CAIXINHA OPCIONAL", "Sem Assinaturas", "Apenas uma caixinha caso acabe o café do dev.", [0.6]),
    ],
    "ja": [
        ("01-bazaar", 5.2, "シャッター開店・フェリー到着", "もうお金持ち？", "お店が開き、フェリーから来たお客さんが収益を運ぶ。", [2.5, 4.2]),
        ("02-collect", 3.8, "コインをタップして回収", "レジへ飛んでいく！", "跳ねるコインを1つずつ、またはまとめて回収。", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "グラフと月末予測", "7日平均・累計表示", "棒グラフ、移動平均、累計モードとお店台帳。", []),
        ("04-shop-settings", 4.2, "8つの収益源を一元化", "詳細と8プラットフォーム", "App Store、Unity、AdMob、RevenueCat、Stripe他。", []),
        ("05-tips", 2.6, "完全無料・任意のチップ箱", "サブスクなし・制限なし", "開発者のコーヒー代を応援したい方向けのチップ箱。", [0.6]),
    ],
    "ko": [
        ("01-bazaar", 5.2, "셔터 오픈 • 페리 도착", "부자 됐나요?", "상점 문이 열리고 페리에서 내린 고객들이 수익을 가져옵니다.", [2.5, 4.2]),
        ("02-collect", 3.8, "코인 탭하여 수금", "금고로 날아가는 코인!", "통통 튀는 코인을 하나씩 또는 한 번에 수금하세요.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "차트 & 월말 예상", "7일 평균 & 누적 보기", "막대, 이동 평균, 누적 모드와 상점 장부.", []),
        ("04-shop-settings", 4.2, "8개 수익원 통합", "상세 정보 & 8개 플랫폼", "App Store, Unity, AdMob, RevenueCat, Stripe 등.", []),
        ("05-tips", 2.6, "평생 100% 무료 • 팁 통", "구독 없음, 잠금 없음", "개발자 커피를 응원할 선택적 팁 통만 있습니다.", [0.6]),
    ],
}

def main():
    for locale, scenes in COPY.items():
        lang = locale.split("-")[0] if locale != "pt-BR" else "pt-BR"
        raw_lang = "tr" if locale == "tr" else "en"
        ldir = OUT / "appstore" / locale
        compose(ldir / "ios-preview.mp4", 886, 1920, lang, f"ios-{raw_lang}", scenes)
        compose(ldir / "macos-preview.mp4", 1920, 1080, lang, f"desktop-{raw_lang}", scenes)

    # X.com Sarkastik Tanıtım Videoları (TR & EN) — Canlı kepenk, vapur, müşteri, altın toplama, grafik, 8 platform, bahşiş kutusu!
    compose(OUT / "x-promo-tr.mp4", 1920, 1080, "tr", "desktop-tr", [
        ("01-bazaar", 5.2, "SPOILER: HENÜZ ZENGİN DEĞİLSİN", "Her 3 dk’da $0.00 yenilemeye son!", "Kepenk açılır, vapur yanaşır, piksel müşteriler dükkânına yürür.", [2.5, 4.2]),
        ("02-collect", 3.8, "ALTINLARI TOPLA", "Tıkla, Paralar Kasaya Uçsun!", "Zıplayan kazançları tek tek veya hepsini tek dokunuşla kasaya al.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "GRAFİKLER & AY SONU TAHMİNİ", "Kira mı çıkar, yat mı?", "Sütun, 7g ortalama, kümülatif görünüm ve aranabilir dükkân defteri.", []),
        ("04-shop-settings", 4.2, "8 PLATFORM • SIFIR SUNUCU", "8 ayrı sekmede depresyona son.", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "%100 ÜCRETSİZ • BAHŞİŞ KUTUSU", "Abonelik yok. Paywall yok.", "Sadece geliştiricinin kahvesi biterse diye şuraya bir bahşiş kutusu koyduk.", [0.6]),
    ])
    compose(OUT / "x-promo-en.mp4", 1920, 1080, "en", "desktop-en", [
        ("01-bazaar", 5.2, "SPOILER: NOT RICH YET", "Stop refreshing $0.00 every 3 mins.", "Shutters open, the ferry docks, pixel customers rush into your shops.", [2.5, 4.2]),
        ("02-collect", 3.8, "COLLECT YOUR COINS", "Tap & Watch Coins Fly To The Till!", "Collect bouncing earnings one by one or sweep the whole bazaar.", [0.5, 1.2, 1.9, 2.2]),
        ("03-charts", 4.2, "CHARTS & MONTH-END PACE", "Rent money or yacht money?", "Stacked bars, 7d average, cumulative view & searchable shop ledger.", []),
        ("04-shop-settings", 4.2, "8 PLATFORMS • ZERO SERVERS", "Stop opening 8 tabs to feel sad.", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon, Paddle.", []),
        ("05-tips", 2.6, "FREE FOREVER • OPTIONAL TIP JAR", "No subscriptions. No paywalls.", "We just left an optional tip jar in case the dev runs out of coffee.", [0.6]),
    ])

    # App Review Kullanım Videosu (/oruspu-asuman zorunluluğu)
    compose(REVIEW / "ios-review-usage-video.mp4", 886, 1920, "en", "ios-en", COPY["en-US"])

if __name__ == "__main__":
    main()
