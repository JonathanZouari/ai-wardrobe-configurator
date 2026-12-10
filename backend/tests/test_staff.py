import os
from contextlib import contextmanager
from datetime import datetime, timezone

import httpx
import psycopg
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.api.staff import require
from app.domain.permissions import DEFAULT_ROLES
from app.repositories.staff import RequestSummary, StaffProfile, StaffStore

CONFIGURED = Settings(environment="test", supabase_url="https://auth.test", supabase_publishable_key="pk",
                      sign_in_attempts_per_minute=3)
STAFF_ID = "11111111-1111-1111-1111-111111111111"
OTHER_ID = "22222222-2222-2222-2222-222222222222"
DANA_ID = "33333333-3333-3333-3333-333333333333"
UNCONFIRMED_ID = "44444444-4444-4444-4444-444444444444"
USERS = {"token-staff": (STAFF_ID, "staff@example.com", True), "token-other": (OTHER_ID, "other@example.com", True),
         "token-dana": (DANA_ID, "dana@example.com", True), "token-unconfirmed": (UNCONFIRMED_ID, "dana@example.com", False)}
ROW = RequestSummary("QR-2026-00001", "Dana", "d@example.com", "0501234567", "hinged",
                     2400, 2400, 600, "new", datetime(2026, 12, 3, tzinfo=timezone.utc), 1)


def profile(user_id, name, role, email=None):
    return StaffProfile(user_id, name, role, DEFAULT_ROLES[role], email)


class FakeStore:
    def __init__(self):
        self.profiles = {STAFF_ID: profile(STAFF_ID, "Test staff", "staff", "staff@example.com")}
        self.invites = {" Dana@Example.com ".strip().lower(): "staff"}  # stored normalised, as the database requires

    def active_profile(self, user_id):
        return self.profiles.get(user_id)

    def claim_invite(self, user_id, email, display_name):
        role = self.invites.pop(email.strip().lower(), None)
        if role is None:
            return None
        self.profiles[user_id] = profile(user_id, display_name, role, email)
        return self.profiles[user_id]

    def list_requests(self, limit=200):
        return [ROW]


def fake_auth(request: httpx.Request) -> httpx.Response:
    """Stands in for Supabase Auth: two users, tokens named after them."""
    assert request.headers["apikey"] == "pk"
    if request.url.path == "/auth/v1/token":
        body = request.read().decode()
        if '"password":"right"' not in body:
            return httpx.Response(400, json={"error": "invalid_grant"})
        user = "staff" if "staff@" in body else "other"
        return httpx.Response(200, json={"access_token": f"token-{user}", "expires_in": 3600})
    if request.url.path == "/auth/v1/user":
        token = request.headers.get("Authorization", "").removeprefix("Bearer ")
        if token not in USERS:
            return httpx.Response(401, json={})
        user_id, email, confirmed = USERS[token]
        return httpx.Response(200, json={"id": user_id, "email": email,
                                         "email_confirmed_at": "2026-12-10T10:00:00Z" if confirmed else None,
                                         "user_metadata": {"full_name": "Dana Levi"}})
    if request.url.path == "/auth/v1/logout":
        return httpx.Response(204)
    return httpx.Response(404)


@pytest.fixture
def client():
    http = httpx.Client(transport=httpx.MockTransport(fake_auth))
    return TestClient(create_app(CONFIGURED, http_client=http, staff_store=FakeStore()))


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_staff_sign_in_returns_the_token_and_name(client):
    response = client.post("/api/staff/sign-in", json={"email": "staff@example.com", "password": "right"})
    assert response.status_code == 200
    assert response.json()["data"] == {"access_token": "token-staff", "expires_in": 3600, "display_name": "Test staff"}


def test_a_wrong_password_gets_one_generic_message(client):
    response = client.post("/api/staff/sign-in", json={"email": "staff@example.com", "password": "wrong"})
    assert response.status_code == 401
    assert response.json()["error"] == "Email or password is incorrect"


def test_a_valid_account_without_a_staff_profile_is_refused(client):
    response = client.post("/api/staff/sign-in", json={"email": "other@example.com", "password": "right"})
    assert response.status_code == 403


def test_sign_in_attempts_are_throttled(client):
    codes = [client.post("/api/staff/sign-in", json={"email": "x@example.com", "password": "wrong"}).status_code
             for _ in range(4)]
    assert codes == [401, 401, 401, 429]


@pytest.mark.parametrize("headers,status", [({}, 401), (bearer("forged"), 401), ({"Authorization": "token-staff"}, 401),
                                            (bearer("token-other"), 403)])
def test_staff_endpoints_require_an_active_staff_token(client, headers, status):
    assert client.get("/api/staff/requests", headers=headers).status_code == status
    assert client.get("/api/staff/me", headers=headers).status_code == status


def test_staff_see_the_request_list(client):
    response = client.get("/api/staff/requests", headers=bearer("token-staff"))
    assert response.status_code == 200
    assert response.json()["data"][0]["reference"] == "QR-2026-00001"



def test_me_returns_role_and_permissions(client):
    me = client.get("/api/staff/me", headers=bearer("token-staff")).json()["data"]
    assert me["display_name"] == "Test staff" and me["role"] == "staff"
    assert sorted(me["permissions"]) == ["requests.change_status", "requests.price"]


def test_invited_google_user_becomes_staff_on_first_sign_in(client):
    response = client.get("/api/staff/me", headers=bearer("token-dana"))
    assert response.status_code == 200
    assert response.json()["data"]["role"] == "staff"
    assert response.json()["data"]["display_name"] == "Dana Levi"


def test_unconfirmed_email_does_not_claim_invite(client):
    assert client.get("/api/staff/me", headers=bearer("token-unconfirmed")).status_code == 403


def test_require_refuses_missing_permission():
    http = httpx.Client(transport=httpx.MockTransport(fake_auth))
    app = create_app(CONFIGURED, http_client=http, staff_store=FakeStore())

    @app.get("/api/staff/probe")
    def probe(staff=Depends(require("users.manage"))):
        return {"ok": True}

    probe_client = TestClient(app)
    response = probe_client.get("/api/staff/probe", headers=bearer("token-staff"))
    assert response.status_code == 403
    assert response.json()["error"] == "You do not have permission to do this"


def test_google_start_redirects_to_supabase(client):
    response = client.get("/api/staff/google/start", follow_redirects=False)
    assert response.status_code == 307
    location = response.headers["location"]
    assert location.startswith("https://auth.test/auth/v1/authorize?provider=google")
    assert "redirect_to=http%3A%2F%2Flocalhost%3A5500%2Fadmin%2Fcallback.html" in location


def test_sign_out_revokes_the_session(client):
    assert client.post("/api/staff/sign-out", headers=bearer("token-staff")).status_code == 200


def test_without_supabase_auth_staff_sign_in_answers_503():
    client = TestClient(create_app(Settings(environment="test")))
    assert client.post("/api/staff/sign-in", json={"email": "a@example.com", "password": "x"}).status_code == 503
    assert client.get("/api/staff/requests", headers=bearer("t")).status_code == 503


# ------------------------------------------------------------------ against Supabase (opt-in)

DATABASE_URL = os.environ.get("TEST_DATABASE_URL")


@pytest.mark.skipif(not DATABASE_URL, reason="set TEST_DATABASE_URL to run database tests")
def test_store_reads_profiles_and_requests_from_the_database():
    with psycopg.connect(DATABASE_URL) as conn:
        @contextmanager
        def connect():
            yield conn
        store = StaffStore(connect)
        assert store.active_profile("00000000-0000-0000-0000-000000000000") is None
        for row in store.list_requests():
            assert row.reference.startswith("QR-") and row.revision >= 1 and row.width_mm > 0
        conn.rollback()
