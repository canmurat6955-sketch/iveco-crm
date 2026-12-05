# IVECO CRM — Otonom AI Satış Ekibi Yeniden Yapılandırma Raporu (`AGENT_IMPLEMENTATION_REPORT.md`)

**Tarih:** 2026-12-06  
**Proje:** IVECO ERC Samsun Otomotiv CRM — Gemini Neon Agent Orchestration & Reliability Rebuild  
**Sağlayıcı / Model:** Google Gemini Neon (`GEMINI_MODEL_ID=gemini-2.5-flash`, konfigüre edilebilir)

---

## 1. Hangi Ajanların Gerçekten Çalıştığı

Tüm 8 ajan artık sahte sohbet üretmek yerine `backend/app/modules/agents/tool_registry.py` içindeki gerçek SQLAlchemy/DB araçlarını çalıştırır, yetki kontrolünden (allowlist) geçer ve Structured JSON Output + gerçek DB kanıtı (`evidence_json`, `tool_calls_json`) üretir:

| Ajan | Rol | Durum | Yetkili Gerçek Tool'lar | Onay / Güvenlik Kuralı |
|---|---|---|---|---|
| **Kaan** | Data & Market Intelligence | ✅ Aktif (5/5 Test PASS) | `search_discovery_sources`, `search_crm_customers` | CRM'e otomatik ekleme yok; discovery kaydı + uydurma telefon yasak |
| **Selin** | CRM & Data Quality | ✅ Aktif (5/5 Test PASS) | `deduplicate_and_standardize_records`, `search_crm_customers` | Otomatik silme/birleştirme yasak; benzerlik skoruyla onay önerisi |
| **Deniz** | Campaign & VIP Link | ✅ Aktif (5/5 Test PASS) | `get_active_campaigns`, `prepare_vip_link_draft`, `search_crm_customers` | CRM dışı müşteri reddedilir; onaysız WhatsApp/e-posta gönderilmez (`WAITING_FOR_APPROVAL`) |
| **Emre** | Active Sales & Customer Intent | ✅ Aktif (5/5 Test PASS) | `score_sales_opportunities`, `search_crm_customers` | `VERIFIED_DEMAND` (canlı sinyal) vs `ESTIMATED_POTENTIAL` (CRM tahmini) ayrımı zorunlu |
| **Kerem** | Trade-in, Finance & Tax | ✅ Aktif (5/5 Test PASS) | `calculate_financing_deterministic`, `get_active_campaigns` | Matematik LLM'de değil %100 deterministik Python motorunda; takas ön değerleme uyarılı |
| **Buse** | Sales Support, Proforma & Bodywork | ✅ Aktif (5/5 Test PASS) | `build_proforma_and_bodywork_draft`, `search_crm_customers` | `APPROVED_BODYWORK_MATRIX` teknik doğrulaması; uyumsuz kasa reddedilir; onaysız gönderim yok |
| **Merve** | Fleet Renewal & Loyalty | ✅ Aktif (5/5 Test PASS) | `scan_fleet_renewal_candidates`, `search_crm_customers` | Gerçek filo yaşı + ziyaret geçmişi; tahmini yenileme kesin alım tarihi gibi sunulmaz |
| **Hakan** | Sales Manager & Auditor | ✅ Aktif (5/5 Test PASS) | `audit_task_chain_db`, `search_crm_customers` | Gerçek DB `agent_tasks` tablosundan kanıtlı/kanıtsız görev denetimi |

---

## 2. Gemini Neon Model ID ve Konfigürasyon

- **Konfigürasyon:** `backend/app/core/config.py` → `GEMINI_API_KEY`, `GEMINI_MODEL_ID = "gemini-2.5-flash"`, `AGENT_DAILY_COST_LIMIT_USD = 2.0`.
- **İstemci:** `backend/app/modules/agents/gemini_client.py`
  - Endpoint: `https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL_ID}:generateContent`
  - Tam Function Calling döngüsü (`functionCall → parametre doğrulama → allowlist → execute_tool → functionResponse → Gemini`, max 5 iterasyon, 25 sn timeout).
  - 7 ayrı hata sınıfı: `rate_limit`, `auth_error`, `timeout`, `invalid_response`, `malformed_function_call`, `token_limit`, `quota_exhausted`.
  - **Önemli Şeffaflık Notu:** Yerel `.env` ve canlı Render ortamında `GEMINI_API_KEY` henüz girilmediği için istemci `auth_error` durumunu şeffaf biçimde kaydedip **Deterministik Tool-Backed Motor** üzerinden gerçek DB araçlarını çalıştırmaktadır. Render Environment Variables'a `GEMINI_API_KEY` eklendiği anda kod değişikliği olmadan canlı Gemini Function Calling otomatik devreye girer.

---

## 3. Hangi Tool'ların Oluşturulduğu

`backend/app/modules/agents/tool_registry.py` içinde 10 adet gerçek DB-bağlı tool + Gemini Function Declaration şemaları + ajan bazlı allowlist + `dry_run` modu oluşturuldu:
1. `search_discovery_sources`
2. `search_crm_customers`
3. `deduplicate_and_standardize_records`
4. `score_sales_opportunities`
5. `get_active_campaigns`
6. `prepare_vip_link_draft`
7. `calculate_financing_deterministic`
8. `build_proforma_and_bodywork_draft`
9. `scan_fleet_renewal_candidates`
10. `audit_task_chain_db`

---

## 4. Hangi API'lerin Bağlandığı

- **Backend REST API (`backend/app/modules/agents/router.py`):**
  - `GET /api/agents/overview` (8 ajan canlı durumları `IDLE/QUEUED/RUNNING/WAITING_APPROVAL/COMPLETED/FAILED`, KPI şeridi, maliyet/süre)
  - `GET /api/agents/tasks`, `GET /api/agents/messages`
  - `POST /api/agents/run-cycle` (Akıllı Orchestrator üzerinden tek ajan veya tüm ekip)
  - `POST /api/agents/chains/run` (Uçtan uca satış hattı zinciri: Hakan → Kaan → Selin → Emre → Deniz → Hakan)
  - `POST /api/agents/tasks/{id}/approve`, `POST /api/agents/tasks/{id}/edit-approve` (**DÜZENLE + ONAYLA**), `POST /api/agents/tasks/{id}/reject`
  - `GET /api/agents/schedules`, `PUT /api/agents/schedules/{agent_key}`
  - `GET /api/agents/test-center/scenarios`, `POST /api/agents/test-center/run` (40 DRY-RUN test)
- **Veritabanı Migrasyonları (`backend/app/core/database.py` & `models.py`):**
  - `agent_tasks` tablosuna geriye uyumlu `ALTER TABLE` ile `parent_task_id`, `idempotency_key`, `input_data_json`, `output_data_json`, `evidence_json`, `tool_calls_json`, `started_at`, `retry_count`, `error_message`, `approval_required`, `risk_level`, `model_id`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms` eklendi.
  - `agent_messages` tablosuna `expected_output`, `input_reference`, `priority`, `handoff_status` eklendi.
  - `agent_schedule_configs` tablosu oluşturuldu.

---

## 5. Orkestrasyon Yapısı

`backend/app/modules/agents/orchestrator.py` → `CentralAgentOrchestrator`:
- 10 görev durumu (`PENDING`, `QUEUED`, `RUNNING`, `WAITING_FOR_AGENT`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `FAILED`, `RETRYING`, `CANCELLED`, `NEEDS_USER_INPUT`).
- `idempotency_key` ile tekrar görev engeli.
- Gerçek backend tool çalışmadan ve `evidence` üretmeden `COMPLETED` verilmesi engellenir.
- Ajanlar birbirini doğrudan çağırmaz; tüm görev devirleri merkezi orchestrator üzerinden yürür.

---

## 6. Görev Devri (Structured Handoff) Mantığı

`CentralAgentOrchestrator.handoff_task()` her devirde `agent_messages` tablosuna yapısal kayıt yazar:
`task_id`, `from_agent`, `to_agent`, `task_description`, `input_reference`, `expected_output`, `priority`, `handoff_status`.

---

## 7. Scheduler Yapısı

`backend/app/main.py` → `_autonomous_agents_loop()` artık kör 15 dakikalık tüm-8-ajan döngüsü yerine `run_smart_scheduler_tick(db)` çağırır:
- Ajan bazlı `daily` (Kaan 06:00, Selin 07:00, Hakan 18:00), `interval` (Emre 60 dk, Merve 240 dk), `event_only` (Deniz, Kerem, Buse).
- `compute_data_fingerprint(db)` ile CRM/sinyal/keşif verisi değişmediyse gereksiz çalışmayı atlar.
- `get_today_ai_cost_usd(db) >= AGENT_DAILY_COST_LIMIT_USD` ise otomatik durur.

---

## 8. Onay Mekanizması

`frontend/src/pages/Agents/AgentHub.jsx` → **Onay Kutusu**:
- Risk etiketi (`DÜŞÜK / ORTA / YÜKSEK RİSK`), müşteri linki, gerçek DB kanıtları, tool sayısı ve süre gösterilir.
- **`ONAYLA`**, **`DÜZENLE` (inline WhatsApp/özet düzenle + kaydet & onayla)** ve **`REDDET`** butonları tam çalışır.

---

## 9. Geçen Testler (Yerel Doğrulama — `iveco_crm.db`, 8.702 Müşteri)

- **DRY-RUN Agent Test Merkezi (8 Ajan × 5 Senaryo):** **40 / 40 PASS (%100.0)** — Toplam süre: `1.280 ms`
  - `Kaan`: 5/5 PASS | `Selin`: 5/5 PASS | `Deniz`: 5/5 PASS (CRM dışı uydurma müşteri engeli dahil) | `Emre`: 5/5 PASS
  - `Kerem`: 5/5 PASS (1.5M TL 12 ay %0 = tam `125.000 TL` doğrulandı) | `Buse`: 5/5 PASS (Daily 3.5T + 12m³ transmikser uyumsuz kombinasyon reddi dahil) | `Merve`: 5/5 PASS | `Hakan`: 5/5 PASS
- **Veri Bütünlüğü:** Test öncesi `8.702` müşteri → DRY-RUN sonrası `8.702` müşteri → Kabul Zinciri sonrası `8.702` müşteri (**0 bozulma**).

### Final Kabul Testi Çıktısı (Amasya Nakliye Zinciri)
- **Hedef:** *"Amasya'da yeni nakliye firmaları bul, mevcut CRM ile karşılaştır, temiz kayıtları çıkar, satış potansiyellerini değerlendir ve uygun olanlar için VIP bağlantı taslakları hazırla."*
- **Sonuç:** `ok=True`, `root_task_id=21`, `5 adım`, `8 gerçek tool çağrısı`, `5 yapısal handoff`, `315 ms`:
  1. **Kaan (`task_id=22`, `COMPLETED`, `46 ms`):** `search_discovery_sources` → Amasya/nakliye CRM'de 29 mevcut firma (10 GSM'li VIP atılmamış) tarandı.
  2. **Selin (`task_id=23`, `COMPLETED`, `102 ms`):** `deduplicate_and_standardize_records` → 459 kayıt tarandı, 4 birleştirme önerisi (0 otomatik silme) ve 20 temiz GSM'li kayıt çıkarıldı.
  3. **Emre (`task_id=24`, `COMPLETED`, `22 ms`):** `score_sales_opportunities` → 0 doğrulanmış canlı sinyal, 8 tahmini CRM satış fırsatı puanlandı.
  4. **Deniz (`task_id=25`, `WAITING_FOR_APPROVAL`, `11 ms`):** `get_active_campaigns` + 3× `prepare_vip_link_draft` → 3 müşteri için gerçek kampanya (`6 Ay Ödemesiz - Bayi Katkılı`) ile VIP link + WhatsApp taslağı onaya sunuldu.
  5. **Hakan (`task_id=26`, `COMPLETED`, `9 ms`):** `audit_task_chain_db` → 6 görev incelendi; 4 kanıtlı, 1 onay bekliyor, **0 kanıtsız**.

---

## 10. Kalan / Çözülemeyen Dış Bağımlılıklar

1. **`GEMINI_API_KEY` (Render / `.env`):** Ortam değişkeni henüz girilmediği için canlı LLM çağrısı `auth_error` ile raporlanıp gerçek tool-backed deterministik motora düşmektedir. Render dashboard'dan `GEMINI_API_KEY` eklendiğinde doğrudan Gemini 2.5 Flash Function Calling aktif olur.
2. **Google Places API (`403 PERMISSION_DENIED`):** Mevcut `GOOGLE_MAPS_API_KEY` üzerinde *Places API (New)* Google Cloud Console'da kapalı olduğu için harici Google Places araması HTTP 403 uyarısı üretip iç keşif havuzu + CRM verisiyle devam etmektedir.

---

## 11. Maliyet Tahminleri

- **Gemini 2.5 Flash birim fiyat:** Giriş `$0.15 / 1M token`, Çıkış `$0.60 / 1M token`.
- **Tek 5 adımlı zincir (tahmini ~8K giriş + 2K çıkış token):** `~$0.0024` (yaklaşık 0,24 cent).
- **Günlük koruma limiti:** `AGENT_DAILY_COST_LIMIT_USD = $2.00` (aşılırsa zamanlayıcı otomatik durur).

---

## 12. Çalıştırma Talimatları

1. **Arayüzden:** Sol menüden **AI Satış Ekibi (`/agents`)** sayfasını açın:
   - **🚀 Görev Zinciri** sekmesinden Amasya (veya herhangi bir il/sektör) zincirini tek tıkla başlatın.
   - **🧪 Agent Test Merkezi (DRY RUN)** sekmesinden 40 senaryoyu DB'yi değiştirmeden doğrulayın.
   - **✅ Onay Kutusu** sekmesinden `ONAYLA / DÜZENLE / REDDET` işlemlerini yapın.
   - **⚙️ Zamanlayıcı** sekmesinden ajan bazlı çalışma sıklıklarını ayarlayın.
2. **Canlı Gemini Function Calling'i Aktifleştirme:** Render → Environment → `GEMINI_API_KEY=<anahtarınız>` ve isteğe bağlı `GEMINI_MODEL_ID=gemini-2.5-flash` ekleyin.
