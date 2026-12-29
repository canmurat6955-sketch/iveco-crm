"""
CRM API endpoints: Customer CRUD, import, interactions, stats, duplicates.
"""
import os
import uuid
import io
from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, Query, HTTPException, status, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
import openpyxl
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.core.deps import PaginationParams, CustomerFilterParams
from app.modules.crm.models import Customer, CustomerContact
from app.modules.crm.service import CRMService
from app.modules.crm.short_links import clean_link_name, short_code
from app.modules.crm.import_service import import_from_file, import_vehicles_from_file
from app.modules.crm.schemas import (
    CustomerCreate, CustomerUpdate, CustomerResponse,
    CustomerListResponse, InteractionCreate, InteractionResponse,
    ImportResult, CRMStats, DuplicateGroup,
    ContactCreate, ContactUpdate, ContactResponse,
    ProformaCreate, ProformaUpdate, ProformaResponse,
    VehicleResponse,
    FleetVehicleCreate, FleetVehicleUpdate, FleetVehicleResponse,
    ReminderCreate, ReminderUpdate, ReminderResponse,
    TradeInCreate, TradeInUpdate, TradeInResponse,
    AttachmentResponse, NearbyCustomerResponse,
    PublicConsentRequest,
)

router = APIRouter(prefix="/api/crm", tags=["CRM"])


@router.get("/customers", response_model=CustomerListResponse)
def list_customers(
    pagination: PaginationParams = Depends(),
    filters: CustomerFilterParams = Depends(),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Müşteri listesi — filtreleme ve sayfalama destekli."""
    return CRMService(db).get_customers(pagination, filters)


@router.get("/customers/map-markers", response_model=List[dict])
def get_map_markers(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Harita üzerinde gösterilecek tüm müşteri koordinatlarını hafif biçimde döner."""
    return CRMService(db).get_map_markers()


@router.get("/customers/{customer_id}", response_model=CustomerResponse)
def get_customer(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteri detayı."""
    return CRMService(db).get_customer(customer_id)


@router.post("/customers", response_model=CustomerResponse)
def create_customer(data: CustomerCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Yeni müşteri ekle."""
    return CRMService(db).create_customer(data)


@router.put("/customers/{customer_id}", response_model=CustomerResponse)
def update_customer(customer_id: int, data: CustomerUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteri güncelle."""
    return CRMService(db).update_customer(customer_id, data)


@router.delete("/customers/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteri sil (kalıcı)."""
    CRMService(db).delete_customer(customer_id)
    return {"message": "Müşteri silindi"}


@router.post("/customers/bulk-delete")
def bulk_delete(data: dict, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Toplu müşteri silme."""
    ids = data.get("ids", [])
    if not ids:
        raise HTTPException(status_code=400, detail="Silinecek müşteri ID'leri gerekli")
    count = CRMService(db).bulk_delete_customers(ids)
    return {"message": f"{count} müşteri silindi", "deleted": count}


@router.delete("/customers/source/{source}")
def delete_by_source(source: str, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Belirli kaynaktan gelen tüm müşterileri sil."""
    count = CRMService(db).delete_by_source(source)
    return {"message": f"{count} müşteri silindi (kaynak: {source})", "deleted": count}


@router.post("/customers/import", response_model=ImportResult)
async def import_customers(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Excel/CSV dosyasından müşteri aktar."""
    return await import_from_file(file, db, current_user.id)


@router.post("/customers/check-duplicate")
def check_duplicate(data: CustomerCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Duplicate kontrolü yap."""
    return CRMService(db).check_duplicate(data)


@router.get("/customers/{customer_id}/interactions", response_model=List[InteractionResponse])
def list_interactions(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteri etkileşim geçmişi."""
    return CRMService(db).get_interactions(customer_id)


@router.post("/customers/{customer_id}/interactions", response_model=InteractionResponse)
def create_interaction(customer_id: int, data: InteractionCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Yeni etkileşim ekle."""
    return CRMService(db).create_interaction(customer_id, data, current_user.id)


@router.get("/stats", response_model=CRMStats)
def get_stats(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """CRM istatistikleri."""
    return CRMService(db).get_stats()




@router.get("/route-search")
def route_search(
    start_lat: float,
    start_lon: float,
    end_lat: float,
    end_lon: float,
    threshold: float = 2000,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Güzergah boyunca yakınlıktaki müşterileri listeler."""
    return CRMService(db).get_route_along_customers(start_lat, start_lon, end_lat, end_lon, threshold)




@router.get("/duplicates", response_model=List[DuplicateGroup])
def find_duplicates(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Potansiyel duplicate müşterileri bul."""
    return CRMService(db).find_all_duplicates()


# ── Contact Endpoints ──────────────────────────────────────────────────

@router.get("/customers/{customer_id}/contacts", response_model=List[ContactResponse])
def list_contacts(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Firma irtibat kişileri listesi."""
    return CRMService(db).get_contacts(customer_id)


@router.post("/customers/{customer_id}/contacts", response_model=ContactResponse)
def add_contact(customer_id: int, data: ContactCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Firmaya yeni irtibat kişisi ekle."""
    return CRMService(db).add_contact(customer_id, data)


@router.put("/contacts/{contact_id}", response_model=ContactResponse)
def update_contact(contact_id: int, data: ContactUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """İrtibat kişisi güncelle."""
    return CRMService(db).update_contact(contact_id, data)


@router.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """İrtibat kişisi sil."""
    CRMService(db).delete_contact(contact_id)
    return {"message": "İrtibat kişisi silindi"}


@router.get("/contact-suggestions")
def get_contact_suggestions(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Rehberden bulunan firma-kişi gruplarını getir."""
    import json, os
    report_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), 'contact_groups.json')
    if not os.path.exists(report_path):
        return []
    with open(report_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    return data.get('groups', [])


@router.post("/customers/merge")
def merge_customers(data: dict, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Birden fazla müşteri kaydını birleştir.
    primary_id: Ana firma kaydı (kalacak olan)
    secondary_ids: Birleştirilecek kayıtlar (kişi olarak taşınıp silinecek)
    """
    primary_id = data.get("primary_id")
    secondary_ids = data.get("secondary_ids", [])
    if not primary_id or not secondary_ids:
        raise HTTPException(status_code=400, detail="primary_id ve secondary_ids gerekli")
    result = CRMService(db).merge_customers(primary_id, secondary_ids)
    return result


# ── Fleet Vehicle Endpoints ──────────────────────────────────────────

@router.get("/customers/{customer_id}/fleet", response_model=List[FleetVehicleResponse])
def get_customer_fleet(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşterinin mevcut araç filosunu listeler."""
    return CRMService(db).get_fleet(customer_id)


@router.post("/customers/{customer_id}/fleet", response_model=FleetVehicleResponse)
def add_customer_fleet_vehicle(customer_id: int, data: FleetVehicleCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteri filosuna yeni araç ekler."""
    CRMService(db).add_fleet_vehicle(customer_id, data)
    fleet = CRMService(db).get_fleet(customer_id)
    return fleet[0]


@router.put("/fleet/{vehicle_id}", response_model=FleetVehicleResponse)
def update_fleet_vehicle(vehicle_id: int, data: FleetVehicleUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Filo aracını günceller."""
    vehicle = CRMService(db).update_fleet_vehicle(vehicle_id, data)
    fleet = CRMService(db).get_fleet(vehicle.customer_id)
    for v in fleet:
        if v.id == vehicle_id:
            return v
    return vehicle


@router.delete("/fleet/{vehicle_id}")
def delete_fleet_vehicle(vehicle_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Filodan araç siler."""
    CRMService(db).delete_fleet_vehicle(vehicle_id)
    return {"message": "Filo aracı silindi"}


@router.get("/fleet/renewal-opportunities")
def get_fleet_renewal_opportunities(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Tüm müşterilerde araç yenileme vakti gelmiş filo fırsatlarını listeler."""
    return CRMService(db).get_fleet_renewal_opportunities()


# ── Customer Reminder Endpoints ──────────────────────────────────────

@router.get("/customers/{customer_id}/reminders", response_model=List[ReminderResponse])
def get_customer_reminders(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteriye ait hatırlatıcıları listeler."""
    return CRMService(db).get_reminders(customer_id)


@router.post("/customers/{customer_id}/reminders", response_model=ReminderResponse)
def add_customer_reminder(customer_id: int, data: ReminderCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteriye yeni takip/bilgilendirme hatırlatıcısı ekler."""
    return CRMService(db).add_reminder(customer_id, current_user.id, data)


@router.put("/reminders/{reminder_id}", response_model=ReminderResponse)
def update_reminder(reminder_id: int, data: ReminderUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Hatırlatıcıyı günceller veya tamamlandı işaretler."""
    return CRMService(db).update_reminder(reminder_id, data)


@router.delete("/reminders/{reminder_id}")
def delete_reminder(reminder_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Hatırlatıcıyı siler."""
    CRMService(db).delete_reminder(reminder_id)
    return {"message": "Hatırlatıcı silindi"}


@router.get("/reminders/upcoming")
def get_upcoming_reminders(days: int = 14, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Tüm müşteriler için yaklaşan hatırlatıcıları listeler (Dashboard & Bildirimler için)."""
    return CRMService(db).get_upcoming_reminders(days_ahead=days)


# ── Proforma Invoice Endpoints ──────────────────────────────────────────

@router.get("/customers/{customer_id}/proformas", response_model=List[ProformaResponse])
def list_customer_proformas(customer_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Müşteriye ait tüm proformaları listeler."""
    return CRMService(db).list_customer_proformas(customer_id)


@router.post("/customers/{customer_id}/proformas", response_model=ProformaResponse)
def create_proforma(
    customer_id: int,
    data: ProformaCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Müşteriye yeni bir proforma fatura oluşturur."""
    return CRMService(db).create_proforma(customer_id, data, current_user.id)


@router.get("/proformas/{proforma_id}", response_model=ProformaResponse)
def get_proforma(proforma_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """ID'ye göre proforma detayını getirir."""
    return CRMService(db).get_proforma(proforma_id)


@router.post("/proformas/{proforma_id}/tracking-link")
def create_proforma_tracking_link(
    proforma_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Müşteriye gönderilecek akıllı takip linki ve token'ı üretir."""
    return CRMService(db).get_or_create_proforma_tracking(proforma_id, current_user.id)


@router.get("/short-link/{customer_id}/{code}")
def resolve_short_link(customer_id: int, code: str, db: Session = Depends(get_db)):
    """Kısa müşteri linkini (/m/...) açar: kod müşterinin telefonuyla uyuşuyorsa firma ve yetkili adını verir."""
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    contacts = (
        db.query(CustomerContact).filter(CustomerContact.customer_id == customer_id).order_by(CustomerContact.id).all()
        if customer else []
    )
    phones = [customer.phone, customer.landline_phone, *(c.phone for c in contacts)] if customer else []
    phone = next((p for p in phones if p and short_code(customer_id, p) == code), None)
    if not phone:
        raise HTTPException(status_code=404, detail="Link bulunamadı")
    company = clean_link_name(customer.company_name)
    name = clean_link_name(contacts[0].contact_name) if contacts else ""
    return {"company": company, "name": name if name != company else "", "phone": phone}


@router.get("/proformas/public-view/{token}")
def public_view_proforma(
    token: str,
    request: Request,
    db: Session = Depends(get_db)
):
    """Müşteri teklifi açtığında teklif sayfasını görüntüler ve satıcıya okundu anlık bildirimi gönderir."""
    ip = request.client.host if request.client else None
    ua = request.headers.get("user-agent")
    return CRMService(db).get_public_proforma_view(token, ip, ua)


@router.post("/public/consent")
def submit_public_consent(
    data: PublicConsentRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Müşterinin dijital teklif veya VIP fiyat portalından verdiği KVKK & Ticari İleti (İYS) onayını kaydeder."""
    ip = request.client.host if request.client else None
    return CRMService(db).record_public_consent(
        token=data.token,
        cid=data.cid,
        phone=data.phone,
        kvkk_approved=data.kvkk_approved,
        iys_approved=data.iys_approved,
        source=data.source,
        ip_address=ip,
    )


@router.get("/public/consent-status/{customer_id}")
def get_public_consent_status(customer_id: int, db: Session = Depends(get_db)):
    """VIP fiyat portalında ?cid= parametresi geldiğinde yalnızca KVKK/İYS onay bayrağını PII sızdırmadan döner."""
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        return {"kvkk_consent": "pending", "iys_consent": "pending"}
    return {
        "kvkk_consent": getattr(customer, "kvkk_consent", "pending") or "pending",
        "iys_consent": getattr(customer, "iys_consent", "pending") or "pending",
    }


@router.get("/fleet-renewal-radar")
def get_fleet_renewal_radar(
    limit: int = Query(50),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Kritik yaş ve km eşiğindeki filoları ve otomatik filo yenileme tavsiyelerini listeler."""
    return CRMService(db).get_fleet_renewal_radar(limit)




@router.get("/proformas/{proforma_id}/export-excel")
def export_proforma_excel(proforma_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Proforma faturayı Excel formatında indirir."""
    service = CRMService(db)
    proforma = service.get_proforma(proforma_id)
    customer = service.get_customer(proforma.customer_id)
    
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "PROFORMA TEKLİF"
    
    ws.views.sheetView[0].showGridLines = True
    
    font_title = Font(name="Arial", size=14, bold=True, color="1E3A8A")
    font_subtitle = Font(name="Arial", size=9, italic=True, color="475569")
    font_section = Font(name="Arial", size=11, bold=True, color="FFFFFF")
    font_bold = Font(name="Arial", size=10, bold=True)
    font_regular = Font(name="Arial", size=10)
    
    fill_section = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
    fill_zebra = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
    
    thin_side = Side(border_style="thin", color="CBD5E1")
    double_side = Side(border_style="double", color="475569")
    border_total = Border(top=thin_side, bottom=double_side)
    
    ws.column_dimensions['A'].width = 25
    ws.column_dimensions['B'].width = 25
    ws.column_dimensions['C'].width = 20
    ws.column_dimensions['D'].width = 20
    
    ws.merge_cells("A1:D1")
    ws["A1"] = "ERC SAMSUN OTOMOTİV SAN. VE TİC. A.Ş."
    ws["A1"].font = font_title
    ws["A1"].alignment = Alignment(horizontal="center")
    
    ws.merge_cells("A2:D2")
    ws["A2"] = "Eğercili Mah. Atatürk Bulv. No:122/3 Çarşamba / SAMSUN"
    ws["A2"].font = font_regular
    ws["A2"].alignment = Alignment(horizontal="center")
    
    ws.merge_cells("A3:D3")
    ws["A3"] = "Mersis No: 0338084534400001 | Tel: 0362 834 00 55"
    ws["A3"].font = font_subtitle
    ws["A3"].alignment = Alignment(horizontal="center")
    
    ws["A5"] = "PROFORMA NO:"
    ws["A5"].font = font_bold
    ws["B5"] = proforma.invoice_number
    ws["B5"].font = font_regular
    
    ws["C5"] = "TARİH:"
    ws["C5"].font = font_bold
    ws["D5"] = proforma.date.strftime("%d.%m.%Y") if proforma.date else ""
    ws["D5"].font = font_regular
    
    ws["A6"] = "GEÇERLİLİK TARİHİ:"
    ws["A6"].font = font_bold
    ws["B6"] = proforma.validity_date.strftime("%d.%m.%Y") if proforma.validity_date else ""
    ws["B6"].font = font_regular
    
    ws.merge_cells("A8:D8")
    ws["A8"] = "MÜŞTERİ BİLGİLERİ"
    ws["A8"].font = font_section
    ws["A8"].fill = fill_section
    ws["A8"].alignment = Alignment(horizontal="left", indent=1)
    
    ws["A9"] = "Müşteri Ünvanı:"
    ws["A9"].font = font_bold
    ws.merge_cells("B9:D9")
    ws["B9"] = customer.company_name
    ws["B9"].font = font_regular
    
    ws["A10"] = "Vergi Dairesi:"
    ws["A10"].font = font_bold
    ws["B10"] = customer.vergi_dairesi
    ws["B10"].font = font_regular
    
    ws["C10"] = "Vergi Numarası:"
    ws["C10"].font = font_bold
    ws["D10"] = customer.tax_number
    ws["D10"].font = font_regular
    
    ws["A11"] = "Adres:"
    ws["A11"].font = font_bold
    ws.merge_cells("B11:D11")
    ws["B11"] = f"{customer.address or ''} {customer.district or ''} / {customer.city or ''}"
    ws["B11"].font = font_regular
    
    ws.merge_cells("A13:D13")
    ws["A13"] = "ARAÇ TEKNİK BİLGİLERİ"
    ws["A13"].font = font_section
    ws["A13"].fill = fill_section
    ws["A13"].alignment = Alignment(horizontal="left", indent=1)
    
    ws["A14"] = "Araç Modeli:"
    ws["A14"].font = font_bold
    ws.merge_cells("B14:D14")
    ws["B14"] = proforma.vehicle_model
    ws["B14"].font = font_regular
    
    ws["A15"] = "Model Yılı:"
    ws["A15"].font = font_bold
    ws["B15"] = proforma.model_year or ""
    ws["B15"].font = font_regular
    
    ws["C15"] = "Renk:"
    ws["C15"].font = font_bold
    ws["D15"] = proforma.color or ""
    ws["D15"].font = font_regular
    
    ws["A16"] = "Şasi Numarası:"
    ws["A16"].font = font_bold
    ws["B16"] = proforma.chassis_no or ""
    ws["B16"].font = font_regular
    
    ws["C16"] = "Motor Numarası:"
    ws["C16"].font = font_bold
    ws["D16"] = proforma.motor_no or ""
    ws["D16"].font = font_regular
    
    ws["A17"] = "Motor Gücü:"
    ws["A17"].font = font_bold
    ws["B17"] = proforma.motor_power or ""
    ws["B17"].font = font_regular
    
    ws["C17"] = "Azami Ağırlık:"
    ws["C17"].font = font_bold
    ws["D17"] = proforma.max_weight or ""
    ws["D17"].font = font_regular
    
    ws.merge_cells("A19:D19")
    ws["A19"] = "FİNANSAL DETAYLAR VE VERGİLER"
    ws["A19"].font = font_section
    ws["A19"].fill = fill_section
    ws["A19"].alignment = Alignment(horizontal="left", indent=1)
    
    ws["A20"] = "Açıklama"
    ws["A20"].font = font_bold
    ws.merge_cells("B20:C20")
    ws["B20"] = "Oran / Tutar Detayı"
    ws["B20"].font = font_bold
    ws["D20"] = "Tutar (TL)"
    ws["D20"].font = font_bold
    ws["D20"].alignment = Alignment(horizontal="right")
    
    ws["A21"] = "Araç Net Matrahı"
    ws["A21"].font = font_regular
    ws.merge_cells("B21:C21")
    ws["B21"] = "Birim Fiyat"
    ws["B21"].font = font_regular
    ws["D21"] = proforma.unit_price
    ws["D21"].font = font_regular
    ws["D21"].number_format = '#,##0.00'
    ws["D21"].alignment = Alignment(horizontal="right")
    
    ws["A22"] = "Özel Tüketim Vergisi (ÖTV)"
    ws["A22"].font = font_regular
    ws.merge_cells("B22:C22")
    ws["B22"] = f"% {proforma.otv_rate}"
    ws["B22"].font = font_regular
    ws["D22"] = proforma.otv_amount
    ws["D22"].font = font_regular
    ws["D22"].number_format = '#,##0.00'
    ws["D22"].alignment = Alignment(horizontal="right")
    
    ws["A23"] = "ÖTV'li Ara Toplam"
    ws["A23"].font = font_bold
    ws.merge_cells("B23:C23")
    ws["B23"] = "Matrah + ÖTV"
    ws["B23"].font = font_regular
    ws["D23"] = proforma.subtotal
    ws["D23"].font = font_bold
    ws["D23"].number_format = '#,##0.00'
    ws["D23"].alignment = Alignment(horizontal="right")
    
    ws["A24"] = "Katma Değer Vergisi (KDV)"
    ws["A24"].font = font_regular
    ws.merge_cells("B24:C24")
    ws["B24"] = f"% {proforma.kdv_rate}"
    ws["B24"].font = font_regular
    ws["D24"] = proforma.kdv_amount
    ws["D24"].font = font_regular
    ws["D24"].number_format = '#,##0.00'
    ws["D24"].alignment = Alignment(horizontal="right")
    
    ws["A25"] = "Anahtar Teslim Toplam Fiyat"
    ws["A25"].font = font_bold
    ws["A25"].fill = fill_zebra
    ws.merge_cells("B25:C25")
    ws["B25"] = "HER ŞEY DAHİL NET"
    ws["B25"].font = font_bold
    ws["B25"].fill = fill_zebra
    ws["D25"] = proforma.grand_total
    ws["D25"].font = font_bold
    ws["D25"].fill = fill_zebra
    ws["D25"].number_format = '#,##0.00'
    ws["D25"].alignment = Alignment(horizontal="right")
    ws["D25"].border = border_total
    
    ws.merge_cells("A26:D26")
    ws["A26"] = f"Yalnız: {proforma.grand_total_words}"
    ws["A26"].font = font_bold
    ws["A26"].alignment = Alignment(horizontal="left", indent=1)
    
    ws.merge_cells("A28:D28")
    ws["A28"] = "SATIŞ KOŞULLARI VE AÇIKLAMALAR"
    ws["A28"].font = font_section
    ws["A28"].fill = fill_section
    ws["A28"].alignment = Alignment(horizontal="left", indent=1)
    
    ws["A29"] = "Teslim Yeri:"
    ws["A29"].font = font_bold
    ws.merge_cells("B29:D29")
    ws["B29"] = proforma.delivery_place
    ws["B29"].font = font_regular
    
    ws["A30"] = "Ödeme Şekli:"
    ws["A30"].font = font_bold
    ws.merge_cells("B30:D30")
    ws["B30"] = proforma.payment_terms
    ws["B30"].font = font_regular
    
    ws["A31"] = "Notlar & Açıklama:"
    ws["A31"].font = font_bold
    ws.merge_cells("B31:D33")
    ws["B31"] = proforma.notes
    ws["B31"].font = font_regular
    ws["B31"].alignment = Alignment(wrap_text=True, vertical="top")
    
    for r in range(5, 34):
        for c in range(1, 5):
            cell = ws.cell(row=r, column=c)
            if r in [9,10,11, 14,15,16,17, 21,22,23,24,25, 29,30,31,32,33]:
                cell.border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
                
    file_stream = io.BytesIO()
    wb.save(file_stream)
    file_stream.seek(0)
    
    filename = f"PROFORMA_{proforma.invoice_number}.xlsx"
    headers_dict = {
        'Content-Disposition': f'attachment; filename="{filename}"'
    }
    return StreamingResponse(
        file_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers_dict
    )


@router.put("/proformas/{proforma_id}", response_model=ProformaResponse)
def update_proforma(
    proforma_id: int,
    data: ProformaUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Proforma faturayı günceller."""
    return CRMService(db).update_proforma(proforma_id, data)


@router.delete("/proformas/{proforma_id}")
def delete_proforma(proforma_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Proforma faturayı siler."""
    CRMService(db).delete_proforma(proforma_id)
    return {"message": "Proforma fatura başarıyla silindi"}


# ── Vehicle Catalog Endpoints ──────────────────────────────────────────

@router.get("/vehicles", response_model=List[VehicleResponse])
def search_vehicles(query: str = "", db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    """Katalogdaki araçları arar."""
    return CRMService(db).search_vehicles(query)


@router.post("/vehicles/import")
async def import_vehicles(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Excel veya CSV dosyasından araç kataloğunu içe aktarır."""
    return await import_vehicles_from_file(file, db)


# ── Fleet Vehicle Endpoints (alternatif yollar) ───────────────────────
# GET/POST /customers/{id}/fleet yukarıda tanımlı.


@router.put("/fleet-vehicles/{vehicle_id}", response_model=FleetVehicleResponse)
def update_customer_fleet_vehicle(
    vehicle_id: int,
    data: FleetVehicleUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Filo aracını günceller."""
    return CRMService(db).update_fleet_vehicle(vehicle_id, data)


@router.delete("/fleet-vehicles/{vehicle_id}")
def delete_customer_fleet_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Filo aracını siler."""
    CRMService(db).delete_fleet_vehicle(vehicle_id)
    return {"message": "Filo aracı başarıyla silindi"}


@router.get("/fleet-renewal-opportunities")
def get_fleet_renewal_opportunities_alias(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Filosunda yenileme zamanı gelmiş (3+ yaş) araçları ve fırsatları listeler."""
    return CRMService(db).get_fleet_renewal_opportunities()


# ── Reminder Endpoints ───────────────────────────────────────────────
# (Müşteri hatırlatıcı CRUD uçları yukarıda tanımlı — burada tekrar edilmez.)


@router.get("/upcoming-reminders")
def get_upcoming_reminders_alias(
    days_ahead: int = Query(14, ge=1, le=90),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Yaklaşan veya vadesi geçmiş tüm müşteri hatırlatıcılarını getirir."""
    return CRMService(db).get_upcoming_reminders(days_ahead=days_ahead)


# ── Trade-In (Takas / 2. El Değerlendirme) Endpoints ──────────────────

@router.get("/customers/{customer_id}/trade-ins", response_model=List[TradeInResponse])
def get_customer_trade_ins(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Müşteriye ait takas ve ekspertiz değerlendirmelerini listeler."""
    return CRMService(db).get_customer_trade_ins(customer_id)


@router.post("/customers/{customer_id}/trade-ins", response_model=TradeInResponse)
def create_customer_trade_in(
    customer_id: int,
    data: TradeInCreate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Müşteriye ait yeni takas / 2. el ekspertiz talebi oluşturur."""
    return CRMService(db).create_customer_trade_in(customer_id, data, user_id=current_user.id)


@router.put("/trade-ins/{trade_in_id}", response_model=TradeInResponse)
def update_trade_in(
    trade_in_id: int,
    data: TradeInUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Takas / ekspertiz kaydını günceller."""
    return CRMService(db).update_trade_in(trade_in_id, data)


@router.delete("/trade-ins/{trade_in_id}")
def delete_trade_in(
    trade_in_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Takas kaydını siler."""
    CRMService(db).delete_trade_in(trade_in_id)
    return {"message": "Takas kaydı başarıyla silindi"}


# ── Customer Attachments (Fotoğraflar ve Evraklar) Endpoints ──────────

@router.get("/customers/{customer_id}/attachments", response_model=List[AttachmentResponse])
def get_customer_attachments(
    customer_id: int,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Müşteriye ait yüklenmiş fotoğraf ve belgeleri listeler."""
    return CRMService(db).get_customer_attachments(customer_id, category=category)


@router.post("/customers/{customer_id}/attachments", response_model=AttachmentResponse)
async def upload_customer_attachment(
    customer_id: int,
    file: UploadFile = File(...),
    category: str = Form("general"),
    title: Optional[str] = Form(None),
    fleet_id: Optional[int] = Form(None),
    trade_in_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Mobil kamera veya galeriden müşteri fotoğrafı / evrak yükler."""
    upload_dir = os.path.join(settings.FILE_STORAGE_PATH, "customer_attachments", str(customer_id))
    os.makedirs(upload_dir, exist_ok=True)

    original_ext = os.path.splitext(file.filename)[1] if file.filename else ".jpg"
    safe_filename = f"{uuid.uuid4().hex[:12]}{original_ext}"
    file_path = os.path.join(upload_dir, safe_filename)

    file_content = await file.read()
    with open(file_path, "wb") as f:
        f.write(file_content)

    file_url = f"/uploads/customer_attachments/{customer_id}/{safe_filename}"

    attachment = CRMService(db).create_customer_attachment(
        customer_id=customer_id,
        file_url=file_url,
        file_name=file.filename or safe_filename,
        file_type=file.content_type,
        file_size=len(file_content),
        category=category,
        title=title or file.filename,
        fleet_id=fleet_id,
        trade_in_id=trade_in_id,
        user_id=current_user.id
    )
    return attachment


@router.delete("/attachments/{attachment_id}")
def delete_customer_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Yüklenen belge/fotoğrafı siler."""
    CRMService(db).delete_attachment(attachment_id)
    return {"message": "Fotoğraf/belge başarıyla silindi"}


# ── GPS Radar (Yakınımdaki Müşteriler) Endpoints ─────────────────────

@router.get("/nearby", response_model=List[NearbyCustomerResponse])
def get_nearby_customers(
    lat: float = Query(..., description="Kullanıcının mevcut enlemi (latitude)"),
    lng: Optional[float] = Query(None, description="Kullanıcının mevcut boylamı (longitude)"),
    lon: Optional[float] = Query(None, description="Alternatif boylam (longitude)"),
    radius_km: Optional[float] = Query(None, description="Arama yarıçapı (km)"),
    radius: Optional[float] = Query(None, description="Alternatif yarıçap (metre veya km)"),
    limit: int = Query(50, ge=1, le=200, description="Maksimum müşteri sayısı"),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    """Mevcut GPS konumuna göre yakındaki müşterileri ve Apple/Google Maps navigasyon rotalarını getirir."""
    actual_lng = lng if lng is not None else lon
    if actual_lng is None:
        raise HTTPException(status_code=400, detail="Boylam parametresi (lng veya lon) zorunludur.")

    actual_radius_km = 25.0
    if radius_km is not None:
        actual_radius_km = radius_km
    elif radius is not None:
        actual_radius_km = radius / 1000.0 if radius > 500 else radius

    return CRMService(db).get_nearby_customers(lat=lat, lng=actual_lng, radius_km=actual_radius_km, limit=limit)


# ── VIP Link Planlama, Otomatik Mükerrer Birleştirme & ERC Senkronizasyon ──

@router.get("/vip-outreach/plan")
def get_vip_outreach_plan_route(
    city: Optional[str] = Query(None),
    status_filter: str = Query("ready"),
    source_filter: str = Query("all"),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=5, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import get_vip_outreach_plan
    return get_vip_outreach_plan(
        db=db,
        city=city,
        status_filter=status_filter,
        source_filter=source_filter,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.post("/vip-outreach/sync-existing")
def sync_existing_vip_links_route(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import sync_existing_vip_links
    return sync_existing_vip_links(db)


@router.post("/vip-outreach/{customer_id}/mark-sent")
def mark_vip_link_sent_route(
    customer_id: int,
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import mark_vip_link_sent
    note = (payload or {}).get("note")
    status = (payload or {}).get("status", "sent")
    return mark_vip_link_sent(db, customer_id, getattr(current_user, "id", None), note=note, status=status)


@router.post("/vip-outreach/{customer_id}/reset-sent")
def reset_vip_link_status_route(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import reset_vip_link_status
    return reset_vip_link_status(db, customer_id)


@router.post("/vip-outreach/bulk-mark-sent")
def bulk_mark_vip_sent_route(
    payload: dict,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import bulk_mark_vip_sent_by_phones
    return bulk_mark_vip_sent_by_phones(
        db=db,
        phones=payload.get("phones") or [],
        names=payload.get("names") or [],
        note=payload.get("note"),
    )


@router.post("/deduplicate-auto")
def deduplicate_auto_route(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import deduplicate_crm_auto
    return deduplicate_crm_auto(db)


@router.post("/bulk-sync-erc")
def bulk_sync_erc_route(
    payload: dict,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    from app.modules.crm.vip_outreach_service import bulk_sync_erc_batch
    records = payload.get("records") or []
    return bulk_sync_erc_batch(db, records)




