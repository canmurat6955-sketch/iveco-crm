"""
CRM database models: Customer and CustomerInteraction.
"""

from datetime import datetime, timezone, date
from sqlalchemy import (
    Column, Integer, String, Boolean, DateTime, Text, Date,
    ForeignKey, Index, Float
)
from sqlalchemy.orm import relationship
from app.core.database import Base


class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    company_name = Column(String(500), nullable=False, index=True)
    tax_number = Column(String(50), nullable=True, index=True)
    vergi_dairesi = Column(String(200), nullable=True)
    city = Column(String(100), nullable=True, index=True)
    district = Column(String(100), nullable=True)
    address = Column(Text, nullable=True)
    phone = Column(String(50), nullable=True, index=True)
    landline_phone = Column(String(50), nullable=True)  # Sabit hat / Ofis / Santral
    email = Column(String(255), nullable=True)
    website = Column(String(500), nullable=True)
    sector = Column(String(200), nullable=True)
    current_fleet = Column(Text, nullable=True)
    estimated_fleet_size = Column(Integer, nullable=True)
    previous_vehicles = Column(Text, nullable=True)
    last_contact_date = Column(Date, nullable=True)
    segment = Column(String(10), default=None, nullable=True)  # A, B, C, D, or None (Belirlenmedi)
    sales_notes = Column(Text, nullable=True)
    potential_level = Column(String(20), default=None, nullable=True)  # very_high, high, medium, low
    potential_score = Column(Integer, default=0)
    source = Column(String(100), default="manual")  # manual, import, discovery, google_ai_intelligence...
    pipeline_stage = Column(String(30), nullable=True, default=None)  # NULL = havuz | lead, contact, proposal, negotiation, won, lost
    pipeline_note = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True)
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    # GPS ve Google Places alanları
    google_place_id = Column(String(500), nullable=True, index=True)
    google_formatted_address = Column(Text, nullable=True)
    google_maps_url = Column(String(1000), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    
    # VIP Link gönderim takibi
    vip_link_sent_at = Column(DateTime, nullable=True, index=True)
    vip_link_status = Column(String(30), nullable=True, index=True)  # None=bekliyor | sent=atıldı | opened=inceledi
    vip_link_opened_at = Column(DateTime, nullable=True)  # Müşterinin kişiye özel (cid'li) linki son açtığı an (UTC)

    # Dijital KVKK & Ticari İleti (İYS) Onay Takibi
    kvkk_consent = Column(String(20), nullable=True, default="pending")  # pending | approved | rejected
    kvkk_consent_at = Column(DateTime, nullable=True)
    kvkk_consent_source = Column(String(60), nullable=True)  # public_proforma | vip_portal | field_visit | manual
    kvkk_consent_ip = Column(String(100), nullable=True)
    iys_consent = Column(String(20), nullable=True, default="pending")  # pending | approved | rejected
    iys_consent_at = Column(DateTime, nullable=True)

    # Kazanıldı Sonrası Mini Teslimat & Üstyapıcı Takibi
    delivery_stage = Column(String(40), nullable=True)  # contract | chassis_allocated | bodybuilder | invoiced | delivered
    delivery_chassis_no = Column(String(100), nullable=True)
    delivery_bodybuilder = Column(String(200), nullable=True)
    delivery_eta = Column(Date, nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


    # Relationships
    assigned_to = relationship("User", foreign_keys=[assigned_to_id])
    interactions = relationship("CustomerInteraction", back_populates="customer", cascade="all, delete-orphan")
    contacts = relationship("CustomerContact", back_populates="customer", cascade="all, delete-orphan")
    proformas = relationship("ProformaInvoice", back_populates="customer", cascade="all, delete-orphan")
    fleet_vehicles = relationship("CustomerFleetVehicle", back_populates="customer", cascade="all, delete-orphan")
    reminders = relationship("CustomerReminder", back_populates="customer", cascade="all, delete-orphan")
    vehicle_interests = relationship("CustomerVehicleInterest", back_populates="customer", cascade="all, delete-orphan")
    trade_ins = relationship("CustomerTradeIn", back_populates="customer", cascade="all, delete-orphan")
    attachments = relationship("CustomerAttachment", back_populates="customer", cascade="all, delete-orphan")

    # Composite indexes for duplicate detection
    __table_args__ = (
        Index("ix_customers_city_district", "city", "district"),
        Index("ix_customers_company_city", "company_name", "city"),
    )

    def __repr__(self):
        return f"<Customer {self.company_name}>"


class CustomerInteraction(Base):
    __tablename__ = "customer_interactions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    interaction_type = Column(String(50), nullable=False)  # call, visit, email, whatsapp, meeting
    notes = Column(Text, nullable=True)
    next_action = Column(String(500), nullable=True)
    next_action_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="interactions")
    user = relationship("User", foreign_keys=[user_id])

    def __repr__(self):
        return f"<Interaction {self.interaction_type} for Customer#{self.customer_id}>"


class CustomerContact(Base):
    """Firma irtibat kişisi — patron, şoför, muhasebeci vs."""
    __tablename__ = "customer_contacts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    contact_name = Column(String(200), nullable=False)
    role = Column(String(100), nullable=True)  # Patron, Şoför, Muhasebeci, Satış, vs.
    phone = Column(String(50), nullable=True)
    email = Column(String(255), nullable=True)
    notes = Column(Text, nullable=True)
    is_primary = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="contacts")

    __table_args__ = (
        Index("ix_customer_contacts_phone", "phone"),
    )

    def __repr__(self):
        return f"<Contact {self.contact_name} ({self.role}) for Customer#{self.customer_id}>"


class ProformaInvoice(Base):
    __tablename__ = "proforma_invoices"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    invoice_number = Column(String(100), nullable=False, index=True)
    date = Column(Date, nullable=False, default=date.today)
    validity_date = Column(Date, nullable=True)
    
    # Araç Bilgileri
    vehicle_model = Column(String(500), nullable=False)
    model_year = Column(String(50), nullable=True)
    chassis_no = Column(String(100), nullable=True)
    motor_no = Column(String(100), nullable=True)
    motor_power = Column(String(100), nullable=True)
    color = Column(String(100), nullable=True)
    max_weight = Column(String(100), nullable=True)
    
    # Fiyatlandırma
    unit_price = Column(Float, nullable=False, default=0.0) # Matrah
    otv_rate = Column(Float, nullable=False, default=4.0) # ÖTV %
    otv_amount = Column(Float, nullable=False, default=0.0)
    subtotal = Column(Float, nullable=False, default=0.0) # Ara Toplam
    kdv_rate = Column(Float, nullable=False, default=20.0) # KDV %
    kdv_amount = Column(Float, nullable=False, default=0.0)
    grand_total = Column(Float, nullable=False, default=0.0)
    grand_total_words = Column(String(500), nullable=True) # Yazıyla tutar
    
    # Koşullar ve Açıklamalar
    delivery_place = Column(String(500), nullable=True)
    payment_terms = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="proformas")
    creator = relationship("User", foreign_keys=[created_by_id])
    tracking = relationship("ProposalTracking", uselist=False, back_populates="proforma", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<ProformaInvoice {self.invoice_number} for Customer#{self.customer_id}>"


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    model_name = Column(String(500), nullable=False, index=True)
    model_year = Column(String(50), nullable=True)
    motor_power = Column(String(100), nullable=True)
    max_weight = Column(String(100), nullable=True)
    color = Column(String(100), nullable=True, default="BEYAZ")
    unit_price = Column(Float, nullable=False, default=0.0) # Katalog Matrah Fiyatı
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    def __repr__(self):
        return f"<Vehicle {self.model_name} ({self.unit_price} TL)>"


class CustomerFleetVehicle(Base):
    """Müşterinin mevcut araç filosundaki araçlar."""
    __tablename__ = "customer_fleet_vehicles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    brand = Column(String(100), nullable=False)  # IVECO, Ford, Mercedes-Benz, Isuzu, Fiat, vb.
    model = Column(String(200), nullable=False)  # Daily 35S16, Transit 350L, Sprinter, etc.
    model_year = Column(Integer, nullable=True)  # 2020, 2021, 2022 etc.
    plate_number = Column(String(50), nullable=True)  # 55 ABC 123
    chassis_no = Column(String(100), nullable=True)  # ZCF...
    body_type = Column(String(100), nullable=True)  # Açık Sac Kasa, Kapalı Alüminyum, Frigorifik, Damper, vb.
    fuel_type = Column(String(50), nullable=True, default="Dizel")
    estimated_replacement_year = Column(Integer, nullable=True)  # 2026 vb.
    mileage = Column(Integer, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="fleet_vehicles")

    def __repr__(self):
        return f"<FleetVehicle {self.brand} {self.model} ({self.model_year}) for Customer#{self.customer_id}>"


class CustomerReminder(Base):
    """Müşteri takip ve zaman zaman bilgilendirme hatırlatıcıları."""
    __tablename__ = "customer_reminders"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    reminder_date = Column(Date, nullable=False)
    reminder_type = Column(String(100), nullable=False, default="takip")  # filo_yenileme, kampanya, ziyaret, servis_kasko, takip
    title = Column(String(255), nullable=False)
    notes = Column(Text, nullable=True)
    is_completed = Column(Boolean, default=False)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="reminders")
    user = relationship("User", foreign_keys=[user_id])

    def __repr__(self):
        return f"<Reminder {self.title} on {self.reminder_date} for Customer#{self.customer_id}>"


class CustomerTradeIn(Base):
    """Müşteri takas ve 2. el araç ekspertiz değerlendirmeleri."""
    __tablename__ = "customer_trade_ins"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    
    vehicle_brand = Column(String(100), nullable=False)  # Mercedes, Ford, Iveco, Scania, MAN, Isuzu, vb.
    vehicle_model = Column(String(100), nullable=False)  # Cargo 1838, Atego 1518, Daily 35C15...
    model_year = Column(Integer, nullable=True)
    mileage_km = Column(Integer, nullable=True)
    plate_number = Column(String(50), nullable=True)
    body_type = Column(String(100), nullable=True)  # Açık Kasa, Kapalı Sac Kasa, Damper, Frigorifik, Çekici...
    condition_notes = Column(Text, nullable=True)  # Hasar durumu, boya/değişen, lastik %, motor durumu
    
    customer_expected_price = Column(Float, nullable=True)  # Müşterinin talep ettiği fiyat
    appraised_value = Column(Float, nullable=True)          # Bayi ekspertiz / takas teklif bedeli
    currency = Column(String(10), default="TL")             # TL, EUR, USD
    status = Column(String(50), default="pending")          # pending, appraised, accepted, rejected, completed
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="trade_ins")
    user = relationship("User", foreign_keys=[user_id])
    attachments = relationship("CustomerAttachment", back_populates="trade_in")

    def __repr__(self):
        return f"<TradeIn {self.vehicle_brand} {self.vehicle_model} ({self.model_year}) for Customer#{self.customer_id}>"


class CustomerAttachment(Base):
    """Müşteri filo aracı fotoğrafları, kartvizitler, vergi levhaları ve evraklar."""
    __tablename__ = "customer_attachments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    fleet_id = Column(Integer, ForeignKey("customer_fleet_vehicles.id", ondelete="SET NULL"), nullable=True)
    trade_in_id = Column(Integer, ForeignKey("customer_trade_ins.id", ondelete="SET NULL"), nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    file_url = Column(String(1000), nullable=False)
    file_name = Column(String(255), nullable=False)
    file_type = Column(String(100), nullable=True)  # image/jpeg, image/png, application/pdf
    file_size = Column(Integer, nullable=True)
    category = Column(String(50), default="general")  # fleet_photo, business_card, tax_plate, trade_in_photo, facility, general
    title = Column(String(255), nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    customer = relationship("Customer", back_populates="attachments")
    trade_in = relationship("CustomerTradeIn", back_populates="attachments")
    user = relationship("User", foreign_keys=[user_id])

    def __repr__(self):
        return f"<CustomerAttachment {self.file_name} ({self.category}) for Customer#{self.customer_id}>"


class ProposalTracking(Base):
    """Müşteriye gönderilen akıllı teklif takip linkleri ve okundu bilgileri."""
    __tablename__ = "proposal_trackings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    proforma_id = Column(Integer, ForeignKey("proforma_invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    token = Column(String(64), unique=True, nullable=False, index=True)
    short_code = Column(String(20), unique=True, nullable=False, index=True)
    view_count = Column(Integer, default=0)
    last_viewed_at = Column(DateTime, nullable=True)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    proforma = relationship("ProformaInvoice", back_populates="tracking")
    customer = relationship("Customer")
    creator = relationship("User")
    view_events = relationship("ProposalViewEvent", back_populates="tracking", cascade="all, delete-orphan")


class ProposalViewEvent(Base):
    """Müşterinin teklifi açtığı anki okundu detayları."""
    __tablename__ = "proposal_view_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    tracking_id = Column(Integer, ForeignKey("proposal_trackings.id", ondelete="CASCADE"), nullable=False, index=True)
    viewed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    ip_address = Column(String(100), nullable=True)
    user_agent = Column(Text, nullable=True)
    duration_seconds = Column(Integer, default=0)

    tracking = relationship("ProposalTracking", back_populates="view_events")





