"""Admin requests API: permissions, contact hiding and conflicts (fake store), and the SQL (opt-in database)."""

import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories import admin as admin_module
from app.repositories.drafts import DraftStore
from app.repositories.staff import StaffProfile
from app.repositories.admin import AdminStore, Conflict, Note, Quotation, RequestDetail, RequestRow
from tests.test_drafts import DATABASE_URL, contact, create, needs_db
from tests.test_drafts import SETTINGS as DRAFT_SETTINGS
from tests.test_staff import CONFIGURED, STAFF_ID, FakeStore, bearer, fake_auth, profile

MANAGER_ID = "55555555-5555-5555-5555-555555555555"
WHEN = datetime(2026, 12, 3, tzinfo=timezone.utc)


def row(ref, assigned_to=None, status="new"):
    return RequestRow(ref, "Dana", "d@example.com", "0501234567", "hinged", 2400, 2400, 600, status, WHEN, 1,
                      assigned_to, "Test staff" if assigned_to else None, False)


class FakeAdminStore:
    def __init__(self):
        self.rows = {"QR-1": row("QR-1", STAFF_ID), "QR-2": row("QR-2")}
        self.calls = []

    def list_requests(self, status, date_from, date_to, page):
        self.calls.append(("list", status, date_from, date_to, page))
        return list(self.rows.values()), len(self.rows)

    def get_request(self, ref):
        r = self.rows.get(ref)
        return r and RequestDetail(r, "Please call after 6", {"dimensions_mm": {"width": 2400}}, [], [], None)

    def set_status(self, ref, expected, new, staff_id):
        if ref not in self.rows:
            raise LookupError(ref)
        if self.rows[ref].status != expected:
            raise Conflict()
        return new

    def set_assignee(self, ref, expected, new, staff_id):
        if self.rows[ref].assigned_to != expected:
            raise Conflict()

    def add_note(self, ref, staff_id, body):
        return Note(1, "Test staff", body, WHEN)

    def save_price(self, ref, staff_id, amount, includes_vat, valid_until):
        return Quotation(amount, includes_vat, valid_until, "draft", WHEN)

    def customer_requests(self, ref):
        return [self.rows[ref]] if ref in self.rows else None

    def delete_personal(self, ref, staff_id, reason):
        self.calls.append(("delete", ref, reason))
        return [ref]

    def assignees(self):
        return [(STAFF_ID, "Test staff")]


@pytest.fixture
def store():
    return FakeAdminStore()


def client_for(store, role="staff"):
    staff = FakeStore()
    staff.profiles[MANAGER_ID] = profile(MANAGER_ID, "Manager", "manager")
    if role == "none":
        staff.profiles[STAFF_ID] = StaffProfile(STAFF_ID, "Test staff", "staff", frozenset(), None)
    http = httpx.Client(transport=httpx.MockTransport(fake_auth))
    return TestClient(create_app(CONFIGURED, http_client=http, staff_store=staff, admin_store=store))


def as_manager(monkeypatch):
    monkeypatch.setitem(fake_auth.__globals__["USERS"], "token-manager", (MANAGER_ID, "m@example.com", True))
    return bearer("token-manager")


def test_staff_list_hides_contacts_on_unassigned_rows(store):
    data = client_for(store).get("/api/staff/requests", headers=bearer("token-staff")).json()["data"]
    mine, other = data["rows"]
    assert mine["email"] == "d@example.com" and mine["phone"] == "0501234567"
    assert other["email"] is None and other["phone"] is None
    assert data["total"] == 2 and data["page"] == 1


def test_manager_list_shows_all_contacts(store, monkeypatch):
    rows = client_for(store).get("/api/staff/requests", headers=as_manager(monkeypatch)).json()["data"]["rows"]
    assert all(r["email"] == "d@example.com" for r in rows)


def test_filters_and_paging_reach_the_store(store):
    client_for(store).get("/api/staff/requests?status=quoted&from=2026-12-01&to=2026-12-31&page=2", headers=bearer("token-staff"))
    assert store.calls[-1] == ("list", "quoted", datetime(2026, 12, 1).date(), datetime(2026, 12, 31).date(), 2)
    assert client_for(store).get("/api/staff/requests?status=lost", headers=bearer("token-staff")).status_code == 422


def test_detail_hides_contacts_and_notes_when_not_assigned(store):
    detail = client_for(store).get("/api/staff/requests/QR-2", headers=bearer("token-staff")).json()["data"]
    assert detail["email"] is None and detail["customer_notes"] is None
    detail = client_for(store).get("/api/staff/requests/QR-1", headers=bearer("token-staff")).json()["data"]
    assert detail["email"] == "d@example.com" and detail["customer_notes"] == "Please call after 6"


def test_status_change_needs_permission(store):
    response = client_for(store, role="none").patch("/api/staff/requests/QR-1/status", headers=bearer("token-staff"),
                                                   json={"expected": "new", "status": "under_review"})
    assert response.status_code == 403


def test_stale_status_change_conflicts(store):
    response = client_for(store).patch("/api/staff/requests/QR-1/status", headers=bearer("token-staff"),
                                      json={"expected": "quoted", "status": "closed"})
    assert response.status_code == 409
    assert response.json()["error"] == "This request changed. Reload to see the latest."


def test_assign_needs_permission(store, monkeypatch):
    body = {"expected": STAFF_ID, "staff_id": MANAGER_ID}
    assert client_for(store).patch("/api/staff/requests/QR-1/assignee", headers=bearer("token-staff"), json=body).status_code == 403
    assert client_for(store).patch("/api/staff/requests/QR-1/assignee", headers=as_manager(monkeypatch), json=body).status_code == 200


def test_unknown_ref_is_404(store):
    assert client_for(store).get("/api/staff/requests/QR-9", headers=bearer("token-staff")).status_code == 404
    assert client_for(store).patch("/api/staff/requests/QR-9/status", headers=bearer("token-staff"),
                                   json={"expected": "new", "status": "closed"}).status_code == 404


def test_note_and_price_validation(store):
    client = client_for(store)
    assert client.post("/api/staff/requests/QR-1/notes", headers=bearer("token-staff"), json={"body": " "}).status_code == 422
    assert client.put("/api/staff/requests/QR-1/quotation", headers=bearer("token-staff"),
                      json={"amount": -1, "includes_vat": True}).status_code == 422
    saved = client.put("/api/staff/requests/QR-1/quotation", headers=bearer("token-staff"),
                       json={"amount": "13500", "includes_vat": True, "valid_until": "2027-01-31"})
    assert saved.status_code == 200 and saved.json()["data"]["amount"] == "13500.00"


def test_customer_card_refused_without_contact_access(store):
    response = client_for(store).get("/api/staff/requests/QR-2/customer", headers=bearer("token-staff"))
    assert response.status_code == 403
    assert client_for(store).get("/api/staff/requests/QR-1/customer", headers=bearer("token-staff")).status_code == 200


def test_delete_personal_needs_permission_and_a_reason(store, monkeypatch):
    path = "/api/staff/requests/QR-1/customer/delete-personal"
    assert client_for(store).post(path, headers=bearer("token-staff"), json={"reason": "Asked by phone"}).status_code == 403
    manager = as_manager(monkeypatch)
    assert client_for(store).post(path, headers=manager, json={"reason": "x"}).status_code == 422
    response = client_for(store).post(path, headers=manager, json={"reason": "Asked by phone"})
    assert response.status_code == 200 and response.json()["data"] == {"references": ["QR-1"]}


# ------------------------------------------------------------------ SQL, against Supabase (opt-in)

@pytest.fixture
def db():
    with psycopg.connect(DATABASE_URL) as conn:
        @contextmanager
        def connect():
            yield conn
        drafts = TestClient(create_app(DRAFT_SETTINGS, draft_store=DraftStore(connect)))
        actor = conn.execute("select id::text from public.staff_profiles where is_active limit 1").fetchone()
        if actor is None:
            pytest.skip("needs one active staff profile in the test database")
        yield conn, AdminStore(connect), drafts, actor[0]
        conn.rollback()


def submit(drafts, conn, **who):
    draft_id, auth = create(drafts)
    body = contact(draft_id, idempotency_key=uuid.uuid4().hex, **who)
    ref = drafts.post("/api/requests", json=body, headers=auth).json()["data"]["reference"]
    return ref


@needs_db
def test_sql_filters_and_paging(db, monkeypatch):
    conn, store, drafts, _ = db
    refs = [submit(drafts, conn) for _ in range(3)]
    monkeypatch.setattr(admin_module, "PAGE_SIZE", 2)
    rows, total = store.list_requests("new", None, None, 1)
    assert total >= 3 and len(rows) == 2 and rows[0].reference == refs[-1]
    rows, _ = store.list_requests("quoted", None, None, 1)
    assert all(r.status == "quoted" for r in rows)


@needs_db
def test_sql_stale_status_change_conflicts_and_events_are_kept(db):
    conn, store, drafts, actor = db
    ref = submit(drafts, conn)
    assert store.set_status(ref, "new", "under_review", actor) == "under_review"
    with pytest.raises(Conflict):
        store.set_status(ref, "new", "closed", actor)
    assert [e.kind for e in store.get_request(ref).history] == ["status"]


@needs_db
def test_assign_writes_audit_row(db):
    conn, store, drafts, actor = db
    ref = submit(drafts, conn)
    store.set_assignee(ref, None, actor, actor)
    detail = store.get_request(ref)
    assert detail.row.assigned_to == actor
    action, data = conn.execute("select action, detail from public.audit_log where target_id = %s", (ref,)).fetchone()
    assert action == "request.assign" and data == {"from": None, "to": actor}
    with pytest.raises(Conflict):
        store.set_assignee(ref, None, actor, actor)


@needs_db
def test_price_change_audits_old_and_new_amount(db):
    conn, store, drafts, actor = db
    ref = submit(drafts, conn)
    store.save_price(ref, actor, Decimal("12000"), True, None)
    saved = store.save_price(ref, actor, Decimal("13500"), True, None)
    assert saved.amount == Decimal("13500.00") and saved.status == "draft"
    details = [d for (d,) in conn.execute("""select detail from public.audit_log
                                             where target_id = %s and action = 'quotation.price' order by id""", (ref,))]
    assert details[-1] == {"old": "12000.00", "new": "13500.00"}
    assert conn.execute("select count(*) from public.quotations q join public.quotation_requests r on r.id = q.request_id "
                        "where r.reference = %s", (ref,)).fetchone()[0] == 1


@needs_db
def test_customer_card_groups_by_phone_or_email(db):
    conn, store, drafts, _ = db
    tag = uuid.uuid4().hex[:8]
    first = submit(drafts, conn, phone="0529990001", email=f"a{tag}@example.com")
    same_phone = submit(drafts, conn, phone="052-999 0001", email=f"b{tag}@example.com")
    same_email = submit(drafts, conn, phone="0529990002", email=f"A{tag}@Example.com")
    stranger = submit(drafts, conn, phone="0529990003", email=f"c{tag}@example.com")
    refs = {r.reference for r in store.customer_requests(first)}
    assert refs == {first, same_phone, same_email} and stranger not in refs


@needs_db
def test_delete_personal_clears_fields_and_keeps_design(db):
    conn, store, drafts, actor = db
    tag = uuid.uuid4().hex[:8]
    ref = submit(drafts, conn, phone="0529990011", email=f"d{tag}@example.com")
    other = submit(drafts, conn, phone="0529990011", email=f"e{tag}@example.com")
    assert sorted(store.delete_personal(ref, actor, "Customer asked")) == sorted([ref, other])
    detail = store.get_request(ref)
    assert detail.row.customer_name == "Deleted customer" and detail.row.email is None and detail.row.phone is None
    assert detail.customer_notes is None and detail.row.personal_deleted and detail.design["dimensions_mm"]["width"] > 0


@needs_db
def test_delete_personal_twice_is_a_noop(db):
    conn, store, drafts, actor = db
    ref = submit(drafts, conn, phone="0529990021", email=f"f{uuid.uuid4().hex[:8]}@example.com")
    store.delete_personal(ref, actor, "Customer asked")
    assert store.delete_personal(ref, actor, "Customer asked") == []
    count = conn.execute("""select count(*) from public.audit_log
                            where action = 'customer.delete_personal' and target_id = %s""", (ref,)).fetchone()[0]
    assert count == 1


@needs_db
def test_delete_audit_has_reason_not_values(db):
    conn, store, drafts, actor = db
    email = f"g{uuid.uuid4().hex[:8]}@example.com"
    ref = submit(drafts, conn, phone="0529990031", email=email)
    store.delete_personal(ref, actor, "Customer asked")
    (detail,) = conn.execute("""select detail from public.audit_log
                                where action = 'customer.delete_personal' and target_id = %s""", (ref,)).fetchone()
    assert detail["reason"] == "Customer asked" and detail["references"] == [ref]
    assert email not in str(detail) and "0529990031" not in str(detail) and "Dana" not in str(detail)
