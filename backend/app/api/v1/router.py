"""Aggregates all API v1 domain routers."""
from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.clinics import router as clinics_router
from app.api.v1.patients import router as patients_router, get_patient_full_profile
from app.api.v1.doctors import router as doctors_router, admin_leaves_router, get_doctor_full_profile
from app.api.v1.appointments import router as appointments_router, doctor_referral_router
from app.api.v1.queue import router as queue_router, get_public_doctor_queue_full
from app.api.v1.emr import router as emr_router
from app.api.v1.prescriptions import router as prescriptions_router
from app.api.v1.billing import router as billing_router, invoices_router, reception_router, accounts_router
from app.api.v1.analytics import router as analytics_router, admin_analytics_router
from app.api.v1.settings import router as settings_router, get_public_website_settings, update_website_settings
from app.schemas.settings import WebsiteSettingsResponse
from app.schemas.appointment import PublicDoctorQueueResponse
from app.api.v1.units import router as units_router
from app.api.v1.users import (
    router as admin_users_router,
    admin_patients_credentials_router,
    users_me_router,
    admin_audit_router,
)
from app.api.v1.nurses import router as nurses_router
from app.api.v1.lab_reports import router as lab_reports_router, list_lab_reports
from app.api.v1.lab_tests import (
    public_router as public_lab_tests_router,
    admin_router as admin_lab_tests_router,
    patient_reports_router,
    lab_orders_router,
)
from app.api.v1.payments import router as payments_router
from app.api.v1.chatbot import public_router as public_chatbot_router
from app.api.v1.commissions import router as commissions_router
from app.api.v1.departments import public_router as public_departments_router
from app.api.v1.contact import public_router as public_contact_router, admin_router as admin_contact_router
from app.api.v1.sample import public_router as public_sample_router, lab_router as lab_sample_router

api_v1_router = APIRouter()

api_v1_router.include_router(auth_router)
api_v1_router.include_router(clinics_router)
api_v1_router.include_router(patients_router)
api_v1_router.include_router(doctors_router)
api_v1_router.include_router(appointments_router)
api_v1_router.include_router(doctor_referral_router)
api_v1_router.include_router(queue_router)
api_v1_router.include_router(emr_router)
api_v1_router.include_router(prescriptions_router)
api_v1_router.include_router(billing_router)
api_v1_router.include_router(invoices_router)
api_v1_router.include_router(reception_router)
api_v1_router.include_router(accounts_router)
api_v1_router.include_router(analytics_router)
api_v1_router.include_router(admin_analytics_router)
api_v1_router.include_router(settings_router)
api_v1_router.add_api_route("/cms", get_public_website_settings, methods=["GET"], response_model=WebsiteSettingsResponse, tags=["Website Settings & CMS"])
api_v1_router.add_api_route("/cms", update_website_settings, methods=["PUT"], response_model=WebsiteSettingsResponse, tags=["Website Settings & CMS"])
api_v1_router.add_api_route("/public/queue", get_public_doctor_queue_full, methods=["GET"], response_model=PublicDoctorQueueResponse, tags=["Public Queue"])
api_v1_router.include_router(units_router)
api_v1_router.include_router(admin_leaves_router)
api_v1_router.include_router(admin_users_router)
api_v1_router.include_router(admin_patients_credentials_router)
api_v1_router.include_router(users_me_router)
api_v1_router.include_router(admin_audit_router)
api_v1_router.include_router(nurses_router)
api_v1_router.include_router(lab_reports_router)
api_v1_router.include_router(public_lab_tests_router)
api_v1_router.include_router(admin_lab_tests_router)
api_v1_router.include_router(patient_reports_router)
api_v1_router.include_router(lab_orders_router)
api_v1_router.include_router(payments_router)
api_v1_router.include_router(public_chatbot_router)
api_v1_router.include_router(commissions_router)
api_v1_router.include_router(public_departments_router)
api_v1_router.include_router(public_contact_router)
api_v1_router.include_router(admin_contact_router)
api_v1_router.include_router(public_sample_router)
api_v1_router.include_router(lab_sample_router)
api_v1_router.add_api_route("/patient/me/lab-reports", list_lab_reports, methods=["GET"], tags=["Lab Reports"])
api_v1_router.add_api_route("/admin/patients/{patient_id}/full-profile", get_patient_full_profile, methods=["GET"], tags=["Admin Patient Full Profile"])
api_v1_router.add_api_route("/admin/doctors/{doctor_id}/full-profile", get_doctor_full_profile, methods=["GET"], tags=["Admin Doctor Full Profile"])
