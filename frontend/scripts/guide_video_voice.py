"""WhatsApp durum videosunun spiker seslerini üretir (pip install edge-tts).
Çalıştır: python frontend/scripts/guide_video_voice.py [senaryo_id ...]
Metin: "görünen|okunan" (okunanda boşluk yerine _). Markalar ve KDV, PH tablosuyla okunuşa çevrilir."""
import asyncio, json, os, sys
import edge_tts

T={
'kilavuz':["Sıfır IVECO'nun taksitini öğrenmek sadece 3|üç dokunuş.","Tekeri, şasi boyunu ve vitesi seçin. Fiyat hemen karşınızda.","1|bir milyon lira kredi, 12|on_iki ay sıfır faiz. Ayda 83|seksen_üç bin lira.","Linke dokunun, kendi aracınızın hesabını şimdi yapın."],
'coktan_secmeli':["3,5|Üç_buçuk ton mu, 7|yedi ton mu? Doğru IVECO'yu 3|üç adımda bulun.","Tek teker 1|bir milyon 925|dokuz_yüz_yirmi_beş binden, çift teker 2|iki milyon 55|elli_beş binden başlıyor.","Vitesi seçin. Fiyatı da, düşeceğiniz KDV'yi de görün.","Linke dokunun, işinize uyan aracı hemen seçin."],
'takas':["Eski aracınız, sıfır IVECO'nun peşinatı olsun.","2,5|İki_buçuk milyonluk Daily'de, 1,5|bir_buçuk milyon takas verin. Kalan sadece 1|bir milyon.","Kalan 1|bir milyona 12|on_iki ay sıfır faiz. Ayda 83|seksen_üç bin 333|üç_yüz_otuz_üç lira.","Takas yazın, aracınızın değerini hemen söyleyelim."],
'odemesiz':["Aracı bugün alın, ilk taksiti yedinci ayda ödeyin.","1,5|Bir_buçuk milyon kredi. İlk 6|altı ay sıfır lira, sonra ayda 94|doksan_dört bin lira.","5|Beş bankanın teklifini tek ekranda yan yana görün.","Kredi yazın, size en uygun ödeme planını çıkaralım."],
'kdv':["7|Yedi tonluk Daily'de, tam 398|üç_yüz_doksan_sekiz bin lira KDV avantajı var.","500|Beş_yüz bin lira KDV borcunuz, yaklaşık 100|yüz bin liraya iner.","Üstelik ilk yıl 398|üç_yüz_doksan_sekiz bin lira da amortisman gideri yazarsınız.","KDV yazın, şirketinize özel hesabı gönderelim."],
'ihracat_euro':["Kazancınız Euro ise, taksitiniz de Euro olsun.","123|Yüz_yirmi_üç bin Euroluk S-Way'de, 23|yirmi_üç bin peşinat. Ayda 8|sekiz bin 333|üç_yüz_otuz_üç Euro.","İsterseniz ilk 6|altı ay ödeme yok. Sonra ayda yaklaşık 3|üç bin Euro.","Euro yazın, ödeme planınızı hemen gönderelim."],
'santiye_tway':["Şantiyenin yükünü, 12|on_iki teker T-Way taşısın.","Mikser ve damperde, tam 325|üç_yüz_yirmi_beş bin lira nakit indirim.","5|Beş milyon 850|sekiz_yüz_elli binlik damperde, 975|dokuz_yüz_yetmiş_beş bin lira KDV avantajı.","Fiyat yazın, şantiye teklifinizi bugün hazırlayalım."],
'kantar':["3,5|Üç_buçuk ton mu, 7|yedi ton mu? Yanlış tonaj, her seferde para kaybettirir.","Yükünüz büyükse, Eurocargo 3|üç milyon 330|üç_yüz_otuz binden başlıyor.","Kamyonetten çekiciye, bütün fiyatlar tek ekranda.","Fiyat yazın, yükünüze uygun aracı birlikte seçelim."],
'promo_canli_sistem':["Bayi bayi gezmeyin. Sıfır IVECO'nun fiyatı cebinizde.","Peşinatı kaydırın, aylık taksitiniz anında çıksın.","2|İki milyon 390|üç_yüz_doksan binlik Daily'de, 398|üç_yüz_doksan_sekiz bin lira KDV avantajı.","Linke dokunun, kendi hesabınızı 30|otuz saniyede yapın."],
'promo_sifir_faiz_radar':["Şube şube gezmeyin. Bankaları telefonunuzda yarıştırın.","1|Bir milyon lira, 12|on_iki ay, sıfır faiz. Ayda 83|seksen_üç bin 333|üç_yüz_otuz_üç lira.","Döviz geliriniz varsa, sıfır kâr paylı Euro seçeneği de burada.","Kredi yazın, ödeme planınızı hemen çıkaralım."],
'promo_takas_motoru':["Eski aracı satmakla uğraşmayın. Değeri, sıfırın fiyatından düşsün.","Kalan fark 800|sekiz_yüz bin lira mı? 8|Sekiz ay sıfır faizle, ayda 100|yüz bin lira.","4|Dört fotoğraf gönderin, 15|on_beş dakikada takas fiyatınız gelsin.","Takas yazın, aracınızın değerini hemen öğrenin."],
# 15 saniyelik reklam videoları (gerçek sistem ekranları): 4 cümlenin toplamı ~13 sn'yi geçmemeli
'reklam_banka':["Bankaları tek tek aramayın.","Anlaşmalı bankaların kampanyaları tek ekranda.","Size uyan planı seçin, aylık ödemenizi görün.","ERC|E_R_C ile finansman artık çok kolay."],
'reklam_taksit':["Taksitinizi kendiniz hesaplayın.","Peşinatınızı ve vadenizi seçin.","Aylık ödemeniz anında karşınızda.","Araç alımında hesap artık sizin elinizde."],
'reklam_kdv':["Sadece araç fiyatına bakmayın.","KDV tutarını ve net maliyetinizi de görün.","Vergi ve amortisman avantajınızı keşfedin.","IVECO'nuz için bütün hesap tek linkte."],
'reklam_telefon':["Aradığınız her şey artık telefonunuzda.","IVECO modelleri ve güncel fiyatlar,","kampanyalar ve finansman seçenekleri.","ERC|E_R_C Samsun Otomotiv, şimdi cebinizde."],
'reklam_link':["Aracı ortağınızla birlikte seçin.","Bütün hesabı tek dokunuşla WhatsApp'tan gönderin.","Taksiti ve KDV'yi o da kendi telefonunda görsün.","ERC|E_R_C Samsun Otomotiv. Bir link, bütün hesap."],
'reklam_bayi':["Araç almak için bayi bayi gezmenize gerek yok!","IVECO'nuzu seçin, bankaları karşılaştırın,","taksit ve KDV avantajınızı görün.","ERC|E_R_C Samsun Otomotiv. Bir link yeter!"],
'reklam_yilsonu_kdv':[
    "Yıl sonuna son 2|iki gün kaldı, KDV ihtiyacınız için tüm IVECO araçları görsel ekranda canlı inceleyin.",
    "S-Way çekiciden Eurocargo'ya ve TraXon şanzımana kadar aracınızı kurun, düşeceğiniz net KDV'yi anında görün.",
    "Üstyapıyı beklemeden kesilen şasi faturasıyla, %20|yüzde_yirmi KDV'yi ve ilk yıl tam amortismanı verginizden düşün.",
    "31|Otuz_bir Aralık bitmeden son 2|iki gün, KDV hesabınız için hemen linke dokunun. ERC|E_R_C Samsun Otomotiv."
],
'promo_vergi_kalkani':["12|On_iki teker T-Way'de, tam 975|dokuz_yüz_yetmiş_beş bin lira KDV avantajı.","Daily'de 320|üç_yüz_yirmi bin, Eurocargo'da 555|beş_yüz_elli_beş bin lira KDV'yi vergiden düşün.","1|Bir milyon lira KDV borcunuz, 25|yirmi_beş bin liraya kadar iner.","KDV yazın, kendi rakamlarınızla hesaplayalım."],
}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public/audio/wa-scenarios")
JSON = os.path.join(ROOT, "src/pages/Discovery/components/guideVideoVoice.json")
only = sys.argv[1:]
PH=[
    ("KDV'nin","Kaa De Venin"),("KDV’nin","Kaa De Venin"),
    ("KDV'nizi","Kaa De Venizi"),("KDV’nizi","Kaa De Venizi"),
    ("KDV'yi","Kaa De Veyi"),("KDV’yi","Kaa De Veyi"),
    ("KDV'si","Kaa De Vesi"),("KDV’si","Kaa De Vesi"),
    ("KDV'den","Kaa De Veden"),("KDV’den","Kaa De Veden"),
    ("KDV","Kaa De Ve"),
    ("TraXon","Trakson"),("traxon","trakson"),
    ("Üstyapı","Üst yapı"),("üstyapı","üst yapı"),
    ("şasi","şa si"),("Şasi","Şa si"),
    ("ERC","E R C"),
    ("IVECO","İveko"),("Daily","Deyli"),("Eurocargo","Yurokargo"),
    ("S-Way","Es Vey"),("T-Way","Ti Vey"),
    ("Euroluk","Yuroluk"),("Euro","Yuro"),("WhatsApp","Vatsap")
]
def spoken(w):
    if '|' in w:
        d,s=w.split('|'); w=s.replace('_',' ')
    for a,b in PH:
        if w.startswith(a): w=b+w[len(a):]; break
    return w.replace("'","").replace("’","")
async def one(k,i,txt):
    toks=txt.split(); sp=[spoken(t) for t in toks]; disp=[t.split('|')[0] if '|' in t else t for t in toks]
    rate_str = "+8%" if k == "reklam_yilsonu_kdv" else "+0%"
    c=edge_tts.Communicate(" ".join(sp),"tr-TR-AhmetNeural",rate=rate_str,boundary="WordBoundary")
    b=[];a=b''
    async for x in c.stream():
        if x['type']=='audio': a+=x['data']
        elif x['type']=='WordBoundary': b.append((x['offset']/1e7,x['duration']/1e7,x['text']))
    open(f"{OUT}/{k}_{i+1}.mp3",'wb').write(a)
    n=[len(s.split()) for s in sp]; times=[]
    if sum(n)==len(b):
        j=0
        for c_ in n: times.append(b[j][0]); j+=c_
    else: print('ESLESMEDI',k,i+1,sum(n),len(b),[x[2] for x in b])
    t0=b[0][0]; end=b[-1][0]+b[-1][1]-t0
    return f"{k}_{i+1}",dict(text=" ".join(disp),times=[round(t-t0,2) for t in times],dur=round(end,2))
async def main():
    r={}
    for k,v in T.items():
        if only and k not in only: continue
        for x in await asyncio.gather(*[one(k,i,t) for i,t in enumerate(v)]): r[x[0]]=x[1]
    old=json.load(open(JSON,encoding='utf-8'))
    old.update(r)
    open(JSON,'w',encoding='utf-8').write('{\n'+',\n'.join(f' {json.dumps(k)}: {json.dumps(x,ensure_ascii=False)}' for k,x in old.items())+'\n}\n')
    for k,v in r.items(): print(v['dur'],k,v['text'])
asyncio.run(main())
