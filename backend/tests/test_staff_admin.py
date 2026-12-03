import httpx
import pytest

from app.staff_admin import create_auth_user, temporary_password


def test_temporary_password_meets_the_auth_policy():
    for _ in range(200):
        password = temporary_password()
        assert len(password) >= 12
        assert any(c.islower() for c in password)
        assert any(c.isupper() for c in password)
        assert any(c.isdigit() for c in password)
    assert temporary_password() != temporary_password()


def _client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_create_auth_user_sends_a_confirmed_user_with_the_secret_key():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(url=str(request.url), apikey=request.headers["apikey"], body=request.read())
        return httpx.Response(200, json={"id": "user-1"})

    user_id = create_auth_user(_client(handler), "https://x.supabase.co/", "sb_secret_k", "a@b.co", "Pw1Pw1Pw1Pw1")

    assert user_id == "user-1"
    assert seen["url"] == "https://x.supabase.co/auth/v1/admin/users"
    assert seen["apikey"] == "sb_secret_k"
    assert b'"email_confirm":true' in seen["body"].replace(b" ", b"")


def test_create_auth_user_stops_with_supabase_message_when_refused():
    handler = lambda request: httpx.Response(422, json={"msg": "A user with this email address has already been registered"})

    with pytest.raises(SystemExit, match="already been registered"):
        create_auth_user(_client(handler), "https://x.supabase.co", "k", "a@b.co", "pw")
