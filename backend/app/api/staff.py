"""Staff authentication with Supabase Auth (email and password) and staff-only endpoints.

The browser never talks to Supabase: sign-in goes through this API, which returns the Supabase
access token. Every staff request sends it as a bearer token; the API asks Supabase Auth who it
belongs to and then requires an active row in staff_profiles (PRD: authorization on the server).
"""

from dataclasses import asdict
from datetime import datetime
from typing import Annotated

import httpx
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from app.domain.permissions import can
from app.repositories.staff import StaffProfile, StaffStore
from app.schemas.response import ApiResponse

router = APIRouter(prefix="/staff")

SIGN_IN_FAILED = "Email or password is incorrect"
NOT_STAFF = "This account has no staff access"
NO_PERMISSION = "You do not have permission to do this"


class SignInRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class Session(BaseModel):
    access_token: str
    expires_in: int
    display_name: str


class Me(BaseModel):
    display_name: str
    role: str
    permissions: list[str]


class RequestRow(BaseModel):
    reference: str
    customer_name: str
    email: str
    phone: str
    wardrobe_type: str
    width_mm: int
    height_mm: int
    depth_mm: int
    status: str
    submitted_at: datetime
    revision: int


def _auth_url(request: Request, path: str) -> tuple[str, dict[str, str]]:
    settings = request.app.state.settings
    if not settings.supabase_url or not settings.supabase_publishable_key or request.app.state.staff_store is None:
        raise HTTPException(status_code=503, detail="Staff sign-in is not configured")
    return f"{settings.supabase_url.rstrip('/')}/auth/v1/{path}", {"apikey": settings.supabase_publishable_key}


def _auth_call(request: Request, method: str, path: str, **kwargs) -> httpx.Response:
    url, headers = _auth_url(request, path)
    try:
        return request.app.state.http.request(method, url, headers=headers | kwargs.pop("headers", {}),
                                              timeout=10, **kwargs)
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail="Staff sign-in is unavailable right now") from error


def _profile_for_token(request: Request, token: str) -> StaffProfile:
    response = _auth_call(request, "GET", "user", headers={"Authorization": f"Bearer {token}"})
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="Please sign in again")
    user = response.json()
    store: StaffStore = request.app.state.staff_store
    profile = store.active_profile(user["id"])
    if profile is None and user.get("email") and user.get("email_confirmed_at"):
        # An invited person signing in for the first time. The name is for display only;
        # user_metadata is user-editable, so it never decides access.
        meta = user.get("user_metadata") or {}
        name = str(meta.get("full_name") or meta.get("name") or user["email"].split("@")[0]).strip() or "Staff"
        profile = store.claim_invite(user["id"], user["email"], name)
    if profile is None:
        raise HTTPException(status_code=403, detail=NOT_STAFF)
    return profile


def _bearer(authorization: Annotated[str | None, Header()] = None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Please sign in")
    return token


def current_staff(request: Request, token: Annotated[str, Depends(_bearer)]) -> StaffProfile:
    return _profile_for_token(request, token)


Staff = Annotated[StaffProfile, Depends(current_staff)]


def require(key: str):
    """Dependency factory: the signed-in person, if their role has the permission `key`."""
    def check(staff: Staff) -> StaffProfile:
        if not can(staff.permissions, key):
            raise HTTPException(status_code=403, detail=NO_PERMISSION)
        return staff
    return check


@router.get("/google/start")
def google_start(request: Request) -> RedirectResponse:
    """Sends the browser to Supabase Auth's Google sign-in, which returns to the admin callback page."""
    url, _ = _auth_url(request, "authorize")
    origin = request.app.state.settings.cors_origin_list[0].rstrip("/")
    query = urlencode({"provider": "google", "redirect_to": f"{origin}/admin/callback.html"})
    return RedirectResponse(f"{url}?{query}", status_code=307)


@router.post("/sign-in", response_model=ApiResponse[Session])
def sign_in(body: SignInRequest, request: Request) -> ApiResponse[Session]:
    _auth_url(request, "")  # 503 before throttling when not configured
    request.app.state.sign_in_limiter.check(request)
    response = _auth_call(request, "POST", "token", params={"grant_type": "password"},
                          json={"email": body.email.strip(), "password": body.password})
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail=SIGN_IN_FAILED)
    tokens = response.json()
    profile = _profile_for_token(request, tokens["access_token"])
    return ApiResponse(success=True, data=Session(access_token=tokens["access_token"],
                                                  expires_in=tokens["expires_in"],
                                                  display_name=profile.display_name))


@router.post("/sign-out", response_model=ApiResponse[None])
def sign_out(request: Request, token: Annotated[str, Depends(_bearer)]) -> ApiResponse[None]:
    # Revokes the refresh tokens; the access token itself lives until it expires (one hour).
    _auth_call(request, "POST", "logout", headers={"Authorization": f"Bearer {token}"})
    return ApiResponse(success=True)


@router.get("/me", response_model=ApiResponse[Me])
def me(staff: Staff) -> ApiResponse[Me]:
    return ApiResponse(success=True, data=Me(display_name=staff.display_name, role=staff.role_key,
                                             permissions=sorted(staff.permissions)))


@router.get("/requests", response_model=ApiResponse[list[RequestRow]])
def list_requests(staff: Staff, request: Request) -> ApiResponse[list[RequestRow]]:
    rows = request.app.state.staff_store.list_requests()
    return ApiResponse(success=True, data=[RequestRow(**asdict(row)) for row in rows])
