"""Admin panel: people, invites, role permissions (users.manage) and the audit log (audit.view)."""

import re
from dataclasses import asdict
from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app.api.admin_requests import Store, _write
from app.api.staff import require
from app.domain.permissions import validate_role_permissions
from app.repositories import admin as repo
from app.repositories.staff import StaffProfile
from app.schemas.response import ApiResponse

router = APIRouter(prefix="/staff")

Manager = Annotated[StaffProfile, Depends(require("users.manage"))]
Auditor = Annotated[StaffProfile, Depends(require("audit.view"))]
RoleKey = Annotated[str, Field(pattern=r"^[a-z_]{2,32}$")]
Action = Literal["request.assign", "quotation.price", "customer.delete_personal", "user.invite",
                 "user.deactivate", "user.role_change", "role.permissions_change"]


class PersonOut(BaseModel):
    id: str
    display_name: str
    email: str | None
    role_key: str
    active: bool
    last_sign_in_at: datetime | None


class InviteOut(BaseModel):
    id: str
    email: str
    role_key: str
    created_at: datetime


class People(BaseModel):
    people: list[PersonOut]
    invites: list[InviteOut]


class RoleOut(BaseModel):
    key: str
    name: str
    permissions: list[str]
    is_system: bool


class AuditOut(BaseModel):
    id: int
    at: datetime
    actor: str | None
    action: str
    target_kind: str
    target_id: str
    detail: dict[str, Any]


class AuditPage(BaseModel):
    rows: list[AuditOut]
    total: int
    page: int
    page_size: int


class InviteIn(BaseModel):
    email: str = Field(max_length=254)
    role: RoleKey

    @field_validator("email")
    @classmethod
    def normalise(cls, email: str) -> str:
        # Same shape check as the customer request form (app/api/drafts.py).
        email = email.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ValueError("Enter a valid email address")
        return email


class PersonIn(BaseModel):
    role: RoleKey | None = None
    active: bool | None = None


class RoleIn(BaseModel):
    permissions: list[str] = Field(max_length=20)


def _people_write(action):
    try:
        return _write(action)
    except HTTPException as error:
        if error.status_code == 409 and isinstance(error.__cause__, repo.Conflict) and error.__cause__.args:
            raise HTTPException(status_code=409, detail=str(error.__cause__)) from error.__cause__
        if error.status_code == 404:
            raise HTTPException(status_code=404, detail="Not found") from error.__cause__
        raise


@router.get("/users", response_model=ApiResponse[People])
def people(staff: Manager, admin: Store) -> ApiResponse[People]:
    found, invites = admin.list_people()
    return ApiResponse(success=True, data=People(people=[PersonOut(**asdict(p)) for p in found],
                                                 invites=[InviteOut(**asdict(i)) for i in invites]))


@router.post("/invites", response_model=ApiResponse[InviteOut])
def invite(body: InviteIn, staff: Manager, admin: Store) -> ApiResponse[InviteOut]:
    made = _people_write(lambda: admin.invite(body.email, body.role, staff.id))
    return ApiResponse(success=True, data=InviteOut(**asdict(made)))


@router.post("/invites/{invite_id}/revoke", response_model=ApiResponse[dict])
def revoke_invite(invite_id: UUID, staff: Manager, admin: Store) -> ApiResponse[dict]:
    if not admin.revoke_invite(str(invite_id), staff.id):
        raise HTTPException(status_code=404, detail="This invite is no longer open")
    return ApiResponse(success=True, data={"revoked": True})


@router.patch("/users/{user_id}", response_model=ApiResponse[PersonOut])
def set_person(user_id: str, body: PersonIn, staff: Manager, admin: Store) -> ApiResponse[PersonOut]:
    if user_id == staff.id and body.active is False:
        raise HTTPException(status_code=409, detail="You cannot deactivate your own account")
    person = _people_write(lambda: admin.set_person(user_id, body.role, body.active, staff.id))
    return ApiResponse(success=True, data=PersonOut(**asdict(person)))


@router.get("/roles", response_model=ApiResponse[list[RoleOut]])
def roles(staff: Manager, admin: Store) -> ApiResponse[list[RoleOut]]:
    return ApiResponse(success=True, data=[RoleOut(**asdict(r)) for r in admin.list_roles()])


@router.put("/roles/{key}", response_model=ApiResponse[RoleOut])
def set_role(key: RoleKey, body: RoleIn, staff: Manager, admin: Store) -> ApiResponse[RoleOut]:
    try:
        chosen = validate_role_permissions(key, body.permissions)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    role = _people_write(lambda: admin.set_role_permissions(key, chosen, staff.id))
    return ApiResponse(success=True, data=RoleOut(**asdict(role)))


@router.get("/audit", response_model=ApiResponse[AuditPage])
def audit_log(staff: Auditor, admin: Store, action: Action | None = None,
              page: Annotated[int, Query(ge=1, le=10_000)] = 1) -> ApiResponse[AuditPage]:
    rows, total = admin.list_audit(action, page)
    return ApiResponse(success=True, data=AuditPage(rows=[AuditOut(**asdict(r)) for r in rows], total=total,
                                                    page=page, page_size=repo.PAGE_SIZE))
