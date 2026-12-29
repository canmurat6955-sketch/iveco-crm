"""Reklam videolarının (reklam_*) tonlamalı spiker seslerini Gemini TTS ile üretir.
Anahtar: GEMINI_API_KEY ortam değişkeni ya da backend/.env içindeki GEMINI_API_KEY satırı.
Anahtar yoksa canlı CRM'in /api/agents/tts ucu kullanılır (anahtar sunucuda kalır):
CRM_TOKEN_FILE=<giriş token dosyası> python frontend/scripts/ad_voice_gemini.py
Çalıştır: python frontend/scripts/ad_voice_gemini.py [senaryo_id ...]
Metinler ve okunuşlar guide_video_voice.py'deki T tablosundan alınır ("görünen|okunan").
Çıktı: public/audio/wa-scenarios/<id>_<n>.wav + guideVideoVoice.json (ext=wav, kelime zamanları tahmini)."""
import base64, json, os, re, struct, sys, time, urllib.request, urllib.error

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public/audio/wa-scenarios")
JSON = os.path.join(ROOT, "src/pages/Discovery/components/guideVideoVoice.json")
MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
VOICE = os.environ.get("GEMINI_TTS_VOICE", "Charon")  # tok, güven veren erkek sesi
RATE = 24000

STYLE = ("Aşağıdaki cümleyi bir IVECO ticari araç reklamı için Türkçe seslendir. "
         "Doğal, sıcak ve güven veren bir erkek sesi kullan; abartılı spiker tonu olmasın. "
         "Anlamlı kelimeleri hafifçe vurgula, cümle sonunu kendinden emin bitir. "
         "Sadece cümleyi oku, başka bir şey söyleme:\n")

PH = [("KDV'yi", "Kaa De Veyi"), ("KDV’yi", "Kaa De Veyi"), ("KDV", "Kaa De Ve"),
      ("Üstyapı", "Üst yapı"), ("üstyapı", "üst yapı"), ("TraXon", "Trakson"),
      ("şasi", "şa si"), ("Şasi", "Şa si"), ("ERC", "E R C"),
      ("IVECO", "İveko"), ("Daily", "Deyli"), ("Eurocargo", "Yurokargo"), ("S-Way", "Es Vey"),
      ("T-Way", "Ti Vey"), ("WhatsApp", "Vatsap")]


def load_key():
    k = os.environ.get("GEMINI_API_KEY", "").strip()
    if k:
        return k
    env = os.path.join(ROOT, "..", "backend", ".env")
    if os.path.exists(env):
        for line in open(env, encoding="utf-8"):
            m = re.match(r"\s*GEMINI_API_KEY\s*=\s*(.+)", line)
            if m:
                return m.group(1).strip().strip('"').strip("'")
    return None


def load_texts():
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "guide_video_voice.py"), encoding="utf-8").read()
    block = src.split("T={", 1)[1].split("\n}\n", 1)[0]
    ns = {}
    exec("T={" + block + "\n}", ns)
    return {k: v for k, v in ns["T"].items() if k.startswith("reklam_")}


def spoken(w):
    if "|" in w:
        w = w.split("|")[1].replace("_", " ")
    for a, b in PH:
        if w.startswith(a):
            w = b + w[len(a):]
            break
    return w


CRM_TTS_URL = os.environ.get("CRM_TTS_URL", "https://iveco-crm.onrender.com/api/agents/tts")


def tts_via_crm(text):
    tf = os.environ.get("CRM_TOKEN_FILE", "")
    token = open(tf).read().strip() if tf and os.path.exists(tf) else os.environ.get("CRM_TOKEN", "")
    if not token:
        sys.exit("GEMINI_API_KEY yok; CRM_TOKEN_FILE veya CRM_TOKEN verin")
    body = json.dumps({"text": text, "style": STYLE, "voice": VOICE, "model": MODEL}).encode()
    for attempt in range(4):
        req = urllib.request.Request(CRM_TTS_URL, data=body, headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
        try:
            d = json.load(urllib.request.urlopen(req, timeout=120))
            return base64.b64decode(d["audio_b64"])[44:]  # WAV başlığını at, ham PCM
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:300]
            if e.code in (429, 500, 502, 503) and "429" in msg + str(e.code) and attempt < 3:
                time.sleep(25 * (attempt + 1))
                continue
            sys.exit(f"CRM TTS hata {e.code}: {msg}")


def tts(key, text):
    if not key:
        return tts_via_crm(text)
    body = {"contents": [{"parts": [{"text": STYLE + text}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}}}
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
    for attempt in range(4):
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "x-goog-api-key": key})
        try:
            d = json.load(urllib.request.urlopen(req, timeout=90))
            return base64.b64decode(d["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:300]
            if e.code in (429, 500, 503) and attempt < 3:
                time.sleep(20 * (attempt + 1))
                continue
            sys.exit(f"Gemini TTS hata {e.code}: {msg}")


def trim(pcm):
    n = len(pcm) // 2
    s = struct.unpack(f"<{n}h", pcm[: n * 2])
    win = RATE // 100
    loud = [max(abs(x) for x in s[i:i + win]) > 600 for i in range(0, n, win)]
    if not any(loud):
        return pcm, 0, n
    a = loud.index(True) * win
    b = (len(loud) - loud[::-1].index(True)) * win
    a = max(0, a - win * 4)
    b = min(n, b + win * 8)
    return pcm[a * 2: b * 2], a, b


def wav(pcm):
    return (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, RATE, RATE * 2, 2, 16)
            + b"data" + struct.pack("<I", len(pcm)) + pcm)


def word_times(words, dur):
    # Gemini kelime zamanı vermez: süre hece (ünlü) sayısına göre bölünür
    vow = "aeıioöuüAEIİOÖUÜ"
    syl = [max(1, sum(ch in vow for ch in w)) for w in words]
    tot = sum(syl)
    t, out = 0.0, []
    for s in syl:
        out.append(round(t, 2))
        t += dur * s / tot
    return out


def main():
    key = load_key()
    texts = load_texts()
    only = sys.argv[1:]
    old = json.load(open(JSON, encoding="utf-8"))
    for k, lines in texts.items():
        if only and k not in only:
            continue
        total = 0
        for i, txt in enumerate(lines):
            toks = txt.split()
            disp = [t.split("|")[0] if "|" in t else t for t in toks]
            sp = " ".join(spoken(t) for t in toks)
            pcm, _, _ = trim(tts(key, sp))
            dur = round(len(pcm) / 2 / RATE, 2)
            open(f"{OUT}/{k}_{i + 1}.wav", "wb").write(wav(pcm))
            lead = 0.04  # trim sonrası bırakılan kısa sessizlik
            # her görünen kelime için okunuşu (ERC -> "E Re Ce") hece sayımına girer
            times = [round(x + lead, 2) for x in word_times([spoken(t) for t in toks], max(0.1, dur - 0.12))]
            old[f"{k}_{i + 1}"] = dict(text=" ".join(disp), times=times, dur=dur, ext="wav")
            total += dur
            print(dur, f"{k}_{i + 1}", sp)
        print("TOPLAM ses", round(total, 2), "sn (15 sn sınırı için ~13 sn altı olmalı)", k)
    open(JSON, "w", encoding="utf-8").write("{\n" + ",\n".join(f" {json.dumps(k)}: {json.dumps(x, ensure_ascii=False)}" for k, x in old.items()) + "\n}\n")


main()
