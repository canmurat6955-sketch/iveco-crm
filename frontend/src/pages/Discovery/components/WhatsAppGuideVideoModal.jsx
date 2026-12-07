import React, { useState, useEffect, useRef } from 'react';
import {
  FiVideo,
  FiDownload,
  FiPlay,
  FiPause,
  FiCopy,
  FiCheck,
  FiX,
  FiImage,
  FiSmartphone,
  FiLayers,
  FiVolume2,
  FiVolumeX,
  FiMusic
} from 'react-icons/fi';
import toast from 'react-hot-toast';

const STEP_DURATION_SEC = 5.6; // Her sahne 5.6 saniye (Ahmet Neural erkek spiker sesinin 1.0x doğal hızda kesilmeden okunması için)
const DURATION_SEC = STEP_DURATION_SEC * 4; // 4 adım x 5.6 saniye = 22.4 saniye (WhatsApp Durum 30 sn sınırına tam uyumlu)
const FPS = 30;
const CANVAS_W = 1080;
const CANVAS_H = 1920;

const SYSTEM_IMAGE_URLS = {
  daily35_sasi: '/vehicles/daily-35s-sasi.jpg',
  daily_van: '/vehicles/daily-panelvan.jpg',
  daily70: '/vehicles/daily-35c-72c.jpg',
  eurocargo: '/vehicles/eurocargo-100-120.jpg',
  eurocargo_big: '/vehicles/eurocargo-150-160.jpg',
  sway: '/vehicles/sway-cekici.jpg',
  tway: '/vehicles/tway-damper.jpg',
  ustyapi_35: '/ustyapi/daily35-1.jpg',
  ustyapi_72: '/ustyapi/daily72-1.jpg',
  ustyapi_ec: '/ustyapi/eurocargo-1.jpg',
  logo_iveco: '/logo-iveco-white.png',
  // Sinematik şablon: bayi önünde çekilmiş gerçek, yüksek çözünürlüklü fotoğraflar
  hero_daily35_front: '/ustyapi/daily35-4.jpg',
  hero_daily72_box: '/ustyapi/daily72-2.jpg',
  hero_daily35_box: '/ustyapi/daily35-3.jpg',
  hero_daily72_tall: '/ustyapi/daily72-1.jpg',
  hero_eurocargo: '/ustyapi/eurocargo-5.jpg',
  // Kapanış kartındaki satış danışmanı fotoğrafı (yoksa baş harfli rozet çizilir)
  sales_rep_photo: '/satis-danismani.jpg'
};

// ── 8 AKILCI & GERÇEK ARAÇ GÖRSELLİ WHATSAPP DURUM VİDEO SENARYOSU ──────────
// ANDROID WHATSAPP DURUM KURALI:
// Android'de açıklama + link toplamı ~180 karakteri aşarsa veya yıldız (*), madde imi ve çoklu paragraf
// kullanılırsa üstteki resimli önizleme kartı kaybolur ve video altında "...devamını oku" çıkıp link gizlenir.
// Bu yüzden tüm senaryo metinleri tek cümle (~80 krk) + alt satırda tek başına link (~155 krk toplam) olarak sınırlandırılmıştır.
const VIDEO_SCENARIOS = [
  {
    id: 'kilavuz',
    dayLabel: '1. Senaryo • Yeni Çoktan Seçmeli Ekran Kılavuzu',
    shortTitle: '📲 3 Adımda Aracını Seç & Taksit Hesapla',
    refCode: 'wa_durum_kilavuz',
    urlBar: '🔒 iveco-crm.onrender.com — Çoktan Seçmeli 2026 Fiyat & Taksit',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kilavuz',
    caption:
      `📲 Aracınızı 3 dokunuşla seçin, taksiti kendiniz görün. Kimse aramaz, kayıt istemez 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kilavuz`,
    steps: [
      {
        badge: 'ADIM 1 / 4 • RESİMLİ 6 ARAÇ GRUBUNDAN BİRİNE DOKUNUN',
        title: '1. Üstten Araç Grubunu Seçin & Çoktan Seçmeli Başlasın',
        subtitle: 'Daily, Eurocargo, S-Way Çekici veya T-Way Mikser/Hafriyat.',
        voiceover: 'Daily, Eurocargo, S-Way çekici veya T-Way şantiye grubunu tek dokunuşla seçin.',
        audioUrl: '/audio/wa-scenarios/kilavuz_1.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'ADIM 2 / 4 • TEK/ÇİFT TEKER → KISA/ORTA/UZUN ŞASİ → VİTES',
        title: '2. Teker Tipini, Şasi Boyunu ve Vitesi Seçin',
        subtitle: '10 kart arasında kaybolmadan: 1. Çift/Tek Teker → 2. Kısa/Orta/Uzun Şasi → 3. Manuel/Otomatik!',
        voiceover: 'Teker tipini, kısa orta uzun şasi boyunu ve vitesinizi saniyeler içinde belirleyin.',
        audioUrl: '/audio/wa-scenarios/kilavuz_2.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'ADIM 3 / 4 • TAKSİT HESAPLA & ORTAĞA / MUHASEBEYE GÖNDER',
        title: '3. Taksit Hesaplayın & Tek Tuşla Ortağa/Muhasebeye Atın',
        subtitle: 'TL veya Euro taksitini görün, tüm hesabı WhatsApp’tan ortağınıza veya muhasebecinize gönderin!',
        voiceover: 'Kart içinde taksit hesaplayın, tüm hesabı tek tuşla ortağınıza veya muhasebecinize gönderin.',
        audioUrl: '/audio/wa-scenarios/kilavuz_3.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'ADIM 4 / 4 • ŞİMDİ KENDİ TELEFONUNUZDA DENEYİN',
        title: 'Aşağıdaki Linke Dokunun, Hesabınızı Canlı Yapın!',
        subtitle: 'Karmaşık liste yok! Linke tıklayıp 3 adımda aracınızı, taksitinizi ve dip fiyatı görün.',
        voiceover: 'Aşağıdaki linke dokunun, kendi hesabınızı canlı ekranda hemen yapın!',
        audioUrl: '/audio/wa-scenarios/kilavuz_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'coktan_secmeli',
    dayLabel: '2. Senaryo • Kamyonet & 7T Kamyon Çoktan Seçmeli',
    shortTitle: '🛻 Tek/Çift Teker • Kısa/Orta/Uzun Şasi Seçici',
    refCode: 'wa_durum_coktan',
    urlBar: '🔒 iveco-crm.onrender.com — 3 Adımlı Kamyonet & 70C Kamyon Seçici',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_coktan',
    caption:
      `🛻 Kısa mı, orta mı, uzun şasi mi? 3 dokunuşta size uyan Daily'yi ve fiyatını görün 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_coktan`,
    steps: [
      {
        badge: 'ÇOKTAN SEÇMELİ 1 / 4 • 3.5T KAMYONET & 7T KAMYON',
        title: 'Uzun Listelerde Arama Yok: 3 Adımda Aracınız Hazır!',
        subtitle: 'Hem 3.5 Ton Daily Kamyonette hem 7 Ton Daily 70C Kamyonda adım adım çoktan seçmeli sistem.',
        voiceover: 'Daily kamyonet ve yedi ton kamyonda uzun listelerde kaybolmadan adım adım aracınızı seçin.',
        audioUrl: '/audio/wa-scenarios/coktan_secmeli_1.mp3',
        accent: '#38bdf8',
        accentBg: 'rgba(56, 189, 248, 0.22)'
      },
      {
        badge: 'ÇOKTAN SEÇMELİ 2 / 4 • TEKER TİPİ & ŞASİ BOYU SEÇİMİ',
        title: '1. Çift/Tek Teker → 2. Kısa / Orta / Uzun Şasi',
        subtitle: '35C Çift Teker (3.0 Motor) veya 35S Tek Teker; 3.5m Kısa, 4.3m Orta, 4.8m ve 5.9m Uzun Şasi!',
        voiceover: "Teker tipini ve kısa, orta, uzun şasiyi seçin.",
        audioUrl: '/audio/wa-scenarios/coktan_secmeli_2.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'ÇOKTAN SEÇMELİ 3 / 4 • SON SEÇİM: MANUEL / HI-MATIC OTOMATİK',
        title: '3. Manuel veya Hi-Matic Otomatik Seçin, Kart Açılsın!',
        subtitle: 'Sadece seçtiğiniz aracın net peşin fiyatı, %20 KDV mahsubu ve taksit hesaplayıcısı açılır.',
        voiceover: "Vitesi seçin, net fiyat ve KDV avantajı anında açılsın.",
        audioUrl: '/audio/wa-scenarios/coktan_secmeli_3.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'ÇOKTAN SEÇMELİ 4 / 4 • HEMEN DENEYİN',
        title: 'Aşağıdaki Linke Tıklayın, 3 Adımda İveco’nuzu Seçin!',
        subtitle: 'İster 3.5 Ton Kamyonet ister 7 Ton Kamyon; kendi şasi boyunuzu seçip dip fiyat isteyin.',
        voiceover: 'Aşağıdaki linke tıklayın, üç adımda işinize en uygun İveco’yu hemen bulun!',
        audioUrl: '/audio/wa-scenarios/coktan_secmeli_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'takas',
    dayLabel: '3. Senaryo • Kart İçi Takas + Kredi & 4 Resim',
    shortTitle: '🔄 Eski Aracı Takasa Ver, Üstünü Kredile',
    refCode: 'wa_durum_takas',
    urlBar: '🔒 iveco-crm.onrender.com — Kart İçi Takas & Taksit Hesaplayıcı',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_takas',
    caption:
      `🔄 Eski aracınız sıfır IVECO'ya ne kadar yaklaştırır? 10 saniyede kendiniz bakın 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_takas`,
    steps: [
      {
        badge: 'TAKAS ADIM 1 / 4 • KART İÇİNDE PEŞİNAT SEÇİN',
        title: "'💳 Taksit & Takas Hesapla' Tuşuna Basıp Takası Seçin",
        subtitle: '500 Bin, 1 Milyon, 1.5 Milyon veya 2 Milyon TL takas değerinizi tek dokunuşla seçin.',
        voiceover: 'Mevcut ticari aracınızı takasa verip sıfır İveco’ya ayda kaç liraya geçeceğinizi canlı görün.',
        audioUrl: '/audio/wa-scenarios/takas_1.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'TAKAS ADIM 2 / 4 • SADECE FARKI KREDİLENDİRİN',
        title: 'Sıfır Araçtan Takas Düşer, Aylık Taksit Anında Çıkar!',
        subtitle: 'Örn: 2.390.000 TL araçtan 1.500.000 TL takas düşüldüğünde sadece 890.000 TL kalır.',
        voiceover: 'Sıfır araç fiyatından takas bedeliniz otomatik düşer, sadece kalan farka kredi kullanırsınız.',
        audioUrl: '/audio/wa-scenarios/takas_2.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'TAKAS ADIM 3 / 4 • 4 RESİMLE HIZLI EKSPERTİZ',
        title: 'Kalan Farka %0 Faiz + 4 Resimle Ekspertiz',
        subtitle: 'Aracınızın dış, iç, KM ve ruhsat fotoğrafını seçip WhatsApp üzerinden fiyat alın.',
        voiceover: 'Kalan farka sıfır faiz veya altı ay erteleme seçip dört fotoğrafla hızlı ekspertiz alın.',
        audioUrl: '/audio/wa-scenarios/takas_3.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'TAKAS ADIM 4 / 4 • CANLI TAKAS SİMÜLATÖRÜ',
        title: 'Kendi Aracınızla Üste Ne Çıkıyor Hemen Görün!',
        subtitle: 'Aşağıdaki linke dokunun, istediğiniz aracın kartında kendi fark taksitinizi görün.',
        voiceover: 'Aşağıdaki linke tıklayın, kendi aracınızla üste çıkacak taksiti hemen hesaplayın!',
        audioUrl: '/audio/wa-scenarios/takas_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'odemesiz',
    dayLabel: '4. Senaryo • 3-6 Ay Ödemesiz & %0 Faiz',
    shortTitle: '⏳ Şimdi Al, 6 Ay Sonra Öde',
    refCode: 'wa_durum_odemesiz',
    urlBar: '🔒 iveco-crm.onrender.com — Resmi Banka Kredi Oranları Tablosu',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_odemesiz',
    caption:
      `⏳ Araç bugün çalışsın, ilk taksit 6 ay sonra başlasın. Ödeme tablonuza göz atın 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_odemesiz`,
    steps: [
      {
        badge: 'FİNANSMAN 1 / 4 • NAKİT AKIŞINIZI KORUYUN',
        title: 'Aracı Şimdi Alın, İlk Taksiti 3-6 Ay Sonra Ödeyin!',
        subtitle: 'Aracınız hemen kazandırmaya başlasın; ödemeniz 3 veya 6 ay sonra başlasın.',
        voiceover: 'Aracınızı bugün teslim alıp işinize başlayın, ilk taksitini altı ay sonra ödeyin!',
        audioUrl: '/audio/wa-scenarios/odemesiz_1.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'FİNANSMAN 2 / 4 • ANLAŞMALI BANKALARDA 5M TL PAKETİ',
        title: '5 Milyon TL’ye Kadar 3 ve 6 Ay Ödemesiz Kredi',
        subtitle: 'Anlaşmalı bankalarda 6 aydan 36 aya kadar esnek vade tablosu tek ekranda.',
        voiceover: "Anlaşmalı bankalarda beş milyon liraya kadar altı ay ödemesiz krediyi inceleyin.",
        audioUrl: '/audio/wa-scenarios/odemesiz_2.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'FİNANSMAN 3 / 4 • 1 MİLYON TL %0 FAİZ PAKETLERİ',
        title: 'Garanti, Akbank, İş Bankası, DenizBank & TEB',
        subtitle: '1.000.000 TL %0 Faiz veya 2M - 5M TL yüksek limitli ticari kredi paketleri.',
        voiceover: 'Garanti, Akbank, İş Bankası ve TEB’de bir milyon lira sıfır faiz fırsatını karşılaştırın.',
        audioUrl: '/audio/wa-scenarios/odemesiz_3.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'FİNANSMAN 4 / 4 • TÜM BANKALAR TEK EKRANDA',
        title: 'Şubeye Gitmeden Bankaları Telefonunuzda Kıyaslayın!',
        subtitle: 'Aşağıdaki linke tıklayın, istediğiniz kredi tutarını seçip taksitleri canlı görün.',
        voiceover: 'Şubeye gitmeden tüm bankaları canlı kıyaslamak için aşağıdaki linke dokunun!',
        audioUrl: '/audio/wa-scenarios/odemesiz_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'kdv',
    dayLabel: '5. Senaryo • %20 KDV, Nakit İndirimi & Muhasebeye Gönder',
    shortTitle: '🧾 %20 KDV & Tek Tuşla Muhasebeye Gönder',
    refCode: 'wa_durum_kdv',
    urlBar: '🔒 iveco-crm.onrender.com — %20 KDV Kalkanı & Peşin İndirimler',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kdv',
    caption:
      `🧾 Yıl sonu vergisi yerine şirkete araç: %20 KDV avantajını kendi rakamlarınızla görün 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kdv`,
    steps: [
      {
        badge: 'MUHASEBE 1 / 4 • YIL SONU %20 KDV VERGİ KALKANI',
        title: 'Her Araç Kartında %20 KDV Vergi İndirimi Net Yazar!',
        subtitle: '380.000 TL’den 975.000 TL’ye varan indirilecek %20 KDV tutarını kart üzerinde görün.',
        voiceover: "Vergi yerine filoyu yenileyin, KDV avantajını canlı görün.",
        audioUrl: '/audio/wa-scenarios/kdv_1.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'MUHASEBE 2 / 4 • 325.000 TL’YE VARAN NAKİT İNDİRİMİ',
        title: 'Daily’de 260 Bin, 12 Teker T-Way’de 325 Bin TL İndirim!',
        subtitle: '12 Teker Mikser 5.750.000 TL Nakit, 12 Teker Hafriyat 5.850.000 TL Nakit fırsatıyla.',
        voiceover: 'Daily’de iki yüz altmış bin, on iki teker T-Way’de üç yüz yirmi beş bin lira nakit indirimini yakalayın.',
        audioUrl: '/audio/wa-scenarios/kdv_2.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'MUHASEBE 3 / 4 • TEK TUŞLA ORTAĞA & MUHASEBEYE GÖNDERİN',
        title: "'📤 Tüm Hesabı Ortağıma / Muhasebecime Gönder' Tuşu!",
        subtitle: 'Aracın KDV matrahını, 1. yıl tam amortismanını ve kredi taksitini tek tuşla WhatsApp’a dökün.',
        voiceover: "Tüm hesabı tek tuşla muhasebecinize gönderin.",
        audioUrl: '/audio/wa-scenarios/kdv_3.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'MUHASEBE 4 / 4 • ŞİRKETİNİZ İÇİN CANLI HESAPLAYIN',
        title: 'Aşağıdaki Linkten KDV ve Nakit Tablosunu Açın!',
        subtitle: 'Hemen linke dokunun, yıl sonu vergi avantajınızı kendi telefonunuzda inceleyin.',
        voiceover: 'Şirketinize özel vergi kalkanı ve nakit indirim tablosu için aşağıdaki linke tıklayın!',
        audioUrl: '/audio/wa-scenarios/kdv_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'ihracat_euro',
    dayLabel: '6. Senaryo • S-Way Net Euro €123.000 & İhracatçı Kredisi',
    shortTitle: '💶 S-Way €123.000 Net • %0 Euro Kredisi',
    refCode: 'ihracat_euro',
    urlBar: '🔒 iveco-crm.onrender.com/?loan=eur — İhracatçı Euro Kredisi',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?loan=eur&ref=ihracat_euro',
    caption:
      `💶 Döviz geliriniz varsa S-Way €123.000 net ve Euro kredisi daha avantajlı olabilir 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?loan=eur&ref=ihracat_euro`,
    steps: [
      {
        badge: 'İHRACATÇI 1 / 4 • 32 SAYILI KARAR EURO (€) FİNANSMANI',
        title: 'S-Way Çekici & Tüm Seride Euro (€) Kredisi!',
        subtitle: 'Yüksek TL faiz maliyetine girmeden tüm 2026 IVECO modellerinde Euro bazlı ticari kredi.',
        voiceover: 'İhracatçı firmalarımıza özel S-Way çekici ve tüm seride Euro kredisi fırsatı başladı.',
        audioUrl: '/audio/wa-scenarios/ihracat_euro_1.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.24)'
      },
      {
        badge: 'İHRACATÇI 2 / 4 • NET EURO FİYATI: €123.000 & TAKSİT HESABI',
        title: 'S-Way €123.000 Net Fiyat Üzerinden Canlı Euro Taksiti!',
        subtitle: '€15.000 - €75.000 peşinat ve 12-24-36-48 ay Euro taksitlerini aynı kart içinde görün.',
        voiceover: 'S-Way çekicide yüz yirmi üç bin Euro net fiyat üzerinden peşinat ve Euro taksitinizi canlı hesaplayın.',
        audioUrl: '/audio/wa-scenarios/ihracat_euro_2.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'İHRACATÇI 3 / 4 • %0 KÂR PAYI & ORTAĞA GÖNDER',
        title: '%0 Kâr Payı • 6 Ay Erteleme • Ortağa Gönder',
        subtitle: 'S-Way Çekici, Eurocargo, T-Way ve Daily serisinde Euro hesabınızı tek tuşla ortağınıza atın.',
        voiceover: "Sıfır kâr payı veya altı ay ödemesiz Euro finansmanını ortağınızla paylaşın.",
        audioUrl: '/audio/wa-scenarios/ihracat_euro_3.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'İHRACATÇI 4 / 4 • EURO KREDİ EKRANINI AÇIN',
        title: 'Aşağıdaki Linkten Euro (€) Taksitinizi Canlı Görün!',
        subtitle: 'Linke dokunduğunuzda Euro (€) kredi hesaplayıcısı otomatik açık olarak gelir.',
        voiceover: 'İhracatçıya özel canlı Euro taksit ekranımız için aşağıdaki linke dokunun!',
        audioUrl: '/audio/wa-scenarios/ihracat_euro_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'santiye_tway',
    dayLabel: '7. Senaryo • 12 Teker T-Way & S-Way',
    shortTitle: '🏗️ 12 Teker T-Way 5.75M • S-Way €123.000',
    refCode: 'beton_agrega',
    urlBar: '🔒 iveco-crm.onrender.com — Beton Santrali, Hafriyat & Çekici Serisi',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?groups=tway,sway,daily35_chassis&ref=beton_agrega',
    caption:
      `🏗️ 12 teker T-Way mikser 5.75M, damper 5.85M TL. Şantiyenize uyanı karşılaştırın 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?groups=tway,sway,daily35_chassis&ref=beton_agrega`,
    steps: [
      {
        badge: 'ŞANTİYE 1 / 4 • HAZIR BETON, MADEN & HAFRİYAT SERİSİ',
        title: '12 Teker (8x4) T-Way & S-Way Çekici Özel Vitrini!',
        subtitle: 'Beton santralleri, taş ocakları ve hafriyat filoları için 10mm çelik şasili ağır hizmet serisi.',
        voiceover: 'Hazır beton, hafriyat ve ağır nakliyeye özel on iki teker T-Way ve S-Way çekici serisi.',
        audioUrl: '/audio/wa-scenarios/santiye_tway_1.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.24)'
      },
      {
        badge: 'ŞANTİYE 2 / 4 • 325.000 TL NAKİT ALIM İNDİRİMİ',
        title: '12 Teker T-Way Mikser 5.75M TL • Hafriyat 5.85M TL!',
        subtitle: '6.075.000 TL / 6.175.000 TL liste fiyatı yerine tam 325.000 TL nakit indirimiyle hemen teslim.',
        voiceover: 'On iki teker T-Way mikser ve hafriyat damperinde tam üç yüz yirmi beş bin lira nakit indirimi.',
        audioUrl: '/audio/wa-scenarios/santiye_tway_2.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'ŞANTİYE 3 / 4 • ~975.000 TL %20 KDV & S-WAY €123.000',
        title: 'S-Way €123.000 Net Fiyat & ~975 Bin TL KDV Kalkanı!',
        subtitle: 'Üstyapıyı beklemeden şasi faturanızı hemen kesip ~975.000 TL KDV’yi verginizden düşün.',
        voiceover: "Şantiye hesabını tek tuşla ortağınıza gönderin.",
        audioUrl: '/audio/wa-scenarios/santiye_tway_3.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'ŞANTİYE 4 / 4 • ŞANTİYE ÖZEL LİNKİNİ AÇIN',
        title: 'Aşağıdaki Linkten T-Way & S-Way Fiyatlarını İnceleyin!',
        subtitle: 'Tüm şantiye hesabını ortağınıza gönderin veya yeşil tuşla özel filo iskontosunu öğrenin.',
        voiceover: 'T-Way ve S-Way canlı fiyat ve taksit ekranımız için aşağıdaki linke tıklayın!',
        audioUrl: '/audio/wa-scenarios/santiye_tway_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  {
    id: 'kantar',
    dayLabel: '8. Senaryo • Daily, Eurocargo, T-Way & S-Way Kıyaslama',
    shortTitle: '⚖️ 3.5T, 7T, Eurocargo, T-Way & S-Way',
    refCode: 'wa_durum_kantar',
    urlBar: '🔒 iveco-crm.onrender.com — Gerçek Görselli Araç & Fiyat Kataloğu',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kantar',
    caption:
      `⚖️ 3.5 tondan çekiciye kadar tüm IVECO net fiyatları tek ekranda. Merak edene 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_durum_kantar`,
    steps: [
      {
        badge: 'ARAÇ GRUBU 1 / 4 • B EHLİYET 3.5T DAILY & 7 TON KAMYON',
        title: 'Daily 3.5 Ton Kamyonet mi, 7 Ton Güçlü Kamyon mu?',
        subtitle: 'Çoktan seçmeli Kısa, Orta ve Uzun Şasi (1.905.000 TL’den başlayan peşin fiyatlarla).',
        voiceover: 'B ehliyetle kullanılan üç buçuk ton Daily kamyonet mi, yoksa yedi ton güçlü kamyon mu?',
        audioUrl: '/audio/wa-scenarios/kantar_1.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.22)'
      },
      {
        badge: 'ARAÇ GRUBU 2 / 4 • EUROCARGO & 12 TEKER T-WAY ŞANTİYE',
        title: '18 Ton Eurocargo mu, 12 Teker T-Way Şantiye Serisi mi?',
        subtitle: '14–20 Palet Eurocargo (3.33M TL’den) veya -325.000 TL İndirimli 12 Teker T-Way Mikser/Hafriyat.',
        voiceover: 'On sekiz tona kadar yük taşıyan Eurocargo mu, yoksa on iki teker T-Way şantiye serisi mi?',
        audioUrl: '/audio/wa-scenarios/kantar_2.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.22)'
      },
      {
        badge: 'ARAÇ GRUBU 3 / 4 • S-WAY €123.000 NET FİYATLI ÇEKİCİ',
        title: 'S-Way 500/580 BG Çekici (€123.000 Net Fiyat)!',
        subtitle: '12-24 Ay %0 Kâr Paylı veya 6 Ay Ertelemeli İhracatçı Euro Kredisiyle hemen teslim!',
        voiceover: "Tüm modellerin net fiyatını tek ekranda karşılaştırın.",
        audioUrl: '/audio/wa-scenarios/kantar_3.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.22)'
      },
      {
        badge: 'ARAÇ GRUBU 4 / 4 • KENDİ ARACINIZI SEÇİN & PAYLAŞIN',
        title: 'Aşağıdaki Linke Dokunun, Hesaplayıp Ortağınıza Atın!',
        subtitle: '6 araç grubundan işinize uygun olana dokunun, tüm hesabı WhatsApp’a tek tuşla dökün.',
        voiceover: 'Aşağıdaki linke dokunun, tüm modelleri canlı hesaplayıp ortağınıza gönderin!',
        audioUrl: '/audio/wa-scenarios/kantar_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.25)'
      }
    ]
  },
  // ── YENİ: 4 HAREKETLİ CANLI SİSTEM TANITIM VİDEOSU (SİSTEM İÇİNE ÇEKEN) ──
  {
    id: 'promo_canli_sistem',
    category: 'promo',
    dayLabel: '🔥 Sistem Tanıtım 1 • 30 Saniyede Canlı Teklif Turu',
    shortTitle: '🚀 Bayiye Gitmeden Canlı Sistemde Teklif Al',
    refCode: 'wa_promo_sistem',
    urlBar: '🔒 iveco-crm.onrender.com — Canlı 2026 IVECO Dijital Satış Sistemi',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_sistem',
    caption:
      `🚀 Bayi gezmeden aracınızı seçin; taksit ve KDV avantajını telefonda görün. 30 saniye 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_sistem`,
    steps: [
      {
        badge: 'CANLI SİSTEM 1 / 4 • TELEFONDAN ANINDA ARAÇ SEÇİMİ',
        title: 'Bayi Bayi Gezmek Bitti! Canlı Sisteme Girin',
        subtitle: 'Gerçek araç görselleriyle 6 gruptan aracınızı seçin, güncel net fiyatlar anında açılsın.',
        voiceover: "Bayi bayi gezmeyin! Aracınızı telefondan canlı sistemde seçin.",
        audioUrl: '/audio/wa-scenarios/promo_canli_sistem_1.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.26)'
      },
      {
        badge: 'CANLI SİSTEM 2 / 4 • KAYDIR & TAKSİTİ CANLI HESAPLA',
        title: 'Peşinatı Kaydırın, Taksit Saniyesinde Çıksın!',
        subtitle: 'Kart içinde peşinat ve vadeyi değiştirin; %0 faiz ve banka taksitleri canlı güncellensin.',
        voiceover: 'Kart içinde peşinatı kaydırın, aylık taksit ve sıfır faiz planı saniyesinde önünüze gelsin.',
        audioUrl: '/audio/wa-scenarios/promo_canli_sistem_2.mp3',
        accent: '#38bdf8',
        accentBg: 'rgba(56, 189, 248, 0.25)'
      },
      {
        badge: 'CANLI SİSTEM 3 / 4 • KDV KALKANI & TEK TUŞ PAYLAŞIM',
        title: '%20 KDV’yi Görün, Tek Tuşla Ortağa/Muhasebeye Atın!',
        subtitle: 'İndirilecek KDV ve nakit indirimini görün, tüm hesabı WhatsApp’tan anında paylaşın.',
        voiceover: "Yüzde yirmi KDV'yi görün, hesabı tek tuşla muhasebecinize atın.",
        audioUrl: '/audio/wa-scenarios/promo_canli_sistem_3.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.25)'
      },
      {
        badge: 'CANLI SİSTEM 4 / 4 • ŞİMDİ KENDİ TELEFONUNUZDA DENEYİN',
        title: 'Hemen Linke Dokunun, Canlı Sistem Sizi Bekliyor!',
        subtitle: 'Üyelik yok, beklemek yok! 30 saniyede kendi aracınızı ve en dip taksitinizi hesaplayın.',
        voiceover: 'Kendi aracınızın canlı hesabını görmek için hemen aşağıdaki linke dokunun!',
        audioUrl: '/audio/wa-scenarios/promo_canli_sistem_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.28)'
      }
    ]
  },
  {
    id: 'promo_sifir_faiz_radar',
    category: 'promo',
    dayLabel: '🔥 Sistem Tanıtım 2 • 5 Banka & 6 Ay Erteleme',
    shortTitle: '💳 5 Bankayı Canlı Kıyasla • İlk 6 Ay 0 TL',
    refCode: 'wa_promo_banka',
    urlBar: '🔒 iveco-crm.onrender.com — Canlı Banka & Euro Kredi Kıyaslama',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_banka',
    caption:
      `💳 Hangi banka kaç taksit yapıyor? 5 bankayı şube aramadan tek ekranda kıyaslayın 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_banka`,
    steps: [
      {
        badge: 'BANKA RADARI 1 / 4 • 5 ANLAŞMALI BANKA TEK EKRANDA',
        title: 'Şube Şube Aramayın, 5 Bankayı Canlı Kıyaslayın!',
        subtitle: '5 anlaşmalı bankanın %0 faiz ve 6 ay ödemesiz ticari kredi oranları tek canlı ekranda.',
        voiceover: "Şube aramayın, beş bankanın taksitini tek ekranda kıyaslayın.",
        audioUrl: '/audio/wa-scenarios/promo_sifir_faiz_radar_1.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.26)'
      },
      {
        badge: 'BANKA RADARI 2 / 4 • 6 AY ÖDEMESİZ ZAMAN ÇİZELGESİ',
        title: 'İlk 6 Ay 0 TL Ödeme: Araç Bugün Kazansın!',
        subtitle: 'Tek tuşla 6 Ay Ertelemeyi açın; aracınız 6 ay çalışsın, ilk taksit 7. ayda başlasın.',
        voiceover: "Araç bugün çalışsın, ilk taksiti yedinci ayda ödeyin.",
        audioUrl: '/audio/wa-scenarios/promo_sifir_faiz_radar_2.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.26)'
      },
      {
        badge: 'BANKA RADARI 3 / 4 • TEK TUŞLA TL ↔ EURO KREDİSİ',
        title: 'İhracatçıya Tek Tuşla %0 Kâr Paylı Euro (€) Kredisi!',
        subtitle: 'S-Way €123.000 Net ve tüm seride TL yerine düşük oranlı Euro taksitlerine anında geçin.',
        voiceover: "İhracatçıysanız tek tuşla Euro kredisine geçin.",
        audioUrl: '/audio/wa-scenarios/promo_sifir_faiz_radar_3.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.26)'
      },
      {
        badge: 'BANKA RADARI 4 / 4 • KENDİ ÖDEME PLANINIZI ÇIKARIN',
        title: 'Aşağıdaki Linkten Banka Taksitlerini Canlı Görün!',
        subtitle: 'Kredi tutarınızı seçin, en avantajlı bankayı ve dip taksiti telefonunuzda hemen görün.',
        voiceover: 'Kendi ödeme planınızı şubeye gitmeden çıkarmak için aşağıdaki linke hemen tıklayın!',
        audioUrl: '/audio/wa-scenarios/promo_sifir_faiz_radar_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.28)'
      }
    ]
  },
  {
    id: 'promo_takas_motoru',
    category: 'promo',
    dayLabel: '🔥 Sistem Tanıtım 3 • Canlı Takas Farkı Motoru',
    shortTitle: '🔄 Eski Aracı Düş, Kalan Farka %0 Faiz Gör',
    refCode: 'wa_promo_takas',
    urlBar: '🔒 iveco-crm.onrender.com — Canlı Takas & Sıfır Faiz Motoru',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_takas',
    caption:
      `🔄 Eski aracı satmadan sıfıra geçmek mümkün mü? Üste kalanı 10 saniyede görün 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_takas`,
    steps: [
      {
        badge: 'TAKAS MOTORU 1 / 4 • ANINDA FİYATTAN DÜŞEN TAKAS',
        title: 'Eski Aracınızı Seçin, Sıfır Fiyattan Anında Düşsün!',
        subtitle: 'İlanla uğraşmadan aracınızın tahmini değerine dokunun, kalan net fark ekranda anında çıksın!',
        voiceover: "Eski aracınızı seçin, değeri sıfır fiyattan anında düşsün.",
        audioUrl: '/audio/wa-scenarios/promo_takas_motoru_1.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.26)'
      },
      {
        badge: 'TAKAS MOTORU 2 / 4 • KALAN FARKA %0 FAİZ TAKSİTİ',
        title: 'Sadece Kalan Farka %0 Faizle Taksit Hesaplayın!',
        subtitle: 'Örn: 890.000 TL kalan farka 12 ay %0 faizle ayda 74.167 TL taksitle sıfır IVECO’ya geçin.',
        voiceover: "Sadece kalan farka sıfır faizli taksiti canlı görün.",
        audioUrl: '/audio/wa-scenarios/promo_takas_motoru_2.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.26)'
      },
      {
        badge: 'TAKAS MOTORU 3 / 4 • 4 FOTOĞRAFLA HIZLI EKSPERTİZ',
        title: '4 Fotoğraf Seçin, WhatsApp’tan Hızlı Ekspertiz Alın!',
        subtitle: 'Dış, kabin içi, kilometre ve ruhsat fotoğrafıyla bayiye gelmeden net takas fiyatı alın.',
        voiceover: "Dört fotoğraf yükleyin, on beş dakikada takas fiyatınız gelsin.",
        audioUrl: '/audio/wa-scenarios/promo_takas_motoru_3.mp3',
        accent: '#38bdf8',
        accentBg: 'rgba(56, 189, 248, 0.25)'
      },
      {
        badge: 'TAKAS MOTORU 4 / 4 • KENDİ FARKINIZI CANLI GÖRÜN',
        title: 'Üste Ne Kaldığını 10 Saniyede Canlı Hesaplayın!',
        subtitle: 'Aşağıdaki linke dokunun, istediğiniz IVECO modelinde takas farkınızı hemen görün.',
        voiceover: "Üste ne kaldığını görmek için aşağıdaki linke dokunun!",
        audioUrl: '/audio/wa-scenarios/promo_takas_motoru_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.28)'
      }
    ]
  },
  {
    id: 'promo_vergi_kalkani',
    category: 'promo',
    dayLabel: '🔥 Sistem Tanıtım 4 • Vergi Kalkanı & Nakit İndirimi',
    shortTitle: '🧾 Vergi Yerine Sıfır IVECO: Canlı KDV Hesabı',
    refCode: 'wa_promo_vergi',
    urlBar: '🔒 iveco-crm.onrender.com — Canlı %20 KDV & Nakit İndirimi Ekranı',
    onlyLink: 'https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_vergi',
    caption:
      `🧾 Vergi ödemek yerine filoyu yenilemek mantıklı mı? Kendi KDV hesabınızı görün 👇\n\n` +
      `https://iveco-crm.onrender.com/fiyat-listesi?ref=wa_promo_vergi`,
    steps: [
      {
        badge: 'VERGİ KALKANI 1 / 4 • NAKİT İNDİRİMİ + %20 KDV SAYACI',
        title: '325 Bin TL Nakit İndirimi + %20 KDV Avantajı!',
        subtitle: 'Daily, Eurocargo ve 12 Teker T-Way’de indirilecek KDV tutarını her kartta canlı görün.',
        voiceover: "Yıl sonu vergisi yerine, aracınızın KDV avantajını canlı görün.",
        audioUrl: '/audio/wa-scenarios/promo_vergi_kalkani_1.mp3',
        accent: '#10b981',
        accentBg: 'rgba(16, 185, 129, 0.26)'
      },
      {
        badge: 'VERGİ KALKANI 2 / 4 • VERGİ VS SIFIR ARAÇ KIYASLAMASI',
        title: 'Devlete Vergi Yerine Şirketinize Sıfır Varlık Alın!',
        subtitle: '%20 KDV mahsubu ve 1. yıl tam amortisman kalkanıyla aracın net şirket maliyeti düşer.',
        voiceover: "KDV mahsubu ve tam amortismanla aracın net maliyeti düşer.",
        audioUrl: '/audio/wa-scenarios/promo_vergi_kalkani_2.mp3',
        accent: '#3b82f6',
        accentBg: 'rgba(59, 130, 246, 0.26)'
      },
      {
        badge: 'VERGİ KALKANI 3 / 4 • MALİ MÜŞAVİRE TEK TUŞ RAPOR',
        title: 'Tek Tuşla Mali Müşavirinize KDV Raporu Gönderin!',
        subtitle: 'Matrah, %20 KDV ve aylık taksit özetini tek tıkla WhatsApp’tan muhasebecinize iletin.',
        voiceover: "Şasi faturası hemen kesilir, KDV tablosu tek tuşla muhasebecinize gider.",
        audioUrl: '/audio/wa-scenarios/promo_vergi_kalkani_3.mp3',
        accent: '#f59e0b',
        accentBg: 'rgba(245, 158, 11, 0.26)'
      },
      {
        badge: 'VERGİ KALKANI 4 / 4 • ŞİRKETİNİZE ÖZEL HESAP',
        title: 'Vergi Avantajınızı Sistemde Hemen Hesaplayın!',
        subtitle: 'Aşağıdaki linke dokunun, tüm seride KDV mahsubunu ve nakit indirimini canlı inceleyin.',
        voiceover: "Vergi kalkanınızı görmek için aşağıdaki linke dokunun!",
        audioUrl: '/audio/wa-scenarios/promo_vergi_kalkani_4.mp3',
        accent: '#22c55e',
        accentBg: 'rgba(34, 197, 94, 0.28)'
      }
    ]
  }
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutQuad(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

// ── SİNEMATİK ŞABLON (WhatsApp Durum için: büyük yazı, tek mesaj, tam ekran foto, altyazı, yanıtla-CTA) ──
const CINE_FONT = '"Segoe UI", Inter, Arial, sans-serif';
const SALES_REP = {
  name: 'Can Murat Onay',
  title: 'IVECO ERC Samsun • Satış Sorumlusu',
  phone: '0544 622 59 31',
  initials: 'CM'
};

function clamp01(t) {
  return Math.max(0, Math.min(1, t));
}

function easeOutBack(t) {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function setCineFont(ctx, weight, size) {
  ctx.font = `${weight} ${size}px ${CINE_FONT}`;
}

// Metni verilen genişliğe sığana kadar küçültür (taşma/kesilme olmasın)
function fitCineFont(ctx, text, weight, size, maxW, minSize = 28) {
  let s = size;
  setCineFont(ctx, weight, s);
  while (s > minSize && ctx.measureText(text).width > maxW) {
    s -= 2;
    setCineFont(ctx, weight, s);
  }
  return s;
}

// Fotoğrafı kutuyu tamamen dolduracak şekilde (cover) çizer; scale ile Ken-Burns yakınlaşması
function drawCoverImage(ctx, img, x, y, w, h, scale = 1, focusX = 0.5, focusY = 0.5) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih) * scale;
  const dw = iw * s;
  const dh = ih * s;
  ctx.drawImage(img, x + (w - dw) * focusX, y + (h - dh) * focusY, dw, dh);
}

// Ortalanmış, "pop" animasyonlu büyük başlık
function drawPopText(ctx, text, cx, cy, { weight = 900, size = 120, maxW = 960, color = '#ffffff', progress = 1, shadow = true } = {}) {
  if (progress <= 0) return;
  const s = fitCineFont(ctx, text, weight, size, maxW);
  const k = 0.6 + 0.4 * easeOutBack(progress);
  ctx.save();
  ctx.globalAlpha = clamp01(progress * 2.2);
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
  }
  setCineFont(ctx, weight, s);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Spiker metnini kelime kelime vurgulayan alt altyazı (ses kapalı izleyen de mesajı alsın)
function drawKaraokeCaption(ctx, text, localT, accent) {
  if (!text) return;
  const words = text.split(/\s+/).filter(Boolean);
  const maxW = CANVAS_W - 160;
  let size = 50;
  let lines = [];
  for (; size >= 36; size -= 2) {
    setCineFont(ctx, 800, size);
    lines = [];
    let cur = [];
    words.forEach((w, i) => {
      const test = [...cur.map(x => x.w), w].join(' ');
      if (cur.length && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = [{ w, i }];
      } else {
        cur.push({ w, i });
      }
    });
    if (cur.length) lines.push(cur);
    if (lines.length <= 3) break;
  }
  const lineH = Math.round(size * 1.28);
  const boxH = lines.length * lineH + 44;
  const boxY = CANVAS_H - 150 - boxH;
  const appear = easeOutCubic(localT * 8);

  ctx.save();
  ctx.globalAlpha = appear;
  drawRoundedRect(ctx, 50, boxY, CANVAS_W - 100, boxH, 28);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();

  // Konuşma sahnenin yaklaşık %6–%88'inde; aktif kelimeyi buna göre ilerlet
  const speechP = clamp01((localT - 0.06) / 0.82);
  const activeIdx = Math.min(words.length - 1, Math.floor(speechP * words.length));
  setCineFont(ctx, 800, size);
  ctx.textAlign = 'left';
  lines.forEach((line, li) => {
    const lineText = line.map(x => x.w).join(' ');
    let x = (CANVAS_W - ctx.measureText(lineText).width) / 2;
    const y = boxY + 22 + lineH * (li + 1) - Math.round(size * 0.3);
    line.forEach(({ w, i }) => {
      ctx.fillStyle = i === activeIdx ? accent : i < activeIdx ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.fillText(w, x, y);
      x += ctx.measureText(w + ' ').width;
    });
  });
  ctx.restore();
}

// ── SİNEMATİK SAHNE TABLOLARI ────────────────────────────────────────────────
// Her senaryo 4 sahne: kanca → değer/rakam → kanıt → kapanış (yanıtla-CTA).
// Rakamların tamamı ilgili senaryonun eski telefon ekranındaki değerlerden alınmıştır.
// Sahne tipleri: hook | slider | stat | list | close
const CINE_SCENES = {
  promo_canli_sistem: [
    { type: 'hook', photo: 'hero_daily35_front', focusX: 0.1, chip: '🔥 2026 IVECO DAILY • CANLI FİYAT', line1: 'BAYİ BAYİ', line2: 'GEZMEYİN!', sub: 'Aracınızı telefondan seçin, net fiyatı anında görün' },
    { type: 'slider', photo: 'hero_daily72_box', focusX: 0.35, h1: 'PEŞİNATI KAYDIR,', h2: 'TAKSİT ANINDA ÇIKSIN', label: 'Peşinat', from: 500000, to: 1000000, round: 10000, suffix: ' TL',
      rows: [{ label: 'İlk 6 ay', value: '0 TL', big: true }, { label: '7. aydan itibaren', value: '~61.825 TL/ay' }] },
    { type: 'stat', big: '%20', h: 'KDV AVANTAJI',
      rows: [{ label: 'Net fiyat', value: '2.170.000 TL' }, { label: 'İndirilecek KDV', value: '~361.667 TL', color: '#4ade80' }],
      button: { text: '💬 Muhasebecime Gönder', ok: '✅ Hesap muhasebecinize gitti' } },
    { type: 'close', keyword: 'FİYAT', sub: 'özel fiyatı hemen göndereyim', photo: 'hero_daily35_box' }
  ],
  kilavuz: [
    { type: 'hook', photo: 'hero_daily35_box', focusX: 0.1, chip: '📲 3 ADIMDA • TELEFONDAN', line1: 'ARACINI SEÇ,', line2: 'TAKSİTİ GÖR', sub: 'Daily, Eurocargo, S-Way ve T-Way tek ekranda' },
    { type: 'list', h1: '3 DOKUNUŞ', h2: 'ARACINIZ HAZIR',
      rows: [
        { icon: '1️⃣', title: 'Teker tipi', value: 'Tek / Çift' },
        { icon: '2️⃣', title: 'Şasi boyu', value: 'Kısa / Orta / Uzun' },
        { icon: '3️⃣', title: 'Vites', value: 'Manuel / Hi-Matic' }
      ] },
    { type: 'stat', big: '0 TL', h: 'İLK 6 AY ÖDEME',
      rows: [{ label: 'Kalan kredi', value: '1.000.000 TL' }, { label: '7. aydan itibaren', value: '~61.825 TL/ay', color: '#4ade80' }],
      button: { text: '💬 Ortağıma Gönder', ok: '✅ Hesap ortağınıza gitti' } },
    { type: 'close', keyword: 'FİYAT', sub: 'size özel hesabı hemen göndereyim', photo: 'hero_daily35_front' }
  ],
  coktan_secmeli: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: '🛻 DAILY 3.5 TON & 7 TON', line1: 'UZUN LİSTE YOK', line2: '3 ADIMDA HAZIR', sub: 'Kaybolmadan, adım adım aracınızı seçin' },
    { type: 'list', h1: 'TEKER VE ŞASİ', h2: 'TEK DOKUNUŞLA',
      rows: [
        { photo: 'daily35_sasi', title: '35S Tek Teker', value: '1.905.000 TL’den' },
        { photo: 'daily70', title: '35C Çift Teker', value: '2.035.000 TL' },
        { icon: '📏', title: 'Şasi boyu', value: 'Kısa / Orta / Uzun' }
      ] },
    { type: 'stat', big: '2.170.000 TL', h: 'NET FİYAT ANINDA',
      rows: [{ label: 'Daily 3.5T • Orta şasi', value: 'Otomatik' }, { label: 'İndirilecek KDV', value: '~361.667 TL', color: '#4ade80' }] },
    { type: 'close', keyword: 'FİYAT', sub: 'işinize uygun Iveco’yu birlikte seçelim', photo: 'hero_daily35_box' }
  ],
  takas: [
    { type: 'hook', photo: 'hero_daily72_box', focusX: 0.35, chip: '🔄 TAKAS + KREDİ', line1: 'ESKİ ARACIN', line2: 'PEŞİNAT OLSUN', sub: 'Ayda kaç liraya sıfır Iveco’ya geçeceğinizi görün' },
    { type: 'slider', photo: 'hero_daily35_box', focusX: 0.1, h1: 'TAKAS DÜŞSÜN,', h2: 'SADECE FARKI ÖDE', label: 'Takas değeri', from: 1000000, to: 1200000, round: 10000, suffix: ' TL',
      rows: [{ label: 'Kalan fark', value: '1.190.000 TL', big: true }, { label: 'Sıfır 2026 IVECO', value: '2.390.000 TL' }] },
    { type: 'stat', big: '%0', h: 'FAİZ VEYA 6 AY ERTELEME',
      rows: [{ label: '12 ay %0 taksit', value: '~99.167 TL/ay', color: '#4ade80' }, { label: 'Ekspertiz', value: '4 fotoğraf' }],
      button: { text: '📸 Fotoğrafları Gönder', ok: '✅ Ekspertiz talebiniz alındı' } },
    { type: 'close', keyword: 'TAKAS', sub: 'aracınızın değerini hemen söyleyeyim', photo: 'hero_daily72_box' }
  ],
  odemesiz: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: '⏳ ÖDEMESİZ KREDİ', line1: 'ŞİMDİ AL,', line2: '6 AY SONRA ÖDE', sub: 'Aracınız bugün çalışsın, ilk taksit 7. ayda' },
    { type: 'stat', big: '6 AY', h: 'ÖDEMESİZ • 5M TL’YE KADAR',
      rows: [{ label: 'Kredi', value: '1.000.000 TL' }, { label: '7. aydan itibaren', value: '~61.825 TL/ay', color: '#4ade80' }] },
    { type: 'list', h1: '5 BANKA', h2: 'TEK EKRANDA',
      rows: [
        { icon: '🌿', title: 'Kuveyt Türk', value: '1.2M %0' },
        { icon: '🕌', title: 'Albaraka Türk', value: '1.5M %0' },
        { icon: '🍀', title: 'Garanti BBVA', value: '1.1M %0' },
        { icon: '🏛️', title: 'TEB & Cetelem', value: '1.0M %0' },
        { icon: '🦁', title: 'Akbank & İş Bankası', value: '5M’ye kadar' }
      ] },
    { type: 'close', keyword: 'KREDİ', sub: 'en uygun bankayı birlikte seçelim', photo: 'hero_daily35_box' }
  ],
  kdv: [
    { type: 'hook', photo: 'hero_daily35_box', focusX: 0.1, chip: '🧾 YIL SONU VERGİ KALKANI', line1: '%20 KDV', line2: 'VERGİNDEN DÜŞ', sub: 'Vergi yerine filonuzu yenileyin' },
    { type: 'list', h1: 'NAKİT İNDİRİM', h2: 'KDV’YE EK OLARAK',
      rows: [
        { photo: 'daily70', title: 'Daily 7 Ton', value: '-260.000 TL' },
        { photo: 'tway', title: 'T-Way 12 Teker', value: '-325.000 TL' }
      ] },
    { type: 'stat', big: '%20', h: 'KDV + %20 AMORTİSMAN',
      rows: [{ label: 'Daily 7 Ton KDV', value: '398.333 TL', color: '#4ade80' }, { label: 'T-Way 12 Teker KDV', value: '958.333 TL', color: '#4ade80' }],
      button: { text: '💬 Muhasebecime Gönder', ok: '✅ Tablo muhasebecinize gitti' } },
    { type: 'close', keyword: 'KDV', sub: 'şirketinize özel tabloyu göndereyim', photo: 'hero_daily72_tall' }
  ],
  ihracat_euro: [
    { type: 'hook', photo: 'sway', photoMode: 'contain', chip: '💶 İHRACATÇIYA ÖZEL', line1: 'EURO İLE', line2: 'S-WAY ALIN', sub: 'S-Way çekici ve tüm seride Euro kredisi' },
    { type: 'slider', photo: 'sway', photoMode: 'contain', h1: 'PEŞİNATI SEÇ,', h2: 'EURO TAKSİTİ GÖR', label: 'Peşinat', from: 15000, to: 30000, round: 1000, prefix: '€',
      rows: [{ label: '12 ay %0 kâr payı', value: '~€7.750/ay', big: true }, { label: 'Net fiyat', value: '€123.000' }] },
    { type: 'stat', big: '%0', h: 'KÂR PAYI • 6 AY ERTELEME',
      rows: [{ label: 'S-Way net Euro', value: '€123.000', color: '#4ade80' }, { label: 'Liste fiyatı', value: '€129.000' }],
      button: { text: '💬 Ortağıma Gönder', ok: '✅ Plan ortağınıza gitti' } },
    { type: 'close', keyword: 'EURO', sub: 'Euro taksit planınızı göndereyim', photo: 'hero_eurocargo' }
  ],
  santiye_tway: [
    { type: 'hook', photo: 'tway', photoMode: 'contain', chip: '🏗️ MİKSER • HAFRİYAT • ÇEKİCİ', line1: '12 TEKER', line2: 'T-WAY', sub: 'Hazır beton, hafriyat ve ağır nakliyeye özel' },
    { type: 'list', h1: 'NAKİT FİYATLAR', h2: '325 BİN TL İNDİRİMLE',
      rows: [
        { photo: 'tway', title: 'T-Way Mikser', value: '5.750.000 TL' },
        { photo: 'tway', title: 'T-Way Hafriyat', value: '5.850.000 TL' },
        { photo: 'sway', title: 'S-Way Çekici', value: '€123.000' }
      ] },
    { type: 'stat', big: '~975 BİN TL', h: 'KDV KALKANI (HAFRİYAT)',
      rows: [{ label: 'Mikser KDV', value: '~958.333 TL', color: '#4ade80' }, { label: 'Hafriyat KDV', value: '~975.000 TL', color: '#4ade80' }],
      button: { text: '💬 Ortağıma Gönder', ok: '✅ Şantiye hesabı ortağınıza gitti' } },
    { type: 'close', keyword: 'FİYAT', sub: 'şantiye teklifini hemen hazırlayayım', photo: 'hero_eurocargo' }
  ],
  kantar: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: '⚖️ DOĞRU TONAJI SEÇİN', line1: '3.5 TON MU,', line2: '7 TON MU?', sub: 'B ehliyetli kamyonetten güçlü kamyona' },
    { type: 'list', h1: 'EUROCARGO MU,', h2: 'T-WAY Mİ?',
      rows: [
        { photo: 'eurocargo', title: 'Eurocargo 10–18 Ton', value: '3.330.000 TL’den' },
        { photo: 'tway', title: 'T-Way 12 Teker', value: '5.750.000 TL' }
      ] },
    { type: 'list', h1: 'TÜM MODELLER', h2: 'TEK EKRANDA',
      rows: [
        { photo: 'daily35_sasi', title: 'Daily 3.5 Ton', value: '1.905.000 TL’den' },
        { photo: 'daily70', title: 'Daily 7 Ton', value: '2.390.000 TL' },
        { photo: 'eurocargo', title: 'Eurocargo', value: '3.330.000 TL’den' },
        { photo: 'tway', title: 'T-Way 12 Teker', value: '5.750.000 TL' },
        { photo: 'sway', title: 'S-Way Çekici', value: '€123.000' }
      ] },
    { type: 'close', keyword: 'FİYAT', sub: 'tonajınıza uygun aracı birlikte seçelim', photo: 'hero_eurocargo' }
  ],
  promo_sifir_faiz_radar: [
    { type: 'hook', photo: 'hero_daily35_front', focusX: 0.1, chip: '🏦 5 BANKA TEK EKRANDA', line1: 'ŞUBE ŞUBE', line2: 'GEZMEYİN!', sub: 'Beş bankanın taksitini telefonda kıyaslayın' },
    { type: 'stat', big: '0 TL', h: 'İLK 6 AY ÖDEME',
      rows: [{ label: 'Kredi', value: '1.000.000 TL' }, { label: '7. aydan itibaren', value: '~61.825 TL/ay', color: '#4ade80' }] },
    { type: 'stat', big: '%0', h: 'KÂR PAYLI EURO KREDİSİ',
      rows: [{ label: 'İhracatçıya özel', value: 'Tek tuşla' }, { label: 'S-Way net Euro', value: '€123.000', color: '#4ade80' }] },
    { type: 'close', keyword: 'KREDİ', sub: 'ödeme planınızı hemen çıkarayım', photo: 'hero_daily72_box' }
  ],
  promo_takas_motoru: [
    { type: 'hook', photo: 'hero_daily72_box', focusX: 0.35, chip: '🔄 TAKAS MOTORU', line1: 'ESKİ ARACI DÜŞ,', line2: 'FARKI ÖDE', sub: 'Değeri sıfır araç fiyatından anında düşsün' },
    { type: 'slider', photo: 'hero_daily35_front', focusX: 0.1, h1: 'SADECE FARKA', h2: '%0 FAİZ', label: 'Takas değeri', from: 1000000, to: 1200000, round: 10000, suffix: ' TL',
      rows: [{ label: '12 ay %0 taksit', value: '~99.167 TL/ay', big: true }, { label: 'Kalan fark', value: '1.190.000 TL' }] },
    { type: 'stat', big: '15 DK', h: 'İÇİNDE TAKAS FİYATI',
      rows: [{ label: 'Gerekenler', value: '4 fotoğraf' }, { label: 'Dış • İç • KM • Ruhsat', value: 'WhatsApp’tan' }],
      button: { text: '📸 Fotoğrafları Gönder', ok: '✅ Ekspertiz talebiniz alındı' } },
    { type: 'close', keyword: 'TAKAS', sub: 'aracınızın değerini hemen söyleyeyim', photo: 'hero_daily35_front' }
  ],
  promo_vergi_kalkani: [
    { type: 'hook', photo: 'hero_eurocargo', focusX: 0.3, chip: '🧾 + %20 KDV AVANTAJI', line1: '325 BİN TL', line2: 'NAKİT İNDİRİM', sub: 'Yıl sonu vergisi yerine sıfır Iveco' },
    { type: 'stat', big: '%20', h: 'KDV + TAM AMORTİSMAN',
      rows: [{ label: 'Daily 7 Ton KDV', value: '398.333 TL', color: '#4ade80' }, { label: 'T-Way 12 Teker KDV', value: '958.333 TL', color: '#4ade80' }] },
    { type: 'stat', big: '1 TUŞ', h: 'MALİ MÜŞAVİRE RAPOR',
      rows: [{ label: 'Şasi faturası', value: 'Hemen' }, { label: 'KDV tablosu', value: 'WhatsApp’tan' }],
      button: { text: '💬 Muhasebecime Gönder', ok: '✅ KDV raporu gönderildi' } },
    { type: 'close', keyword: 'KDV', sub: 'vergi kalkanınızı hemen hesaplayayım', photo: 'hero_daily35_box' }
  ]
};

export default function WhatsAppGuideVideoModal({ isOpen, onClose }) {
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const startTimeRef = useRef(null);
  const audioCtxRef = useRef(null);
  const audioBufferCacheRef = useRef({});
  const activePreviewSourceRef = useRef(null);
  const lastSpokenStepRef = useRef(-1);
  const loadedImagesRef = useRef({});

  const [scenarioIdx, setScenarioIdx] = useState(8);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [voiceMode, setVoiceMode] = useState('male_ahmet'); // 'male_ahmet' | 'male_baritone' | 'muted'
  const [bgMusicEnabled, setBgMusicEnabled] = useState(true);
  const [liveAudioPreview, setLiveAudioPreview] = useState(false);

  const currentScenario = VIDEO_SCENARIOS[scenarioIdx] || VIDEO_SCENARIOS[0];

  // Sistemdeki gerçek araç ve üstyapı görsellerini Canvas için belleğe yükle
  useEffect(() => {
    Object.entries(SYSTEM_IMAGE_URLS).forEach(([key, url]) => {
      if (loadedImagesRef.current[key]) return;
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImagesRef.current[key] = img;
      };
      img.src = url;
    });
  }, []);

  // Yuvarlatılmış beyaz/vitrin çerçeve içinde gerçek araç fotoğrafı çizen yardımcı (Canlı Ken-Burns Zoom/Pan + Parlak Işık Geçişi)
  const drawVehiclePhotoBox = (ctx, imgKey, x, y, w, h, radius = 14, borderColor = '#38bdf8', mode = 'contain', bg = '#ffffff') => {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = bg;
    ctx.fill();
    if (borderColor) {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
    }
    ctx.clip();

    const tNow = performance.now() / 1000;
    const phase = (x * 0.007) + (y * 0.005);
    const kenBurnsZoom = 1 + 0.075 * ((Math.sin(tNow * 2.1 + phase) + 1) / 2);
    const panX = Math.cos(tNow * 1.6 + phase) * 5;
    const panY = Math.sin(tNow * 1.4 + phase) * 3;

    const img = loadedImagesRef.current[imgKey];
    if (img && img.complete && img.naturalWidth > 0) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const pad = mode === 'contain' ? 6 : 0;
      const availW = w - pad * 2;
      const availH = h - pad * 2;
      const baseScale = mode === 'cover'
        ? Math.max(availW / iw, availH / ih)
        : Math.min(availW / iw, availH / ih);
      const scale = baseScale * kenBurnsZoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = x + (w - dw) / 2 + panX;
      const dy = y + (h - dh) / 2 + panY;
      ctx.drawImage(img, dx, dy, dw, dh);

      // Canlı parlak vitrin ışık hüzmesi (Glossy Shimmer Sweep)
      const sweepPos = ((tNow * 0.65 + phase) % 1.8) - 0.4;
      const sweepX = x + sweepPos * w;
      const shimmer = ctx.createLinearGradient(sweepX - 36, y, sweepX + 36, y + h);
      shimmer.addColorStop(0, 'rgba(255,255,255,0)');
      shimmer.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      shimmer.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shimmer;
      ctx.fillRect(x, y, w, h);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('IVECO 2026', x + w / 2, y + h / 2 + 7);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  };

  // Ortak: Gerçek sistemdeki 6 Resimli Araç Grubu Seçici Gridini Çizer
  const drawSixPhotoCategoryGrid = (ctx, contentX, topY, contentW, activeIdx = 0) => {
    drawRoundedRect(ctx, contentX, topY, contentW, 325, 22);
    ctx.fillStyle = '#111d35';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('👇 HANGİ ARAÇ GRUBUNA BAKIYORSUNUZ? (GERÇEK GÖRSELLİ SEÇİCİ)', contentX + 22, topY + 38);

    const cats = [
      { key: 'daily35_sasi', title: '3.5 Ton Kamyonet', sub: 'B Ehliyet • Tek/Çift Teker' },
      { key: 'daily_van', title: 'Kapalı Panelvan', sub: 'B Ehliyet • 12-18 m³' },
      { key: 'daily70', title: '7 Ton Kamyon', sub: 'Daily 70C • Kısa/Orta/Uzun' },
      { key: 'eurocargo', title: 'Eurocargo', sub: '10–18 Ton • 14–20 Palet' },
      { key: 'sway', title: 'S-Way Çekici (Tır)', sub: '500–580 BG • Uzun Yol' },
      { key: 'tway', title: 'Mikser & Hafriyat', sub: 'T-Way • 12 & 10 Teker' }
    ];

    cats.forEach((c, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = contentX + 20 + col * 288;
      const by = topY + 54 + row * 128;
      const isHot = idx === activeIdx;

      drawRoundedRect(ctx, bx, by, 276, 116, 16);
      ctx.fillStyle = isHot ? 'rgba(2, 132, 199, 0.36)' : '#0b1324';
      ctx.fill();
      ctx.lineWidth = isHot ? 3.5 : 1.5;
      ctx.strokeStyle = isHot ? '#fde047' : 'rgba(148, 163, 184, 0.28)';
      ctx.stroke();

      // Sol tarafında gerçek araç fotoğrafı
      drawVehiclePhotoBox(ctx, c.key, bx + 10, by + 14, 88, 62, 10, isHot ? '#fde047' : '#38bdf8', 'contain');

      ctx.fillStyle = isHot ? '#fde047' : '#ffffff';
      ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(c.title, bx + 106, by + 38);

      ctx.fillStyle = isHot ? '#e0f2fe' : '#93c5fd';
      ctx.font = '700 15px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(c.sub, bx + 106, by + 64);

      if (isHot) {
        drawRoundedRect(ctx, bx + 106, by + 76, 110, 26, 8);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = '900 14px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('✓ SEÇİLDİ', bx + 124, by + 94);
      }
    });
  };

  // Ortak: Çoktan Seçmeli 3 Adımlı Sihirbaz Kutusu Çizer (Tek/Çift Teker -> Kısa/Orta/Uzun Şasi -> Manuel/Otomatik)
  const drawMultipleChoiceWizardBox = (ctx, contentX, topY, contentW, mode = 'kamyonet35', stepLocalT = 0.5) => {
    drawRoundedRect(ctx, contentX, topY, contentW, 470, 24);
    const grad = ctx.createLinearGradient(0, topY, 0, topY + 470);
    grad.addColorStop(0, '#132342');
    grad.addColorStop(1, '#0c172e');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText(
      mode === 'daily70'
        ? '🚛 DAILY 7 TON KAMYON (70C) — ÇOKTAN SEÇMELİ ŞASİ & VİTES SEÇİCİ'
        : '🛻 3.5 TON KAMYONET — 3 ADIMDA ÇOKTAN SEÇMELİ ARAÇ SİHİRBAZI',
      contentX + 24,
      topY + 42
    );

    // 1. ADIM: TEKER / KABİN SEÇİMİ
    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('1. ADIM — Teker / Model Tipi Seçin:', contentX + 24, topY + 78);

    const step1Opts = mode === 'daily70'
      ? [
          { title: '💪 70C Çift Teker Kamyon', sub: '4.8 Ton Yük • 3.0 Motor', active: true },
          { title: '🚐 70C Dev Panelvan (19.6 m³)', sub: '5.12m İç Boy • 180 BG', active: false },
          { title: '❄️ Klimalı & C-Profil Şasi', sub: '-260.000 TL Nakit İndirimli', active: false }
        ]
      : [
          { title: '💪 35C Çift Teker', sub: '3.0 Büyük Motor (160 BG)', active: stepLocalT < 0.7 },
          { title: '🛞 35S Tek Teker', sub: '2.3 Motor • -190B İndirim', active: stepLocalT >= 0.7 },
          { title: '👷 Çift Kabin (6+1)', sub: 'Ekip + 3.0m Açık Kasa', active: false }
        ];

    step1Opts.forEach((o, i) => {
      const ox = contentX + 24 + i * 284;
      const oy = topY + 90;
      drawRoundedRect(ctx, ox, oy, 272, 82, 14);
      ctx.fillStyle = o.active ? 'rgba(16, 185, 129, 0.28)' : '#091122';
      ctx.fill();
      ctx.lineWidth = o.active ? 3 : 1.5;
      ctx.strokeStyle = o.active ? '#4ade80' : '#334155';
      ctx.stroke();

      ctx.fillStyle = o.active ? '#4ade80' : '#ffffff';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.title, ox + 16, oy + 34);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 16px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.sub, ox + 16, oy + 62);
    });

    // 2. ADIM: KISA / ORTA / UZUN ŞASİ SEÇİMİ
    ctx.fillStyle = '#fde047';
    ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('2. ADIM — Şasi Boyu (Kısa / Orta / Uzun) Seçin:', contentX + 24, topY + 206);

    const step2Opts = mode === 'daily70'
      ? [
          { title: '📏 Kısa Şasi (3750)', kasa: '4.1 – 4.3m Kasa Uygun', active: false },
          { title: '📐 Orta Şasi (4350)', kasa: '5.1 – 5.3m Kasa (10 Palet)', active: stepLocalT < 0.5 },
          { title: '🚛 Uzun Şasi (4750)', kasa: '5.6 – 5.9m Kasa (12 Palet)', active: stepLocalT >= 0.5 }
        ]
      : [
          { title: '📏 Kısa Şasi (3450)', kasa: '3.5 – 3.8 Metre Kasa', active: false },
          { title: '📐 Orta Şasi (3750)', kasa: '4.1 – 4.3 Metre Kasa', active: stepLocalT < 0.55 },
          { title: '🚛 Uzun Şasi (4100)', kasa: '4.5 – 4.8 Metre Kasa', active: stepLocalT >= 0.55 }
        ];

    step2Opts.forEach((o, i) => {
      const ox = contentX + 24 + i * 284;
      const oy = topY + 218;
      drawRoundedRect(ctx, ox, oy, 272, 86, 14);
      ctx.fillStyle = o.active ? 'rgba(245, 158, 11, 0.28)' : '#091122';
      ctx.fill();
      ctx.lineWidth = o.active ? 3 : 1.5;
      ctx.strokeStyle = o.active ? '#fde047' : '#334155';
      ctx.stroke();

      ctx.fillStyle = o.active ? '#fde047' : '#ffffff';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.title, ox + 16, oy + 34);
      ctx.fillStyle = '#86efac';
      ctx.font = '800 16px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.kasa, ox + 16, oy + 64);
    });

    // 3. ADIM: SON SEÇİM (MANUEL / OTOMATİK VİTES)
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('3. ADIM (SON SEÇİM) — Vites Tipini Seçin:', contentX + 24, topY + 338);

    const step3Opts = [
      { title: '⚙️ Manuel Vites', sub: '6 İleri Manuel Şanzıman', active: stepLocalT < 0.45 },
      { title: '⚡ Otomatik (Hi-Matic)', sub: '8 İleri Tam Otomatik', active: stepLocalT >= 0.45 },
      { title: '🔄 İkisini Karşılaştır', sub: 'Manuel & Otomatik Yan Yana', active: false }
    ];

    step3Opts.forEach((o, i) => {
      const ox = contentX + 24 + i * 284;
      const oy = topY + 350;
      drawRoundedRect(ctx, ox, oy, 272, 92, 14);
      ctx.fillStyle = o.active ? 'rgba(34, 197, 94, 0.28)' : '#091122';
      ctx.fill();
      ctx.lineWidth = o.active ? 3 : 1.5;
      ctx.strokeStyle = o.active ? '#22c55e' : '#334155';
      ctx.stroke();

      ctx.fillStyle = o.active ? '#4ade80' : '#ffffff';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.title, ox + 16, oy + 36);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 16px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(o.sub, ox + 16, oy + 66);
    });
  };

  // Canlı Hareketli Dokunma İmleci + Dalga (Ripple) Çizici
  const drawAnimatedTouchCursor = (ctx, x, y, stepLocalT, color = '#4ade80') => {
    const pulse = (Math.sin(stepLocalT * Math.PI * 6) + 1) / 2;
    const ringR = 22 + pulse * 26;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.fillStyle = `${color}28`;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.font = '56px "Segoe UI Emoji", Arial';
    ctx.fillText('👆', x - 18, y + 52 + pulse * 6);
    ctx.restore();
  };

  // Senaryo bazlı özel telefon içi ekran çizici (TÜM SENARYOLAR VE TÜM ADIMLAR CANLI HAREKETLİ!)
  const renderPhoneScreenContent = (ctx, scId, stepIdx, stepLocalT, phoneX, phoneY, phoneW) => {
    const contentX = phoneX + 34;
    const contentW = phoneW - 68;
    const enterP = easeOutCubic(Math.min(1, stepLocalT * 3.2));

    // 4. Adım tüm senaryolarda gerçek araç görsel vitrinli, kayan fotoğraf karuselli "Şimdi Linke Dokunun" final ekranıdır
    if (stepIdx === 3) {
      drawRoundedRect(ctx, contentX, phoneY + 108, contentW, 1110, 30);
      const ctaGrad = ctx.createLinearGradient(0, phoneY + 108, 0, phoneY + 1218);
      ctaGrad.addColorStop(0, '#0f291e');
      ctaGrad.addColorStop(1, '#091526');
      ctx.fillStyle = ctaGrad;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#22c55e';
      ctx.stroke();

      // Üstte 4 Gerçek Araç Fotoğraflı Canlı Parlayan Vitrin Şeridi
      const showcaseKeys = ['daily35_sasi', 'daily70', 'eurocargo_big', 'tway'];
      const activeShowIdx = Math.floor(stepLocalT * 4) % 4;
      showcaseKeys.forEach((k, idx) => {
        const isCurrent = idx === activeShowIdx;
        const liftY = isCurrent ? -8 : 0;
        drawVehiclePhotoBox(
          ctx,
          k,
          contentX + 36 + idx * 208,
          phoneY + 132 + liftY,
          194,
          110,
          14,
          isCurrent ? '#fde047' : '#4ade80',
          'cover'
        );
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`🚀 ${currentScenario.dayLabel.toUpperCase()}`, CANVAS_W / 2, phoneY + 282);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('2026 IVECO ÇOKTAN SEÇMELİ KATALOG', CANVAS_W / 2, phoneY + 332);
      ctx.fillText('& KART İÇİ TAKSİT / 6 AY ERTELEME', CANVAS_W / 2, phoneY + 378);

      const scenarioBullets = {
        kilavuz: [
          '✅  Resimli 6 araç grubundan işinize uygun olanı seçin',
          '✅  Çoktan Seçmeli: Tek/Çift Teker → Kısa/Orta/Uzun Şasi → Vites',
          '✅  Karttaki "💳 Taksit & Takas Hesapla" (TL & Euro Kredi) açın',
          '✅  Hemen Taksit (%0 Faiz) veya 6 Ay Erteleme (İlk 6 Ay 0 TL) seçin',
          '✅  "💬 Son Oluru / Dip Fiyatı Sor" ile Can Murat’a ulaşın'
        ],
        coktan_secmeli: [
          '🛻  1. Adım: 35C Çift Teker, 35S Tek Teker veya Çift Kabin seçin',
          '📏  2. Adım: Kısa (3.5m), Orta (4.3m) veya Uzun Şasi (4.8m / 5.9m)',
          '⚙️  3. Adım: Manuel veya 8 İleri Otomatik (Hi-Matic) seçin',
          '🚛  Daily 7 Ton Kamyonda da Kısa / Orta / Uzun çoktan seçmeli!',
          '💬  Seçtiğiniz aracın kartından son dip fiyatı tek tuşla sorun'
        ],
        takas: [
          '🔄  Kart içindeki "💳 Taksit & Takas Hesapla" kutusunu açın',
          '💰  500 Bin, 1 Milyon, 1.5 Milyon, 2 Milyon TL hazır tuşlar',
          '🔥  Üste kalan farka 1.2M TL %0 Faiz imkanı',
          '⏳  İsterseniz "6 Ay Erteleme (İlk 6 Ay 0 TL)" seçeneğini açın',
          '📸  4 Resimle (Dış, İç, KM, Ruhsat) hızlı ön ekspertiz'
        ],
        odemesiz: [
          '⏳  Kart içinde tek tuşla "6 Ay Erteleme (İlk 6 Ay 0 TL)" seçimi!',
          '💰  Aracı bugün teslim alıp çalıştırın, taksit 7. ayda başlasın',
          '🔥  Hemen başlayan planda 1.2M - 2M TL %0 Faiz avantajı',
          '📅  6+24 Ay ve 6+36 Ay resmi anlaşmalı banka oranları',
          '⚡  Şubeye gitmeden tüm banka taksitlerini canlı kıyaslayın'
        ],
        kdv: [
          '🧾  Her araçta %20 İndirilebilir KDV Vergi Kalkanı',
          '💵  Daily 7 Ton’da 260 Bin, 12 Teker T-Way’de 325 Bin TL İndirim',
          '⚡  Üstyapıyı beklemeden hemen ŞASİ faturası kesim avantajı',
          '📤  "Muhasebeye Gönder" ile KDV tablosunu müşavirinize atın',
          '📈  Devlete vergi yerine şirketinizin filosuna sıfır araç alın'
        ],
        ihracat_euro: [
          '🇪🇺  32 Sayılı Karar kapsamında İhracatçıya Özel Euro (€) Kredisi',
          '💶  Kart içinde "🇹🇷 TL Kredi | 💶 İhracatçı Euro Kredisi" sekmesi',
          '🔥  12-24 Ay %0 Kâr Payı veya 6 Ay Ertelemeli Euro',
          '🏦  Garanti BBVA & Albaraka & DenizBank 12 - 24 - 36 - 48 Ay Euro Taksit',
          '💬  Euro ödeme planınızla birlikte özel filo dip fiyatını sorun'
        ],
        santiye_tway: [
          '🏗️  T-Way 12 Teker (8x4) Mikser: 5.750.000 TL (-325.000 TL İndirim)',
          '🪨  T-Way 12 Teker (8x4) Hafriyat: 5.850.000 TL (-325.000 TL İndirim)',
          '🛣️  S-Way 500 / 580 BG Çekici: €123.000’dan başlayan Euro fiyatı',
          '🧾  Şantiye grubunda araç başı ~975.000 TL %20 KDV mahsubu',
          '💬  Şantiyenize özel toplu alım ve son dip fiyatı hemen sorun'
        ],
        kantar: [
          '🚐  Daily 3.5 Ton: Çoktan Seçmeli Kısa/Orta/Uzun • 1.905.000 TL’den',
          '🚛  Daily 7 Ton Kamyon: Kısa/Orta/Uzun • 2.390.000 TL’den (-260B)',
          '🚚  Eurocargo (10–18 Ton • 14–20 Palet): 3.330.000 TL’den başlayan',
          '🏗️  T-Way 12 Teker Mikser & Hafriyat: 5.750.000 TL Nakit Fırsatı',
          '💳  Her araç kartının içinde tek tuşla TL, Euro & 6 Ay Erteleme'
        ],
        promo_canli_sistem: [
          '🚀  Bayi gezmeden 30 saniyede telefonunuzdan canlı teklif alın',
          '🎛️  Peşinat & vade sürgüsünü kaydırın, aylık taksit canlı hesaplansın',
          '🏦  5 anlaşmalı bankanın %0 faiz ve 6 ay erteleme planlarını görün',
          '🧾  Her kartta %20 KDV mahsubu ve nakit indirimi anında hesaplanır',
          '📤  Tek tuşla tüm hesabı ortağınıza veya muhasebecinize gönderin'
        ],
        promo_sifir_faiz_radar: [
          '🏦  Kuveyt Türk, Albaraka, Garanti, İş Bankası & DenizBank tek ekranda',
          '⏳  "6 Ay Ödemesiz" tuşuyla ilk 6 ay 0 TL ödeyip aracınızı çalıştırın',
          '🔥  Hemen başlayan planda 1.2M TL’ye kadar %0 Faiz fırsatı',
          '💶  İhracatçılara tek tuşla Euro (€) kredisi & S-Way €123.000 Net',
          '⚡  Şubeye gitmeden kendi kredi tablonuzu telefonunuzda çıkarın'
        ],
        promo_takas_motoru: [
          '🔄  Eski aracınızı ilanla uğraşmadan değerinde takasa verin',
          '📉  Takas bedeli sıfır IVECO fiyatından sistemde anında düşer',
          '🔥  Sadece üste kalan farka %0 Faiz veya 6 Ay Erteleme kullanın',
          '📸  4 fotoğraf (Dış, İç, KM, Ruhsat) ile WhatsApp’tan hızlı ekspertiz',
          '💬  Üste kaç TL kaldığını ve aylık taksiti 10 saniyede canlı görün'
        ],
        promo_vergi_kalkani: [
          '🧾  Her sıfır IVECO’da %20 İndirilebilir KDV Vergi Kalkanı',
          '💵  Daily 7T’de 260 Bin, 12 Teker T-Way’de 325 Bin TL Nakit İndirimi',
          '📊  1. yıl tam amortisman + KDV mahsubuyla net şirket maliyeti düşer',
          '📤  Tek tuşla tüm KDV ve taksit raporunu mali müşavirinize gönderin',
          '📈  Devlete vergi ödemek yerine şirketinizin filosuna yeni araç katın'
        ]
      };

      const bullets = scenarioBullets[scId] || scenarioBullets.kilavuz;
      const activeBulletIdx = Math.floor(stepLocalT * bullets.length * 1.6) % bullets.length;
      const scrollWave = Math.sin(stepLocalT * Math.PI * 2) * 8;
      ctx.textAlign = 'left';
      bullets.forEach((b, idx) => {
        const itemAppear = easeOutCubic(Math.min(1, Math.max(0, (stepLocalT - idx * 0.06) * 4.0)));
        const isCurrentRow = idx === activeBulletIdx;
        const rowShiftX = isCurrentRow ? 10 : 0;
        const by = phoneY + 408 + idx * 80 + (1 - itemAppear) * 20 + scrollWave * 0.4;
        ctx.save();
        ctx.globalAlpha = itemAppear;
        drawRoundedRect(ctx, contentX + 34 + rowShiftX, by, contentW - 68, 68, 16);
        ctx.fillStyle = isCurrentRow ? 'rgba(34, 197, 94, 0.28)' : 'rgba(15, 23, 42, 0.82)';
        ctx.fill();
        ctx.lineWidth = isCurrentRow ? 3 : 1.5;
        ctx.strokeStyle = isCurrentRow ? '#fde047' : 'rgba(148, 163, 184, 0.22)';
        ctx.stroke();

        // Canlı dolan ilerleme şeridi
        if (isCurrentRow) {
          const barFillW = (contentW - 88) * ((stepLocalT * bullets.length * 1.6) % 1);
          drawRoundedRect(ctx, contentX + 44 + rowShiftX, by + 58, Math.max(24, barFillW), 5, 3);
          ctx.fillStyle = '#4ade80';
          ctx.fill();
        }

        ctx.fillStyle = isCurrentRow ? '#fef08a' : '#e2e8f0';
        ctx.font = isCurrentRow ? '900 23px "Segoe UI", Inter, Arial, sans-serif' : '700 22px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(b, contentX + 56 + rowShiftX, by + 42);
        ctx.restore();
      });

      // Yeni Müşteri Avantajı: Ortağa / Muhasebeciye WhatsApp Gönderim Canlı Kartı
      const sharePulse = (Math.sin(stepLocalT * Math.PI * 8) + 1) / 2;
      drawRoundedRect(ctx, contentX + 40, phoneY + 818, contentW - 80, 62, 16);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#34d399';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('📤 Tüm Hesabı Tek Tuşla Ortağınıza / Muhasebecinize (WhatsApp) Gönderin!', CANVAS_W / 2, phoneY + 857);

      const bounceY = Math.sin(stepLocalT * Math.PI * 6) * 10;
      drawRoundedRect(ctx, contentX + 40, phoneY + 894 + bounceY, contentW - 80, 162, 26);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.lineWidth = 3 + sharePulse * 2;
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#052e16';
      ctx.font = '900 35px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('👇 HEMEN AŞAĞIDAKİ LİNKE DOKUNUN!', CANVAS_W / 2, phoneY + 958 + bounceY);

      ctx.font = '800 24px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('iveco-crm.onrender.com/fiyat-listesi', CANVAS_W / 2, phoneY + 1012 + bounceY);

      // Canlı Gezen Dokunma İmleci (Satırlardan Yeşil Link Butonuna Kayar)
      const cursorTargetY = stepLocalT < 0.55
        ? phoneY + 440 + activeBulletIdx * 80
        : phoneY + 965 + bounceY;
      const cursorTargetX = stepLocalT < 0.55
        ? contentX + contentW - 110
        : CANVAS_W / 2 + 230;
      drawAnimatedTouchCursor(ctx, cursorTargetX, cursorTargetY, stepLocalT, '#fde047');

      ctx.fillStyle = '#fde047';
      ctx.font = '800 24px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('Satış Sorumlusu Can Murat • 0544 622 59 31 | IVECO ERC Samsun', CANVAS_W / 2, phoneY + 1145);
      ctx.textAlign = 'left';
      return;
    }

    // ── SENARYO 2 (ÇOKTAN SEÇMELİ KAMYONET & 7T KAMYON SİHİRBAZI) HER ADIM FARKLI & HAREKETLİ ──
    if (scId === 'coktan_secmeli') {
      if (stepIdx === 0) {
        const activeCat = stepLocalT < 0.5 ? 0 : 2;
        drawSixPhotoCategoryGrid(ctx, contentX, phoneY + 102, contentW, activeCat);
        drawMultipleChoiceWizardBox(ctx, contentX, phoneY + 448, contentW, activeCat === 0 ? 'kamyonet35' : 'daily70', stepLocalT);
        drawAnimatedTouchCursor(
          ctx,
          activeCat === 0 ? contentX + 160 : contentX + 720,
          phoneY + 215,
          stepLocalT,
          '#fde047'
        );

        drawRoundedRect(ctx, contentX + 36, phoneY + 1120, contentW - 72, 100, 20);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👆 Kamyonet ve 7 Ton Kamyonda 3 Adımlı Çoktan Seçmeli Sistem!', CANVAS_W / 2, phoneY + 1180);
        ctx.textAlign = 'left';
        return;
      }

      if (stepIdx === 1) {
        // Sahne 2: 1. Adım Teker Seçimi -> 2. Adım Kısa/Orta/Uzun Şasi Seçimi Canlı Geçişi
        drawMultipleChoiceWizardBox(ctx, contentX, phoneY + 102, contentW, 'kamyonet35', stepLocalT);
        const cursorX = stepLocalT < 0.5 ? contentX + 440 : contentX + 720;
        const cursorY = stepLocalT < 0.35 ? phoneY + 235 : phoneY + 365;
        drawAnimatedTouchCursor(ctx, cursorX, cursorY, stepLocalT, '#fde047');

        // Altta Şasi Boyu Karşılaştırma Görsel Kartı (Kısa 3.8m -> Orta 4.3m -> Uzun 4.8m)
        const boxY = phoneY + 592;
        drawRoundedRect(ctx, contentX, boxY, contentW, 505, 24);
        ctx.fillStyle = '#13223e';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fde047';
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('📏 KISA / ORTA / UZUN ŞASİ — KASA ÖLÇÜSÜ CANLI ÖNİZLEME:', contentX + 26, boxY + 46);

        const chassisCards = [
          { title: '1. Kısa Şasi (3450)', kasa: '3.50 – 3.80m Kasa', palet: '6 Euro Palet • Şehir İçi', price: '1.905.000 TL’den', img: 'daily35_sasi' },
          { title: '2. Orta Şasi (3750)', kasa: '4.10 – 4.30m Kasa', palet: '8 Euro Palet • Standart', price: '1.950.000 TL’den', img: 'ustyapi_35' },
          { title: '3. Uzun Şasi (4100)', kasa: '4.50 – 4.80m Kasa', palet: '9–10 Palet • Maks. Hacim', price: '2.100.000 TL (-190B!)', img: 'daily70' }
        ];
        const hotIdx = stepLocalT < 0.33 ? 0 : stepLocalT < 0.66 ? 1 : 2;
        chassisCards.forEach((c, idx) => {
          const cy = boxY + 68 + idx * 138;
          const isHot = idx === hotIdx;
          drawRoundedRect(ctx, contentX + 24, cy, contentW - 48, 124, 16);
          ctx.fillStyle = isHot ? 'rgba(245, 158, 11, 0.24)' : '#0b1324';
          ctx.fill();
          ctx.lineWidth = isHot ? 3 : 1.5;
          ctx.strokeStyle = isHot ? '#fde047' : '#334155';
          ctx.stroke();

          drawVehiclePhotoBox(ctx, c.img, contentX + 38, cy + 14, 146, 96, 12, isHot ? '#fde047' : '#38bdf8', 'cover');

          ctx.fillStyle = isHot ? '#fde047' : '#ffffff';
          ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(c.title, contentX + 204, cy + 42);

          ctx.fillStyle = '#86efac';
          ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(`${c.kasa}  •  ${c.palet}`, contentX + 204, cy + 76);

          ctx.fillStyle = '#38bdf8';
          ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(`Peşin: ${c.price}`, contentX + 204, cy + 106);
        });

        drawRoundedRect(ctx, contentX + 36, phoneY + 1120, contentW - 72, 100, 20);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👆 Kısa, Orta veya Uzun Şasiyi Seçin; Kasa Boyunu Anında Görün!', CANVAS_W / 2, phoneY + 1180);
        ctx.textAlign = 'left';
        return;
      }

      if (stepIdx === 2) {
        // Sahne 3: Son Seçim (Manuel vs Otomatik) + Anında Açılan Araç Kartı & Taksit Hesabı
        const is70Mode = stepLocalT >= 0.5;
        drawMultipleChoiceWizardBox(ctx, contentX, phoneY + 102, contentW, is70Mode ? 'daily70' : 'kamyonet35', stepLocalT);
        drawAnimatedTouchCursor(ctx, contentX + 450, phoneY + 490, stepLocalT, '#4ade80');

        const cardY = phoneY + 592 + (1 - enterP) * 35;
        drawRoundedRect(ctx, contentX, cardY, contentW, 505, 24);
        ctx.fillStyle = '#162544';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#22c55e';
        ctx.stroke();

        drawRoundedRect(ctx, contentX + 24, cardY + 20, contentW - 48, 44, 10);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          is70Mode
            ? '✅ DAILY 7 TON KAMYON (70C) UZUN ŞASİ OTOMATİK KARTI AÇILDI:'
            : '✅ DAILY 3.5 TON ÇİFT TEKER UZUN ŞASİ OTOMATİK KARTI AÇILDI:',
          contentX + 40,
          cardY + 49
        );

        drawVehiclePhotoBox(ctx, is70Mode ? 'daily70' : 'daily35_sasi', contentX + contentW - 235, cardY + 78, 210, 136, 16, '#38bdf8', 'contain');

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          is70Mode
            ? 'Daily 7 Ton Kamyon — Uzun Şasi (Otomatik)'
            : 'Daily 3.5 Ton Çift Teker — Uzun Şasi (Otomatik)',
          contentX + 26,
          cardY + 115
        );

        ctx.fillStyle = '#86efac';
        ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          is70Mode
            ? '5.6 – 5.9 Metre Kasa (12 Palet) • ~4.7 Ton Yük • 8 İleri Otomatik'
            : '4.5 – 4.8 Metre Kasa • 3.0 Büyük Motor (160 BG) • B Ehliyet',
          contentX + 26,
          cardY + 152
        );

        drawRoundedRect(ctx, contentX + 24, cardY + 225, contentW - 48, 148, 16);
        ctx.fillStyle = '#0b1324';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
        ctx.stroke();

        ctx.fillStyle = '#4ade80';
        ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('NAKİT / PEŞİN FİYATI (-190B / -260B NAKİT İNDİRİMLİ):', contentX + 44, cardY + 262);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 20px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(is70Mode ? 'Liste / Kredili: 2.800.000 TL' : 'Liste / Kredili: 2.490.000 TL', contentX + 44, cardY + 296);

        ctx.fillStyle = '#4ade80';
        ctx.font = '900 42px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(is70Mode ? '2.540.000 TL' : '2.300.000 TL', contentX + contentW - 44, cardY + 288);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#fcd34d';
        ctx.font = '800 19px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          is70Mode
            ? '🧾 Vergiden Düşülen %20 KDV: ~423.333 TL   |   ⏳ 6 Ay Erteleme Seçeneği'
            : '🧾 Vergiden Düşülen %20 KDV: ~383.333 TL   |   ⏳ 6 Ay Erteleme Seçeneği',
          contentX + 44,
          cardY + 346
        );

        drawRoundedRect(ctx, contentX + 24, cardY + 392, 410, 88, 16);
        ctx.fillStyle = '#0284c7';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('💳 Taksit & Takas Hesapla', contentX + 229, cardY + 445);

        drawRoundedRect(ctx, contentX + 452, cardY + 392, 424, 88, 16);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText('💬 Son Oluru / Dip Fiyatı Sor', contentX + 664, cardY + 445);
        ctx.textAlign = 'left';

        drawRoundedRect(ctx, contentX + 36, phoneY + 1120, contentW - 72, 100, 20);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('👆 3 Adımda Seçin, Taksiti Görün & Son Dip Fiyatı Sorun!', CANVAS_W / 2, phoneY + 1180);
        ctx.textAlign = 'left';
        return;
      }
    }

    // ── SENARYO 6 (İHRACATÇI EURO € KREDİSİ) HER ADIM FARKLI & HAREKETLİ ─────────
    if (scId === 'ihracat_euro') {
      drawRoundedRect(ctx, contentX, phoneY + 104, contentW, 130, 20);
      ctx.fillStyle = 'rgba(30, 58, 138, 0.78)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#60a5fa';
      ctx.stroke();

      ctx.fillStyle = '#93c5fd';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('🇪🇺 32 SAYILI KARAR • İHRACATÇI & DÖVİZ GELİRLİ FİRMALARA ÖZEL EURO (€) KREDİSİ', contentX + 24, phoneY + 142);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 25px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('%0 Kâr Payı & 6 Ay Erteleme • 5 Anlaşmalı Banka Tek Ekranda', contentX + 24, phoneY + 182);
      ctx.fillStyle = '#fde047';
      ctx.font = '700 18px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('S-Way Çekici, Eurocargo, T-Way ve Daily serisinde kart içi canlı Euro (€) taksit hesabı!', contentX + 24, phoneY + 214);

      if (stepIdx === 0) {
        // Sahne 1: İhracatçı Araç Vitrini (S-Way Çekici + Eurocargo + Daily) & Euro Sekmesine Geçiş
        const eurShowCards = [
          { img: 'sway', title: 'S-Way 500 / 580 BG Çekici (Full Plus)', price: '€123.000', sub: 'Uluslararası TIR & Lojistik Filoları İçin Euro Kredisi', color: '#60a5fa' },
          { img: 'eurocargo_big', title: 'Eurocargo 15–18 Ton Kamyon', price: '~€98.500 Karşılığı', sub: 'İhracatçı Fabrika & Dağıtım Filolarına Özel Euro Taksit', color: '#4ade80' }
        ];
        eurShowCards.forEach((c, idx) => {
          const cy = phoneY + 254 + idx * 410;
          const isHot = (stepLocalT < 0.55 && idx === 0) || (stepLocalT >= 0.55 && idx === 1);
          drawRoundedRect(ctx, contentX, cy, contentW, 388, 24);
          ctx.fillStyle = '#15233e';
          ctx.fill();
          ctx.lineWidth = isHot ? 3.5 : 2;
          ctx.strokeStyle = isHot ? '#fde047' : c.color;
          ctx.stroke();

          drawVehiclePhotoBox(ctx, c.img, contentX + contentW - 250, cy + 24, 224, 142, 16, c.color, 'cover');

          ctx.fillStyle = c.color;
          ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText('🇪🇺 İHRACATÇI EURO (€) FİNANSMAN UYUMLU', contentX + 26, cy + 52);

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(c.title, contentX + 26, cy + 96);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 20px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(c.sub, contentX + 26, cy + 134);

          drawRoundedRect(ctx, contentX + 26, cy + 182, contentW - 52, 92, 16);
          ctx.fillStyle = '#0b1324';
          ctx.fill();
          ctx.fillStyle = '#4ade80';
          ctx.font = '900 34px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(`Euro Fiyat: ${c.price}   |   12-24 Ay %0 Kâr Payı!`, contentX + 46, cy + 240);

          drawRoundedRect(ctx, contentX + 26, cy + 294, 412, 70, 14);
          ctx.fillStyle = '#2563eb';
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('💶 İhracatçı Euro Taksit Hesapla', contentX + 232, cy + 338);

          drawRoundedRect(ctx, contentX + 454, cy + 294, 414, 70, 14);
          ctx.fillStyle = '#22c55e';
          ctx.fill();
          ctx.fillStyle = '#052e16';
          ctx.fillText('💬 Filo Euro Dip Fiyatı Sor', contentX + 661, cy + 338);
          ctx.textAlign = 'left';
        });

        drawAnimatedTouchCursor(ctx, contentX + 240, phoneY + 585, stepLocalT, '#fef08a');
        return;
      }

      // Sahne 2 ve Sahne 3: Kart İçi Euro Hesaplayıcı (Sahne 2: Peşinat & 6 Ay Erteleme Seçimi, Sahne 3: %0 Kâr Payı vs 36 Ay Karşılaştırma)
      const cardY = phoneY + 252;
      drawRoundedRect(ctx, contentX, cardY, contentW, 845, 26);
      ctx.fillStyle = '#15233e';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#60a5fa';
      ctx.stroke();

      drawVehiclePhotoBox(ctx, 'sway', contentX + contentW - 235, cardY + 20, 210, 125, 16, '#60a5fa', 'cover');

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('S-Way 500 / 580 BG Çekici (Full Plus)', contentX + 26, cardY + 60);
      ctx.fillStyle = '#86efac';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('NET EURO FİYATI: €123.000', contentX + 26, cardY + 98);
      ctx.fillStyle = '#93c5fd';
      ctx.font = '700 18px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('🇪🇺 %0 Kâr Payı & 6 Ay Erteleme • 5 Anlaşmalı Banka Tek Ekranda', contentX + 26, cardY + 132);

      const calcY = cardY + 158;
      drawRoundedRect(ctx, contentX + 22, calcY, contentW - 44, 662, 20);
      ctx.fillStyle = '#0b1324';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#60a5fa';
      ctx.stroke();

      // TL | EUR Sekme Seçici
      drawRoundedRect(ctx, contentX + 44, calcY + 18, 380, 52, 12);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🇹🇷 TL Ticari Kredi', contentX + 234, calcY + 51);

      drawRoundedRect(ctx, contentX + 440, calcY + 18, 416, 52, 12);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fde047';
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('💶 İhracatçı Euro (€) Kredisi ✓', contentX + 648, calcY + 51);
      ctx.textAlign = 'left';

      // 1. Euro Peşinat Seçimi (Canlı Kayarak Değişir: €15.000 -> €30.000 -> €50.000)
      const activeDpIdx = stepIdx === 1 ? (stepLocalT < 0.5 ? 1 : 2) : 2;
      const eurDpValues = [0, 15000, 30000, 50000, 75000];
      const chosenEurDp = eurDpValues[activeDpIdx];
      const remEur = 123000 - chosenEurDp;

      ctx.fillStyle = '#fde68a';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('1. Euro (€) Peşinat veya Takas Değeriniz:', contentX + 44, calcY + 104);

      const eurPresets = ['Peşinatsız', '€15.000', '€30.000', '€50.000', '€75.000'];
      eurPresets.forEach((p, i) => {
        const px = contentX + 44 + i * 164;
        const py = calcY + 116;
        const sel = i === activeDpIdx;
        drawRoundedRect(ctx, px, py, 152, 48, 10);
        ctx.fillStyle = sel ? '#f59e0b' : '#1e293b';
        ctx.fill();
        ctx.fillStyle = sel ? '#0f172a' : '#e2e8f0';
        ctx.font = '900 18px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p, px + 76, py + 31);
      });
      ctx.textAlign = 'left';

      // 2. Ödeme Başlangıcı: Hemen Taksit vs 6 Ay Erteleme
      const isGraceEur = stepIdx === 2 && stepLocalT >= 0.48;
      ctx.fillStyle = '#fbbf24';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('2. Ödeme Başlangıcı (Hemen Taksit veya 6 Ay Erteleme):', contentX + 44, calcY + 196);

      drawRoundedRect(ctx, contentX + 44, calcY + 208, 395, 50, 10);
      ctx.fillStyle = !isGraceEur ? 'rgba(37, 99, 235, 0.45)' : '#1e293b';
      ctx.fill();
      ctx.lineWidth = !isGraceEur ? 2.5 : 1;
      ctx.strokeStyle = !isGraceEur ? '#60a5fa' : '#334155';
      ctx.stroke();
      ctx.fillStyle = !isGraceEur ? '#ffffff' : '#94a3b8';
      ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ Hemen Eşit Taksit (12-24 Ay %0)', contentX + 241, calcY + 240);

      drawRoundedRect(ctx, contentX + 455, calcY + 208, 400, 50, 10);
      ctx.fillStyle = isGraceEur ? 'rgba(245, 158, 11, 0.35)' : '#1e293b';
      ctx.fill();
      ctx.lineWidth = isGraceEur ? 2.5 : 1;
      ctx.strokeStyle = isGraceEur ? '#fde047' : '#334155';
      ctx.stroke();
      ctx.fillStyle = isGraceEur ? '#fde047' : '#94a3b8';
      ctx.fillText('⏳ 6 Ay Erteleme (İlk 6 Ay 0 €)', contentX + 655, calcY + 240);
      ctx.textAlign = 'left';

      // 3. Euro Vade Seçimi
      const eurTerms = isGraceEur
        ? ['6+18 Ay Euro', '6+24 Ay Euro', '6+36 Ay Euro', '6+48 Ay Euro']
        : ['12 Ay (%0!)', '24 Ay (%0.17)', '36 Ay (%0.31)', '48 Ay (%0.38)'];
      const activeEurIdx = stepIdx === 1 ? (stepLocalT < 0.5 ? 0 : 2) : (isGraceEur ? 1 : 0);
      eurTerms.forEach((t, i) => {
        const tx = contentX + 44 + i * 206;
        const ty = calcY + 276;
        const sel = i === activeEurIdx;
        drawRoundedRect(ctx, tx, ty, 194, 52, 12);
        ctx.fillStyle = sel ? '#2563eb' : '#1e293b';
        ctx.fill();
        ctx.lineWidth = sel ? 2.5 : 1;
        ctx.strokeStyle = sel ? '#93c5fd' : '#334155';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 18px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t, tx + 97, ty + 33);
      });
      ctx.textAlign = 'left';

      // Euro Sonuç Kutusu
      drawRoundedRect(ctx, contentX + 44, calcY + 344, contentW - 88, 195, 18);
      ctx.fillStyle = 'rgba(30, 58, 138, 0.42)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = isGraceEur ? '#fde047' : '#60a5fa';
      ctx.stroke();

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 21px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`Araç: €123.000  |  Peşinat: -€${chosenEurDp.toLocaleString('tr-TR')}  |  Euro Kredi: €${remEur.toLocaleString('tr-TR')}`, contentX + 66, calcY + 384, contentW - 136);

      const estMonthlyEur = isGraceEur ? 4085 : activeEurIdx === 0 ? Math.round(remEur / 12) : Math.round(remEur / 36 + 150);
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 38px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(
        isGraceEur
          ? `İlk 6 Ay: 0 €  ➔  7. Aydan İtibaren: ~€${estMonthlyEur.toLocaleString('tr-TR')}/Ay`
          : activeEurIdx === 0
            ? `12 Ay (%0 Kâr Payı!): ~€${estMonthlyEur.toLocaleString('tr-TR')} / Ay`
            : `36 Ay (%0.31 Oran): ~€${estMonthlyEur.toLocaleString('tr-TR')} / Ay`,
        contentX + 66,
        calcY + 442,
        contentW - 136
      );

      ctx.fillStyle = '#fde047';
      ctx.font = '800 19px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(
        isGraceEur
          ? '⏳ Aracı hemen teslim alıp çalıştırın, ilk Euro taksitini 6 ay sonra ödeyin!'
          : '🇪🇺 %0 Kâr Payı • 5 Anlaşmalı Bankanın Resmi Euro Tablosu',
        contentX + 66,
        calcY + 492
      );

      drawRoundedRect(ctx, contentX + 44, calcY + 556, contentW - 88, 84, 16);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.fillStyle = '#052e16';
      ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💬 Euro Kredi & Son Dip Fiyatı Can Murat’a Sor', CANVAS_W / 2, calcY + 608);
      ctx.textAlign = 'left';

      drawAnimatedTouchCursor(
        ctx,
        isGraceEur ? contentX + 650 : contentX + 350,
        isGraceEur ? calcY + 235 : calcY + 300,
        stepLocalT,
        '#fde047'
      );
      return;
    }

    // ── SENARYO 7 (12 TEKER T-WAY MİKSER & HAFRİYAT + S-WAY ÇEKİCİ) HER ADIM FARKLI & ODAKLI ─
    if (scId === 'santiye_tway') {
      const models = [
        {
          img: 'tway',
          secImg: 'ustyapi_ec',
          badge: '🏗️ SAHNE 1 • 12 TEKER (8x4) HAZIR BETON MİKSERİ ŞASİSİ (460 BG)',
          title: 'T-Way AD410T46 8x4 — 10–12 m³ Beton Mikseri',
          specs: '32 Ton Yasal Kantar • 10mm Ağır Şasi • Cursor 11 460 BG • Hi-TroniX Otomatik',
          listPrice: '6.075.000 TL',
          discount: '-325.000 TL Nakit İndirimi!',
          cashPrice: '5.750.000 TL',
          kdv: '~958.333 TL (%20 İndirilecek KDV)',
          loanNote: '2.000.000 TL %0 Faiz veya 6 Ay Ertelemeli Şantiye Kredisi',
          color: '#fde047'
        },
        {
          img: 'tway',
          secImg: 'ustyapi_72',
          badge: '🪨 SAHNE 2 • 12 TEKER (8x4) AĞIR HAFRİYAT & KAYA DAMPERİ (540 BG)',
          title: 'T-Way AD410T54 8x4 — 22–24 m³ Kaya Damperi',
          specs: '540 BG Cursor 13 Motor • 2.500 Nm Zirve Tork • 50 Ton Şantiye GVW Dayanımı',
          listPrice: '6.175.000 TL',
          discount: '-325.000 TL Nakit İndirimi!',
          cashPrice: '5.850.000 TL',
          kdv: '~975.000 TL (%20 İndirilecek KDV)',
          loanNote: 'Eski Kamyonunuzu Takasa Verin + Kalan Farka 6 Ay Ödemesiz Kredi!',
          color: '#4ade80'
        },
        {
          img: 'sway',
          secImg: 'tway',
          badge: '🛣️ SAHNE 3 • S-WAY 500 / 580 BG LOWBED & DAMPER DORSE ÇEKİCİ',
          title: 'IVECO S-Way 500 & 580 BG Çekici (Full Plus / Diamond)',
          specs: '40 Ton Katar • Retarderli • 12 İleri Hi-Tronix • İhracatçı Euro & TL Kredili',
          listPrice: '€129.000 Liste',
          discount: 'Şantiye & Filo Özel İskontolu',
          cashPrice: '€123.000',
          kdv: '€110.000 12 Ay %0 Kâr Payı veya 6 Ay Ertelemeli Euro Kredisi',
          loanNote: 'Üstyapıyı Beklemeden Hemen Şasi Faturası + %20 Tam Yıl Amortisman!',
          color: '#60a5fa'
        }
      ];

      const m = models[stepIdx] || models[0];

      // Üstte 3 Şantiye Modeli Sekme Göstergesi (Hangisinin anlatıldığı canlı parlar)
      const tabNames = ['1. 12 Teker Mikser (460 BG)', '2. 12 Teker Hafriyat (540 BG)', '3. S-Way Çekici (500/580)'];
      tabNames.forEach((tName, idx) => {
        const tx = contentX + idx * 302;
        const isCur = idx === stepIdx;
        drawRoundedRect(ctx, tx, phoneY + 102, 288, 56, 14);
        ctx.fillStyle = isCur ? m.color : '#132038';
        ctx.fill();
        ctx.fillStyle = isCur ? '#0f172a' : '#94a3b8';
        ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tName, tx + 144, phoneY + 137);
      });
      ctx.textAlign = 'left';

      // Ana Büyük Şantiye Vitrin Kartı (Ken-Burns Zoom Efektli Büyük Fotoğraf + Canlı Fiyat & Kredi)
      const cardY = phoneY + 176 + (1 - enterP) * 28;
      drawRoundedRect(ctx, contentX, cardY, contentW, 915, 26);
      ctx.fillStyle = '#132038';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = m.color;
      ctx.stroke();

      // Üst Büyük Araç Görseli
      drawVehiclePhotoBox(ctx, m.img, contentX + 26, cardY + 24, contentW - 52, 250, 20, m.color, 'cover');

      ctx.fillStyle = m.color;
      ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(m.badge, contentX + 28, cardY + 314);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(m.title, contentX + 28, cardY + 358);

      ctx.fillStyle = '#86efac';
      ctx.font = '700 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(m.specs, contentX + 28, cardY + 394);

      // Fiyat & Nakit İndirimi Kutusu
      drawRoundedRect(ctx, contentX + 28, cardY + 420, contentW - 56, 175, 20);
      ctx.fillStyle = '#0b1324';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = m.color;
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 22px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`Liste Fiyatı: ${m.listPrice}`, contentX + 48, cardY + 464);

      drawRoundedRect(ctx, contentX + contentW - 350, cardY + 434, 300, 42, 10);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.discount, contentX + contentW - 200, cardY + 462);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#4ade80';
      ctx.font = '900 46px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`Net Peşin: ${m.cashPrice}`, contentX + 48, cardY + 528);

      ctx.fillStyle = '#fde047';
      ctx.font = '800 21px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`🧾 Vergiden Düşülen KDV & Avantaj: ${m.kdv}`, contentX + 48, cardY + 572);

      // Şantiye Kredi & 6 Ay Erteleme Şeridi
      drawRoundedRect(ctx, contentX + 28, cardY + 615, contentW - 56, 95, 18);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#60a5fa';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(`💳 ${m.loanNote}`, contentX + 48, cardY + 672);

      // 2 Büyük Aksiyon Butonu + Ortağa/Muhasebeciye Gönder Butonu
      drawRoundedRect(ctx, contentX + 28, cardY + 725, 410, 76, 16);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💳 Taksit & 6 Ay Erteleme', contentX + 233, cardY + 772);

      drawRoundedRect(ctx, contentX + 454, cardY + 725, 410, 76, 16);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.fillStyle = '#052e16';
      ctx.fillText('💬 Şantiye Dip Fiyatı Sor', contentX + 659, cardY + 772);

      drawRoundedRect(ctx, contentX + 28, cardY + 814, contentW - 56, 74, 16);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#34d399';
      ctx.stroke();
      ctx.fillStyle = '#6ee7b7';
      ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('📤 Tüm Hesabı Ortağıma / Muhasebecime Gönder (WhatsApp)', CANVAS_W / 2, cardY + 860);
      ctx.textAlign = 'left';

      const curX = stepLocalT < 0.35 ? contentX + 233 : stepLocalT < 0.7 ? contentX + 659 : CANVAS_W / 2 + 180;
      const curY = stepLocalT < 0.7 ? cardY + 768 : cardY + 855;
      drawAnimatedTouchCursor(ctx, curX, curY, stepLocalT, m.color);
      return;
    }

    // ── SENARYO 3 (TAKAS + KREDİ) ÖZEL SAHNELERİ ─────────────────────────────
    if (scId === 'takas') {
      if (stepIdx === 0 || stepIdx === 1) {
        const slideProgress = stepIdx === 0
          ? easeInOutQuad(Math.min(1, Math.max(0, (stepLocalT - 0.1) / 0.65)))
          : 1;
        const tradeInVal = stepIdx === 0
          ? Math.round((1000000 + slideProgress * 500000) / 50000) * 50000
          : (stepLocalT < 0.5 ? 1500000 : 1200000);
        const zeroVehiclePrice = 2390000;
        const diffLoan = zeroVehiclePrice - tradeInVal;
        const isZero = diffLoan <= 1200000;

        drawRoundedRect(ctx, contentX, phoneY + 106, contentW, 365, 24);
        ctx.fillStyle = '#162238';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3b82f6';
        ctx.stroke();

        drawVehiclePhotoBox(ctx, 'daily70', contentX + contentW - 195, phoneY + 120, 172, 95, 12, '#38bdf8', 'contain');

        ctx.fillStyle = '#93c5fd';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('💳 KART İÇİ TAKSİT & TAKAS HESAPLAYICI', contentX + 30, phoneY + 152);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 27px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Daily 7 Ton / 3.5 Ton Çift Teker Şasi', contentX + 30, phoneY + 190);

        const quickBtns = ['Peşinatsız', '500 Bin', '1 Milyon', '1.2 Milyon', '1.5 Milyon'];
        quickBtns.forEach((qb, idx) => {
          const qx = contentX + 30 + idx * 168;
          const qy = phoneY + 228;
          const isSelected =
            (tradeInVal === 1000000 && idx === 2) ||
            (tradeInVal === 1200000 && idx === 3) ||
            (tradeInVal >= 1450000 && idx === 4);
          drawRoundedRect(ctx, qx, qy, 158, 54, 12);
          ctx.fillStyle = isSelected ? '#f59e0b' : '#0f172a';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = isSelected ? '#fde047' : '#334155';
          ctx.stroke();
          ctx.fillStyle = isSelected ? '#0f172a' : '#cbd5e1';
          ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(qb, qx + 79, qy + 35);
        });
        ctx.textAlign = 'left';

        drawRoundedRect(ctx, contentX + 30, phoneY + 298, contentW - 60, 74, 16);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '700 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Seçilen Takas / Peşinat Tutarı:', contentX + 55, phoneY + 344);
        ctx.fillStyle = '#4ade80';
        ctx.font = '900 34px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(`${tradeInVal.toLocaleString('tr-TR')} TL`, contentX + 500, phoneY + 346);

        // Alt Fark Hesabı Tablosu
        drawRoundedRect(ctx, contentX, phoneY + 495, contentW, 580, 26);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#10b981';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('📊 TAKAS DÜŞÜLDÜKTEN SONRA KALAN KREDİ & TAKSİT', contentX + 34, phoneY + 552);

        const rows = [
          { label: 'Sıfır 2026 IVECO (Nakit İndirimli):', val: '2.390.000 TL', color: '#ffffff' },
          { label: 'Mevcut Aracınızın Takas Peşinatı (-):', val: `-${tradeInVal.toLocaleString('tr-TR')} TL`, color: '#fbbf24' },
          { label: 'Üste Kredilendirilecek Net Fark:', val: `${diffLoan.toLocaleString('tr-TR')} TL`, color: '#4ade80' }
        ];

        rows.forEach((r, idx) => {
          const ry = phoneY + 585 + idx * 106;
          drawRoundedRect(ctx, contentX + 34, ry, contentW - 68, 88, 16);
          ctx.fillStyle = idx === 2 ? 'rgba(16, 185, 129, 0.18)' : '#0f172a';
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 24px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(r.label, contentX + 58, ry + 54);
          ctx.fillStyle = r.color;
          ctx.font = '900 34px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(r.val, contentX + 540, ry + 56);
        });

        drawRoundedRect(ctx, contentX + 34, phoneY + 915, contentW - 68, 128, 16);
        ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#60a5fa';
        ctx.stroke();
        ctx.fillStyle = '#4ade80';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          `12 Ay %0 Faiz Taksiti: ~${Math.round(diffLoan / 12).toLocaleString('tr-TR')} TL / Ay`,
          contentX + 55,
          phoneY + 965
        );
        ctx.fillStyle = '#fde047';
        ctx.font = '800 21px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(
          isZero ? '⏳ İsterseniz "6 Ay Erteleme (İlk 6 Ay 0 TL)" Seçeneğiyle Alın!' : '🔥 Kalan farka %0 Faiz veya 6 Ay Ertelemeli Kredi!',
          contentX + 55,
          phoneY + 1015
        );

        drawAnimatedTouchCursor(
          ctx,
          stepIdx === 0 ? contentX + 610 : contentX + 450,
          stepIdx === 0 ? phoneY + 260 : phoneY + 950,
          stepLocalT,
          '#fde047'
        );
        return;
      }

      if (stepIdx === 2) {
        // 4 Resimle Takas Ekspertiz Ekranı (Tek Tek Tiklenen Canlı Yükleme Animasyonu)
        drawRoundedRect(ctx, contentX, phoneY + 115, contentW, 950, 28);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3b82f6';
        ctx.stroke();

        drawVehiclePhotoBox(ctx, 'ustyapi_35', contentX + contentW - 205, phoneY + 135, 175, 110, 14, '#10b981', 'cover');

        ctx.fillStyle = '#60a5fa';
        ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('📸 WHATSAPP’TAN 4 RESİMLE TAKAS EKSPERTİZİ', contentX + 36, phoneY + 175);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 31px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Sanayiye Gitmeden 15 Dk’da Fiyat Alın!', contentX + 36, phoneY + 225);

        const photoSlots = [
          { icon: '🚛', title: '1. Dışarıdan Görünüm', desc: 'Aracın dış kasa/şasi resmi', img: 'daily35_sasi' },
          { icon: '💺', title: '2. İç Kabin Görünümü', desc: 'Koltuk ve göğüs durumu', img: 'ustyapi_35' },
          { icon: '⏱️', title: '3. Kilometre (KM) Saati', desc: 'Güncel KM kadran resmi', img: 'daily70' },
          { icon: '📄', title: '4. Araç Ruhsat Resmi', desc: 'Model yılı ve teknik bilgi', img: 'eurocargo' }
        ];

        const activeUploadSlot = Math.min(3, Math.floor(stepLocalT * 4));
        photoSlots.forEach((slot, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const sx = contentX + 36 + col * 420;
          const sy = phoneY + 275 + row * 260;
          const isUploaded = idx <= activeUploadSlot;

          drawRoundedRect(ctx, sx, sy, 400, 230, 20);
          ctx.fillStyle = isUploaded ? 'rgba(16, 185, 129, 0.14)' : '#0f172a';
          ctx.fill();
          ctx.lineWidth = isUploaded ? 3 : 1.5;
          ctx.strokeStyle = isUploaded ? '#10b981' : '#334155';
          ctx.stroke();

          drawVehiclePhotoBox(ctx, slot.img, sx + 24, sy + 24, 110, 74, 10, isUploaded ? '#4ade80' : '#475569', 'cover');

          ctx.fillStyle = isUploaded ? '#4ade80' : '#fbbf24';
          ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(isUploaded ? '✓ Yüklendi' : '⏳ Seçiliyor...', sx + 235, sy + 65);

          ctx.fillStyle = '#ffffff';
          ctx.font = '800 25px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(slot.title, sx + 24, sy + 145);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 20px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(slot.desc, sx + 24, sy + 185);
        });

        drawRoundedRect(ctx, contentX + 36, phoneY + 830, contentW - 72, 110, 22);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`💬 4 Resmi & Takas Hesabımı Gönder (${activeUploadSlot + 1}/4 Hazır ✓)`, CANVAS_W / 2, phoneY + 898);
        ctx.textAlign = 'left';

        drawAnimatedTouchCursor(ctx, CANVAS_W / 2 + 220, phoneY + 885, stepLocalT, '#4ade80');
        return;
      }
    }

    // ── SENARYO 4 (3-6 AY ÖDEMESİZ / ERTELEMELİ & 5 BANKA) HER ADIM FARKLI & HAREKETLİ ──
    if (scId === 'odemesiz') {
      if (stepIdx === 0) {
        // Sahne 1: Kart İçinde "⚡ Hemen Başlasın (%0 Faiz)" vs "⏳ 6 Ay Erteleme (İlk 6 Ay 0 TL)" Canlı Seçimi
        drawRoundedRect(ctx, contentX, phoneY + 106, contentW, 985, 26);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#f59e0b';
        ctx.stroke();

        drawVehiclePhotoBox(ctx, 'daily35_sasi', contentX + contentW - 220, phoneY + 126, 194, 120, 14, '#f59e0b', 'contain');

        ctx.fillStyle = '#fbbf24';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('⏳ KART İÇİNDE YENİ ÖZELLİK: 6 AY TAKSİT ERTELEME', contentX + 30, phoneY + 162);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 31px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Aracı Bugün Alın, Taksit 6 Ay Sonra Başlasın!', contentX + 30, phoneY + 208);

        const isGraceSelected = stepLocalT >= 0.35;
        // 2. Adım Seçim Kutusu
        drawRoundedRect(ctx, contentX + 28, phoneY + 262, contentW - 56, 175, 20);
        ctx.fillStyle = '#0b1324';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('2. İlk Taksit Ne Zaman Başlasın? (Tek Dokunuşla Seçin):', contentX + 48, phoneY + 304);

        drawRoundedRect(ctx, contentX + 48, phoneY + 324, 380, 86, 14);
        ctx.fillStyle = !isGraceSelected ? 'rgba(2, 132, 199, 0.38)' : '#1e293b';
        ctx.fill();
        ctx.lineWidth = !isGraceSelected ? 3 : 1.5;
        ctx.strokeStyle = !isGraceSelected ? '#38bdf8' : '#334155';
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚡ Hemen Başlasın (%0 Faiz)', contentX + 238, phoneY + 375);

        drawRoundedRect(ctx, contentX + 448, phoneY + 324, 412, 86, 14);
        ctx.fillStyle = isGraceSelected ? 'rgba(245, 158, 11, 0.35)' : '#1e293b';
        ctx.fill();
        ctx.lineWidth = isGraceSelected ? 3.5 : 1.5;
        ctx.strokeStyle = isGraceSelected ? '#fde047' : '#334155';
        ctx.stroke();
        ctx.fillStyle = isGraceSelected ? '#fde047' : '#cbd5e1';
        ctx.fillText('⏳ 6 Ay Erteleme (İlk 6 Ay 0 TL) ✓', contentX + 654, phoneY + 375);
        ctx.textAlign = 'left';

        // 1. - 6. Ay 0 TL Zaman Çizelgesi
        drawRoundedRect(ctx, contentX + 28, phoneY + 462, contentW - 56, 360, 22);
        ctx.fillStyle = '#0b1324';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#10b981';
        ctx.stroke();

        ctx.fillStyle = '#4ade80';
        ctx.font = '900 25px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('📅 6 AY ERTELEMELİ ÖDEME TAKVİMİ NASIL İŞLER?', contentX + 50, phoneY + 512);

        const timelineRows = [
          { m: '1. – 6. Ay Arası (İlk 6 Ay):', v: '0 TL TAKSİT (Hiç Ödeme Yok!)', c: '#fde047' },
          { m: '7. Aydan İtibaren (24 Taksit):', v: '1.000.000 TL İçin ~61.825 TL / Ay', c: '#4ade80' },
          { m: 'Geçerli Bankalar:', v: '5 Anlaşmalı Bankanın Resmi Kampanyası', c: '#93c5fd' }
        ];
        timelineRows.forEach((tr, idx) => {
          const ty = phoneY + 538 + idx * 88;
          drawRoundedRect(ctx, contentX + 48, ty, contentW - 96, 72, 14);
          ctx.fillStyle = idx === 0 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255,255,255,0.05)';
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 21px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(tr.m, contentX + 68, ty + 44);
          ctx.fillStyle = tr.c;
          ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(tr.v, contentX + contentW - 68, ty + 44);
          ctx.textAlign = 'left';
        });

        drawAnimatedTouchCursor(ctx, contentX + 654, phoneY + 365, stepLocalT, '#fde047');
        return;
      }

      if (stepIdx === 1) {
        // Sahne 2: 5 Anlaşmalı Banka %0 Faiz ve 6 Ay Erteleme Karşılaştırma Tablosu
        drawRoundedRect(ctx, contentX, phoneY + 106, contentW, 985, 26);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('🏦 5 ANLAŞMALI BANKADA 2026 RESMİ KREDİ TABLOSU', contentX + 32, phoneY + 158);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Hemen %0 Faiz veya 6 Ay Erteleme Seçenekleri', contentX + 32, phoneY + 202);

        const bankRows = [
          { name: '🌿 Kuveyt Türk', pkg: '1.2M TL %0 Kâr Payı  |  6 Ay Ödemesiz + 24/36 Ay', tag: '6 AY ERTELEME', color: '#4ade80' },
          { name: '🕌 Albaraka Türk', pkg: '1.5M TL %0 Kâr Payı  |  6 Ay Ödemesiz + 24 Ay', tag: '6 AY ERTELEME', color: '#fbbf24' },
          { name: '🍀 Garanti BBVA', pkg: '1.1M TL 12 Ay %0 Faiz  |  €100K 6 Ay Ödemesiz Euro', tag: '%0 FAİZ & EURO', color: '#38bdf8' },
          { name: '🏛️ TEB & Cetelem', pkg: '1.0M TL 12 Ay %0 Faiz  |  Kefilsiz Hızlı Tahsis', tag: 'HIZLI ONAY', color: '#a78bfa' },
          { name: '🦁 Akbank & İş Bankası', pkg: '1.0M – 2.0M TL %0 Faiz  |  5M TL’ye Kadar Filo', tag: 'YÜKSEK LİMİT', color: '#f87171' }
        ];
        const activeBankRow = Math.min(4, Math.floor(stepLocalT * 5));
        bankRows.forEach((b, idx) => {
          const by = phoneY + 232 + idx * 142;
          const isHot = idx === activeBankRow;
          drawRoundedRect(ctx, contentX + 28, by, contentW - 56, 126, 18);
          ctx.fillStyle = isHot ? 'rgba(16, 185, 129, 0.2)' : '#0b1324';
          ctx.fill();
          ctx.lineWidth = isHot ? 3 : 1.5;
          ctx.strokeStyle = isHot ? b.color : '#334155';
          ctx.stroke();

          ctx.fillStyle = b.color;
          ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(b.name, contentX + 48, by + 48);

          drawRoundedRect(ctx, contentX + contentW - 260, by + 20, 210, 38, 10);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fill();
          ctx.fillStyle = b.color;
          ctx.font = '900 17px "Segoe UI", Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(b.tag, contentX + contentW - 155, by + 45);
          ctx.textAlign = 'left';

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '700 22px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(b.pkg, contentX + 48, by + 95);
        });

        drawAnimatedTouchCursor(ctx, contentX + 450, phoneY + 285 + activeBankRow * 142, stepLocalT, '#4ade80');
        return;
      }
    }

    // ── SENARYO 5 (%20 KDV VERGİ KALKANI & HEMEN ŞASİ FATURASI) HER ADIM FARKLI & HAREKETLİ ──
    if (scId === 'kdv') {
      if (stepIdx === 0) {
        // Sahne 1: Model Bazlı %20 İndirilecek KDV + 1. Yıl Tam Amortisman Canlı Hesaplama Tablosu
        drawRoundedRect(ctx, contentX, phoneY + 106, contentW, 985, 26);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#10b981';
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('🧾 YIL SONU VERGİ KALKANI: %20 KDV + %20 TAM AMORTİSMAN', contentX + 30, phoneY + 156);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Vergi Ödemek Yerine Filonuza Sıfır IVECO Alın!', contentX + 30, phoneY + 200);

        const taxCards = [
          { img: 'daily35_sasi', name: 'Daily 3.5 Ton Çift Teker', price: '2.035.000 TL', kdv: '339.167 TL KDV', amort: '339.167 TL Amortisman', color: '#38bdf8' },
          { img: 'daily70', name: 'Daily 7 Ton Kamyon (70C)', price: '2.390.000 TL', kdv: '398.333 TL KDV', amort: '398.333 TL Amortisman', color: '#fbbf24' },
          { img: 'tway', name: 'T-Way 12 Teker Mikser (8x4)', price: '5.750.000 TL', kdv: '958.333 TL KDV', amort: '958.333 TL Amortisman', color: '#4ade80' }
        ];
        const activeTaxIdx = Math.min(2, Math.floor(stepLocalT * 3));
        taxCards.forEach((tc, idx) => {
          const ty = phoneY + 232 + idx * 245;
          const isHot = idx === activeTaxIdx;
          drawRoundedRect(ctx, contentX + 28, ty, contentW - 56, 224, 20);
          ctx.fillStyle = isHot ? 'rgba(16, 185, 129, 0.18)' : '#0b1324';
          ctx.fill();
          ctx.lineWidth = isHot ? 3.5 : 1.5;
          ctx.strokeStyle = isHot ? tc.color : '#334155';
          ctx.stroke();

          drawVehiclePhotoBox(ctx, tc.img, contentX + contentW - 225, ty + 20, 175, 110, 14, tc.color, 'contain');

          ctx.fillStyle = '#ffffff';
          ctx.font = '900 27px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(tc.name, contentX + 48, ty + 54);

          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 22px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(`Nakit Fatura: ${tc.price} (KDV Dahil)`, contentX + 48, ty + 94);

          drawRoundedRect(ctx, contentX + 48, ty + 118, contentW - 96, 84, 14);
          ctx.fillStyle = '#09101f';
          ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(`🧾 İndirilecek KDV: ${tc.kdv}   |   📉 1.Yıl: ${tc.amort}`, contentX + 66, ty + 170);
        });

        drawAnimatedTouchCursor(ctx, contentX + 420, phoneY + 350 + activeTaxIdx * 245, stepLocalT, '#fde047');
        return;
      }

      if (stepIdx === 1) {
        // Sahne 2: Üstyapıyı Beklemeden Hemen Şasi Faturası + Mali Müşavire Tek Tuşla Gönder
        drawRoundedRect(ctx, contentX, phoneY + 106, contentW, 985, 26);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fde047';
        ctx.stroke();

        drawVehiclePhotoBox(ctx, 'ustyapi_72', contentX + contentW - 230, phoneY + 128, 200, 126, 16, '#fde047', 'cover');

        ctx.fillStyle = '#fde047';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('⚡ ÜSTYAPIYI BEKLEMEDEN HEMEN ŞASİ FATURASI AVANTAJI', contentX + 32, phoneY + 162);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('Kasa Sırası Beklerken Vergi Avantajını Kaçırmayın!', contentX + 32, phoneY + 206);

        const stepsKdv = [
          { t: '1️⃣ Şasi Faturanızı Aynı Gün Kesiyoruz', d: 'Kasa/frigo/damper imalatının bitmesini beklemeden şasi faturanız hemen kesilir.', c: '#4ade80' },
          { t: '2️⃣ %20 KDV’nin Tamamını Bu Ay Mahsup Edin', d: 'Binek araç kısıtlaması yoktur; %20 KDV doğrudan ödenecek KDV’nizden düşer.', c: '#fde047' },
          { t: '3️⃣ Kıst Amortisman Yok: 1. Yıl %20 Tam Gider', d: 'Yılın son günü bile fatura kesilse 12 aylık tam amortisman gider yazılır.', c: '#38bdf8' }
        ];
        stepsKdv.forEach((sk, idx) => {
          const sy = phoneY + 275 + idx * 178;
          drawRoundedRect(ctx, contentX + 30, sy, contentW - 60, 156, 18);
          ctx.fillStyle = '#0b1324';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = sk.c;
          ctx.stroke();

          ctx.fillStyle = sk.c;
          ctx.font = '900 25px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(sk.t, contentX + 52, sy + 56);

          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 21px "Segoe UI", Inter, Arial, sans-serif';
          ctx.fillText(sk.d, contentX + 52, sy + 106);
        });

        drawRoundedRect(ctx, contentX + 30, phoneY + 835, contentW - 60, 110, 20);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = '900 28px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('📤 KDV & Amortisman Tablosunu Mali Müşavirime Gönder', CANVAS_W / 2, phoneY + 900);
        ctx.textAlign = 'left';

        drawAnimatedTouchCursor(ctx, CANVAS_W / 2 + 210, phoneY + 895, stepLocalT, '#fde047');
        return;
      }
    }

    // ── SENARYO 8 (3.5T, 7T, EUROCARGO & 12 TEKER T-WAY KANTAR & TONAJ) HER ADIM FARKLI ──
    if (scId === 'kantar') {
      const kantarScenes = [
        {
          badge: '⚖️ SAHNE 1 • B EHLİYET 3.5T KAMYONET vs C1/C EHLİYET 7 TON KAMYON',
          cards: [
            {
              img: 'daily35_sasi',
              tag: '🪪 B EHLİYET • ŞEHİR İÇİ SERBEST • TAKOGRAF MUAFİYETLİ',
              title: 'Daily 3.5 Ton (35S Tek Teker & 35C Çift Teker)',
              kasa: 'Kısa (3.8m) • Orta (4.3m) • Uzun (4.8m Kasa) | 6–10 Palet',
              price: 'Tek Teker: 1.905.000 TL  |  Çift Teker: 2.035.000 TL (-190B İndirim)',
              color: '#38bdf8'
            },
            {
              img: 'daily70',
              tag: '⚖️ 7.2 TON RESMİ KANTAR • 4.7 TON NET YÜK • C-PROFİL ÇELİK ŞASİ',
              title: 'Daily 7 Ton Kamyon (70C16 Kısa / Orta / Uzun Şasi)',
              kasa: 'Kısa (4.3m) • Orta (5.2m) • Uzun (5.9m Kasa) | 10–12 Euro Palet',
              price: 'Nakit / Peşin: 2.390.000 TL (-260.000 TL Nakit İndirimli!)',
              color: '#fbbf24'
            }
          ]
        },
        {
          badge: '🚚 SAHNE 2 • ORTA TONAJ LİDERİ: EUROCARGO (10 – 18 TON • 14–20 PALET)',
          cards: [
            {
              img: 'eurocargo',
              tag: '📦 10 – 12 TON KANTAR • 6.5 – 8 TON NET YÜK • 14–16 PALET',
              title: 'Eurocargo ML100E19 & ML120EL19 (6.2m – 7.2m Kasa)',
              kasa: 'Gıda, Frigo, Hal, Kargo & Şehirlerarası Lojistik Dağıtım',
              price: 'Nakit / Peşin: 3.330.000 TL’den Başlayan Kampanya Fiyatı',
              color: '#4ade80'
            },
            {
              img: 'eurocargo_big',
              tag: '🚛 15 – 18 TON KANTAR • 10 – 12.5 TON NET YÜK • 18–20 PALET',
              title: 'Eurocargo ML150E21, ML160E32 & ML180E32 (8.2m Kasa)',
              kasa: '210 BG – 320 BG Motor • Uzun Şasi & Damper Şasi Seçenekleri',
              price: '1.000.000 TL %0 Faiz, 6 Ay Erteleme veya İhracatçı Euro Kredisi',
              color: '#60a5fa'
            }
          ]
        },
        {
          badge: '🏗️ SAHNE 3 • AĞIR ŞANTİYE & TIR: 12 TEKER T-WAY & S-WAY ÇEKİCİ',
          cards: [
            {
              img: 'tway',
              tag: '🪨 32 TON YASAL KANTAR • 8x4 (12 TEKER) • 460 BG & 540 BG',
              title: 'T-Way 12 Teker Beton Mikseri & Ağır Hafriyat Damperi',
              kasa: '10–12 m³ Mikser Şasisi  |  22–24 m³ Kaya Damperi (-325.000 TL İndirim!)',
              price: 'Mikser Nakit: 5.750.000 TL  |  Hafriyat Nakit: 5.850.000 TL',
              color: '#fde047'
            },
            {
              img: 'sway',
              tag: '🛣️ 40 TON KATAR • 500 BG & 580 BG • RETARDERLİ ÇEKİCİ',
              title: 'IVECO S-Way 500 Full Plus & 580 Diamond Çekici',
              kasa: 'Uluslararası Lojistik, Tenteli Treyler & Lowbed Ağır Nakliye',
              price: 'Net Euro: €123.000  |  12-24 Ay %0 Euro Kredisi!',
              color: '#38bdf8'
            }
          ]
        }
      ];

      const curScene = kantarScenes[stepIdx] || kantarScenes[0];
      drawRoundedRect(ctx, contentX, phoneY + 102, contentW, 56, 14);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.font = '900 22px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText(curScene.badge, contentX + 24, phoneY + 138);

      curScene.cards.forEach((c, idx) => {
        const cy = phoneY + 176 + idx * 456 + (1 - enterP) * 24;
        const isFocused = (stepLocalT < 0.5 && idx === 0) || (stepLocalT >= 0.5 && idx === 1);
        drawRoundedRect(ctx, contentX, cy, contentW, 434, 24);
        ctx.fillStyle = '#132038';
        ctx.fill();
        ctx.lineWidth = isFocused ? 4 : 2;
        ctx.strokeStyle = isFocused ? c.color : 'rgba(148, 163, 184, 0.35)';
        ctx.stroke();

        drawVehiclePhotoBox(ctx, c.img, contentX + contentW - 238, cy + 22, 214, 138, 16, c.color, 'contain');

        ctx.fillStyle = c.color;
        ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(c.tag, contentX + 26, cy + 48);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(c.title, contentX + 26, cy + 96);

        ctx.fillStyle = '#86efac';
        ctx.font = '800 21px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(c.kasa, contentX + 26, cy + 138);

        drawRoundedRect(ctx, contentX + 26, cy + 178, contentW - 52, 110, 16);
        ctx.fillStyle = '#0b1324';
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.font = '900 29px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText(c.price, contentX + 46, cy + 230);
        ctx.fillStyle = '#fde047';
        ctx.font = '700 19px "Segoe UI", Inter, Arial, sans-serif';
        ctx.fillText('🧾 %20 İndirilecek KDV + 1. Yıl Tam Amortisman + 6 Ay Erteleme Seçeneği', contentX + 46, cy + 268);

        drawRoundedRect(ctx, contentX + 26, cy + 312, 412, 86, 16);
        ctx.fillStyle = '#0284c7';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('💳 Taksit & 6 Ay Erteleme', contentX + 232, cy + 363);

        drawRoundedRect(ctx, contentX + 454, cy + 312, 414, 86, 16);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.fillText('💬 Son Oluru / Dip Fiyatı Sor', contentX + 661, cy + 363);
        ctx.textAlign = 'left';
      });

      drawAnimatedTouchCursor(
        ctx,
        contentX + 650,
        stepLocalT < 0.5 ? phoneY + 530 : phoneY + 985,
        stepLocalT,
        '#4ade80'
      );
      return;
    }

    // ── SENARYO 1 (GENEL KILAVUZ - YENİ ÇOKTAN SEÇMELİ & GÖRSELLİ SİSTEM) ────
    if (stepIdx === 0) {
      const activeGroupIdx = stepLocalT < 0.5 ? 0 : 2;
      drawSixPhotoCategoryGrid(ctx, contentX, phoneY + 102, contentW, activeGroupIdx);
      drawMultipleChoiceWizardBox(ctx, contentX, phoneY + 446, contentW, activeGroupIdx === 0 ? 'kamyonet35' : 'daily70', stepLocalT);
      drawAnimatedTouchCursor(
        ctx,
        activeGroupIdx === 0 ? contentX + 160 : contentX + 720,
        phoneY + 215,
        stepLocalT,
        '#fde047'
      );

      drawRoundedRect(ctx, contentX + 40, phoneY + 1110, contentW - 80, 110, 22);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 27px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👆 Üstten resimli araç grubunu seçin, 3 adımda aracınızı bulun!', CANVAS_W / 2, phoneY + 1176, contentW - 130);
      ctx.textAlign = 'left';
      return;
    }

    if (stepIdx === 1) {
      drawMultipleChoiceWizardBox(ctx, contentX, phoneY + 104, contentW, 'kamyonet35', stepLocalT);

      const cardY = phoneY + 594;
      drawRoundedRect(ctx, contentX, cardY, contentW, 495, 24);
      ctx.fillStyle = '#162544';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      drawVehiclePhotoBox(ctx, 'daily35_sasi', contentX + contentW - 225, cardY + 24, 200, 130, 16, '#38bdf8', 'contain');

      ctx.fillStyle = '#4ade80';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('✅ 3 ADIMDA SEÇİLEN KAMYONET:', contentX + 26, cardY + 50);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 30px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('Daily 3.5 Ton Çift Teker — Orta Şasi (Otomatik)', contentX + 26, cardY + 95, contentW - 280);

      ctx.fillStyle = '#86efac';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('4.1 – 4.3 Metre Kasa • 3.0 Büyük Motor • 8 İleri Otomatik', contentX + 26, cardY + 132);

      drawRoundedRect(ctx, contentX + 24, cardY + 172, contentW - 48, 138, 16);
      ctx.fillStyle = '#0b1324';
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.font = '900 38px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('Net Fiyat: 2.170.000 TL  (🧾 KDV: ~361.667 TL)', contentX + 44, cardY + 235, contentW - 90);
      ctx.fillStyle = '#fde047';
      ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.fillText('🔥 Peşin, takaslı veya referanslı alıma özel son dip fiyatı yeşil tuşla sorun 👇', contentX + 44, cardY + 284);

      drawRoundedRect(ctx, contentX + 24, cardY + 340, 412, 92, 16);
      ctx.fillStyle = '#0284c7';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 24px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💳 Taksit & Takas Hesapla', contentX + 230, cardY + 396);

      drawRoundedRect(ctx, contentX + 452, cardY + 340, 424, 92, 16);
      ctx.fillStyle = '#22c55e';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText('💬 Son Oluru / Dip Fiyatı Sor', contentX + 664, cardY + 396);
      ctx.textAlign = 'left';

      drawAnimatedTouchCursor(ctx, contentX + 230, cardY + 390, stepLocalT, '#38bdf8');
      return;
    }

    // Sahne 3 (Kılavuz & Ödemesiz 3. Adım): Kart İçi Açılan Taksit, 6 Ay Erteleme & Euro Kredi Hesaplayıcı
    drawRoundedRect(ctx, contentX, phoneY + 108, contentW, 985, 26);
    ctx.fillStyle = '#162238';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3b82f6';
    ctx.stroke();

    drawVehiclePhotoBox(ctx, 'daily35_sasi', contentX + contentW - 190, phoneY + 122, 164, 96, 12, '#38bdf8', 'contain');

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 29px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('🚐 Daily 3.5 Ton Çift Teker — Orta Şasi', contentX + 30, phoneY + 162);
    ctx.fillStyle = '#4ade80';
    ctx.font = '800 21px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('Peşin: 2.170.000 TL   |   Kredili Liste: 2.360.000 TL', contentX + 30, phoneY + 198);

    const boxY = phoneY + 232;
    drawRoundedRect(ctx, contentX + 24, boxY, contentW - 48, 835, 22);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    // TL | Euro Sekmesi
    drawRoundedRect(ctx, contentX + 48, boxY + 20, 380, 50, 10);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🇹🇷 TL Ticari Kredi ✓', contentX + 238, boxY + 52);

    drawRoundedRect(ctx, contentX + 442, boxY + 20, 412, 50, 10);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillText('💶 İhracatçı Euro (€) Kredisi', contentX + 648, boxY + 52);
    ctx.textAlign = 'left';

    // 1. Peşinat / Takas
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('1. Peşinatınız veya Takas Aracınızın Değeri:', contentX + 48, boxY + 104);

    const dpOptions = ['Peşinatsız', '500 Bin TL', '1 Milyon TL', '1.36 Milyon TL'];
    const activeDpIdx = stepLocalT < 0.5 ? 2 : 3;
    dpOptions.forEach((opt, idx) => {
      const ox = contentX + 48 + idx * 202;
      const oy = boxY + 118;
      const isSel = idx === activeDpIdx;
      drawRoundedRect(ctx, ox, oy, 190, 54, 12);
      ctx.fillStyle = isSel ? '#f59e0b' : '#1e293b';
      ctx.fill();
      ctx.fillStyle = isSel ? '#0f172a' : '#e2e8f0';
      ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(opt, ox + 95, oy + 34);
    });
    ctx.textAlign = 'left';

    // 2. İlk Taksit Ne Zaman Başlasın? (Hemen vs 6 Ay Erteleme)
    const showGrace = stepLocalT >= 0.45;
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 21px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('2. İlk Taksit Ne Zaman Başlasın?', contentX + 48, boxY + 206);

    drawRoundedRect(ctx, contentX + 48, boxY + 220, 390, 56, 12);
    ctx.fillStyle = !showGrace ? 'rgba(2, 132, 199, 0.38)' : '#1e293b';
    ctx.fill();
    ctx.lineWidth = !showGrace ? 2.5 : 1;
    ctx.strokeStyle = !showGrace ? '#38bdf8' : '#334155';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 19px "Segoe UI", Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ Hemen Başlasın (%0 Faiz)', contentX + 243, boxY + 255);

    drawRoundedRect(ctx, contentX + 452, boxY + 220, 404, 56, 12);
    ctx.fillStyle = showGrace ? 'rgba(245, 158, 11, 0.32)' : '#1e293b';
    ctx.fill();
    ctx.lineWidth = showGrace ? 2.5 : 1;
    ctx.strokeStyle = showGrace ? '#fde047' : '#334155';
    ctx.stroke();
    ctx.fillStyle = showGrace ? '#fde047' : '#cbd5e1';
    ctx.fillText('⏳ 6 Ay Erteleme (İlk 6 Ay 0 TL)', contentX + 654, boxY + 255);
    ctx.textAlign = 'left';

    // 3. Vade Seçimi
    const termOptions = showGrace
      ? ['6 Ay Erteleme + 24 Taksit', '6 Ay Erteleme + 36 Taksit']
      : ['12 Ay (%0 Faiz!)', '24 Ay (%1.30 Oran)', '36 Ay Vade'];
    termOptions.forEach((tOpt, idx) => {
      const colW = showGrace ? 395 : 260;
      const tx = contentX + 48 + idx * (colW + 16);
      const ty = boxY + 294;
      const isSel = idx === 0;
      drawRoundedRect(ctx, tx, ty, colW, 56, 12);
      ctx.fillStyle = isSel ? '#0284c7' : '#1e293b';
      ctx.fill();
      ctx.lineWidth = isSel ? 2.5 : 1;
      ctx.strokeStyle = isSel ? '#7dd3fc' : '#334155';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 20px "Segoe UI", Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tOpt, tx + colW / 2, ty + 35);
    });
    ctx.textAlign = 'left';

    // Canlı Sonuç Özeti Kutusu
    drawRoundedRect(ctx, contentX + 48, boxY + 372, contentW - 96, 225, 18);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 22px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('Araç: 2.360.000 TL  |  Takas/Peşinat: -1.360.000 TL  |  Kalan Kredi: 1.000.000 TL', contentX + 68, boxY + 416, contentW - 140);

    ctx.fillStyle = '#4ade80';
    ctx.font = '900 40px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText(
      showGrace
        ? 'İlk 6 Ay: 0 TL  ➔  7. Aydan İtibaren: ~61.825 TL/Ay'
        : '12 Ay Aylık Taksit (%0 Faiz!): ~83.333 TL / Ay',
      contentX + 68,
      boxY + 482,
      contentW - 140
    );

    ctx.fillStyle = '#fde047';
    ctx.font = '800 20px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText(
      showGrace
        ? '⏳ Aracı hemen teslim alıp çalıştırın, taksit ödemesine 7. ayda başlayın!'
        : '🔥 1.2M TL’ye kadar %0 Faiz veya 6 Ay Erteleme!',
      contentX + 68,
      boxY + 536
    );

    drawRoundedRect(ctx, contentX + 48, boxY + 615, contentW - 96, 82, 16);
    ctx.fillStyle = '#22c55e';
    ctx.fill();
    ctx.fillStyle = '#052e16';
    ctx.font = '900 26px "Segoe UI", Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('💬 Son Dip Fiyat & Taksiti Can Murat’a Sor', CANVAS_W / 2, boxY + 666);

    drawRoundedRect(ctx, contentX + 48, boxY + 712, contentW - 96, 78, 16);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#34d399';
    ctx.stroke();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '900 23px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText('📤 Tüm Hesabı Ortağıma / Muhasebecime Gönder (WhatsApp)', CANVAS_W / 2, boxY + 760);
    ctx.textAlign = 'left';

    drawAnimatedTouchCursor(
      ctx,
      stepLocalT > 0.72 ? CANVAS_W / 2 + 180 : (showGrace ? contentX + 654 : contentX + 243),
      stepLocalT > 0.72 ? boxY + 755 : boxY + 250,
      stepLocalT,
      '#fde047'
    );
  };

  // Ana Canvas Çizim Motoru
  // ── SİNEMATİK ŞABLON ÇİZİCİ (CINE_SCENES tablosu olan tüm senaryolar) ──────
  const renderCinematicFrame = (ctx, tSec, activeScenario) => {
    const imgs = loadedImagesRef.current;
    const scenes = CINE_SCENES[activeScenario.id];
    const clampedT = Math.max(0, Math.min(DURATION_SEC - 0.001, tSec));
    const stepIdx = Math.min(3, Math.floor(clampedT / STEP_DURATION_SEC));
    const lt = (clampedT % STEP_DURATION_SEC) / STEP_DURATION_SEC;
    const sec = lt * STEP_DURATION_SEC;
    const step = activeScenario.steps[stepIdx] || activeScenario.steps[0];
    const scene = scenes[stepIdx];
    const accent = step.accent;
    const W = CANVAS_W;
    const H = CANVAS_H;
    const pop = (delaySec, durSec = 0.55) => clamp01((sec - delaySec) / durSec);

    const darkFade = (y0, y1, a0, a1) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(5,10,21,${a0})`);
      g.addColorStop(1, `rgba(5,10,21,${a1})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, W, y1 - y0);
    };

    // Fotoğraf alanı: yüksek çözünürlüklü saha fotoğrafı "cover", küçük katalog görseli
    // bulanık arka plan + ortada beyaz vitrin kartında "contain" çizilir.
    const drawPhotoArea = (key, areaH, focusX = 0.3, mode = 'cover') => {
      const img = imgs[key];
      if (!img) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, areaH);
      ctx.clip();
      if (mode === 'contain') {
        ctx.filter = 'blur(18px)';
        drawCoverImage(ctx, img, -40, -40, W + 80, areaH + 80, 1.1, 0.5, 0.5);
        ctx.filter = 'none';
        ctx.fillStyle = 'rgba(5,10,21,0.55)';
        ctx.fillRect(0, 0, W, areaH);
        const cardW = W - 140;
        const cardH = Math.min(areaH - 260, cardW * 0.62);
        const cardY = 170 + (areaH - 260 - cardH) / 2;
        const k = 1 + 0.05 * lt;
        ctx.save();
        ctx.translate(W / 2, cardY + cardH / 2);
        ctx.scale(k, k);
        drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 36);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 40;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.clip();
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const s = Math.min((cardW - 60) / iw, (cardH - 60) / ih);
        ctx.drawImage(img, -iw * s / 2, -ih * s / 2, iw * s, ih * s);
        ctx.restore();
      } else {
        drawCoverImage(ctx, img, 0, 0, W, areaH, 1.0 + 0.08 * lt, clamp01(focusX + 0.05 * lt), 0.55);
      }
      ctx.restore();
    };

    // Kart içinde "etiket ........ değer" satırı
    const drawRow = (label, value, x, y, w, color = '#ffffff', valueSize = 60) => {
      ctx.textAlign = 'left';
      fitCineFont(ctx, label, 700, 44, w * 0.48);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(label, x, y);
      ctx.textAlign = 'right';
      fitCineFont(ctx, value, 900, valueSize, w * 0.5);
      ctx.fillStyle = color;
      ctx.fillText(value, x + w, y + 4);
    };

    const drawCardBox = (x, y, w, h, stroke) => {
      drawRoundedRect(ctx, x, y, w, h, 34);
      ctx.fillStyle = 'rgba(15,23,42,0.94)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    };

    const drawTapFinger = (x, y) => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `84px "Segoe UI Emoji", ${CINE_FONT}`;
      ctx.fillText('👆', x, y);
      ctx.restore();
    };

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#050a15');
    base.addColorStop(0.55, '#0a1426');
    base.addColorStop(1, '#040810');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    if (scene.type === 'hook') {
      // KANCA: fotoğraf + dev iki satır başlık (ilk saniyede dikkat çeker)
      drawPhotoArea(scene.photo, 1220, scene.focusX ?? 0.3, scene.photoMode || 'cover');
      darkFade(0, 380, 0.7, 0);
      darkFade(800, 1222, 0, 0.96);
      ctx.fillStyle = 'rgba(5,10,21,0.96)';
      ctx.fillRect(0, 1220, W, H - 1220);

      const chipP = pop(0.1, 0.4);
      if (chipP > 0 && scene.chip) {
        ctx.save();
        ctx.globalAlpha = chipP;
        fitCineFont(ctx, scene.chip, 800, 34, W - 200);
        const cw = ctx.measureText(scene.chip).width + 64;
        drawRoundedRect(ctx, (W - cw) / 2, 950, cw, 70, 35);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'center';
        ctx.fillText(scene.chip, W / 2, 997);
        ctx.restore();
      }
      drawPopText(ctx, scene.line1, W / 2, 1180, { size: 160, progress: pop(0.25) });
      drawPopText(ctx, scene.line2, W / 2, 1345, { size: 160, color: accent, progress: pop(0.55) });
      const subP = pop(1.0, 0.5);
      if (subP > 0 && scene.sub) {
        ctx.save();
        ctx.globalAlpha = subP;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e2e8f0';
        fitCineFont(ctx, scene.sub, 700, 46, W - 140);
        ctx.fillText(scene.sub, W / 2, 1440);
        ctx.restore();
      }
    } else if (scene.type === 'slider') {
      // KAYDIRMA: değer kayar, ardından sonuç rakamı belirir
      drawPhotoArea(scene.photo, 780, scene.focusX ?? 0.35, scene.photoMode || 'cover');
      darkFade(0, 300, 0.65, 0);
      darkFade(480, 790, 0, 1);
      drawPopText(ctx, scene.h1, W / 2, 880, { size: 104, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, 990, { size: 96, color: accent, progress: pop(0.3) });

      const cardP = easeOutCubic(pop(0.45, 0.5));
      ctx.save();
      ctx.globalAlpha = cardP;
      ctx.translate(0, (1 - cardP) * 60);
      const cx = 70, cy = 1050, cwid = W - 140, ch = 470;
      drawCardBox(cx, cy, cwid, ch, accent);

      const slideP = easeInOutQuad((sec - 0.9) / 2.0);
      const rnd = scene.round || 1;
      const val = Math.round((scene.from + (scene.to - scene.from) * slideP) / rnd) * rnd;
      drawRow(scene.label, `${scene.prefix || ''}${val.toLocaleString('tr-TR')}${scene.suffix || ''}`, cx + 50, cy + 82, cwid - 100, '#ffffff', 60);

      const trackX = cx + 50, trackY = cy + 120, trackW = cwid - 100;
      const knobX = trackX + trackW * (0.25 + 0.4 * slideP);
      drawRoundedRect(ctx, trackX, trackY, trackW, 18, 9);
      ctx.fillStyle = '#334155';
      ctx.fill();
      drawRoundedRect(ctx, trackX, trackY, knobX - trackX, 18, 9);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(knobX, trackY + 9, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = accent;
      ctx.stroke();
      if (sec > 0.7 && sec < 3.4) drawTapFinger(knobX + 10, trackY + 110);

      ctx.fillStyle = 'rgba(148,163,184,0.25)';
      ctx.fillRect(cx + 50, cy + 205, cwid - 100, 2);

      const resP = pop(3.0, 0.5);
      const [bigRow, smallRow] = scene.rows;
      ctx.textAlign = 'left';
      fitCineFont(ctx, bigRow.label, 700, 46, (cwid - 100) * 0.45);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(bigRow.label, cx + 50, cy + 300);
      ctx.save();
      ctx.textAlign = 'right';
      if (resP > 0) {
        ctx.globalAlpha = clamp01(resP * 2);
        const k = 0.6 + 0.4 * easeOutBack(resP);
        ctx.translate(cx + cwid - 50, cy + 312);
        ctx.scale(k, k);
        fitCineFont(ctx, bigRow.value, 900, 110, (cwid - 100) * 0.55);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(bigRow.value, 0, 0);
      } else {
        setCineFont(ctx, 900, 110);
        ctx.fillStyle = 'rgba(74,222,128,0.25)';
        ctx.fillText('…', cx + cwid - 50, cy + 312);
      }
      ctx.restore();
      if (smallRow) {
        drawRow(smallRow.label, smallRow.value, cx + 50, cy + 410, cwid - 100, resP > 0 ? '#ffffff' : 'rgba(255,255,255,0.25)', 56);
      }
      ctx.restore();
    } else if (scene.type === 'stat') {
      // RAKAM: dev tek rakam + kanıt kartı + isteğe bağlı paylaş butonu
      const glow = ctx.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620);
      glow.addColorStop(0, 'rgba(16,185,129,0.32)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 1100);

      // Buton yoksa içerik bloğu altyazıya kadar boş kalmasın: aşağı kaydır
      const rowsCount = (scene.rows || []).length;
      const oy = scene.button ? 0 : Math.max(0, 140 - Math.max(0, rowsCount - 2) * 60);
      ctx.save(); // kaydırma sadece bu sahnenin içeriğine uygulanır (çubuk/logo/altyazı etkilenmez)
      ctx.translate(0, oy);
      ctx.save();
      ctx.shadowColor = 'rgba(74,222,128,0.65)';
      ctx.shadowBlur = 60;
      drawPopText(ctx, scene.big, W / 2, 620, { size: 320, maxW: W - 120, color: scene.bigColor || '#4ade80', progress: pop(0.05, 0.6), shadow: false });
      ctx.restore();
      drawPopText(ctx, scene.h, W / 2, 780, { size: 92, progress: pop(0.35) });

      const rows = scene.rows || [];
      const rowP = easeOutCubic(pop(0.8, 0.5));
      const cx = 70, cy = 850, cwid = W - 140;
      const cardH = 60 + rows.length * 115;
      if (rows.length) {
        ctx.save();
        ctx.globalAlpha = rowP;
        drawCardBox(cx, cy, cwid, cardH, 'rgba(74,222,128,0.6)');
        rows.forEach((r, i) => drawRow(r.label, r.value, cx + 50, cy + 95 + i * 115, cwid - 100, r.color || '#ffffff', 60));
        ctx.restore();
      }

      if (scene.button) {
        const btnP = easeOutCubic(pop(1.4, 0.5));
        const pressed = sec > 2.7 && sec < 3.0;
        const by = cy + cardH + 60;
        const bw = W - 220, bh = 150;
        ctx.save();
        ctx.globalAlpha = btnP;
        ctx.translate(W / 2, by + bh / 2);
        const bk = pressed ? 0.95 : 1;
        ctx.scale(bk, bk);
        drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 75);
        ctx.fillStyle = '#25d366';
        ctx.shadowColor = 'rgba(37,211,102,0.55)';
        ctx.shadowBlur = 40;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        fitCineFont(ctx, scene.button.text, 900, 56, bw - 80);
        ctx.fillText(scene.button.text, 0, 20);
        ctx.restore();

        if (sec > 1.8 && sec < 3.3) {
          const fp = easeInOutQuad((sec - 1.8) / 0.9);
          drawTapFinger(760 - 120 * fp, by + bh + 210 - 250 * fp);
        }
        const okP = pop(3.0, 0.45);
        if (okP > 0) {
          ctx.save();
          ctx.globalAlpha = clamp01(okP * 2);
          fitCineFont(ctx, scene.button.ok, 800, 42, W - 220);
          const ow = ctx.measureText(scene.button.ok).width + 70;
          const oy = by + bh + 30;
          drawRoundedRect(ctx, (W - ow) / 2, oy, ow, 78, 39);
          ctx.fillStyle = 'rgba(20,83,45,0.92)';
          ctx.fill();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#bbf7d0';
          ctx.fillText(scene.button.ok, W / 2, oy + 53);
          ctx.restore();
        }
      }
      ctx.restore();
    } else if (scene.type === 'list') {
      // LİSTE: modeller / bankalar / adımlar; sırayla belirir, aktif satır vurgulanır
      const glow = ctx.createRadialGradient(W / 2, 300, 40, W / 2, 300, 700);
      glow.addColorStop(0, step.accentBg || 'rgba(56,189,248,0.25)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 1100);
      const rows = scene.rows || [];
      const n = rows.length;
      const gap = 22;
      const rowH = Math.min(190, Math.floor((1540 - 480 - gap * (n - 1)) / n));
      // Az satırlı listelerde blok altyazıya kadar boş kalmasın: başlık + satırları aşağı kaydır
      const listShift = Math.min(220, Math.max(0, (1540 - 480 - (n * rowH + (n - 1) * gap)) / 2));
      ctx.save(); // kaydırma sadece liste içeriğine uygulanır
      ctx.translate(0, listShift);
      drawPopText(ctx, scene.h1, W / 2, 300, { size: 104, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, 410, { size: 92, color: accent, progress: pop(0.3) });
      const activeRow = Math.min(n - 1, Math.floor(clamp01((sec - 0.9) / (STEP_DURATION_SEC - 1.4)) * n));
      rows.forEach((r, i) => {
        const p = easeOutCubic(pop(0.55 + i * 0.22, 0.45));
        if (p <= 0) return;
        const ry = 480 + i * (rowH + gap);
        const isActive = i === activeRow && sec > 0.9;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate((1 - p) * 120, 0);
        drawRoundedRect(ctx, 70, ry, W - 140, rowH, 30);
        ctx.fillStyle = isActive ? 'rgba(30,41,59,0.98)' : 'rgba(15,23,42,0.92)';
        ctx.fill();
        ctx.lineWidth = isActive ? 5 : 2;
        ctx.strokeStyle = isActive ? accent : 'rgba(148,163,184,0.3)';
        ctx.stroke();

        let textX = 110;
        const thumbH = rowH - 40;
        if (r.photo && imgs[r.photo]) {
          const thumbW = Math.round(thumbH * 1.45);
          drawRoundedRect(ctx, 95, ry + 20, thumbW, thumbH, 18);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.save();
          ctx.clip();
          const img = imgs[r.photo];
          const iw = img.naturalWidth || img.width;
          const ih = img.naturalHeight || img.height;
          const s = Math.min((thumbW - 12) / iw, (thumbH - 12) / ih);
          ctx.drawImage(img, 95 + (thumbW - iw * s) / 2, ry + 20 + (thumbH - ih * s) / 2, iw * s, ih * s);
          ctx.restore();
          textX = 95 + thumbW + 30;
        } else if (r.icon) {
          ctx.textAlign = 'center';
          ctx.font = `${Math.round(rowH * 0.42)}px "Segoe UI Emoji", ${CINE_FONT}`;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(r.icon, 150, ry + rowH / 2 + rowH * 0.15);
          textX = 210;
        }
        const avail = W - 110 - textX;
        ctx.textAlign = 'left';
        fitCineFont(ctx, r.title, 800, Math.min(48, Math.round(rowH * 0.3)), avail);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(r.title, textX, ry + rowH * 0.44);
        fitCineFont(ctx, r.value, 900, Math.min(56, Math.round(rowH * 0.32)), avail);
        ctx.fillStyle = isActive ? accent : '#4ade80';
        ctx.fillText(r.value, textX, ry + rowH * 0.82);
        ctx.restore();
      });
      ctx.restore();
    } else {
      // KAPANIŞ KARTI: yüz + isim + "<KELİME> yazıp yanıtla"
      const img = imgs[scene.photo];
      if (img) {
        ctx.save();
        ctx.filter = 'blur(14px)';
        drawCoverImage(ctx, img, -40, -40, W + 80, H + 80, 1.08, 0.5, 0.5);
        ctx.filter = 'none';
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(5,10,21,0.8)';
      ctx.fillRect(0, 0, W, H);

      const avP = easeOutBack(pop(0.05, 0.6));
      ctx.save();
      ctx.translate(W / 2, 350);
      ctx.scale(0.5 + 0.5 * avP, 0.5 + 0.5 * avP);
      ctx.globalAlpha = clamp01(avP * 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, 140, 0, Math.PI * 2);
      ctx.closePath();
      const rep = imgs.sales_rep_photo;
      if (rep) {
        ctx.save();
        ctx.clip();
        drawCoverImage(ctx, rep, -140, -140, 280, 280, 1, 0.5, 0.35);
        ctx.restore();
      } else {
        const g = ctx.createLinearGradient(-140, -140, 140, 140);
        g.addColorStop(0, '#0ea5e9');
        g.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.textAlign = 'center';
        setCineFont(ctx, 900, 120);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(SALES_REP.initials, 0, 42);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 146, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.restore();

      const infoP = pop(0.35, 0.5);
      ctx.save();
      ctx.globalAlpha = infoP;
      ctx.textAlign = 'center';
      fitCineFont(ctx, SALES_REP.name, 900, 72, W - 140);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(SALES_REP.name, W / 2, 590);
      fitCineFont(ctx, SALES_REP.title, 700, 40, W - 140);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText(SALES_REP.title, W / 2, 650);
      setCineFont(ctx, 800, 54);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`📞 ${SALES_REP.phone}`, W / 2, 735);
      ctx.restore();

      const ctaP = easeOutCubic(pop(0.7, 0.5));
      const pulse = 0.5 + 0.5 * Math.sin(sec * 5);
      const cx = 70, cy = 800, cwid = W - 140, ch = 560;
      ctx.save();
      ctx.globalAlpha = ctaP;
      ctx.translate(0, (1 - ctaP) * 80);
      drawRoundedRect(ctx, cx, cy, cwid, ch, 44);
      ctx.fillStyle = 'rgba(17,24,39,0.95)';
      ctx.shadowColor = `rgba(250,204,21,${0.35 + 0.35 * pulse})`;
      ctx.shadowBlur = 30 + 30 * pulse;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `96px "Segoe UI Emoji", ${CINE_FONT}`;
      ctx.fillText('↩️', W / 2, cy + 130 - 14 * Math.abs(Math.sin(sec * 4)));
      setCineFont(ctx, 800, 60);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Bu duruma', W / 2, cy + 225);
      ctx.restore();
      drawPopText(ctx, `“${scene.keyword}” YAZIN`, W / 2, cy + 370 + (1 - ctaP) * 80, { size: 124, maxW: cwid - 100, color: '#facc15', progress: pop(1.0, 0.6) });
      const subP = pop(1.4, 0.5);
      if (subP > 0) {
        ctx.save();
        ctx.globalAlpha = subP;
        ctx.textAlign = 'center';
        fitCineFont(ctx, scene.sub, 700, 50, cwid - 80);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillText(scene.sub, W / 2, cy + 470);
        ctx.restore();
      }
      const linkP = pop(2.0, 0.5);
      if (linkP > 0) {
        ctx.save();
        ctx.globalAlpha = linkP;
        ctx.textAlign = 'center';
        setCineFont(ctx, 700, 44);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('veya alttaki linke dokunun 👇', W / 2, 1440);
        ctx.restore();
      }
    }

    // Sahne geçişi: kısa karartma ile yumuşak giriş
    if (sec < 0.22 && stepIdx > 0) {
      ctx.fillStyle = `rgba(0,0,0,${1 - sec / 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Üst marka bandı + WhatsApp durum ilerleme çubukları
    const logo = imgs.logo_iveco;
    if (logo && scene.type !== 'close') {
      const lh = 40;
      const lw = (logo.naturalWidth / logo.naturalHeight) * lh;
      ctx.drawImage(logo, 50, 84, lw, lh);
    }
    if (scene.type !== 'close') {
      ctx.textAlign = 'right';
      setCineFont(ctx, 800, 30);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText('ERC SAMSUN', W - 50, 116);
    }
    const barGap = 14;
    const barW = (W - 100 - barGap * 3) / 4;
    for (let i = 0; i < 4; i++) {
      const bx = 50 + i * (barW + barGap);
      drawRoundedRect(ctx, bx, 42, barW, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();
      const fill = i < stepIdx ? 1 : i === stepIdx ? lt : 0;
      if (fill > 0) {
        drawRoundedRect(ctx, bx, 42, barW * fill, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }

    drawKaraokeCaption(ctx, step.voiceover, lt, accent);
    ctx.restore();
    ctx.textAlign = 'left';
  };

  const renderFrame = (ctx, tSec, activeScenario = currentScenario) => {
    if (CINE_SCENES[activeScenario.id]) {
      renderCinematicFrame(ctx, tSec, activeScenario);
      return;
    }
    const clampedT = Math.max(0, Math.min(DURATION_SEC - 0.001, tSec));
    const stepIdx = Math.min(3, Math.floor(clampedT / STEP_DURATION_SEC));
    const stepLocalT = (clampedT % STEP_DURATION_SEC) / STEP_DURATION_SEC;
    const stepMeta = activeScenario.steps[stepIdx] || activeScenario.steps[0];

    // 1. Arka Plan
    const bgGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    bgGrad.addColorStop(0, '#060b16');
    bgGrad.addColorStop(0.5, '#0b1528');
    bgGrad.addColorStop(1, '#070d19');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Dekoratif Işık Halesi
    const glowGrad = ctx.createRadialGradient(CANVAS_W / 2, 340, 40, CANVAS_W / 2, 340, 560);
    glowGrad.addColorStop(0, stepMeta.accentBg);
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, CANVAS_W, 900);

    // 2. Üst WhatsApp Durum İlerleme Çubukları (4 Segment)
    const barGap = 14;
    const totalBarsW = CANVAS_W - 100;
    const singleBarW = (totalBarsW - barGap * 3) / 4;
    for (let i = 0; i < 4; i++) {
      const bx = 50 + i * (singleBarW + barGap);
      const by = 42;
      drawRoundedRect(ctx, bx, by, singleBarW, 10, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fill();

      let fillRatio = 0;
      if (i < stepIdx) fillRatio = 1;
      else if (i === stepIdx) fillRatio = stepLocalT;

      if (fillRatio > 0) {
        drawRoundedRect(ctx, bx, by, singleBarW * fillRatio, 10, 5);
        ctx.fillStyle = stepMeta.accent;
        ctx.fill();
      }
    }

    // 3. Üst Kılavuz Başlık Alanı
    const headerEnter = easeOutCubic(Math.min(1, stepLocalT * 4.5));
    ctx.save();
    ctx.translate(0, (1 - headerEnter) * 28);
    ctx.globalAlpha = headerEnter;

    // Etiket hapı yazı genişliğine göre büyür (sabit 580px'te uzun etiketler dışarı taşıyordu)
    fitCineFont(ctx, `📲 ${stepMeta.badge}`, 800, 23, CANVAS_W - 176, 16);
    const badgeW = Math.min(CANVAS_W - 120, ctx.measureText(`📲 ${stepMeta.badge}`).width + 56);
    drawRoundedRect(ctx, 60, 82, badgeW, 54, 27);
    ctx.fillStyle = stepMeta.accentBg;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = stepMeta.accent;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`📲 ${stepMeta.badge}`, 88, 117);

    ctx.fillStyle = '#ffffff';
    fitCineFont(ctx, stepMeta.title, 900, 41, CANVAS_W - 120, 26);
    ctx.fillText(stepMeta.title, 60, 198);

    ctx.fillStyle = '#cbd5e1';
    fitCineFont(ctx, stepMeta.subtitle, 600, 25, CANVAS_W - 120, 18);
    ctx.fillText(stepMeta.subtitle, 60, 248);
    ctx.restore();

    // 4. ORTA BÖLÜM: AKILLI TELEFON EKRANI ÇERÇEVESİ
    const phoneX = 60;
    const phoneY = 290;
    const phoneW = CANVAS_W - 120;
    const phoneH = 1360;

    drawRoundedRect(ctx, phoneX - 6, phoneY - 6, phoneW + 12, phoneH + 12, 48);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.stroke();

    drawRoundedRect(ctx, phoneX, phoneY, phoneW, phoneH, 42);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    // Telefon Üst Adres Çubuğu
    drawRoundedRect(ctx, phoneX + 24, phoneY + 22, phoneW - 48, 62, 18);
    ctx.fillStyle = '#090f1d';
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = '700 22px "Segoe UI", Inter, Arial, sans-serif';
    ctx.fillText(activeScenario.urlBar, phoneX + 46, phoneY + 61);

    // Senaryo içeriğini çiz. Telefon ekranı içindeki her yazı ekran kenarını (veya verilen maxWidth'i)
    // aşarsa yazı boyutu orantılı küçültülür; böylece hiçbir metin kesilmez/kutudan taşmaz.
    const nativeFillText = ctx.fillText;
    // İç kartlar telefon kenarından ~54px içeride; yazı kart iç boşluğunu da aşmasın
    const innerLeft = phoneX + 64;
    const innerRight = phoneX + phoneW - 64;
    ctx.fillText = function fitFillText(text, x, y, maxWidth) {
      const align = this.textAlign;
      let avail;
      if (align === 'center') avail = 2 * Math.min(x - innerLeft, innerRight - x);
      else if (align === 'right' || align === 'end') avail = x - innerLeft;
      else avail = innerRight - x;
      if (typeof maxWidth === 'number') avail = Math.min(avail, maxWidth);
      const w = this.measureText(text).width;
      if (avail > 40 && w > avail) {
        const font = this.font;
        const m = font.match(/(\d+(?:\.\d+)?)px/);
        if (m) {
          const size = parseFloat(m[1]);
          this.font = font.replace(m[0], `${Math.max(10, Math.floor((size * avail) / w))}px`);
          nativeFillText.call(this, text, x, y);
          this.font = font;
          return;
        }
      }
      nativeFillText.call(this, text, x, y);
    };
    try {
      renderPhoneScreenContent(ctx, activeScenario.id, stepIdx, stepLocalT, phoneX, phoneY, phoneW);
    } finally {
      delete ctx.fillText;
    }

    // 5. En Alt Kurumsal İmza Bandı
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    fitCineFont(ctx, 'IVECO ERC SAMSUN OTOMOTİV  •  AŞAĞIDAKİ LİNKE TIKLAYIP CANLI HESAPLAYIN 👇', 700, 24, CANVAS_W - 100, 16);
    ctx.fillText(
      'IVECO ERC SAMSUN OTOMOTİV  •  AŞAĞIDAKİ LİNKE TIKLAYIP CANLI HESAPLAYIN 👇',
      CANVAS_W / 2,
      CANVAS_H - 95
    );
    ctx.textAlign = 'left';
  };

  // ── WEB AUDIO API: GERÇEK TÜRKÇE ERKEK SPİKER (AHMET NEURAL) & FON MÜZİĞİ ──
  const getAudioContext = () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  // MP3 başındaki ve sonundaki boş sessizlikleri temizle (böylece hız artırmaya gerek kalmaz, 1.0x doğal erkek sesi korunur)
  const trimAudioBufferSilence = (ctx, buffer) => {
    try {
      const raw = buffer.getChannelData(0);
      const len = raw.length;
      const threshold = 0.008;
      let startSample = 0;
      let endSample = len - 1;

      while (startSample < len && Math.abs(raw[startSample]) < threshold) {
        startSample++;
      }
      while (endSample > startSample && Math.abs(raw[endSample]) < threshold) {
        endSample--;
      }

      const padSamples = Math.floor(buffer.sampleRate * 0.04);
      startSample = Math.max(0, startSample - padSamples);
      endSample = Math.min(len - 1, endSample + padSamples);

      const trimmedLen = endSample - startSample + 1;
      if (trimmedLen <= 0 || trimmedLen >= len * 0.96) return buffer;

      const trimmed = ctx.createBuffer(buffer.numberOfChannels, trimmedLen, buffer.sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const srcData = buffer.getChannelData(ch);
        const dstData = trimmed.getChannelData(ch);
        dstData.set(srcData.subarray(startSample, endSample + 1));
      }
      return trimmed;
    } catch (_) {
      return buffer;
    }
  };

  const loadStepAudioBuffer = async (audioUrl) => {
    if (!audioUrl) return null;
    const cacheKey = `${audioUrl}?v=ahmet_short_v7`;
    if (audioBufferCacheRef.current[cacheKey]) {
      return audioBufferCacheRef.current[cacheKey];
    }
    try {
      const ctx = getAudioContext();
      const res = await fetch(cacheKey, { cache: 'reload' });
      if (!res.ok) return null;
      const arrBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrBuf);
      const trimmed = trimAudioBufferSilence(ctx, decoded);
      audioBufferCacheRef.current[cacheKey] = trimmed;
      return trimmed;
    } catch (err) {
      console.warn('Voiceover yüklenemedi:', audioUrl, err);
      return null;
    }
  };

  // Seçili senaryonun 4 sahne sesini önceden belleğe yükle
  useEffect(() => {
    if (!isOpen) return;
    currentScenario.steps.forEach((st) => {
      if (st.audioUrl) loadStepAudioBuffer(st.audioUrl);
    });
  }, [isOpen, scenarioIdx]);

  // Modal kapanınca aktif sesleri durdur
  useEffect(() => {
    if (!isOpen && activePreviewSourceRef.current) {
      try {
        activePreviewSourceRef.current.stop();
      } catch (_) {}
      activePreviewSourceRef.current = null;
      setLiveAudioPreview(false);
    }
  }, [isOpen]);

  // Tek bir sahnenin gerçek erkek spiker sesini (tr-TR-AhmetNeural) 1.0x doğal hız ve tok bariton tonla çal
  const scheduleVoiceClip = (ctx, destination, buffer, startAtTime, mode = voiceMode) => {
    if (!buffer || mode === 'muted') return null;
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // ASLA playbackRate > 1.0 yapmıyoruz! 1.00x doğal hızda çalar ki ses kesinlikle incelmesin.
    source.playbackRate.setValueAtTime(1.0, startAtTime);

    if (mode === 'male_baritone') {
      // Ekstra tok radyo spikeri isteyenler için hafif derin bariton (-95 cent)
      source.detune.setValueAtTime(-95, startAtTime);
    } else {
      // Doğal Ahmet Neural Erkek Sesi (0 detune)
      source.detune.setValueAtTime(0, startAtTime);
    }

    // Stüdyo EQ filtresi (tok göğüs sesi + net diksiyon)
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowshelf';
    bassFilter.frequency.setValueAtTime(145, startAtTime);
    bassFilter.gain.setValueAtTime(mode === 'male_baritone' ? 5.0 : 3.0, startAtTime);

    const presenceFilter = ctx.createBiquadFilter();
    presenceFilter.type = 'peaking';
    presenceFilter.frequency.setValueAtTime(2800, startAtTime);
    presenceFilter.Q.setValueAtTime(1.0, startAtTime);
    presenceFilter.gain.setValueAtTime(2.2, startAtTime);

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(1.1, startAtTime);

    source.connect(bassFilter);
    bassFilter.connect(presenceFilter);
    presenceFilter.connect(voiceGain);
    voiceGain.connect(destination);

    source.start(startAtTime);
    return source;
  };

  // Sahne geçişlerinde hafif modern kurumsal chime + arka plan ritmi
  const scheduleTransitionChime = (ctx, destination, startAtTime, stepIdx = 0) => {
    if (!bgMusicEnabled) return;
    const freqs = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const f1 = freqs[stepIdx % freqs.length];
    const f2 = f1 * 1.25;

    [f1, f2].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAtTime + i * 0.055);

      gain.gain.setValueAtTime(0.0001, startAtTime + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.04, startAtTime + i * 0.055 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAtTime + i * 0.055 + 0.42);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(startAtTime + i * 0.055);
      osc.stop(startAtTime + i * 0.055 + 0.45);
    });
  };

  const scheduleCorporateBackgroundBed = (ctx, destination, startAtTime, totalSec = DURATION_SEC) => {
    if (!bgMusicEnabled) return [];
    const nodes = [];
    // 4 sahne için sıcak kurumsal akor yürüyüşü (Am9 -> Fmaj7 -> Cmaj7 -> G6)
    const chords = [
      [110.0, 164.81, 220.0, 261.63],
      [87.31, 130.81, 174.61, 220.0],
      [130.81, 196.0, 246.94, 329.63],
      [98.0, 146.83, 196.0, 246.94]
    ];

    for (let s = 0; s < 4; s++) {
      const sceneStart = startAtTime + s * STEP_DURATION_SEC;
      scheduleTransitionChime(ctx, destination, sceneStart + 0.02, s);

      const chord = chords[s];
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, sceneStart);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, sceneStart);

        gain.gain.setValueAtTime(0.0001, sceneStart);
        gain.gain.linearRampToValueAtTime(0.015, sceneStart + 0.35);
        gain.gain.setValueAtTime(0.013, sceneStart + STEP_DURATION_SEC - 0.5);
        gain.gain.linearRampToValueAtTime(0.0001, sceneStart + STEP_DURATION_SEC - 0.02);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(destination);

        osc.start(sceneStart);
        osc.stop(sceneStart + STEP_DURATION_SEC);
        nodes.push(osc);
      });

      // Hafif kurumsal tempo nabzı
      for (let beat = 0; beat < Math.floor(STEP_DURATION_SEC); beat++) {
        const bTime = sceneStart + beat * 1.0;
        if (bTime >= startAtTime + totalSec) break;
        const pulseOsc = ctx.createOscillator();
        const pulseGain = ctx.createGain();
        pulseOsc.type = 'sine';
        pulseOsc.frequency.setValueAtTime(110, bTime);
        pulseOsc.frequency.exponentialRampToValueAtTime(52, bTime + 0.14);

        pulseGain.gain.setValueAtTime(0.0001, bTime);
        pulseGain.gain.linearRampToValueAtTime(0.03, bTime + 0.015);
        pulseGain.gain.exponentialRampToValueAtTime(0.0001, bTime + 0.18);

        pulseOsc.connect(pulseGain);
        pulseGain.connect(destination);
        pulseOsc.start(bTime);
        pulseOsc.stop(bTime + 0.2);
        nodes.push(pulseOsc);
      }
    }
    return nodes;
  };

  // Tek bir sahneyi canlı önizlemede seslendir
  const previewTokenRef = useRef(0);
  const playSingleStepPreview = async (stepIdx, overrideMode = voiceMode) => {
    const myToken = ++previewTokenRef.current;
    try {
      const ctx = getAudioContext();
      if (activePreviewSourceRef.current) {
        try {
          activePreviewSourceRef.current.stop();
        } catch (_) {}
        activePreviewSourceRef.current = null;
      }
      const st = currentScenario.steps[stepIdx];
      if (!st) return;
      scheduleTransitionChime(ctx, ctx.destination, ctx.currentTime + 0.01, stepIdx);
      if (overrideMode !== 'muted' && st.audioUrl) {
        const buf = await loadStepAudioBuffer(st.audioUrl);
        // Yükleme sırasında başka sahneye geçildiyse bu sesi ÇALMA (üst üste binme kalkanı)
        if (myToken !== previewTokenRef.current) return;
        if (activePreviewSourceRef.current) {
          try { activePreviewSourceRef.current.stop(); } catch (_) {}
        }
        if (buf) {
          const startAt = ctx.currentTime + 0.06;
          const src = scheduleVoiceClip(ctx, ctx.destination, buf, startAt, overrideMode);
          if (src) {
            try { src.stop(startAt + STEP_DURATION_SEC - 0.12); } catch (_) {}
          }
          activePreviewSourceRef.current = src;
        }
      }
    } catch (e) {
      console.warn('Önizleme sesi çalınamadı:', e);
    }
  };

  // Canlı Önizleme Döngüsü
  useEffect(() => {
    if (!isOpen || isRecording) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    if (!isPlaying) {
      renderFrame(ctx, currentTime, currentScenario);
      return;
    }

    startTimeRef.current = performance.now() - currentTime * 1000;

    const tick = (now) => {
      const elapsedSec = ((now - startTimeRef.current) / 1000) % DURATION_SEC;
      const stepNow = Math.min(3, Math.floor(elapsedSec / STEP_DURATION_SEC));
      if (liveAudioPreview && stepNow !== lastSpokenStepRef.current) {
        lastSpokenStepRef.current = stepNow;
        playSingleStepPreview(stepNow);
      }
      setCurrentTime(elapsedSec);
      renderFrame(ctx, elapsedSec, currentScenario);
      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isOpen, isPlaying, isRecording, scenarioIdx, liveAudioPreview, voiceMode, bgMusicEnabled]);

  // Tek Tuşla Yapay Zeka Erkek Spiker Seslendirmeli Video Kaydet & İndir
  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof canvas.captureStream !== 'function' || typeof window.MediaRecorder === 'undefined') {
      toast.error('Tarayıcınız doğrudan video kaydını desteklemiyor, 4 Adımlı Görsel İndir butonunu kullanabilirsiniz.');
      return;
    }

    if (activePreviewSourceRef.current) {
      try {
        activePreviewSourceRef.current.stop();
      } catch (_) {}
      activePreviewSourceRef.current = null;
    }

    setIsPlaying(false);
    setIsRecording(true);
    setRecordProgress(0);

    const ctx = canvas.getContext('2d');
    const videoStream = canvas.captureStream(FPS);

    // Web Audio API üzerinden Ahmet Neural Erkek Spiker + Kurumsal Fon Müziği kanalını hazırla
    let combinedStream = videoStream;
    let scheduledNodes = [];
    const includeAudio = voiceMode !== 'muted' || bgMusicEnabled;

    if (includeAudio) {
      try {
        const audioCtx = getAudioContext();
        const audioDest = audioCtx.createMediaStreamDestination();

        // Kayıt sırasında kullanıcının da duyması için monitör çıkışı
        const monitorGain = audioCtx.createGain();
        monitorGain.gain.value = 0.55;
        monitorGain.connect(audioCtx.destination);

        const masterMix = audioCtx.createGain();
        masterMix.gain.value = 1.0;
        masterMix.connect(audioDest);
        masterMix.connect(monitorGain);

        // 4 sahnenin ses dosyalarını belleğe hazırla
        const stepBuffers = await Promise.all(
          currentScenario.steps.map(st => (voiceMode !== 'muted' ? loadStepAudioBuffer(st.audioUrl) : Promise.resolve(null)))
        );

        const baseAudioTime = audioCtx.currentTime + 0.08;
        if (bgMusicEnabled) {
          const bgNodes = scheduleCorporateBackgroundBed(audioCtx, masterMix, baseAudioTime, DURATION_SEC);
          scheduledNodes.push(...bgNodes);
        }

        stepBuffers.forEach((buf, idx) => {
          if (buf && voiceMode !== 'muted') {
            const clipStart = baseAudioTime + idx * STEP_DURATION_SEC + 0.08;
            const srcNode = scheduleVoiceClip(audioCtx, masterMix, buf, clipStart, voiceMode);
            if (srcNode) {
              // Sahne bitince sesi kes: bir sonraki sahnenin sesiyle ASLA üst üste binmesin
              try { srcNode.stop(baseAudioTime + (idx + 1) * STEP_DURATION_SEC - 0.05); } catch (_) {}
              scheduledNodes.push(srcNode);
            }
          }
        });

        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedStream = new MediaStream([...videoStream.getVideoTracks(), ...audioTracks]);
        }
      } catch (audioErr) {
        console.warn('Ses kanalı birleştirilemedi, sadece görüntü kaydediliyor:', audioErr);
      }
    }

    const mimeTypes = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const selectedMime = mimeTypes.find(m => window.MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const ext = selectedMime.includes('mp4') ? 'mp4' : 'webm';

    const chunks = [];
    const recorder = new window.MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 6000000
    });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      scheduledNodes.forEach(n => {
        try {
          n.stop();
        } catch (_) {}
      });
      const blob = new Blob(chunks, { type: selectedMime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const audioTag = voiceMode === 'muted' ? 'Sessiz' : 'Erkek_Spiker_Sesli';
      a.download = `IVECO_WA_Durum_${currentScenario.id}_${audioTag}_${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setIsRecording(false);
      setIsPlaying(true);
      toast.success(`🎬 "${currentScenario.shortTitle}" (${voiceMode === 'muted' ? 'Sessiz' : 'Tok Erkek Spiker Sesli'}) videosu indirildi!`);
    };

    recorder.start();

    // Gerçek zamanlı saat ile görüntü ve sesi milisaniyesi milisaniyesine senkronize kaydet
    const startWallMs = performance.now();
    while (true) {
      const elapsedSec = (performance.now() - startWallMs) / 1000;
      if (elapsedSec >= DURATION_SEC) break;
      renderFrame(ctx, elapsedSec, currentScenario);
      setCurrentTime(elapsedSec);
      setRecordProgress(Math.min(99, Math.round((elapsedSec / DURATION_SEC) * 100)));
      await new Promise(r => setTimeout(r, 1000 / FPS));
    }

    renderFrame(ctx, DURATION_SEC - 0.01, currentScenario);
    setRecordProgress(100);
    recorder.stop();
  };

  // Seçili Senaryonun 4 Adımını Görsel Olarak İndir
  const handleDownload4Slides = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const sampleTimes = [0, 1, 2, 3].map(i => i * STEP_DURATION_SEC + 2.2);

    sampleTimes.forEach((t, idx) => {
      renderFrame(ctx, t, currentScenario);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `IVECO_WA_${currentScenario.id}_Adim_${idx + 1}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

    renderFrame(ctx, currentTime, currentScenario);
    toast.success(`📸 "${currentScenario.shortTitle}" için 4 HD görsel indirildi!`);
  };

  const handleCopyCaption = () => {
    navigator.clipboard.writeText(currentScenario.caption);
    setCopiedCaption(true);
    toast.success('📋 Seçili senaryonun WhatsApp Durum açıklaması ve özel takip linki kopyalandı!');
    setTimeout(() => setCopiedCaption(false), 3000);
  };

  if (!isOpen) return null;

  const activeStepIdx = Math.min(3, Math.floor(currentTime / STEP_DURATION_SEC));

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(5, 10, 22, 0.86)',
      backdropFilter: 'blur(8px)',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px'
    }}>
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        maxWidth: '1120px',
        width: '100%',
        maxHeight: '95vh',
        overflowY: 'auto',
        padding: '20px 24px',
        boxShadow: '0 24px 60px rgba(0,0,0,0.65)'
      }}>
        {/* Üst Başlık */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
              color: '#fff',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <FiVideo size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800 }}>
                🎬 WhatsApp Durum Video Stüdyosu • 12 Hazır Video (Sesli & Hareketli)
              </h2>
              <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
                Çoktan seçmeli yeni ekran görselleri, gerçek IVECO araç fotoğrafları, Ahmet AI erkek spiker sesi ve takip linki
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              borderRadius: '8px',
              padding: '7px',
              cursor: 'pointer'
            }}
          >
            <FiX size={18} />
          </button>
        </div>

        {/* ── VİDEO KATEGORİ SEKMELERİ + KOMPAKT SENARYO SEÇİCİ ─────────────── */}
        {(() => {
          const CATS = [
            { id: 'promo', label: '🚀 Sistem Tanıtım', hint: 'Müşteriyi sisteme çeken hareketli tanıtımlar', color: '#34d399' },
            { id: 'guide', label: '📲 Kullanım Kılavuzu', hint: 'Ekranı nasıl kullanacağını gösteren kısa rehber', color: '#38bdf8' },
            { id: 'campaign', label: '💰 Kampanya & Fiyat', hint: 'Takas, KDV, Euro, şantiye ve fiyat odaklı', color: '#fbbf24' },
          ];
          const catOf = (sc) => (sc.category === 'promo' ? 'promo' : (sc.id === 'kilavuz' || sc.id === 'coktan_secmeli') ? 'guide' : 'campaign');
          const activeCat = catOf(currentScenario);
          const pickScenario = (idx) => {
            setScenarioIdx(idx);
            setCurrentTime(0);
            lastSpokenStepRef.current = -1;
            setIsPlaying(true);
            setCopiedCaption(false);
          };
          const activeCatObj = CATS.find((c) => c.id === activeCat) || CATS[0];
          return (
            <div style={{
              marginBottom: '16px',
              background: 'var(--bg-secondary)',
              padding: '10px',
              borderRadius: '12px',
              border: '1px solid var(--border-color)'
            }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {CATS.map((c) => {
                  const firstIdx = VIDEO_SCENARIOS.findIndex((sc) => catOf(sc) === c.id);
                  const count = VIDEO_SCENARIOS.filter((sc) => catOf(sc) === c.id).length;
                  const isActive = activeCat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => { if (!isActive && firstIdx >= 0) pickScenario(firstIdx); }}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: isActive ? `1.5px solid ${c.color}` : '1px solid var(--border-color)',
                        background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                        color: isActive ? c.color : 'var(--text-secondary)',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: isRecording ? 'wait' : 'pointer'
                      }}
                    >
                      {c.label} <span style={{ opacity: 0.7, fontWeight: 700 }}>({count})</span>
                    </button>
                  );
                })}
                <span style={{ alignSelf: 'center', fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '4px' }}>
                  {activeCatObj.hint}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '6px' }}>
                {VIDEO_SCENARIOS.map((sc, idx) => {
                  if (catOf(sc) !== activeCat) return null;
                  const isSelected = scenarioIdx === idx;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => pickScenario(idx)}
                      style={{
                        background: isSelected ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-card)',
                        border: isSelected ? `1.5px solid ${activeCatObj.color}` : '1px solid var(--border-color)',
                        borderRadius: '8px',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: isRecording ? 'wait' : 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: isSelected ? '#ffffff' : 'var(--text-primary)',
                        lineHeight: 1.3
                      }}
                    >
                      {sc.shortTitle}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* İçerik Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: (typeof window !== 'undefined' && window.innerWidth < 860) ? 'minmax(0, 1fr)' : 'minmax(290px, 330px) minmax(0, 1fr)',
          gap: '22px',
          alignItems: 'start'
        }}>
          {/* SOL: Canlı 9:16 Video Önizleme */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{
              position: 'relative',
              width: '305px',
              height: '542px',
              borderRadius: '20px',
              overflow: 'hidden',
              border: '2px solid rgba(16, 185, 129, 0.45)',
              boxShadow: '0 14px 35px rgba(0,0,0,0.45)',
              background: '#060b16'
            }}>
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', marginTop: '10px', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setIsPlaying(p => !p)}
                disabled={isRecording}
                style={{
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {isPlaying ? <FiPause size={13} /> : <FiPlay size={13} />}
                {isPlaying ? 'Duraklat' : 'Oynat'}
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={() => {
                  const nextState = !liveAudioPreview;
                  setLiveAudioPreview(nextState);
                  if (nextState) {
                    if (voiceMode === 'muted') setVoiceMode('male_ahmet');
                    lastSpokenStepRef.current = -1;
                    setCurrentTime(0);
                    startTimeRef.current = performance.now();
                    setIsPlaying(true);
                    toast.success('🔊 Sesli önizleme açıldı! Tok erkek spiker (Ahmet AI) konuşuyor.');
                  } else if (activePreviewSourceRef.current) {
                    try {
                      activePreviewSourceRef.current.stop();
                    } catch (_) {}
                    activePreviewSourceRef.current = null;
                  }
                }}
                style={{
                  background: liveAudioPreview ? 'rgba(16, 185, 129, 0.22)' : 'var(--bg-secondary)',
                  color: liveAudioPreview ? '#34d399' : 'var(--text-primary)',
                  border: liveAudioPreview ? '1.5px solid #10b981' : '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                {liveAudioPreview ? <FiVolume2 size={14} /> : <FiVolumeX size={14} />}
                {liveAudioPreview ? '🔊 Ses Açık' : '🔈 Sesli Dinle'}
              </button>

              {[0, 1, 2, 3].map(idx => (
                <button
                  key={idx}
                  type="button"
                  disabled={isRecording}
                  onClick={() => {
                    const targetT = idx * STEP_DURATION_SEC + 0.05;
                    setCurrentTime(targetT);
                    startTimeRef.current = performance.now() - targetT * 1000;
                    lastSpokenStepRef.current = idx;
                    setIsPlaying(true);
                    playSingleStepPreview(idx);
                  }}
                  style={{
                    background: activeStepIdx === idx ? 'var(--accent-blue)' : 'var(--bg-secondary)',
                    color: activeStepIdx === idx ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  S{idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* SAĞ: Yapay Zeka Ses Ayarları, Senaryo Akışı, Video İndirme & WhatsApp Alt Metni */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* 🎙️ YAPAY ZEKA SESLENDİRME & FON MÜZİĞİ SEÇİCİ */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '12px',
              padding: '11px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#34d399', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <FiVolume2 size={15} />
                  Erkek Spiker Tonu:
                </span>

                {[
                  { id: 'male_ahmet', label: '👨 Doğal Erkek Spiker (Ahmet AI)' },
                  { id: 'male_baritone', label: '🎙️ Ekstra Tok Radyo Spikeri (Bariton)' },
                  { id: 'muted', label: '🔇 Spiker Kapalı' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      setVoiceMode(opt.id);
                      if (opt.id !== 'muted') {
                        setTimeout(() => playSingleStepPreview(activeStepIdx, opt.id), 40);
                      }
                    }}
                    style={{
                      background: voiceMode === opt.id ? '#10b981' : 'var(--bg-card)',
                      color: voiceMode === opt.id ? '#052e16' : 'var(--text-secondary)',
                      border: voiceMode === opt.id ? '1px solid #34d399' : '1px solid var(--border-color)',
                      borderRadius: '7px',
                      padding: '5px 10px',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isRecording}
                onClick={() => setBgMusicEnabled(b => !b)}
                style={{
                  background: bgMusicEnabled ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-card)',
                  color: bgMusicEnabled ? '#60a5fa' : 'var(--text-muted)',
                  border: bgMusicEnabled ? '1px solid rgba(59, 130, 246, 0.5)' : '1px solid var(--border-color)',
                  borderRadius: '7px',
                  padding: '5px 10px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <FiMusic size={13} />
                {bgMusicEnabled ? '🎵 Kurumsal Fon & Geçiş Sesi: Açık' : '🎵 Fon Sesi: Kapalı'}
              </button>
            </div>

            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '12px 15px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontSize: '0.83rem', fontWeight: 800, color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FiLayers style={{ color: '#10b981' }} />
                  {currentScenario.shortTitle} — 4 Sahne & Spiker Metni (Dinlemek İçin Sahneye Tıklayın):
                </div>
                <span style={{ fontSize: '0.71rem', color: '#34d399', fontWeight: 700 }}>
                  Takip: {currentScenario.refCode}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {currentScenario.steps.map((st, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      const targetT = idx * STEP_DURATION_SEC + 0.05;
                      setCurrentTime(targetT);
                      startTimeRef.current = performance.now() - targetT * 1000;
                      lastSpokenStepRef.current = idx;
                      setIsPlaying(true);
                      playSingleStepPreview(idx);
                    }}
                    style={{
                      background: activeStepIdx === idx ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-card)',
                      border: activeStepIdx === idx ? `1px solid ${st.accent}` : '1px solid var(--border-color)',
                      borderRadius: '8px',
                      padding: '7px 11px',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: st.accent }}>{st.badge}</span>
                      <span style={{ fontSize: '0.68rem', color: '#34d399', fontWeight: 700 }}>🔊 Dinle</span>
                    </div>
                    <div style={{ fontSize: '0.81rem', fontWeight: 700, color: 'var(--text-heading)' }}>{st.title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#a7f3d0', fontStyle: 'italic', marginTop: '2px' }}>
                      🎙️ "{st.voiceover}"
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* İndirme Butonları */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleDownloadVideo}
                disabled={isRecording}
                style={{
                  flex: 1,
                  minWidth: '250px',
                  background: isRecording
                    ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                    : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '13px 18px',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: isRecording ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 6px 20px rgba(16, 185, 129, 0.35)'
                }}
              >
                <FiDownload size={18} />
                {isRecording
                  ? `⏳ Sesli Video Kaydediliyor (%${recordProgress})...`
                  : `🎬 "${currentScenario.shortTitle}" (${voiceMode === 'muted' ? 'Sessiz' : 'AI Sesli'}) İndir`}
              </button>

              <button
                type="button"
                onClick={handleDownload4Slides}
                disabled={isRecording}
                style={{
                  background: 'var(--bg-secondary)',
                  color: '#60a5fa',
                  border: '1px solid rgba(59, 130, 246, 0.4)',
                  borderRadius: '10px',
                  padding: '13px 15px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px'
                }}
              >
                <FiImage size={16} />
                📸 4 Sahneyi Resim İndir (PNG)
              </button>
            </div>

            {/* Seçili Senaryonun WhatsApp Durum Alt Açıklaması (Android Uyumlu Kısa Format) */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '12px',
              padding: '13px 16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '0.79rem', fontWeight: 800, color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FiSmartphone size={14} />
                    Android & iPhone Uyumlu Kısa Durum Metni + Link:
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    ✓ {currentScenario.caption.length} / 180 Karakter — Android'de "...devamını oku" çıkmaz ve önizleme kartı kaybolmaz
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    style={{
                      background: copiedCaption ? '#10b981' : 'var(--accent-blue)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '6px 12px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    {copiedCaption ? <FiCheck size={13} /> : <FiCopy size={13} />}
                    {copiedCaption ? 'Kopyalandı!' : '📋 Kısa Metin + Link Kopyala'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(currentScenario.onlyLink);
                      toast.success('🔗 Sadece takip linki kopyalandı! (WhatsApp Bağlantı Etiketi için hazır)');
                    }}
                    style={{
                      background: 'var(--bg-card)',
                      color: '#34d399',
                      border: '1px solid rgba(16, 185, 129, 0.45)',
                      borderRadius: '6px',
                      padding: '6px 11px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <FiCopy size={12} />
                    🔗 Sadece Linki Kopyala
                  </button>
                </div>
              </div>
              <pre style={{
                margin: 0,
                fontSize: '0.79rem',
                color: 'var(--text-primary)',
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                background: 'var(--bg-card)',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                lineHeight: 1.45
              }}>
                {currentScenario.caption}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
