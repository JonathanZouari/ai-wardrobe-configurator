import json

import httpx
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.db.drafts import MemoryDraftStore, SupabaseDraftStore, token_hash
from app.main import create_app

NEW = {"wardrobe_type": "hinged", "dimensions_mm": {"width": 2400, "height": 2400, "depth": 600}}
ADD_SHELF = {"operations": [{"op": "add_component", "type": "shelf", "bay": 0, "y_mm": 900}]}


def client(store=None, **settings):
    return TestClient(create_app(Settings(environment="test", **settings), draft_store=store or MemoryDraftStore()))


def created(c):
    data = c.post("/api/drafts", json=NEW).json()["data"]
    return data["token"], data["design"], {"X-Draft-Token": data["token"]}


def test_a_new_draft_is_stored_and_found_again_only_with_its_token():
    store = MemoryDraftStore()
    c = client(store)
    token, design, headers = created(c)

    assert store.get(token_hash(token))["design_id"] == design["design_id"]
    assert c.get("/api/drafts/current", headers=headers).json()["data"] == design
    assert c.get("/api/drafts/current", headers={"X-Draft-Token": "x" * 43}).status_code == 404
    assert c.get("/api/drafts/current").status_code == 422


def test_operations_are_saved_as_the_next_revision():
    c = client()
    _, design, headers = created(c)

    edited = c.post("/api/drafts/current/operations", json=ADD_SHELF, headers=headers).json()["data"]

    assert edited["revision"] == design["revision"] + 1
    assert c.get("/api/drafts/current", headers=headers).json()["data"] == edited


def test_a_rejected_operation_changes_nothing():
    c = client()
    _, design, headers = created(c)
    bad = {"operations": [{"op": "remove_component", "id": "no-such-part"}]}

    assert c.post("/api/drafts/current/operations", json=bad, headers=headers).status_code == 400
    assert c.get("/api/drafts/current", headers=headers).json()["data"] == design


def test_a_save_that_lost_the_race_is_a_conflict():
    class Raced(MemoryDraftStore):
        def update(self, *args):
            return False

    c = client(Raced())
    _, _, headers = created(c)

    assert c.post("/api/drafts/current/operations", json=ADD_SHELF, headers=headers).status_code == 409


def test_undo_restores_the_earlier_content_as_a_new_revision():
    c = client()
    _, design, headers = created(c)
    c.post("/api/drafts/current/operations", json=ADD_SHELF, headers=headers)

    restored = c.post("/api/drafts/current/restore", json={"design": design}, headers=headers).json()["data"]

    assert restored["revision"] == design["revision"] + 2
    assert restored["components"] == design["components"]


def test_a_draft_cannot_be_overwritten_with_another_design():
    c = client()
    _, mine, headers = created(c)
    _, other, _ = created(c)

    response = c.post("/api/drafts/current/restore", json={"design": other}, headers=headers)

    assert response.status_code == 400
    assert c.get("/api/drafts/current", headers=headers).json()["data"] == mine


def test_draft_creation_is_throttled():
    c = client(draft_creations_per_minute=2)
    assert [c.post("/api/drafts", json=NEW).status_code for _ in range(3)] == [200, 200, 429]


def test_supabase_store_sends_the_secret_key_only_as_apikey_and_checks_the_revision():
    sent = []

    def handler(request):
        sent.append(request)
        return httpx.Response(200, json=[] if request.method == "PATCH" else [{"draft": {"revision": 1}}])

    store = SupabaseDraftStore(httpx.Client(transport=httpx.MockTransport(handler)), "https://p.supabase.co/", "sb_secret_x")

    assert store.get("abc") == {"revision": 1}
    assert store.update("d1", 3, {"revision": 4}) is False

    get, patch = sent
    assert get.url.path == "/rest/v1/designs" and get.headers["apikey"] == "sb_secret_x"
    assert "authorization" not in get.headers
    assert get.url.params["session_token_hash"] == "eq.abc" and get.url.params["state"] == "eq.draft"
    assert patch.url.params["id"] == "eq.d1" and patch.url.params["draft_revision"] == "eq.3"
    assert json.loads(patch.content)["draft_revision"] == 4
