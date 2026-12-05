# IVECO CRM – AGENT SYSTEM AUDIT (`AGENT_SYSTEM_AUDIT.md`)

**Tarih:** 2026-12-06  
**Kapsam:** `backend/app/modules/agents/`, `backend/app/main.py`, `backend/app/core/config.py`, `backend/app/modules/discovery/service.py`, `frontend/src/pages/Agents/AgentHub.jsx`  
**Denetim Kuralı:** Kod değişikliği yapılmadan yalnızca mevcut kod kanıtları ve canlı çalışma verileri incelenmiştir.

---

## 1. Kök Neden Özeti

Mevcut 8 ajan sistemi **model kaynaklı değil**, **mimari ve entegrasyon kaynaklı** eksiklikler taşımaktadır:

1. **LLM / Gemini Entegrasyonu Gerçekte Çalışmıyor:** `backend/.env` dosyasında `GEMINI_API_KEY` tanımlı değildir ([config.py#L46-L47](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/core/config.py#L46-L47)). `generate_ai_whatsapp_message()` ([engine.py#L153-L182](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L153-L182)) yalnızca düz metin üretimi için yazılmış olup **Function Calling (`tools` / `functionDeclarations` / `functionResponse`) döngüsü hiç yoktur** ve anahtar boş olduğu için her çağrıda `fallback` şablonuna düşmektedir.
2. **Merkezi Orchestrator & Tool Registry Yok:** 8 ajan `run_agent_cycle()` ([engine.py#L1217-L1272](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L1217-L1272)) içinde sabit bir Python `for` döngüsüyle (`kaan -> selin -> deniz -> emre -> kerem -> buse -> merve -> hakan`) doğrudan veritabanı sorguları çalıştıran prosedürel fonksiyonlar olarak yazılmıştır.
3. **Structured Handoff & Output Şeması Yok:** Ajanlar standart JSON çıktı sözleşmesi üretmemekte; `AgentMessage` ([models.py#L37-L48](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/models.py#L37-L48)) serbest metin sohbet kaydı tutmaktadır (canlıda 105+ kontrolsüz mesaj).
4. **Idempotency, Retry, Token/Maliyet Takibi ve Dry-Run Test Merkezi Yok:** `AgentTask` tablosunda `parent_task_id`, `idempotency_key`, `retry_count`, `error_message`, `input_data`, `output_data`, `evidence`, `started_at`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms` alanları eksiktir ([models.py#L10-L35](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/models.py#L10-L35)).
5. **Kaan Google Places Yetki Hatası:** `GOOGLE_MAPS_API_KEY` üzerinde `places.googleapis.com` (`Places API New`) `403 PERMISSION_DENIED` dönmekte; Kaan'ın keşif çıktısı canlıda `0` yeni görev üretmiştir.

---

## 2. 10 Kritik Denetim Sorusunun Kanıtlı Cevapları

| # | Soru | Durum | Kod Kanıtı & Açıklama |
|---|---|---|---|
| 1 | **Gemini Neon gerçekten çağrılıyor mu?** | **HAYIR** | `backend/.env` içinde `GEMINI_API_KEY` yok; [engine.py#L158-L160](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L158-L160) `if not api_key: return fallback` ile hiç çağrı yapmadan çıkıyor. Model ID sabit `gemini-2.5-flash` ([engine.py#L163](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L163)), yapılandırılabilir değil. |
| 2 | **Her ajan kendine ait system prompt ile mi çalışıyor?** | **HAYIR** | Ajanların ayrı system prompt dosyaları veya tanımları yok; yalnızca `AGENT_ROSTER` içinde 1 cümlelik `desc` açıklaması var ([engine.py#L75-L140](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L75-L140)). |
| 3 | **Function call cevapları backend tarafından gerçekleştiriliyor mu?** | **HAYIR** | Function calling (`tools`, `functionDeclarations`, `tool_config`) tanımlanmamış. |
| 4 | **Tool sonuçları tekrar Gemini'ye gönderiliyor mu?** | **HAYIR** | Multi-turn `functionCall -> tool_exec -> functionResponse` döngüsü mevcut değil. |
| 5 | **Ajanlar gerçek database kayıtlarını okuyabiliyor mu?** | **EVET (Kısmi)** | Python fonksiyonları SQLAlchemy üzerinden `customers`, `customer_contacts`, `web_intent_signals`, `discovered_companies` tablolarını doğrudan okuyor ([engine.py#L290-L1200](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L290-L1200)). |
| 6 | **Ajanlar yetkili oldukları işlemleri gerçekten yapabiliyor mu?** | **KISMİ** | `Selin` doğrudan `Customer.sector` yazıyor (onaysız). `Deniz`, `Emre`, `Merve`, `Buse` yalnızca `AgentTask` kaydı oluşturuyor; `Kaan` onaylanınca `Customer` ekliyor ([router.py#L229-L265](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/router.py#L229-L265)). `Kerem` deterministik finansman servisini (`FinancingMatrix`) çağırmıyor, sabit tahmin fiyatları kullanıyor ([engine.py#L900-L920](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py#L900-L920)). |
| 7 | **Bir ajanın ürettiği sonuç diğer ajana aktarılıyor mu?** | **ZAYIF / ZİNCİRSİZ** | Yalnızca serbest metin `AgentMessage` yazılıyor; `parent_task_id`, `expected_output`, `input_reference` veya orchestrator kontrollü görev devri yok. |
| 8 | **Ajanlar yalnızca sohbet mesajı mı üretiyor?** | **KISMİ** | Gerçek DB okuması ve `AgentTask` üretimi var, ancak ajanlar arası iletişim sohbet logu (`AgentMessage`) şeklinde birikiyor ve kanıt (`evidence`) / tool execution logu yok. |
| 9 | **Scheduler gerçekten çalışıyor mu?** | **EVET (Kaba)** | [main.py#L20-L36](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/main.py#L20-L36) içinde `asyncio.create_task(_autonomous_agents_loop())` her 15 dakikada bir 8 ajanın tamamını birden çalıştırıyor; veri değişimi kontrolü ve ajan bazlı zamanlama yok. |
| 10 | **Başarılı görünen görevlerin arkasında gerçek işlem var mı?** | **KISMİ** | `Kaan` (CRM'e ekleme) ve `Deniz/Merve` (`mark_vip_link_sent`) onayında gerçek DB işlemi var; ancak `Kerem` ve `Buse` taslaklarında gerçek finansman/şasi doğrulaması yok, `Hakan` tool execution logu değil yalnızca task satırına bakıyor. |

---

## 3. Mimari Bileşen Envanteri

| Bileşen | Mevcut Dosya / Konum | Mevcut Durum | Eksiklikler |
|---|---|---|---|
| **Agent Modelleri** | [agents/models.py](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/models.py) | 3 tablo: `agent_tasks`, `agent_messages`, `agent_run_logs` | `parent_task_id`, `idempotency_key`, `retry_count`, `error_message`, `input_data`, `output_data`, `evidence`, `started_at`, `approval_required`, `tool_calls_log`, token/maliyet kolonları yok. |
| **Agent Motoru** | [agents/engine.py](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/engine.py) | 8 prosedürel `run_<agent>` fonksiyonu | Merkezi orchestrator, tool registry, Gemini function calling döngüsü, JSON şema doğrulama, dry-run modu yok. |
| **Agent API** | [agents/router.py](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/agents/router.py) | `/overview`, `/tasks`, `/messages`, `/run-cycle`, `/toggle-autonomous`, `/approve`, `/reject` | Görev oluşturma/zincir çalıştırma (`POST /chains/run`), düzenleyerek onaylama (`EDIT`), scheduler ayar endpointi, test merkezi (`dry-run`), maliyet metrikleri yok. |
| **Scheduler** | [main.py#L20-L36](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/main.py#L20-L36) | Sabit 15 dk `asyncio` döngüsü (`AUTONOMOUS_STATE` RAM'de) | Ajan bazlı periyot/saat ayarı, DB'de kalıcı ayar, veri değişimi kontrolü (skip if unchanged) yok. |
| **Event Trigger** | [discovery/service.py#L1272-L1320](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/backend/app/modules/discovery/service.py#L1272-L1320) | `threading.Thread` ile `emre -> kerem -> hakan` | Orchestrator üzerinden değil, doğrudan fonksiyon çağrısı; idempotency kilidi yok. |
| **Mevcut CRM/Finans/Araç Servisleri** | `crm/service.py`, `vehicles/service.py`, `campaigns/service.py`, `discovery/service.py`, `scanner/service.py` | Çalışır durumda | Ajanların kullanabileceği standart **Tool Registry** içine sarılmamış. |
| **Frontend Dashboard** | [AgentHub.jsx](file:///C:/Users/Murat/.gemini/antigravity/scratch/iveco-crm/frontend/src/pages/Agents/AgentHub.jsx) | 8 kart + Onay Kutusu + Sohbet Panosu | Durum rozetleri (`IDLE/QUEUED/RUNNING/WAITING_APPROVAL/COMPLETED/FAILED`), Tamamlanan/Hata/Maliyet/Süre KPI'ları, Onay Düzenleme (`DÜZENLE`), Scheduler Ayarları ve **Agent Test Center (DRY RUN)** sekmesi yok. |

---

## 4. Yeniden İnşa Planı (Faz 2 – Faz 12)

Mevcut veritabanı tablolarını silmeden (`ALTER TABLE` ile geriye uyumlu kolon genişletmesi) ve mevcut çalışan CRM modüllerini bozmadan:

1. **Faz 2 – Gemini Neon Client (`gemini_client.py`):** Yapılandırılabilir `GEMINI_MODEL_ID` (varsayılan `gemini-2.5-flash` / env ile değiştirilebilir), tam Function Calling döngüsü (`functionCall -> validate -> auth -> tool_exec -> functionResponse`), max iterasyon & timeout, 7 ayrı hata sınıfı (`rate_limit`, `auth_error`, `timeout`, `invalid_response`, `malformed_function_call`, `token_limit`, `quota_exhausted`), token & tahmini maliyet hesaplama + **Deterministic Tool-Backed Fallback** (API anahtarı eksik/kota dolu olsa bile gerçek backend tool'larını çalıştırıp kanıtlı JSON çıktı üretir, sahte başarı asla üretmez).
2. **Faz 3 – Tool Registry (`tool_registry.py`):** Her ajan için yetkili (allowlist) gerçek backend tool'ları (`search_google_places`, `search_internal_discovery`, `search_crm_customers`, `create_discovery_record`, `find_crm_duplicates`, `standardize_customer_preview`, `get_active_campaigns`, `generate_vip_link_draft`, `scan_intent_and_sales_opportunities`, `calculate_financing_deterministic`, `get_vehicle_and_bodywork_catalog`, `create_proforma_draft`, `scan_fleet_renewal_candidates`, `audit_task_chain_db`). Her çağrı `tool_calls_log` + `evidence` + `source_references` yazar.
3. **Faz 4 & 5 – Merkezi Orchestrator & Handoff Protocol (`orchestrator.py`):** 10 standart durum (`PENDING`, `QUEUED`, `RUNNING`, `WAITING_FOR_AGENT`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `FAILED`, `RETRYING`, `CANCELLED`, `NEEDS_USER_INPUT`), `parent_task_id`, `idempotency_key`, yapısal görev devri (`Handoff`), JSON çıktı şema doğrulama, **kabul testi zinciri** (`Hakan -> Kaan -> Selin -> Emre -> Deniz -> Hakan`).
4. **Faz 6 – 8 Ajan System Prompt & Yetki Profilleri (`prompts.py`):** Her ajan için ayrı system prompt, izinli tool listesi, yasaklı işlemler (örn. Selin otomatik silme/birleştirme yapamaz, Kerem LLM ile matematik yapamaz, Deniz/Buse onaysız gönderemez).
5. **Faz 7 & 8 – Akıllı Scheduler & Gelişmiş Approval (`scheduler.py`, `router.py`):** Ajan bazlı periyot/saat ayarı + yönetim panelinden güncelleme + veri değişmediyse atlama + `ONAYLA / REDDET / DÜZENLE` + Risk/Kaynak/Mevcut Veri/Beklenen Sonuç gösterimi.
6. **Faz 9 & 10 – Dashboard Yenileme & Agent Test Center (`AgentHub.jsx`):** Gerçek durum rozetleri, Tamamlanan/Bekleyen/Hata/Maliyet/Süre KPI'ları, **40 senaryolu (8 ajan × 5 senaryo) DRY RUN Test Merkezi** ve canlı görev zinciri çalıştırıcı!
7. **Faz 11 & 12 – Dry-Run, Regression & Final Kabul Testi (`Amasya nakliye firmaları` uçtan uca zinciri) + `AGENT_IMPLEMENTATION_REPORT.md`**.
