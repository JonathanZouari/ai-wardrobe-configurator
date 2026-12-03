"""Customer drafts kept on the server. The browser holds only an anonymous token, sent in the
X-Draft-Token header; a draft is reachable from the browser that created it and nowhere else."""

import secrets
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from app.db.drafts import DraftStore, token_hash
from app.domain.design_factory import build_design
from app.domain.operations import DomainError, apply_operations
from app.schemas.design import CreateDesignRequest, Design, Operation
from app.schemas.response import ApiResponse

router = APIRouter(prefix="/drafts")

DraftToken = Annotated[str, Header(alias="X-Draft-Token", min_length=32, max_length=128)]


class CreatedDraft(BaseModel):
    token: str
    design: Design


class OperationsBody(BaseModel):
    operations: list[Operation] = Field(min_length=1, max_length=50)


class RestoreBody(BaseModel):
    design: Design


def _store(request: Request) -> DraftStore:
    return request.app.state.draft_store


def _load(request: Request, token: str) -> Design:
    draft = _store(request).get(token_hash(token))
    if draft is None:
        raise HTTPException(status_code=404, detail="Draft not found or expired")
    return Design.model_validate(draft)


def _save(request: Request, current: Design, new: Design) -> Design:
    if not _store(request).update(current.design_id, current.revision, new.model_dump(mode="json")):
        raise HTTPException(status_code=409, detail="The design was changed elsewhere. Reload to continue.")
    return new


@router.post("", response_model=ApiResponse[CreatedDraft])
def create_draft(body: CreateDesignRequest, request: Request) -> ApiResponse[CreatedDraft]:
    request.app.state.draft_limiter.check(request)  # each call writes a row
    design = build_design(body.wardrobe_type, body.dimensions_mm, body.material_selections, body.template)
    token = secrets.token_urlsafe(32)
    _store(request).create(design.design_id, design.model_dump(mode="json"), token_hash(token))
    return ApiResponse(success=True, data=CreatedDraft(token=token, design=design))


@router.get("/current", response_model=ApiResponse[Design])
def get_draft(request: Request, token: DraftToken) -> ApiResponse[Design]:
    return ApiResponse(success=True, data=_load(request, token))


@router.post("/current/operations", response_model=ApiResponse[Design])
def apply_draft_operations(body: OperationsBody, request: Request, token: DraftToken) -> ApiResponse[Design]:
    current = _load(request, token)
    try:
        new = apply_operations(current, body.operations)
    except DomainError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return ApiResponse(success=True, data=_save(request, current, new))


@router.post("/current/restore", response_model=ApiResponse[Design])
def restore_draft(body: RestoreBody, request: Request, token: DraftToken) -> ApiResponse[Design]:
    """Undo: puts back an earlier state of this draft as a new revision."""
    current = _load(request, token)
    if body.design.design_id != current.design_id:
        raise HTTPException(status_code=400, detail="That design belongs to another draft")
    new = body.design.model_copy(update={"revision": current.revision + 1})
    return ApiResponse(success=True, data=_save(request, current, new))
