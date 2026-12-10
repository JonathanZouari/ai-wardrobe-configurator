"""Admin people, roles, invites and audit log: permissions (fake store) and SQL rules (opt-in database)."""

from contextlib import contextmanager
from datetime import datetime, timezone

import httpx
import psycopg
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.repositories import admin as admin_module
from app.repositories.admin import AdminStore, AuditRow, Conflict, Invite, Person, Role
from tests.test_admin_requests import MANAGER_ID, as_manager
from tests.test_drafts import DATABASE_URL, needs_db
from tests.test_staff import CONFIGURED, STAFF_ID, FakeStore, bearer, fake_auth, profile

OWNER_ID = "66666666-6666-6666-6666-666666666666"
WHEN = datetime(2026, 12, 10, tzinfo=timezone.utc)


class FakePeopleStore:
    def __init__(self):
        self.calls = []

    def list_people(self):
        return [Person(OWNER_ID, "Owner", "o@example.com", "owner", True, WHEN)], []

    def invite(self, email, role_key, staff_id):
        self.calls.append(("invite", email, role_key))
        return Invite("i1", email, role_key, WHEN)

    def set_person(self, user_id, role_key, active, staff_id):
        self.calls.append(("set", user_id, role_key, active))
        return Person(user_id, "X", None, role_key or "staff", True if active is None else active, None)

    def list_roles(self):
        return [Role("owner", "Owner", ["users.manage"], True)]

    def set_role_permissions(self, role_key, permissions, staff_id):
        self.calls.append(("role", role_key, sorted(permissions)))
        return Role(role_key, role_key.title(), sorted(permissions), True)

    def list_audit(self, action, page):
        self.calls.append(("audit", action, page))
        return [AuditRow(1, WHEN, "Owner", "user.invite", "invite", "i1", {})], 1


def client_for(store):
    staff = FakeStore()
    staff.profiles[MANAGER_ID] = profile(MANAGER_ID, "Manager", "manager")
    staff.profiles[OWNER_ID] = profile(OWNER_ID, "Owner", "owner")
    http = httpx.Client(transport=httpx.MockTransport(fake_auth))
    return TestClient(create_app(CONFIGURED, http_client=http, staff_store=staff, admin_store=store))


def as_owner(monkeypatch):
    monkeypatch.setitem(fake_auth.__globals__["USERS"], "token-owner", (OWNER_ID, "o@example.com", True))
    return bearer("token-owner")


def test_invite_needs_users_manage(monkeypatch):
    store = FakePeopleStore()
    body = {"email": "dana@example.com", "role": "staff"}
    assert client_for(store).post("/api/staff/invites", headers=as_manager(monkeypatch), json=body).status_code == 403
    assert client_for(store).post("/api/staff/invites", headers=as_owner(monkeypatch), json=body).status_code == 200


def test_invite_normalises_email(monkeypatch):
    store = FakePeopleStore()
    client_for(store).post("/api/staff/invites", headers=as_owner(monkeypatch),
                           json={"email": " Dana@Example.com ", "role": "staff"})
    assert store.calls[-1] == ("invite", "dana@example.com", "staff")


def test_cannot_deactivate_yourself(monkeypatch):
    response = client_for(FakePeopleStore()).patch(f"/api/staff/users/{OWNER_ID}", headers=as_owner(monkeypatch),
                                                   json={"active": False})
    assert response.status_code == 409
    assert response.json()["error"] == "You cannot deactivate your own account"


def test_owner_role_keeps_users_manage(monkeypatch):
    response = client_for(FakePeopleStore()).put("/api/staff/roles/owner", headers=as_owner(monkeypatch),
                                                 json={"permissions": ["audit.view"]})
    assert response.status_code == 422


def test_audit_needs_audit_view_and_passes_filters(monkeypatch):
    store = FakePeopleStore()
    assert client_for(store).get("/api/staff/audit", headers=bearer("token-staff")).status_code == 403
    data = client_for(store).get("/api/staff/audit?action=user.invite&page=2", headers=as_manager(monkeypatch)).json()["data"]
    assert store.calls[-1] == ("audit", "user.invite", 2) and data["total"] == 1


# ------------------------------------------------------------------ SQL, against Supabase (opt-in)

@pytest.fixture
def db():
    with psycopg.connect(DATABASE_URL) as conn:
        @contextmanager
        def connect():
            yield conn
        owners = conn.execute("""select p.id::text from public.staff_profiles p join public.staff_roles r on r.id = p.role_id
                                 where p.is_active and 'users.manage' = any (r.permissions)""").fetchall()
        if len(owners) != 1:
            pytest.skip("needs exactly one active owner in the test database")
        yield conn, AdminStore(connect), owners[0][0]
        conn.rollback()


@needs_db
def test_sql_invite_is_stored_normalised_and_audited(db):
    conn, store, owner = db
    invite = store.invite(" Dana.Test@Example.com ", "staff", owner)
    assert invite.email == "dana.test@example.com"
    with pytest.raises(ValueError):
        store.invite("dana.test@example.com", "staff", owner)
    assert conn.execute("select count(*) from public.audit_log where action = 'user.invite' and target_id = %s",
                        (invite.id,)).fetchone()[0] == 1


@needs_db
def test_last_owner_cannot_be_demoted_or_deactivated(db):
    _, store, owner = db
    with pytest.raises(Conflict, match="At least one active owner is required"):
        store.set_person(owner, "manager", None, owner)
    with pytest.raises(Conflict, match="At least one active owner is required"):
        store.set_person(owner, None, False, owner)


@needs_db
def test_role_change_is_audited_with_before_and_after(db):
    conn, store, owner = db
    role = store.set_role_permissions("staff", ["requests.change_status"], owner)
    assert role.permissions == ["requests.change_status"]
    (detail,) = conn.execute("""select detail from public.audit_log where action = 'role.permissions_change'
                                order by id desc limit 1""").fetchone()
    assert detail == {"role": "staff", "before": ["requests.change_status", "requests.price"],
                      "after": ["requests.change_status"]}


@needs_db
def test_audit_filter_and_paging(db, monkeypatch):
    _, store, owner = db
    for n in range(3):
        store.invite(f"pager{n}@example.com", "staff", owner)
    monkeypatch.setattr(admin_module, "PAGE_SIZE", 2)
    rows, total = store.list_audit("user.invite", 1)
    assert total >= 3 and len(rows) == 2 and all(r.action == "user.invite" for r in rows)
    assert rows[0].target_id != rows[1].target_id


@needs_db
def test_role_edit_cannot_remove_the_last_way_to_manage_people(db):
    _, store, owner = db
    everything = ["requests.view_all_contacts", "requests.assign", "requests.change_status", "requests.price",
                  "customers.delete_personal", "users.manage", "audit.view"]
    store.set_role_permissions("manager", frozenset(everything), owner)
    store.set_person(owner, "manager", None, owner)  # allowed: managers can manage people now
    with pytest.raises(Conflict, match="At least one active owner is required"):
        store.set_role_permissions("manager", frozenset(everything) - {"users.manage"}, owner)


@needs_db
def test_audit_log_cannot_be_truncated(db):
    conn, _, _ = db
    with pytest.raises(psycopg.errors.RaiseException):
        conn.execute("truncate public.audit_log")


@needs_db
def test_existing_people_get_their_email_and_cannot_be_invited_again(db):
    conn, store, owner = db
    (email,) = conn.execute("select email from public.staff_profiles where id = %s", (owner,)).fetchone()
    assert email
    with pytest.raises(ValueError, match="already has an account"):
        store.invite(email.upper(), "staff", owner)


@needs_db
def test_revoked_invite_is_closed_and_audited(db):
    conn, store, owner = db
    invite = store.invite("revoke.me@example.com", "staff", owner)
    assert store.revoke_invite(invite.id, owner) is True
    assert store.revoke_invite(invite.id, owner) is False
    _, invites = store.list_people()
    assert invite.id not in [i.id for i in invites]
    (detail,) = conn.execute("""select detail from public.audit_log where action = 'user.invite' and target_id = %s
                                order by id desc limit 1""", (invite.id,)).fetchone()
    assert detail == {"email": "revoke.me@example.com", "revoked": True}


def test_revoke_invite_needs_users_manage(monkeypatch):
    store = FakePeopleStore()
    store.revoke_invite = lambda invite_id, staff_id: True
    path = "/api/staff/invites/7d6c1e1e-0000-4000-8000-000000000001/revoke"
    assert client_for(store).post(path, headers=as_manager(monkeypatch)).status_code == 403
    assert client_for(store).post(path, headers=as_owner(monkeypatch)).status_code == 200
