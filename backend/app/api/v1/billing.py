"""Thin HTTP router for Hospital Billing, Invoicing, and Payment Collection."""
import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.core.deps import get_current_tenant, get_current_user, require_roles, TenantContext
from app.models.user import User, ClinicRole, SystemRole
from app.models.patient import Patient
from app.models.billing import Invoice
from app.schemas.billing import (
    InvoiceResponse,
    ConfirmUnitBillRequest,
    ConfirmPaymentRequest,
    CollectDueRequest,
    ApproveDiscountRequest,
    CancelRefundRequest,
    CancellationLogResponse,
    ShiftCloseRequest,
    ShiftVerifyRequest,
)
from app.services import billing_service
from app.services import shift_service
from app.services.billing_service import (
    SectorInvoiceCreateRequest,
    SectorInvoiceItemInput,
    generate_invoice_number,
)

router = APIRouter(prefix="/billing", tags=["Billing & Invoices"])
invoices_router = APIRouter(prefix="/invoices", tags=["Invoices API"])
reception_router = APIRouter(prefix="/reception", tags=["Reception Desk API"])
accounts_router = APIRouter(prefix="/accounts", tags=["Accounts & Shift Handover"])

_BILLING_STAFF_ROLES = [
    ClinicRole.CLINIC_ADMIN,
    ClinicRole.ACCOUNTANT,
    ClinicRole.RECEPTIONIST,
    ClinicRole.DOCTOR,
    SystemRole.ACCOUNTANT,
    SystemRole.SUPER_ADMIN,
]



@router.get("/invoices", response_model=List[InvoiceResponse])
@invoices_router.get("", response_model=List[InvoiceResponse])
async def list_invoices(
    patient_id: Optional[uuid.UUID] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    bill_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Lists clinic billing invoices with search & filters (All, Due, Paid).

    Restricted to billing staff (Super Admin, Clinic Admin, Accountant,
    Receptionist, Doctor). Patients use ``GET /invoices/my`` for their own bills.
    """
    return await billing_service.list_clinic_invoices(db, tenant, patient_id, status_filter, bill_type, search)


@router.get("/invoices/my", response_model=List[InvoiceResponse])
@invoices_router.get("/my", response_model=List[InvoiceResponse])
async def get_my_invoices(
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Returns all invoices for the authenticated patient."""
    return await billing_service.list_patient_invoices(db, current_user, tenant)


@router.get("/invoices/my-summary")
@invoices_router.get("/my-summary")
async def get_my_invoices_summary(
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Returns total due, total paid, and pending bills summary for the patient."""
    return await billing_service.build_patient_invoice_summary(db, current_user)


@router.get("/invoices/{invoice_id}", response_model=InvoiceResponse)
@invoices_router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice(
    invoice_id: str,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(
        require_roles([
            ClinicRole.CLINIC_ADMIN,
            ClinicRole.ACCOUNTANT,
            ClinicRole.RECEPTIONIST,
            ClinicRole.DOCTOR,
            SystemRole.ACCOUNTANT,
            SystemRole.SUPER_ADMIN,
            SystemRole.PATIENT,
        ])
    ),
    db: AsyncSession = Depends(get_db),
):
    """Retrieves full itemized invoice details and payment history.

    Staff may view any clinic invoice; patients may only view their own invoices.
    """
    try:
        invoice_uuid = uuid.UUID(invoice_id)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    # Patients may only read their own invoices.
    if current_user.system_role == SystemRole.PATIENT:
        pat_res = await db.execute(select(Patient).where(Patient.user_id == current_user.id).limit(1))
        patient = pat_res.scalar_one_or_none()
        if not patient:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Patient record not found",
            )
        inv_res = await db.execute(
            select(Invoice.id).where(
                Invoice.id == invoice_uuid,
                Invoice.patient_id == patient.id,
                Invoice.clinic_id == tenant.clinic_id,
            )
        )
        if not inv_res.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view your own invoices",
            )

    return await billing_service.get_invoice_detail(db, invoice_id, tenant)


@router.get("/pending-units")
@reception_router.get("/pending-units", include_in_schema=False)
async def list_pending_reception_units(
    tenant: TenantContext = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Lists booked hospital units awaiting reception billing confirmation."""
    return await billing_service.get_pending_unit_bills(db, tenant)


@router.post("/invoices", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
@invoices_router.post("", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
async def create_sector_invoice(
    payload: SectorInvoiceCreateRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(
        require_roles([
            ClinicRole.CLINIC_ADMIN,
            ClinicRole.ACCOUNTANT,
            ClinicRole.RECEPTIONIST,
            SystemRole.ACCOUNTANT,
            SystemRole.SUPER_ADMIN,
        ])
    ),
    db: AsyncSession = Depends(get_db),
):
    """Generates a sector-wise itemized hospital invoice with optional immediate settlement."""
    return await billing_service.create_sector_wise_invoice(db, payload, current_user, tenant)


@router.post("/confirm-unit-bill", response_model=InvoiceResponse, operation_id="confirm_unit_bill_post")
@router.patch("/confirm-unit-bill", response_model=InvoiceResponse, include_in_schema=False)
@reception_router.api_route("/confirm-unit-bill", methods=["POST", "PATCH"], response_model=InvoiceResponse, include_in_schema=False)
async def confirm_unit_bill(
    payload: ConfirmUnitBillRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(
        require_roles([
            ClinicRole.CLINIC_ADMIN,
            ClinicRole.RECEPTIONIST,
            ClinicRole.ACCOUNTANT,
            SystemRole.ACCOUNTANT,
            SystemRole.SUPER_ADMIN,
        ])
    ),
    db: AsyncSession = Depends(get_db),
):
    """Confirms a doctor-assigned Bed/ICU/CCU admission and generates its unit invoice."""
    return await billing_service.confirm_hospital_unit_bill(db, payload, current_user, tenant)


@router.post("/invoices/{invoice_id}/confirm-payment", response_model=InvoiceResponse, operation_id="confirm_invoice_payment_post")
@router.patch("/invoices/{invoice_id}/confirm-payment", response_model=InvoiceResponse, include_in_schema=False)
@router.api_route("/invoices/{invoice_id}/pay", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@router.api_route("/invoices/{invoice_id}/collect", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@invoices_router.api_route("/{invoice_id}/confirm-payment", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@invoices_router.api_route("/{invoice_id}/pay", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@invoices_router.api_route("/{invoice_id}/collect", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@reception_router.api_route("/invoices/{invoice_id}/confirm-payment", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@reception_router.api_route("/invoices/{invoice_id}/pay", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
@reception_router.api_route("/invoices/{invoice_id}/collect", methods=["PATCH", "POST"], response_model=InvoiceResponse, include_in_schema=False)
async def confirm_invoice_payment(
    invoice_id: str,
    payload: ConfirmPaymentRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(
        require_roles([
            ClinicRole.CLINIC_ADMIN,
            ClinicRole.RECEPTIONIST,
            ClinicRole.ACCOUNTANT,
            SystemRole.ACCOUNTANT,
            SystemRole.SUPER_ADMIN,
        ])
    ),
    db: AsyncSession = Depends(get_db),
):
    """Settles a hospital invoice and promotes any linked Cash Hold appointment to Scheduled."""
    return await billing_service.settle_invoice_payment(db, invoice_id, payload, current_user, enforce_patient_ownership=False)


@router.post("/invoices/{invoice_id}/patient-pay", response_model=InvoiceResponse)
@invoices_router.post("/{invoice_id}/patient-pay", response_model=InvoiceResponse)
async def patient_pay_own_invoice(
    invoice_id: str,
    payload: ConfirmPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Allows an authenticated Patient to settle their own Due/Partial invoice via Sandbox."""
    return await billing_service.settle_invoice_payment(db, invoice_id, payload, current_user, enforce_patient_ownership=True)


@router.get("/invoices/{invoice_id}/print-html", response_class=Response)
@invoices_router.get("/{invoice_id}/print-html", response_class=Response)
async def print_invoice_html(
    invoice_id: str,
    tenant: TenantContext = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Returns a clinical-grade print-ready A4 Money Receipt in BDT with clinic letterhead."""
    html = await billing_service.render_printable_receipt_html(db, invoice_id, tenant)
    return Response(content=html, media_type="text/html")





@router.post("/invoices/{invoice_id}/collect-due")
@invoices_router.post("/{invoice_id}/collect-due")
async def collect_due_endpoint(
    invoice_id: uuid.UUID,
    payload: CollectDueRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Collects a partial/due payment and returns the updated invoice plus a receipt payload."""
    return await billing_service.collect_due_payment(db, invoice_id, payload, current_user, tenant)


@router.post("/invoices/{invoice_id}/approve-discount", response_model=InvoiceResponse)
@invoices_router.post("/{invoice_id}/approve-discount", response_model=InvoiceResponse)
async def approve_discount_endpoint(
    invoice_id: uuid.UUID,
    payload: ApproveDiscountRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, SystemRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    """Approves or rejects a pending discount (admin only)."""
    return await billing_service.approve_discount(db, invoice_id, payload, current_user, tenant)


@router.post("/invoices/{invoice_id}/cancel-refund", response_model=InvoiceResponse)
@invoices_router.post("/{invoice_id}/cancel-refund", response_model=InvoiceResponse)
async def cancel_refund_endpoint(
    invoice_id: uuid.UUID,
    payload: CancelRefundRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Cancels an invoice and optionally records a refund, writing an immutable audit log."""
    ip_address = request.client.host if request.client else None
    return await billing_service.cancel_refund_invoice(db, invoice_id, payload, current_user, tenant, ip_address)


@router.get("/cancellation-logs", response_model=List[CancellationLogResponse])
async def list_cancellation_logs_endpoint(
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Returns the invoice cancellation & refund audit log for the clinic."""
    return await billing_service.list_cancellation_logs(db, tenant)


@accounts_router.get("/shift-preview")
async def shift_preview_endpoint(
    shift_name: str = Query("FULL_DAY"),
    date: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Aggregates the current staff's (or clinic's) collections for the active shift window."""
    return await shift_service.build_shift_preview(db, tenant, current_user, shift_name, date)


@accounts_router.post("/shift-close")
async def shift_close_endpoint(
    payload: ShiftCloseRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Saves the shift closing (cash drawer reconciliation) and returns a handover summary."""
    return await shift_service.close_shift(db, tenant, current_user, payload)


@accounts_router.get("/shift-closings")
async def shift_closings_endpoint(
    tenant: TenantContext = Depends(require_roles(_BILLING_STAFF_ROLES)),
    db: AsyncSession = Depends(get_db),
):
    """Lists all shift closings for the clinic (handover register)."""
    return await shift_service.list_closings(db, tenant)


@accounts_router.post("/shift-closings/{closing_id}/verify")
async def shift_verify_endpoint(
    closing_id: uuid.UUID,
    payload: ShiftVerifyRequest,
    current_user: User = Depends(get_current_user),
    tenant: TenantContext = Depends(require_roles([ClinicRole.CLINIC_ADMIN, SystemRole.SUPER_ADMIN])),
    db: AsyncSession = Depends(get_db),
):
    """Admin/owner sign-off on a submitted shift closing."""
    return await shift_service.verify_closing(db, tenant, current_user, closing_id, payload)
