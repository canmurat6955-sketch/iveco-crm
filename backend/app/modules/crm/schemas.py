"""
CRM Pydantic schemas for request/response validation.
"""

from datetime import datetime, date as dt_date
from typing import Optional, List
from pydantic import BaseModel, Field


# ── Customer Schemas ──────────────────────────────────────────────

class CustomerCreate(BaseModel):
    company_name: str = Field(..., min_length=2, description="Firma adı")
    tax_number: Optional[str] = None
    vergi_dairesi: Optional[str] = None
    city: Optional[str] = None
    district: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    landline_phone: Optional[str] = None  # Sabit hat / Ofis telefonu
    email: Optional[str] = None
    website: Optional[str] = None
    sector: Optional[str] = None
    current_fleet: Optional[str] = None
    estimated_fleet_size: Optional[int] = None
    previous_vehicles: Optional[str] = None
    last_contact_date: Optional[dt_date] = None
    segment: Optional[str] = Field(default=None, description="Müşteri segmenti: A/B/C/D veya None")
    sales_notes: Optional[str] = None
    potential_level: Optional[str] = Field(default=None, description="very_high/high/medium/low")
    potential_score: int = Field(default=0, ge=0, le=100)
    pipeline_stage: Optional[str] = Field(default=None, description="Boş = havuz | lead/contact/proposal/negotiation/won/lost")
    pipeline_note: Optional[str] = None
    assigned_to_id: Optional[int] = None
    
    # GPS ve Google Places
    google_place_id: Optional[str] = None
    google_formatted_address: Optional[str] = None
    google_maps_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class CustomerUpdate(BaseModel):
    company_name: Optional[str] = None
    tax_number: Optional[str] = None
    vergi_dairesi: Optional[str] = None
    city: Optional[str] = None
    district: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    landline_phone: Optional[str] = None  # Sabit hat / Ofis telefonu
    email: Optional[str] = None
    website: Optional[str] = None
    sector: Optional[str] = None
    current_fleet: Optional[str] = None
    estimated_fleet_size: Optional[int] = None
    previous_vehicles: Optional[str] = None
    last_contact_date: Optional[dt_date] = None
    segment: Optional[str] = None
    sales_notes: Optional[str] = None
    potential_level: Optional[str] = None
    potential_score: Optional[int] = Field(None, ge=0, le=100)
    pipeline_stage: Optional[str] = None
    pipeline_note: Optional[str] = None
    assigned_to_id: Optional[int] = None
    is_active: Optional[bool] = None
    vip_link_sent_at: Optional[datetime] = None
    vip_link_status: Optional[str] = None
    vip_link_opened_at: Optional[datetime] = None

    # Dijital KVKK & İYS izinleri
    kvkk_consent: Optional[str] = None  # pending | approved | rejected
    kvkk_consent_source: Optional[str] = None
    iys_consent: Optional[str] = None  # pending | approved | rejected

    # Kazanıldı sonrası mini teslimat & üstyapıcı takibi
    delivery_stage: Optional[str] = None  # contract | chassis_allocated | bodybuilder | invoiced | delivered
    delivery_chassis_no: Optional[str] = None
    delivery_bodybuilder: Optional[str] = None
    delivery_eta: Optional[dt_date] = None
    
    # GPS ve Google Places
    google_place_id: Optional[str] = None
    google_formatted_address: Optional[str] = None
    google_maps_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class CustomerResponse(BaseModel):
    id: int
    company_name: str
    tax_number: Optional[str] = None
    vergi_dairesi: Optional[str] = None
    city: Optional[str] = None
    district: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    landline_phone: Optional[str] = None  # Sabit hat / Ofis telefonu
    email: Optional[str] = None
    website: Optional[str] = None
    sector: Optional[str] = None
    current_fleet: Optional[str] = None
    estimated_fleet_size: Optional[int] = None
    previous_vehicles: Optional[str] = None
    last_contact_date: Optional[dt_date] = None
    segment: Optional[str] = None
    sales_notes: Optional[str] = None
    potential_level: Optional[str] = None
    potential_score: int
    source: str
    pipeline_stage: Optional[str] = "lead"
    pipeline_note: Optional[str] = None
    is_active: bool
    assigned_to_id: Optional[int] = None
    
    # GPS ve Google Places
    google_place_id: Optional[str] = None
    google_formatted_address: Optional[str] = None
    google_maps_url: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    
    # VIP Link gönderim takibi
    vip_link_sent_at: Optional[datetime] = None
    vip_link_status: Optional[str] = None
    vip_link_opened_at: Optional[datetime] = None

    # Dijital KVKK & İYS izinleri
    kvkk_consent: Optional[str] = "pending"
    kvkk_consent_at: Optional[datetime] = None
    kvkk_consent_source: Optional[str] = None
    kvkk_consent_ip: Optional[str] = None
    iys_consent: Optional[str] = "pending"
    iys_consent_at: Optional[datetime] = None

    # Kazanıldı sonrası mini teslimat & üstyapıcı takibi
    delivery_stage: Optional[str] = None
    delivery_chassis_no: Optional[str] = None
    delivery_bodybuilder: Optional[str] = None
    delivery_eta: Optional[dt_date] = None

    created_at: datetime
    updated_at: datetime
    priority_score: Optional[int] = 0

    model_config = {"from_attributes": True}


class CustomerListResponse(BaseModel):
    items: List[CustomerResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


# ── Contact Schemas ──────────────────────────────────────────────────

class ContactCreate(BaseModel):
    contact_name: str = Field(..., min_length=2, description="Kişi adı")
    role: Optional[str] = Field(None, description="Rol: Patron, Şoför, Muhasebeci vs.")
    phone: Optional[str] = None
    email: Optional[str] = None
    notes: Optional[str] = None
    is_primary: bool = False


class ContactUpdate(BaseModel):
    contact_name: Optional[str] = None
    role: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    notes: Optional[str] = None
    is_primary: Optional[bool] = None


class ContactResponse(BaseModel):
    id: int
    customer_id: int
    contact_name: str
    role: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    notes: Optional[str] = None
    is_primary: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Interaction Schemas ──────────────────────────────────────────

class InteractionCreate(BaseModel):
    interaction_type: str = Field(..., description="call/visit/email/whatsapp/meeting")
    notes: Optional[str] = None
    next_action: Optional[str] = None
    next_action_date: Optional[dt_date] = None


class InteractionResponse(BaseModel):
    id: int
    customer_id: int
    user_id: int
    interaction_type: str
    notes: Optional[str] = None
    next_action: Optional[str] = None
    next_action_date: Optional[dt_date] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Import Schemas ──────────────────────────────────────────────

class ImportResult(BaseModel):
    total_rows: int
    imported: int
    duplicates: int
    errors: int
    error_details: List[str] = []


# ── Stats Schemas ──────────────────────────────────────────────

class CRMStats(BaseModel):
    total_customers: int
    active_customers: int
    by_segment: dict
    by_potential: dict
    by_city: dict
    by_source: dict
    recent_interactions: int


# ── Duplicate Schemas ──────────────────────────────────────────

class DuplicateGroup(BaseModel):
    match_type: str  # name, phone, domain, location
    match_score: float
    customers: List[CustomerResponse]


# ── Proforma Invoice Schemas ──────────────────────────────────────────

class ProformaCreate(BaseModel):
    vehicle_model: str = Field(..., description="Araç modeli (örn: IVECO DAILY 70 C 16...)")
    model_year: Optional[str] = None
    chassis_no: Optional[str] = None
    motor_no: Optional[str] = None
    motor_power: Optional[str] = None
    color: Optional[str] = None
    max_weight: Optional[str] = None
    
    # Fiyatlandırma
    unit_price: float = Field(..., ge=0, description="Birim Fiyat (Matrah)")
    otv_rate: float = Field(default=4.0, ge=0, description="ÖTV Oranı (%)")
    kdv_rate: float = Field(default=20.0, ge=0, description="KDV Oranı (%)")
    
    # Koşullar ve Açıklamalar
    delivery_place: Optional[str] = None
    payment_terms: Optional[str] = None
    notes: Optional[str] = None
    validity_date: Optional[dt_date] = None
    date: Optional[dt_date] = None


class ProformaUpdate(BaseModel):
    vehicle_model: Optional[str] = None
    model_year: Optional[str] = None
    chassis_no: Optional[str] = None
    motor_no: Optional[str] = None
    motor_power: Optional[str] = None
    color: Optional[str] = None
    max_weight: Optional[str] = None
    
    unit_price: Optional[float] = None
    otv_rate: Optional[float] = None
    kdv_rate: Optional[float] = None
    
    delivery_place: Optional[str] = None
    payment_terms: Optional[str] = None
    notes: Optional[str] = None
    validity_date: Optional[dt_date] = None
    date: Optional[dt_date] = None


class ProposalTrackingInfo(BaseModel):
    id: int
    token: str
    short_code: str
    view_count: int = 0
    last_viewed_at: Optional[datetime] = None
    created_at: datetime
    
    model_config = {"from_attributes": True}


class ProformaResponse(BaseModel):
    id: int
    customer_id: int
    created_by_id: int
    
    invoice_number: str
    date: dt_date
    validity_date: Optional[dt_date] = None
    
    vehicle_model: str
    model_year: Optional[str] = None
    chassis_no: Optional[str] = None
    motor_no: Optional[str] = None
    motor_power: Optional[str] = None
    color: Optional[str] = None
    max_weight: Optional[str] = None
    
    unit_price: float
    otv_rate: float
    otv_amount: float
    subtotal: float
    kdv_rate: float
    kdv_amount: float
    grand_total: float
    grand_total_words: Optional[str] = None
    
    delivery_place: Optional[str] = None
    payment_terms: Optional[str] = None
    notes: Optional[str] = None
    
    tracking: Optional[ProposalTrackingInfo] = None
    
    created_at: datetime
    updated_at: datetime
    
    model_config = {"from_attributes": True}


# ── Vehicle Schemas ──────────────────────────────────────────────────

class VehicleCreate(BaseModel):
    model_name: str = Field(..., description="Araç Modeli adı")
    model_year: Optional[str] = None
    motor_power: Optional[str] = None
    max_weight: Optional[str] = None
    color: Optional[str] = "BEYAZ"
    unit_price: float = Field(..., ge=0, description="Katalog Matrah Fiyatı")


class VehicleResponse(BaseModel):
    id: int
    model_name: str
    model_year: Optional[str] = None
    motor_power: Optional[str] = None
    max_weight: Optional[str] = None
    color: Optional[str] = None
    unit_price: float
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Fleet Vehicle Schemas ────────────────────────────────────────────

class FleetVehicleCreate(BaseModel):
    brand: str = Field(..., description="Marka (IVECO, Ford, Mercedes vb.)")
    model: str = Field(..., description="Model (Daily 35S16 vb.)")
    model_year: Optional[int] = None
    plate_number: Optional[str] = None
    chassis_no: Optional[str] = None
    body_type: Optional[str] = None
    fuel_type: Optional[str] = "Dizel"
    estimated_replacement_year: Optional[int] = None
    mileage: Optional[int] = None
    notes: Optional[str] = None


class FleetVehicleUpdate(BaseModel):
    brand: Optional[str] = None
    model: Optional[str] = None
    model_year: Optional[int] = None
    plate_number: Optional[str] = None
    chassis_no: Optional[str] = None
    body_type: Optional[str] = None
    fuel_type: Optional[str] = None
    estimated_replacement_year: Optional[int] = None
    mileage: Optional[int] = None
    notes: Optional[str] = None


class FleetVehicleResponse(BaseModel):
    id: int
    customer_id: int
    brand: str
    model: str
    model_year: Optional[int] = None
    plate_number: Optional[str] = None
    chassis_no: Optional[str] = None
    body_type: Optional[str] = None
    fuel_type: Optional[str] = None
    estimated_replacement_year: Optional[int] = None
    mileage: Optional[int] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    vehicle_age: Optional[int] = None
    is_renewal_due: bool = False

    model_config = {"from_attributes": True}


class PublicConsentRequest(BaseModel):
    token: Optional[str] = None
    cid: Optional[int] = None
    phone: Optional[str] = None
    kvkk_approved: bool = True
    iys_approved: bool = True
    source: str = "public_portal"


# ── Customer Reminder Schemas ────────────────────────────────────────

class ReminderCreate(BaseModel):
    reminder_date: dt_date
    reminder_type: str = Field(default="takip", description="filo_yenileme, kampanya, ziyaret, servis_kasko, takip")
    title: str = Field(..., description="Hatırlatıcı başlığı")
    notes: Optional[str] = None


class ReminderUpdate(BaseModel):
    reminder_date: Optional[dt_date] = None
    reminder_type: Optional[str] = None
    title: Optional[str] = None
    notes: Optional[str] = None
    is_completed: Optional[bool] = None


class ReminderResponse(BaseModel):
    id: int
    customer_id: int
    user_id: Optional[int] = None
    reminder_date: dt_date
    reminder_type: str
    title: str
    notes: Optional[str] = None
    is_completed: bool = False
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    company_name: Optional[str] = None
    customer_phone: Optional[str] = None

    model_config = {"from_attributes": True}


# ── Customer Trade-In (Takas / 2. El) Schemas ───────────────────────

class TradeInCreate(BaseModel):
    vehicle_brand: str = Field(..., description="Araç Markası (Mercedes, Ford, Iveco, vb.)")
    vehicle_model: str = Field(..., description="Model (Cargo 1838, Atego 1518, vb.)")
    model_year: Optional[int] = None
    mileage_km: Optional[int] = None
    plate_number: Optional[str] = None
    body_type: Optional[str] = None
    condition_notes: Optional[str] = None
    customer_expected_price: Optional[float] = None
    appraised_value: Optional[float] = None
    currency: str = "TL"
    status: str = "pending"


class TradeInUpdate(BaseModel):
    vehicle_brand: Optional[str] = None
    vehicle_model: Optional[str] = None
    model_year: Optional[int] = None
    mileage_km: Optional[int] = None
    plate_number: Optional[str] = None
    body_type: Optional[str] = None
    condition_notes: Optional[str] = None
    customer_expected_price: Optional[float] = None
    appraised_value: Optional[float] = None
    currency: Optional[str] = None
    status: Optional[str] = None


class TradeInResponse(BaseModel):
    id: int
    customer_id: int
    user_id: Optional[int] = None
    vehicle_brand: str
    vehicle_model: str
    model_year: Optional[int] = None
    mileage_km: Optional[int] = None
    plate_number: Optional[str] = None
    body_type: Optional[str] = None
    condition_notes: Optional[str] = None
    customer_expected_price: Optional[float] = None
    appraised_value: Optional[float] = None
    currency: str = "TL"
    status: str = "pending"
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Customer Attachment (Fotoğraf / Belge) Schemas ───────────────────

class AttachmentResponse(BaseModel):
    id: int
    customer_id: int
    fleet_id: Optional[int] = None
    trade_in_id: Optional[int] = None
    file_url: str
    file_name: str
    file_type: Optional[str] = None
    file_size: Optional[int] = None
    category: str = "general"
    title: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Nearby Customer (GPS Radar) Schemas ─────────────────────────────

class NearbyCustomerResponse(BaseModel):
    id: int
    company_name: str
    city: Optional[str] = None
    district: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    sector: Optional[str] = None
    segment: Optional[str] = None
    potential_score: int = 0
    latitude: float
    longitude: float
    distance_km: float
    interested_vehicle: Optional[str] = None
    apple_maps_url: str
    google_maps_url: str




