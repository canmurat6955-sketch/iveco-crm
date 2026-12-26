"""
Gemini Neon Function Calling & Structured Output Client.
Destekler:
- Tam Function Calling döngüsü (functionCall -> yetki + doğrulama -> backend tool -> functionResponse -> Gemini)
- Maksimum iterasyon (5) ve timeout (25 sn) sınırı
- 7 ayrı Gemini API hata sınıfı (rate_limit, auth_error, timeout, invalid_response, malformed_function_call, token_limit, quota_exhausted)
- Token ve USD maliyet takibi
- Zorunlu Structured JSON Output doğrulaması
- GEMINI_API_KEY eksik/kota dolu olduğunda sahte başarı ÜRETMEDEN gerçek backend tool'larını çalıştıran Deterministik Tool-Backed Fallback
"""

import json
import re
import time
from typing import Dict, Any, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.agents.prompts import AGENT_PROFILES
from app.modules.agents.tool_registry import get_gemini_tools_for_agent, execute_tool

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# Gemini 2.5 Flash yaklaşık maliyet katsayıları (USD / 1M token)
MODEL_PRICING_PER_1M: Dict[str, Tuple[float, float]] = {
    "gemini-2.5-flash": (0.15, 0.60),
    "gemini-2.5-pro": (1.25, 10.00),
    "gemini-2.0-flash": (0.10, 0.40),
}

class GeminiAPIError(Exception):
    """7 ayrı hata sınıfını taşıyan yapısal Gemini hatası."""

    def __init__(self, error_code: str, message: str, http_status: Optional[int] = None):
        super().__init__(message)
        self.error_code = error_code  # rate_limit | auth_error | timeout | invalid_response | malformed_function_call | token_limit | quota_exhausted
        self.message = message
        self.http_status = http_status


def estimate_cost_usd(model_id: str, input_tokens: int, output_tokens: int) -> float:
    inp_rate, out_rate = MODEL_PRICING_PER_1M.get(model_id, (0.15, 0.60))
    return round((input_tokens * inp_rate + output_tokens * out_rate) / 1_000_000.0, 6)


def _classify_http_error(status_code: int, body_text: str) -> GeminiAPIError:
    low = (body_text or "").lower()
    if status_code == 401 or "api_key_invalid" in low or "api key not valid" in low:
        return GeminiAPIError("auth_error", f"Gemini API kimlik doğrulama hatası (HTTP {status_code}).", status_code)
    if status_code == 403:
        if "quota" in low or "billing" in low:
            return GeminiAPIError("quota_exhausted", f"Gemini API kota/faturalama limiti (HTTP 403).", status_code)
        return GeminiAPIError("auth_error", f"Gemini API erişim izni reddedildi (HTTP 403).", status_code)
    if status_code == 429:
        if "quota" in low or "exhausted" in low or "daily" in low:
            return GeminiAPIError("quota_exhausted", f"Gemini API kota tükendi (HTTP 429).", status_code)
        return GeminiAPIError("rate_limit", f"Gemini API hız sınırı aşıldı (HTTP 429).", status_code)
    if "token" in low and ("limit" in low or "exceed" in low or "too long" in low):
        return GeminiAPIError("token_limit", f"Gemini token limiti aşıldı (HTTP {status_code}).", status_code)
    return GeminiAPIError("invalid_response", f"Gemini API beklenmeyen yanıt (HTTP {status_code}): {body_text[:180]}", status_code)


# Geçici Google tarafı hatalarında (yoğunluk 503, hız 429, 5xx) aynı isteği yeniden dene.
RETRYABLE_HTTP_STATUSES = (429, 500, 502, 503, 504)
RETRY_BACKOFF_SEC = (2.0, 5.0)


def _post_with_retry(client: "httpx.Client", url: str, body: Dict[str, Any]) -> "httpx.Response":
    resp = client.post(url, json=body)
    for wait in RETRY_BACKOFF_SEC:
        if resp.status_code not in RETRYABLE_HTTP_STATUSES:
            break
        # Kalıcı kota bitişi (429 quota) yeniden denemeyle düzelmez
        if resp.status_code == 429 and "quota" in (resp.text or "").lower() and "exceeded your current quota" in (resp.text or "").lower():
            break
        time.sleep(wait)
        resp = client.post(url, json=body)
    return resp


def _extract_json_block(text: str) -> Optional[Dict[str, Any]]:
    if not text:
        return None
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, flags=re.S)
    if fence:
        cleaned = fence.group(1)
    else:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def validate_structured_output(
    raw: Optional[Dict[str, Any]],
    task_id: str,
    agent_key: str,
    tool_calls_log: List[Dict[str, Any]],
) -> Tuple[bool, Dict[str, Any], List[str]]:
    """
    Zorunlu Structured JSON Output şemasını doğrular.
    Kural: Hiç gerçek tool çalışmadan ve kanıt üretmeden 'completed' kabul edilmez.
    """
    validation_errors: List[str] = []
    if not isinstance(raw, dict):
        return False, {}, ["Çıktı geçerli JSON nesnesi değil."]

    normalized: Dict[str, Any] = {
        "task_id": str(raw.get("task_id") or task_id),
        "agent_id": str(raw.get("agent_id") or agent_key),
        "status": str(raw.get("status") or "failed").lower(),
        "summary": str(raw.get("summary") or "").strip(),
        "records_found": int(raw.get("records_found") or 0),
        "records_created": int(raw.get("records_created") or 0),
        "records_updated": int(raw.get("records_updated") or 0),
        "evidence": raw.get("evidence") if isinstance(raw.get("evidence"), list) else [],
        "source_references": raw.get("source_references") if isinstance(raw.get("source_references"), list) else [],
        "confidence": float(raw.get("confidence") if raw.get("confidence") is not None else 0.0),
        "next_agent": raw.get("next_agent"),
        "approval_required": bool(raw.get("approval_required", False)),
        "errors": raw.get("errors") if isinstance(raw.get("errors"), list) else [],
    }

    if normalized["status"] not in ("completed", "waiting_for_approval", "failed", "needs_user_input"):
        validation_errors.append(f"Geçersiz status değeri: {normalized['status']}")
        normalized["status"] = "failed"

    if not normalized["summary"]:
        validation_errors.append("Boş özet (summary) ile görev tamamlanamaz.")

    successful_tools = [t for t in tool_calls_log if t.get("ok")]
    if normalized["status"] in ("completed", "waiting_for_approval") and not successful_tools:
        validation_errors.append("Gerçek backend tool çağrısı yapılmadan görev tamamlandı sayılamaz.")
        normalized["status"] = "failed"

    if normalized["status"] == "completed" and not normalized["evidence"]:
        validation_errors.append("Kanıt (evidence) alanı boş olduğu için görev doğrulanamadı.")
        normalized["status"] = "failed"

    return len(validation_errors) == 0, normalized, validation_errors


def _run_deterministic_tool_plan(
    db: Session,
    agent_key: str,
    task_id: str,
    input_data: Dict[str, Any],
    dry_run: bool,
    llm_error_code: str,
    llm_error_msg: str,
) -> Dict[str, Any]:
    """
    GEMINI_API_KEY tanımlı olmadığında veya kota/auth hatasında:
    Sahte mesaj üretmez; doğrudan ajanın yetkili GERÇEK backend tool'larını çalıştırır
    ve doğrulanabilir DB kanıtıyla Structured JSON Output üretir.
    """
    tool_calls_log: List[Dict[str, Any]] = []
    evidence: List[str] = []
    source_refs: List[str] = []
    errors: List[str] = []
    records_found = 0
    records_created = 0
    records_updated = 0
    next_agent: Optional[str] = None
    approval_required = False
    summary = ""
    extra_payload: Dict[str, Any] = {}

    def _call(tool_name: str, args: Dict[str, Any]) -> Dict[str, Any]:
        res = execute_tool(db, agent_key, tool_name, args, dry_run=dry_run)
        tool_calls_log.append({
            "tool": tool_name,
            "args": args,
            "ok": res.get("ok", False),
            "duration_ms": res.get("duration_ms", 0),
            "error": res.get("error"),
        })
        if res.get("ok") and isinstance(res.get("result"), dict):
            r = res["result"]
            evidence.extend(r.get("evidence") or [])
            source_refs.extend(r.get("source_references") or [])
        elif res.get("error"):
            errors.append(f"{tool_name}: {res['error']}")
        return res

    if agent_key == "kaan":
        city = input_data.get("city") or "Amasya"
        sector = input_data.get("sector") or "nakliye"
        limit = int(input_data.get("limit") or 10)
        r = _call("search_discovery_sources", {"city": city, "sector": sector, "limit": limit})
        if r.get("ok"):
            data = r["result"]
            records_found = int(data.get("records_found") or 0)
            records_created = int(data.get("records_created") or 0)
            extra_payload = data
            next_agent = "selin"
            summary = (
                f"{city} / {sector} taraması tamamlandı: {records_found} aday firma bulundu, "
                f"{records_created} yeni keşif kaydı oluşturuldu (mevcut CRM: {data.get('existing_crm_in_city', 0)})."
            )
            if data.get("api_warnings"):
                errors.extend(data["api_warnings"])
    elif agent_key == "selin":
        city = input_data.get("city")
        candidate_names = input_data.get("candidate_names") or []
        limit = int(input_data.get("limit") or 20)
        args: Dict[str, Any] = {"limit": limit}
        if city:
            args["city"] = city
        if candidate_names:
            args["candidate_names"] = candidate_names
        r = _call("deduplicate_and_standardize_records", args)
        if r.get("ok"):
            data = r["result"]
            # Tool çıktısı: scanned_count, duplicate_proposals, clean_verified_records
            scanned = int(data.get("scanned_count") or 0)
            dup_count = len(data.get("duplicate_proposals") or [])
            clean_count = len(data.get("clean_verified_records") or [])
            records_found = scanned
            extra_payload = data
            next_agent = "emre"
            # Onaylamak birleştirme yapmadığı için onay kutusuna düşürülmez; rapor olarak kalır.
            approval_required = False
            summary = (
                f"Veri kalite & mükerrer analizi tamamlandı: {scanned} kayıt tarandı, "
                f"{clean_count} temiz GSM'li kayıt, {dup_count} olası mükerrer çift bulundu (otomatik birleştirme yapılmadı)."
            )
    elif agent_key == "emre":
        args = {
            "city": input_data.get("city"),
            "segment": input_data.get("segment"),
            "inactive_days": int(input_data.get("inactive_days") or 30),
            "limit": int(input_data.get("limit") or 10),
        }
        r = _call("score_sales_opportunities", {k: v for k, v in args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            ver_c = len(data.get("verified_demands") or [])
            est_c = len(data.get("estimated_potentials") or [])
            records_found = ver_c + est_c
            extra_payload = data
            next_agent = "deniz"
            summary = (
                f"Satış fırsat skorlaması tamamlandı: {ver_c} doğrulanmış talep, "
                f"{est_c} tahmini CRM satış potansiyeli belirlendi."
            )
    elif agent_key == "deniz":
        _call("get_active_campaigns", {})
        targets = input_data.get("targets") or []
        if not targets:
            if input_data.get("customer_id") or input_data.get("company_name"):
                targets = [{
                    "customer_id": input_data.get("customer_id"),
                    "company_name": input_data.get("company_name"),
                    "city": input_data.get("city"),
                    "model": input_data.get("model") or "sway",
                    "campaign_code": input_data.get("campaign_code"),
                }]
            else:
                # CRM'den gerçek 1 müşteri bul
                c_res = _call("search_crm_customers", {"city": input_data.get("city"), "limit": 1})
                if c_res.get("ok") and (c_res["result"].get("customers") or []):
                    first_c = c_res["result"]["customers"][0]
                    targets = [{"customer_id": first_c.get("customer_id") or first_c.get("id"), "model": input_data.get("model") or "sway"}]

        drafts = []
        for t in targets[:5]:
            d_args = {
                "customer_id": t.get("customer_id"),
                "company_name": t.get("company_name"),
                "model": t.get("model") or input_data.get("model") or "sway",
                "campaign_code": t.get("campaign_code") or input_data.get("campaign_code"),
            }
            d_res = _call("prepare_vip_link_draft", {k: v for k, v in d_args.items() if v is not None})
            if d_res.get("ok"):
                drafts.append(d_res["result"])
        records_found = len(drafts)
        records_created = len(drafts)
        approval_required = len(drafts) > 0
        extra_payload = {"vip_drafts": drafts}
        if drafts:
            summary = f"{len(drafts)} müşteri için gerçek kampanya ve VIP link + WhatsApp taslağı hazırlandı (onay bekliyor)."
        else:
            summary = "VIP bağlantı taslağı üretilemedi: hedef müşteri CRM'de bulunamadı."
    elif agent_key == "kerem":
        f_args = {
            "model_query": input_data.get("model_query") or "Daily 35S",
            "vehicle_price_tl": input_data.get("vehicle_price_tl"),
            "loan_amount_tl": input_data.get("loan_amount_tl"),
            "months": int(input_data.get("months") or 12),
            "monthly_rate_pct": input_data.get("monthly_rate_pct"),
            "trade_in_value_tl": float(input_data.get("trade_in_value_tl") or 0),
        }
        r = _call("calculate_financing_deterministic", {k: v for k, v in f_args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            records_found = 1
            extra_payload = data
            summary = (
                f"Deterministik finansman & vergi hesabı tamamlandı: {data.get('model')} | "
                f"Kredi {data.get('loan_amount_tl'):,.0f} TL, {data.get('months')} ay, "
                f"aylık taksit {data.get('monthly_installment_tl'):,.0f} TL, KDV kalkanı {data.get('vat_shield_tl'):,.0f} TL."
            )
    elif agent_key == "buse":
        p_args = {
            "customer_id": input_data.get("customer_id"),
            "company_name": input_data.get("company_name"),
            "chassis_family": input_data.get("chassis_family") or "daily70",
            "vehicle_model": input_data.get("vehicle_model") or input_data.get("chassis_family") or "Daily 70C16",
            "bodywork_type": input_data.get("bodywork_type") or "Frigorifik Kasa",
            "quantity": int(input_data.get("quantity") or 1),
        }
        r = _call("build_proforma_and_bodywork_draft", {k: v for k, v in p_args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            is_ok_bw = bool(data.get("compatible", data.get("bodywork_verified", False)))
            records_found = 1
            records_created = 1 if is_ok_bw else 0
            approval_required = is_ok_bw
            extra_payload = data
            bw_name = (data.get("selected_bodywork") or {}).get("type") or p_args["bodywork_type"]
            summary = (
                f"Proforma & üstyapı taslağı hazırlandı: {data.get('vehicle_model')} + {bw_name} "
                f"(Teknik doğrulama: {'ONAYLI' if is_ok_bw else 'REDDEDİLDİ'})."
            )
    elif agent_key == "merve":
        m_args = {
            "city": input_data.get("city"),
            "min_age_years": int(input_data.get("min_age_years") or 3),
            "limit": int(input_data.get("limit") or 10),
        }
        r = _call("scan_fleet_renewal_candidates", {k: v for k, v in m_args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            records_found = int(data.get("records_found") or 0)
            extra_payload = data
            next_agent = "kerem"
            summary = f"Filo yenileme taraması tamamlandı: {records_found} gerçek yenileme/sadakat adayı tespit edildi."
    elif agent_key == "hakan":
        a_args = {
            "parent_task_id": input_data.get("parent_task_id"),
            "hours": int(input_data.get("hours") or 24),
        }
        r = _call("audit_task_chain_db", {k: v for k, v in a_args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            records_found = int(data.get("records_found") or 0)
            extra_payload = data
            summary = (
                f"Hakan DB denetimi tamamlandı: {records_found} görev incelendi, "
                f"{data.get('verified_tasks', 0)} kanıtlı, {data.get('waiting_for_approval', 0)} onay bekliyor, "
                f"{data.get('missing_evidence_tasks', 0)} kanıtsız."
            )
    elif agent_key == "tuna":
        t_args = {
            "phone": input_data.get("phone") or "05320000000",
            "message_text": input_data.get("message_text") or input_data.get("text") or "",
            "sender_name": input_data.get("sender_name"),
            "is_status_reply": bool(input_data.get("is_status_reply", False)),
            "direction": input_data.get("direction") or "inbound",
        }
        r = _call("analyze_whatsapp_pipeline_event", {k: v for k, v in t_args.items() if v is not None})
        if r.get("ok"):
            data = r["result"]
            is_rel = bool(data.get("is_business_relevant", False))
            records_found = int(data.get("records_found") or 0)
            records_created = 1 if is_rel else 0
            approval_required = is_rel
            next_agent = data.get("handoff_agent")
            extra_payload = data
            if is_rel:
                summary = (
                    f"Tuna WhatsApp analizi: {data.get('topic_summary')} | "
                    f"Önerilen aşama: {data.get('suggested_stage_label')}."
                )
            else:
                summary = f"Ticari olmayan WhatsApp mesajı filtrelendi: {data.get('topic_summary')}"

    has_ok_tool = any(t.get("ok") for t in tool_calls_log)
    status = "failed"
    if has_ok_tool and summary:
        status = "waiting_for_approval" if approval_required else "completed"

    structured = {
        "task_id": str(task_id),
        "agent_id": agent_key,
        "status": status,
        "summary": summary or f"{agent_key} görevi tamamlanamadı.",
        "records_found": records_found,
        "records_created": records_created,
        "records_updated": records_updated,
        "evidence": evidence,
        "source_references": sorted(list(set(source_refs))),
        "confidence": 0.92 if has_ok_tool else 0.0,
        "next_agent": next_agent,
        "approval_required": approval_required,
        "errors": errors,
    }

    return {
        "ok": status in ("completed", "waiting_for_approval"),
        "mode": "deterministic_tool_fallback",
        "llm_error_code": llm_error_code,
        "llm_error_message": llm_error_msg,
        "model_id": settings.GEMINI_MODEL_ID,
        "input_tokens": 0,
        "output_tokens": 0,
        "cost_usd": 0.0,
        "tool_calls_log": tool_calls_log,
        "structured_output": structured,
        "payload": extra_payload,
    }


# Ajanın "ana" tool'u: deterministik modla aynı payload şeklini üretmek için kullanılır
AGENT_PRIMARY_TOOL = {
    "kaan": "search_discovery_sources",
    "selin": "deduplicate_and_standardize_records",
    "emre": "score_sales_opportunities",
    "kerem": "calculate_financing_deterministic",
    "buse": "build_proforma_and_bodywork_draft",
    "merve": "scan_fleet_renewal_candidates",
    "hakan": "audit_task_chain_db",
    "tuna": "analyze_whatsapp_pipeline_event",
}


def _build_gemini_payload(agent_key: str, tool_results: Dict[str, List[Dict[str, Any]]]) -> Dict[str, Any]:
    """Gemini modunda tool sonuçlarını deterministik modun payload biçimine çevirir
    (orkestratör zinciri ve onay ekranı aynı alanları okur: candidates, vip_drafts, ...)."""
    if agent_key == "deniz":
        return {"vip_drafts": list(tool_results.get("prepare_vip_link_draft") or [])}
    primary = AGENT_PRIMARY_TOOL.get(agent_key)
    if primary and tool_results.get(primary):
        return dict(tool_results[primary][-1])
    return {}


def _fail_without_rerun(agent_key: str, task_id: str, model_id: str, code: str, msg: str,
                        tool_calls_log: List[Dict[str, Any]], tool_results: Dict[str, List[Dict[str, Any]]],
                        in_tok: int, out_tok: int) -> Dict[str, Any]:
    """Tool'lar zaten çalıştıysa deterministik motoru TEKRAR çalıştırma (mükerrer yan etki olmasın)."""
    return {
        "ok": False,
        "mode": "gemini_function_calling",
        "llm_error_code": code,
        "llm_error_message": msg,
        "model_id": model_id,
        "input_tokens": in_tok,
        "output_tokens": out_tok,
        "cost_usd": estimate_cost_usd(model_id, in_tok, out_tok),
        "tool_calls_log": tool_calls_log,
        "structured_output": {
            "task_id": str(task_id), "agent_id": agent_key, "status": "failed",
            "summary": f"Gemini hatası ({code}); tool'lar çalıştı ama görev tamamlanamadı.",
            "records_found": 0, "records_created": 0, "records_updated": 0,
            "evidence": [], "source_references": [], "confidence": 0.0,
            "next_agent": None, "approval_required": False, "errors": [msg],
        },
        "payload": _build_gemini_payload(agent_key, tool_results),
    }


def run_agent_with_gemini(
    db: Session,
    agent_key: str,
    task_id: str,
    instruction: str,
    input_data: Optional[Dict[str, Any]] = None,
    dry_run: bool = False,
    max_iterations: int = 5,
    timeout_sec: float = 25.0,
) -> Dict[str, Any]:
    """
    Gemini Neon Function Calling tam döngüsü:
    1. Sistem promptu + görev + yetkili tool şemalarını Gemini'ye gönder.
    2. functionCall yakala -> parametre doğrula -> allowlist & backend tool çalıştır.
    3. functionResponse'u Gemini'ye geri gönder.
    4. Final Structured JSON Output'u doğrula.
    5. GEMINI_API_KEY yoksa veya API hatası alınırsa hatayı şeffaf biçimde raporlayıp
       gerçek tool-backed deterministik motoru çalıştır.
    """
    prof = AGENT_PROFILES.get(agent_key)
    if not prof:
        return {
            "ok": False,
            "mode": "error",
            "llm_error_code": "invalid_agent",
            "llm_error_message": f"Bilinmeyen ajan: {agent_key}",
            "model_id": settings.GEMINI_MODEL_ID,
            "input_tokens": 0,
            "output_tokens": 0,
            "cost_usd": 0.0,
            "tool_calls_log": [],
            "structured_output": {
                "task_id": str(task_id),
                "agent_id": agent_key,
                "status": "failed",
                "summary": f"Bilinmeyen ajan: {agent_key}",
                "records_found": 0,
                "records_created": 0,
                "records_updated": 0,
                "evidence": [],
                "source_references": [],
                "confidence": 0.0,
                "next_agent": None,
                "approval_required": False,
                "errors": [f"Bilinmeyen ajan: {agent_key}"],
            },
            "payload": {},
        }

    api_key = (settings.GEMINI_API_KEY or "").strip()
    model_id = (settings.GEMINI_MODEL_ID or "gemini-3.5-flash-lite").strip()
    inp = input_data or {}

    if not api_key:
        return _run_deterministic_tool_plan(
            db=db,
            agent_key=agent_key,
            task_id=task_id,
            input_data=inp,
            dry_run=dry_run,
            llm_error_code="auth_error",
            llm_error_msg="GEMINI_API_KEY ortam değişkeni tanımlı değil; gerçek DB tool-backed deterministik motor kullanıldı.",
        )

    url = f"{GEMINI_API_BASE}/{model_id}:generateContent?key={api_key}"
    tools_payload = get_gemini_tools_for_agent(agent_key)
    contents: List[Dict[str, Any]] = [
        {
            "role": "user",
            "parts": [
                {
                    "text": (
                        f"GÖREV ID: {task_id}\n"
                        f"DRY_RUN: {dry_run}\n"
                        f"TALİMAT: {instruction}\n"
                        f"GİRDİ VERİSİ: {json.dumps(inp, ensure_ascii=False)}\n"
                        "Önce yetkili backend tool'larını çağır, ardından zorunlu JSON formatında yanıt ver."
                    )
                }
            ],
        }
    ]

    total_in_tokens = 0
    total_out_tokens = 0
    tool_calls_log: List[Dict[str, Any]] = []
    tool_results: Dict[str, List[Dict[str, Any]]] = {}
    final_text = ""

    try:
        with httpx.Client(timeout=timeout_sec) as client:
            for iteration in range(max_iterations):
                req_body: Dict[str, Any] = {
                    "systemInstruction": {"parts": [{"text": prof["system_prompt"]}]},
                    "contents": contents,
                    "tools": tools_payload,
                    "generationConfig": {
                        "temperature": 0.1,
                        "maxOutputTokens": 2048,
                    },
                }
                resp = _post_with_retry(client, url, req_body)
                if resp.status_code != 200:
                    raise _classify_http_error(resp.status_code, resp.text)

                try:
                    data = resp.json()
                except Exception:
                    raise GeminiAPIError("invalid_response", "Gemini API geçersiz JSON gövdesi döndürdü.", resp.status_code)

                usage = data.get("usageMetadata") or {}
                total_in_tokens += int(usage.get("promptTokenCount") or 0)
                total_out_tokens += int(usage.get("candidatesTokenCount") or 0)

                candidates = data.get("candidates") or []
                if not candidates:
                    raise GeminiAPIError("invalid_response", "Gemini yanıtında candidates dizisi boş.")

                cand = candidates[0]
                finish_reason = cand.get("finishReason") or ""
                if finish_reason == "MALFORMED_FUNCTION_CALL":
                    raise GeminiAPIError("malformed_function_call", "Gemini hatalı biçimlendirilmiş functionCall üretti.")
                if finish_reason == "MAX_TOKENS":
                    raise GeminiAPIError("token_limit", "Gemini yanıtı MAX_TOKENS sınırına takıldı.")

                model_content = cand.get("content") or {}
                parts = model_content.get("parts") or []
                if not parts:
                    raise GeminiAPIError("invalid_response", "Gemini aday yanıtında content.parts boş.")

                fn_calls = [p.get("functionCall") for p in parts if isinstance(p, dict) and p.get("functionCall")]
                if fn_calls:
                    contents.append({"role": "model", "parts": parts})
                    fn_response_parts = []
                    for fc in fn_calls:
                        fn_name = fc.get("name")
                        fn_args = fc.get("args")
                        if not fn_name or not isinstance(fn_args, dict):
                            raise GeminiAPIError(
                                "malformed_function_call",
                                f"Geçersiz functionCall yapısı: {json.dumps(fc, ensure_ascii=False)[:180]}",
                            )
                        exec_res = execute_tool(db, agent_key, fn_name, fn_args, dry_run=dry_run)
                        tool_calls_log.append({
                            "iteration": iteration + 1,
                            "tool": fn_name,
                            "args": fn_args,
                            "ok": exec_res.get("ok", False),
                            "duration_ms": exec_res.get("duration_ms", 0),
                            "error": exec_res.get("error"),
                        })
                        if exec_res.get("ok") and isinstance(exec_res.get("result"), dict):
                            tool_results.setdefault(fn_name, []).append(exec_res["result"])
                        fn_response_parts.append({
                            "functionResponse": {
                                "name": fn_name,
                                "response": {
                                    "ok": exec_res.get("ok", False),
                                    "result": exec_res.get("result") if exec_res.get("ok") else None,
                                    "error": exec_res.get("error"),
                                },
                            }
                        })
                    contents.append({"role": "user", "parts": fn_response_parts})
                    continue

                # Text cevabı geldi — döngüyü sonlandır
                text_parts = [p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")]
                final_text = "\n".join(text_parts).strip()
                break

        parsed = _extract_json_block(final_text)
        if parsed is None and tool_calls_log:
            # Tool'lar çalıştı ama son metin geçerli JSON değil: tool'suz, JSON modunda tek onarım çağrısı.
            try:
                repair_contents = contents + [
                    {"role": "model", "parts": [{"text": final_text or "(boş yanıt)"}]},
                    {"role": "user", "parts": [{"text": (
                        "Önceki yanıtın geçerli bir JSON nesnesi değildi. Tool sonuçlarına dayanarak, "
                        "zorunlu çıktı şemasındaki alanlarla YALNIZCA tek bir geçerli JSON nesnesi döndür; "
                        "açıklama, markdown veya kod bloğu ekleme."
                    )}]},
                ]
                with httpx.Client(timeout=timeout_sec) as client:
                    rresp = _post_with_retry(client, url, {
                        "systemInstruction": {"parts": [{"text": prof["system_prompt"]}]},
                        "contents": repair_contents,
                        "generationConfig": {
                            "temperature": 0.0,
                            "maxOutputTokens": 2048,
                            "responseMimeType": "application/json",
                        },
                    })
                if rresp.status_code == 200:
                    rdata = rresp.json()
                    rusage = rdata.get("usageMetadata") or {}
                    total_in_tokens += int(rusage.get("promptTokenCount") or 0)
                    total_out_tokens += int(rusage.get("candidatesTokenCount") or 0)
                    rparts = (((rdata.get("candidates") or [{}])[0].get("content") or {}).get("parts") or [])
                    rtext = "\n".join(p.get("text", "") for p in rparts if isinstance(p, dict) and p.get("text")).strip()
                    parsed = _extract_json_block(rtext)
            except Exception:
                parsed = None
        valid, structured, val_errs = validate_structured_output(parsed, task_id, agent_key, tool_calls_log)
        cost = estimate_cost_usd(model_id, total_in_tokens, total_out_tokens)

        if not valid:
            # Eğer Gemini geçerli JSON döndüremediyse veya tool çağırmadıysa hata olarak kaydet
            if not tool_calls_log:
                fb = _run_deterministic_tool_plan(
                    db=db,
                    agent_key=agent_key,
                    task_id=task_id,
                    input_data=inp,
                    dry_run=dry_run,
                    llm_error_code="invalid_response",
                    llm_error_msg=f"Gemini tool çağırmadan yanıt döndü: {'; '.join(val_errs)}",
                )
                fb["input_tokens"] = total_in_tokens
                fb["output_tokens"] = total_out_tokens
                fb["cost_usd"] = cost
                return fb

            # Tool çalıştı ama JSON şeması eksikse kanıtları tool sonucundan tamamla
            structured["errors"] = list(structured.get("errors") or []) + val_errs
            return {
                "ok": False,
                "mode": "gemini_function_calling",
                "llm_error_code": "invalid_response",
                "llm_error_message": "; ".join(val_errs),
                "model_id": model_id,
                "input_tokens": total_in_tokens,
                "output_tokens": total_out_tokens,
                "cost_usd": cost,
                "tool_calls_log": tool_calls_log,
                "structured_output": structured,
                "payload": _build_gemini_payload(agent_key, tool_results),
            }

        return {
            "ok": structured["status"] in ("completed", "waiting_for_approval"),
            "mode": "gemini_function_calling",
            "llm_error_code": None,
            "llm_error_message": None,
            "model_id": model_id,
            "input_tokens": total_in_tokens,
            "output_tokens": total_out_tokens,
            "cost_usd": cost,
            "tool_calls_log": tool_calls_log,
            "structured_output": structured,
            "payload": _build_gemini_payload(agent_key, tool_results),
        }

    except httpx.TimeoutException:
        if any(t.get("ok") for t in tool_calls_log):
            return _fail_without_rerun(
                agent_key, task_id, model_id, "timeout",
                "Gemini zaman aşımı (tool çağrılarından sonra).",
                tool_calls_log, tool_results, total_in_tokens, total_out_tokens,
            )
        fb = _run_deterministic_tool_plan(
            db=db,
            agent_key=agent_key,
            task_id=task_id,
            input_data=inp,
            dry_run=dry_run,
            llm_error_code="timeout",
            llm_error_msg=f"Gemini API {timeout_sec} sn içinde yanıt vermedi.",
        )
        return fb
    except GeminiAPIError as exc:
        if any(t.get("ok") for t in tool_calls_log):
            return _fail_without_rerun(
                agent_key, task_id, model_id, exc.error_code,
                exc.message,
                tool_calls_log, tool_results, total_in_tokens, total_out_tokens,
            )
        fb = _run_deterministic_tool_plan(
            db=db,
            agent_key=agent_key,
            task_id=task_id,
            input_data=inp,
            dry_run=dry_run,
            llm_error_code=exc.error_code,
            llm_error_msg=exc.message,
        )
        return fb
    except Exception as exc:
        if any(t.get("ok") for t in tool_calls_log):
            return _fail_without_rerun(
                agent_key, task_id, model_id, "invalid_response",
                str(exc)[:200],
                tool_calls_log, tool_results, total_in_tokens, total_out_tokens,
            )
        fb = _run_deterministic_tool_plan(
            db=db,
            agent_key=agent_key,
            task_id=task_id,
            input_data=inp,
            dry_run=dry_run,
            llm_error_code="invalid_response",
            llm_error_msg=f"Beklenmeyen Gemini istemci hatası: {str(exc)[:200]}",
        )
        return fb
