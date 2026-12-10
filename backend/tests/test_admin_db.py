"""Admin panel schema rules, checked against a real database (opt-in, like tests/test_drafts.py)."""

import psycopg
import pytest

from tests.test_drafts import DATABASE_URL, contact, create, db, needs_db  # noqa: F401  (db is a fixture)


@needs_db
def test_default_roles_seeded(db):
    conn, _ = db
    roles = dict(conn.execute("select key, permissions from public.staff_roles").fetchall())
    assert set(roles) == {"owner", "manager", "staff"}
    assert len(roles["owner"]) == 7


@needs_db
def test_audit_log_rejects_update(db):
    conn, _ = db
    conn.execute("insert into public.audit_log (action, target_kind, target_id) values ('user.invite', 'invite', 'x')")
    with pytest.raises(psycopg.errors.RaiseException):
        conn.execute("update public.audit_log set target_id = 'y'")


def _request(db):
    conn, client = db
    draft_id, auth = create(client)
    client.post("/api/requests", json=contact(draft_id), headers=auth)
    return conn, conn.execute("select id from public.quotation_requests where design_id = %s", (draft_id,)).fetchone()[0]


@needs_db
def test_deleted_request_may_have_null_contacts(db):
    conn, request_id = _request(db)
    conn.execute("""update public.quotation_requests set personal_deleted_at = now(), phone = null, email = null
                    where id = %s""", (request_id,))


@needs_db
def test_live_request_still_needs_contacts(db):
    conn, request_id = _request(db)
    with pytest.raises(psycopg.errors.CheckViolation):
        conn.execute("update public.quotation_requests set phone = null where id = %s", (request_id,))
