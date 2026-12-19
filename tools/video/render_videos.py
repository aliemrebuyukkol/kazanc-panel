#!/usr/bin/env python3
"""
Rich Yet? / Zengin Oldun Mu? — App Store Preview (8 dil x iOS & macOS) + X.com Sarkastik Tanıtım Videosu (TR & EN) üreticisi.
Gerçek uygulama ekran görüntülerini (docs/*.png) piksel çarşı estetiği, kinetik sarkastik tipografi ve sentetik 8-bit ses ile birleştirir.
"""
import math
import os
import struct
import subprocess
import sys
import wave
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
OUT = ROOT / "dist" / "videos"

BG = (14, 37, 46)
CARD = (21, 50, 60)
RAISE = (30, 67, 80)
INK = (243, 241, 228)
INK2 = (169, 192, 193)
COIN = (255, 201, 74)
COIN_DARK = (42, 29, 5)
UP = (127, 220, 154)
ACCENTS = [(51, 140, 237), (231, 102, 36), (192, 107, 224), (242, 84, 91), (99, 91, 255), (0, 194, 255), (255, 194, 51), (61, 220, 151)]
SOURCES = ["App Store", "Unity Ads", "AdMob", "RevenueCat", "Stripe", "AppLovin MAX", "Lemon Squeezy", "Paddle"]

FONT_LATIN = "/System/Library/Fonts/SFNSRounded.ttf"
FONT_FALLBACK = "/System/Library/Fonts/HelveticaNeue.ttc"
FONT_JA = "/System/Library/Fonts/Hiragino Sans GB.ttc"
FONT_KO = "/System/Library/Fonts/AppleSDGothicNeo.ttc"

def get_font(lang, size):
    path = FONT_JA if lang == "ja" else FONT_KO if lang == "ko" else FONT_LATIN
    if not os.path.exists(path):
        path = FONT_FALLBACK
    return ImageFont.truetype(path, size)

def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3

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

def gen_audio(wav_path, duration, scene_dur, seed=0):
    sr = 44100
    n = int(sr * duration)
    notes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63, 293.66, 392.00]
    bass = [130.81, 130.81, 146.83, 196.00]
    frames = bytearray()
    for i in range(n):
        t = i / sr
        beat = int(t * 4)
        bt = (t * 4) - beat
        freq = notes[(beat + seed) % len(notes)]
        bfreq = bass[(beat // 2) % len(bass)]
        env = math.exp(-bt * 6.0)
        # Warm chiptune square-ish + triangle bass
        mel = (0.10 * env) * (1.0 if math.sin(2 * math.pi * freq * t) >= 0 else -1.0) * 0.5 + 0.08 * env * math.sin(2 * math.pi * freq * t)
        bs = 0.09 * math.sin(2 * math.pi * bfreq * t)
        # Coin chime at each scene change
        st = t % scene_dur
        coin = 0.0
        if st < 0.25:
            cf = 987.77 if st < 0.08 else 1318.51
            coin = 0.16 * math.exp(-st * 14.0) * math.sin(2 * math.pi * cf * st)
        fade = min(1.0, t / 0.4, (duration - t) / 0.6)
        s = max(-0.95, min(0.95, (mel + bs + coin) * fade))
        val = int(s * 32767)
        frames += struct.pack("<hh", val, val)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(frames)

def load_shot(name):
    p = DOCS / name
    if not p.exists():
        p = DOCS / name.replace("-tr", "-en")
    return Image.open(p).convert("RGB")

def draw_pixel_card(draw, box, fill=CARD, border=RAISE, px=6):
    x0, y0, x1, y1 = box
    draw.rectangle([x0 + px, y0, x1 - px, y1], fill=fill)
    draw.rectangle([x0, y0 + px, x1, y1 - px], fill=fill)
    draw.rectangle([x0 + px, y0, x1 - px, y0 + 3], fill=border)
    draw.rectangle([x0 + px, y1 - 3, x1 - px, y1], fill=(8, 22, 28))

def draw_badge_row(draw, cx, y, max_w, font, lang):
    pad_x, pad_y, gap = 16, 8, 10
    rows, cur, cur_w = [], [], 0
    for idx, name in enumerate(SOURCES):
        w = int(draw.textlength(name, font=font)) + pad_x * 2 + 16
        if cur and cur_w + gap + w > max_w:
            rows.append((cur, cur_w))
            cur, cur_w = [], 0
        cur.append((name, w, ACCENTS[idx % len(ACCENTS)]))
        cur_w += (gap if cur_w else 0) + w
    if cur:
        rows.append((cur, cur_w))
    cy = y
    for row, rw in rows:
        rx = cx - rw // 2
        for name, w, col in row:
            draw.rectangle([rx, cy, rx + w, cy + 38], fill=RAISE)
            draw.rectangle([rx + 10, cy + 13, rx + 22, cy + 25], fill=col)
            draw.text((rx + 30, cy + 8), name, font=font, fill=INK)
            rx += w + gap
        cy += 48

def draw_tip_cards(draw, cx, y, w, title_font, sub_font, tips):
    card_w = min(w, 720)
    x0 = cx - card_w // 2
    cy = y
    for title, price in tips:
        draw_pixel_card(draw, (x0, cy, x0 + card_w, cy + 72), fill=CARD, border=RAISE, px=6)
        draw.text((x0 + 24, cy + 20), title, font=title_font, fill=INK)
        pw = int(draw.textlength(price, font=title_font)) + 28
        px0 = x0 + card_w - pw - 18
        draw.rectangle([px0, cy + 14, px0 + pw, cy + 58], fill=COIN)
        draw.text((px0 + 14, cy + 20), price, font=title_font, fill=COIN_DARK)
        cy += 86

def render_video(out_mp4, width, height, fps, scenes, lang, tips):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    wav_path = out_mp4.with_suffix(".wav")
    total_dur = sum(s["dur"] for s in scenes)
    gen_audio(wav_path, total_dur, scenes[0]["dur"], seed=hash(lang) % 7)

    shots = {s["shot"]: load_shot(s["shot"]) for s in scenes if s.get("shot")}
    portrait = height > width
    f_tag = get_font(lang, 26 if portrait else 28)
    f_h1 = get_font(lang, 56 if portrait else 64)
    f_sub = get_font(lang, 32 if portrait else 36)
    f_chip = get_font(lang, 20 if portrait else 22)
    f_tip = get_font(lang, 26 if portrait else 28)

    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}", "-r", str(fps), "-i", "-",
        "-i", str(wav_path),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "20",
        "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
        "-movflags", "+faststart", "-shortest", str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for sc in scenes:
            n_frames = int(round(sc["dur"] * fps))
            img_src = shots.get(sc.get("shot"))
            for f in range(n_frames):
                t = f / max(1, n_frames - 1)
                e = ease_out(min(1.0, (f / fps) / 0.55))
                frame = Image.new("RGB", (width, height), BG)
                draw = ImageDraw.Draw(frame)

                # Subtle pixel grid horizon at bottom
                for gx in range(0, width, 48):
                    draw.line([(gx, height - 180), (gx, height)], fill=(20, 48, 58), width=1)
                for gy in range(height - 180, height, 48):
                    draw.line([(0, gy), (width, gy)], fill=(20, 48, 58), width=1)

                # Animated floating pixel coins in corners
                bob = int(math.sin((f / fps) * 5.0) * 8)
                for cx0, cy0 in [(70, 80 + bob), (width - 96, 100 - bob)]:
                    draw.rectangle([cx0, cy0, cx0 + 22, cy0 + 22], fill=COIN)
                    draw.rectangle([cx0 + 14, cy0 + 14, cx0 + 22, cy0 + 22], fill=(201, 138, 28))

                # Top badge / tag
                tag = sc["tag"]
                tw = int(draw.textlength(tag, font=f_tag)) + 36
                tx0 = (width - tw) // 2
                ty0 = int((96 if portrait else 48) - (1.0 - e) * 24)
                draw.rectangle([tx0, ty0, tx0 + tw, ty0 + 44], fill=COIN)
                draw.text((tx0 + 18, ty0 + 8), tag, font=f_tag, fill=COIN_DARK)

                # Headline
                y_cur = ty0 + (70 if portrait else 64)
                for line in wrap_text(draw, sc["title"], f_h1, width - (90 if portrait else 180)):
                    lw = draw.textlength(line, font=f_h1)
                    draw.text(((width - lw) / 2, y_cur), line, font=f_h1, fill=INK)
                    y_cur += 68 if portrait else 74

                # Subtitle
                y_cur += 12
                for line in wrap_text(draw, sc["sub"], f_sub, width - (100 if portrait else 220)):
                    lw = draw.textlength(line, font=f_sub)
                    draw.text(((width - lw) / 2, y_cur), line, font=f_sub, fill=INK2)
                    y_cur += 44 if portrait else 46

                # Visual body: either badges, tip cards, or real app screenshot with smooth zoom
                body_top = y_cur + (36 if portrait else 26)
                if sc.get("kind") == "sources":
                    draw_badge_row(draw, width // 2, body_top, width - 100, f_chip, lang)
                    body_top += 170 if portrait else 120
                if sc.get("kind") == "tips":
                    draw_tip_cards(draw, width // 2, body_top + 16, width - 110, f_tip, f_chip, tips)
                elif img_src is not None:
                    avail_w = width - (80 if portrait else 240)
                    avail_h = height - body_top - (90 if portrait else 54)
                    if avail_h > 140:
                        zoom = 1.0 + 0.04 * t
                        sw, sh = img_src.size
                        scale = min(avail_w / sw, avail_h / sh) * zoom
                        nw, nh = int(sw * scale), int(sh * scale)
                        resized = img_src.resize((nw, nh), Image.Resampling.LANCZOS)
                        # Crop to fit frame nicely
                        cw, ch = min(nw, avail_w), min(nh, avail_h)
                        left = (nw - cw) // 2
                        top = (nh - ch) // 2
                        cropped = resized.crop((left, top, left + cw, top + ch))
                        px = (width - cw) // 2
                        py = body_top + (avail_h - ch) // 2 + int((1.0 - e) * 30)
                        draw_pixel_card(draw, (px - 10, py - 10, px + cw + 10, py + ch + 10), fill=CARD, border=COIN, px=6)
                        frame.paste(cropped, (px, py))

                proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        ret = proc.wait()
        if ret != 0:
            raise RuntimeError(f"ffmpeg exited with {ret} for {out_mp4}")
    finally:
        if wav_path.exists():
            wav_path.unlink()

PREVIEW_COPY = {
    "tr": {
        "brand": "Zengin Oldun Mu?",
        "tips": [("Kuru Çay", "$1.99"), ("Gece Yarısı Döneri", "$4.99"), ("Apple Vergisi Desteği", "$9.99"), ("Yatın Çapası", "$24.99")],
        "shot_suffix": "tr",
        "scenes": [
            ("SPOILER: HENÜZ DEĞİL", "Zengin Oldun Mu?", "Her 3 dakikada bir konsolu yenilemeyi bırak.", "dukkan-tr.png", None),
            ("8 GELİR KAYNAĞI", "Hepsi Tek Çarşıda", "App Store, Unity, AdMob, RevenueCat, Stripe ve fazlası.", "ayarlar-tr.png", "sources"),
            ("GRAFİK & TAHMİN", "Ay Sonu Ne Gelir?", "7g ortalama, kümülatif görünüm ve en iyi gün vurgusu.", "defter-tr.png", None),
            ("DÜKKÂN DEFTERİ", "Sırala, Ara, Paylaş", "Ülke payları, CSV dışa aktarma ve tek tıkla özet kopyala.", "tarih-tr.png", None),
            ("iPHONE & MAC", "Her Yerde Canlı Veri", "Mac menü çubuğunda sessiz kasa, iPhone'da titreşimli altın.", "telefon-tr.png", None),
            ("%100 ÜCRETSİZ", "Abonelik Yok, Kilit Yok", "İstersen geliştiriciye gönüllü bahşiş kutusundan kahve ısmarla.", None, "tips"),
        ],
    },
    "en-US": {
        "brand": "Rich Yet?",
        "tips": [("Lukewarm Coffee", "$1.99"), ("Midnight Pizza", "$4.99"), ("Apple Tax Relief", "$9.99"), ("Yacht Anchor Fund", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("SPOILER: NOT YET", "Rich Yet?", "Stop refreshing consoles every 3 minutes for $0.00.", "dukkan-en.png", None),
            ("8 REVENUE SOURCES", "All In One Pixel Bazaar", "App Store, Unity, AdMob, RevenueCat, Stripe & more.", "ayarlar-en.png", "sources"),
            ("CHARTS & PACE", "Month-End Forecast", "7-day average, cumulative bars, and best-day highlights.", "defter-en.png", None),
            ("SHOP LEDGER", "Sort, Search, Copy", "Country shares, CSV export, and one-tap summary copy.", "tarih-en.png", None),
            ("iPHONE & MAC", "Live Data Everywhere", "Silent Mac menu bar till & haptic coin tapping on iOS.", "telefon-en.png", None),
            ("100% FREE FOREVER", "No Paywalls. No Subs.", "Optional tip jar if you want to fund the dev's coffee.", None, "tips"),
        ],
    },
    "de-DE": {
        "brand": "Schon Reich?",
        "tips": [("Lauwarmer Kaffee", "$1.99"), ("Mitternachts-Döner", "$4.99"), ("Apple-Steuer-Hilfe", "$9.99"), ("Yacht-Anker-Fonds", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("SPOILER: NOCH NICHT", "Schon Reich?", "Hör auf, alle 3 Minuten die Konsole neu zu laden.", "dukkan-en.png", None),
            ("8 EINNAHMEQUELLEN", "Alles Im Pixel-Basar", "App Store, Unity, AdMob, RevenueCat, Stripe & mehr.", "ayarlar-en.png", "sources"),
            ("CHARTS & PROGNOSE", "Monatsende-Schätzung", "7-Tage-Schnitt, kumulierte Balken & bester Tag.", "defter-en.png", None),
            ("LADENBUCH", "Sortieren & Kopieren", "Länderanteile, CSV-Export und Zusammenfassung.", "tarih-en.png", None),
            ("iPHONE & MAC", "Überall Live-Daten", "Mac-Menüleiste & haptisches Münzsammeln auf iOS.", "telefon-en.png", None),
            ("100% KOSTENLOS", "Keine Abos. Kein Limit.", "Optionales Trinkgeldglas für Kaffee.", None, "tips"),
        ],
    },
    "fr-FR": {
        "brand": "Déjà Riche ?",
        "tips": [("Café tiède", "$1.99"), ("Pizza de minuit", "$4.99"), ("Aide taxe Apple", "$9.99"), ("Ancre du yacht", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("SPOILER : PAS ENCORE", "Déjà Riche ?", "Arrêtez de rafraîchir la console toutes les 3 minutes.", "dukkan-en.png", None),
            ("8 SOURCES", "Tout Dans Un Bazar Pixel", "App Store, Unity, AdMob, RevenueCat, Stripe & plus.", "ayarlar-en.png", "sources"),
            ("GRAPHIQUES", "Prévision Fin De Mois", "Moyenne 7j, cumulé et meilleur jour mis en avant.", "defter-en.png", None),
            ("REGISTRE", "Trier, Chercher, Copier", "Part par pays, export CSV et résumé en un clic.", "tarih-en.png", None),
            ("iPHONE & MAC", "Données En Direct", "Barre des menus Mac & pièces haptiques sur iOS.", "telefon-en.png", None),
            ("100% GRATUIT", "Zéro Abonnement", "Bocal à pourboire facultatif pour le café du dev.", None, "tips"),
        ],
    },
    "es-ES": {
        "brand": "¿Ya Eres Rico?",
        "tips": [("Café tibio", "$1.99"), ("Pizza de medianoche", "$4.99"), ("Ayuda impuesto Apple", "$9.99"), ("Ancla del yate", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("SPOILER: AÚN NO", "¿Ya Eres Rico?", "Deja de recargar la consola cada 3 minutos.", "dukkan-en.png", None),
            ("8 FUENTES", "Todo En Un Bazar Pixel", "App Store, Unity, AdMob, RevenueCat, Stripe y más.", "ayarlar-en.png", "sources"),
            ("GRÁFICOS", "Estimación Del Mes", "Media de 7 días, acumulado y mejor día destacado.", "defter-en.png", None),
            ("LIBRO DE TIENDAS", "Ordena Y Exporta", "Cuota por país, CSV y resumen en un toque.", "tarih-en.png", None),
            ("iPHONE Y MAC", "Datos En Vivo", "Barra de menús Mac y monedas hápticas en iOS.", "telefon-en.png", None),
            ("100% GRATIS", "Sin Suscripciones", "Bote de propinas opcional si quieres invitar un café.", None, "tips"),
        ],
    },
    "pt-BR": {
        "brand": "Já Ficou Rico?",
        "tips": [("Café morno", "$1.99"), ("Pizza da madrugada", "$4.99"), ("Ajuda taxa Apple", "$9.99"), ("Âncora do iate", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("SPOILER: AINDA NÃO", "Já Ficou Rico?", "Pare de atualizar o console a cada 3 minutos.", "dukkan-en.png", None),
            ("8 FONTES", "Tudo Em Um Bazar Pixel", "App Store, Unity, AdMob, RevenueCat, Stripe e mais.", "ayarlar-en.png", "sources"),
            ("GRÁFICOS", "Previsão Do Mês", "Média de 7 dias, acumulado e destaque do melhor dia.", "defter-en.png", None),
            ("LIVRO DAS LOJAS", "Ordene E Exporte", "Fatia por país, CSV e resumo em um toque.", "tarih-en.png", None),
            ("iPHONE E MAC", "Dados Ao Vivo", "Barra de menus no Mac e moedas hápticas no iOS.", "telefon-en.png", None),
            ("100% GRÁTIS", "Sem Assinaturas", "Caixinha opcional para pagar um café ao dev.", None, "tips"),
        ],
    },
    "ja": {
        "brand": "もうお金持ち？",
        "tips": [("ぬるいコーヒー", "$1.99"), ("深夜のピザ", "$4.99"), ("Apple年会費の足し", "$9.99"), ("ヨットのイカリ基金", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("ネタバレ：まだです", "もうお金持ち？", "3分おきにコンソールを更新するのはやめよう。", "dukkan-en.png", None),
            ("8つの収益源", "ピクセル市場に集結", "App Store、Unity、AdMob、RevenueCat、Stripe他。", "ayarlar-en.png", "sources"),
            ("グラフと予測", "月末の収益を予測", "7日平均、累計表示、最高収益日のハイライト。", "defter-en.png", None),
            ("お店台帳", "検索・並び替え・出力", "国別比率、CSV保存、ワンタップで要約コピー。", "tarih-en.png", None),
            ("iPHONE & MAC", "どこでもライブ同期", "MacメニューバーとiOSの触覚コイン回収。", "telefon-en.png", None),
            ("ずっと完全無料", "サブスクなし・制限なし", "応援したい方向けに任意のチップ箱だけ用意。", None, "tips"),
        ],
    },
    "ko": {
        "brand": "부자 됐나요?",
        "tips": [("미지근한 커피", "$1.99"), ("야식 피자", "$4.99"), ("애플 연회비 보태기", "$9.99"), ("요트 닻 펀드", "$24.99")],
        "shot_suffix": "en",
        "scenes": [
            ("스포일러: 아직이요", "부자 됐나요?", "3분마다 콘솔 새로고침은 이제 그만.", "dukkan-en.png", None),
            ("8개 수익원", "하나의 픽셀 시장에", "App Store, Unity, AdMob, RevenueCat, Stripe 등.", "ayarlar-en.png", "sources"),
            ("차트 & 예상", "월말 수익 예측", "7일 평균, 누적 보기, 최고 수익일 하이라이트.", "defter-en.png", None),
            ("상점 장부", "정렬, 검색, 복사", "국가 비중, CSV 저장, 원탭 요약 복사.", "tarih-en.png", None),
            ("iPHONE & MAC", "어디서나 실시간", "Mac 메뉴 막대 금고 & iOS 햅틱 코인 수금.", "telefon-en.png", None),
            ("평생 100% 무료", "구독 없음, 잠금 없음", "개발자 커피를 응원할 선택적 팁 통만 있습니다.", None, "tips"),
        ],
    },
}

X_PROMO = {
    "tr": {
        "tips": PREVIEW_COPY["tr"]["tips"],
        "scenes": [
            ("BAĞIMSIZ GELİŞTİRİCİ GERÇEĞİ", "Her 3 dakikada bir konsolu yenileyip", "$0.00 görmekten yoruldun mu?", "dukkan-tr.png", None),
            ("KARŞINDA: ZENGİN OLDUN MU?", "Spoiler: Muhtemelen henüz değil.", "Ama en azından indirmelerin vapurla gelen piksel müşterilere dönüşüyor.", "dukkan-tr.png", None),
            ("8 PLATFORM TEK EKRANDA", "8 ayrı sekmede depresyona girmeye son.", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon Squeezy, Paddle.", "ayarlar-tr.png", "sources"),
            ("GRAFİKLER & TEMPO TAHMİNİ", "Bu hızla ay sonu ne gelir?", "Sütun, 7g ortalama, kümülatif görünüm ve en iyi/en düşük gün vurgusu.", "defter-tr.png", None),
            ("DÜKKÂN DEFTERİ & PAYLAŞIM", "Arama, sıralama, ülke payı ve CSV.", "Tek tıkla dönem özetini kopyala — X'te paylaşmaya hazır.", "tarih-tr.png", None),
            ("SUNUCU YOK, TAKİP YOK", "Anahtarların sadece kendi cihazında.", "Üçüncü parti sunucumuz bile yok — çünkü sunucu parası yok.", "rehber-tr.png", None),
            ("iPHONE + MAC TAM ENTEGRASYON", "Mac menü çubuğunda sessiz kasa.", "iPhone'da paraları toplarken titreşimli 8-bit keyfi.", "menu-tr.png", None),
            ("%100 ÜCRETSİZ + BAHŞİŞ KUTUSU", "Abonelik yok. Kilitli özellik yok.", "Sadece geliştiricinin kahvesi biterse diye şuraya bir bahşiş kutusu koyduk.", None, "tips"),
            ("APP STORE'DA ÜCRETSİZ", "Zengin Oldun Mu?", "iPhone ve Mac için şimdi ücretsiz indir. (Yat dahil değildir.)", "telefon-tr.png", None),
        ],
    },
    "en": {
        "tips": PREVIEW_COPY["en-US"]["tips"],
        "scenes": [
            ("INDIE DEV REALITY CHECK", "Tired of refreshing consoles every 3 minutes", "just to admire a majestic $0.00?", "dukkan-en.png", None),
            ("MEET: RICH YET?", "Spoiler: Probably not yet.", "At least every download now arrives by ferry as a pixel customer.", "dukkan-en.png", None),
            ("8 SOURCES, ONE BAZAAR", "Stop opening 8 tabs to feel sad.", "App Store, Unity, AdMob, RevenueCat, Stripe, AppLovin, Lemon Squeezy, Paddle.", "ayarlar-en.png", "sources"),
            ("CHARTS & PACE FORECAST", "Will this pay for rent or a yacht?", "Stacked bars, 7-day average, cumulative mode & month-end estimate.", "defter-en.png", None),
            ("SHOP LEDGER & ONE-TAP COPY", "Search, sort, country shares & CSV.", "Copy your period summary in one tap — ready for X.", "tarih-en.png", None),
            ("ZERO SERVERS, 100% KEYCHAIN", "Your keys never leave your device.", "We don't even have a backend server — mostly because servers cost money.", "rehber-en.png", None),
            ("iPHONE + MAC MENU BAR", "Quiet till in your Mac menu bar.", "Haptic coin collecting on iPhone. Live data everywhere.", "menu-en.png", None),
            ("FREE FOREVER + TIP JAR", "No subscriptions. No paywalls.", "We just left an optional tip jar in case the dev runs out of coffee.", None, "tips"),
            ("FREE ON THE APP STORE", "Rich Yet?", "Download free for iPhone & Mac. (Yacht not included.)", "telefon-en.png", None),
        ],
    },
}

def main():
    only = set(sys.argv[1:])
    # 1. App Store Previews (8 locales x iOS 886x1920 + macOS 1920x1080, 24s @ 30fps)
    for locale, data in PREVIEW_COPY.items():
        if only and locale not in only and "appstore" not in only:
            continue
        lang = locale.split("-")[0] if locale != "pt-BR" else "pt-BR"
        scenes = [{"tag": t, "title": h, "sub": s, "shot": sh, "kind": k, "dur": 4.0} for (t, h, s, sh, k) in data["scenes"]]
        ldir = OUT / "appstore" / locale
        render_video(ldir / "ios-preview.mp4", 886, 1920, 30, scenes, lang, data["tips"])
        print(f"OK {ldir / 'ios-preview.mp4'}", flush=True)
        render_video(ldir / "macos-preview.mp4", 1920, 1080, 30, scenes, lang, data["tips"])
        print(f"OK {ldir / 'macos-preview.mp4'}", flush=True)

    # 2. X.com Sarcastic Promo Videos (TR & EN, 1920x1080, 54s @ 30fps)
    for code, data in X_PROMO.items():
        if only and f"x-{code}" not in only and "x" not in only:
            continue
        scenes = [{"tag": t, "title": h, "sub": s, "shot": sh, "kind": k, "dur": 6.0} for (t, h, s, sh, k) in data["scenes"]]
        out = OUT / f"x-promo-{code}.mp4"
        render_video(out, 1920, 1080, 30, scenes, code, data["tips"])
        print(f"OK {out}", flush=True)

if __name__ == "__main__":
    main()
