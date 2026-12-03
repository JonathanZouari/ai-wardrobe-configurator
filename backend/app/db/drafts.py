"""Customer draft persistence in `public.designs` (see supabase/migrations and docs/data-model.html).

A draft is found only through the SHA-256 hash of its anonymous session token; the raw token never
reaches the database. Every save extends the draft's life by DRAFT_TTL (decision Q1: 30 days).
"""

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Protocol

import httpx

DRAFT_TTL = timedelta(days=30)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def expiry() -> datetime:
    return datetime.now(UTC) + DRAFT_TTL


class DraftStore(Protocol):
    def create(self, design_id: str, draft: dict, token_hash: str) -> None: ...

    def get(self, token_hash: str) -> dict | None:
        """The live (unexpired, unsubmitted) draft for this token, or None."""

    def update(self, design_id: str, base_revision: int, draft: dict) -> bool:
        """Saves only if the stored revision is still base_revision; False means someone saved first."""


class SupabaseDraftStore:
    """Talks to the Data API with the project's secret key (service_role, server side only)."""

    def __init__(self, http: httpx.Client, url: str, secret_key: str):
        self._http = http
        self._url = f"{url.rstrip('/')}/rest/v1/designs"
        # Secret keys go on the apikey header only; they are not JWTs (Supabase API keys guide).
        self._headers = {"apikey": secret_key}

    def _send(self, method: str, prefer: str, **kwargs) -> httpx.Response:
        response = self._http.request(method, self._url, headers={**self._headers, "Prefer": prefer}, **kwargs)
        response.raise_for_status()
        return response

    def create(self, design_id: str, draft: dict, token_hash: str) -> None:
        self._send("POST", "return=minimal", json={
            "id": design_id, "origin": "customer", "draft": draft, "draft_revision": draft["revision"],
            "session_token_hash": token_hash, "expires_at": expiry().isoformat(),
        })

    def get(self, token_hash: str) -> dict | None:
        rows = self._send("GET", "return=representation", params={
            "select": "draft", "session_token_hash": f"eq.{token_hash}", "state": "eq.draft",
            "expires_at": f"gt.{datetime.now(UTC).isoformat()}",
        }).json()
        return rows[0]["draft"] if rows else None

    def update(self, design_id: str, base_revision: int, draft: dict) -> bool:
        rows = self._send("PATCH", "return=representation", params={
            "select": "id", "id": f"eq.{design_id}", "state": "eq.draft", "draft_revision": f"eq.{base_revision}",
        }, json={"draft": draft, "draft_revision": draft["revision"], "expires_at": expiry().isoformat()}).json()
        return bool(rows)


class MemoryDraftStore:
    """shortcut: drafts live in this process and vanish on restart; used by tests and when
    SUPABASE_URL is not set. Configure Supabase for anything beyond local development."""

    def __init__(self):
        self._rows: dict[str, dict] = {}

    def create(self, design_id: str, draft: dict, token_hash: str) -> None:
        self._rows[design_id] = {"draft": draft, "hash": token_hash, "expires_at": expiry()}

    def get(self, token_hash: str) -> dict | None:
        now = datetime.now(UTC)
        return next((r["draft"] for r in self._rows.values() if r["hash"] == token_hash and r["expires_at"] > now), None)

    def update(self, design_id: str, base_revision: int, draft: dict) -> bool:
        row = self._rows.get(design_id)
        if row is None or row["draft"]["revision"] != base_revision:
            return False
        row.update(draft=draft, expires_at=expiry())
        return True
