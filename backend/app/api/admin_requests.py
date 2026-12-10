"""Admin panel: quotation requests. Every route needs a signed-in staff member; writes need a permission.

Phone, email and the customer's own notes leave the server only for people who may see every
customer's contacts, or for the person the request is assigned to (spec section 5.3).
"""

from dataclasses import asdict
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_serializer, field_validator

from app.api.staff import Staff, require
from app.domain.permissions import sees_contacts
from app.repositories import admin as repo
from app.repositories.admin import AdminStore, Conflict, RequestDetail, RequestRow
from app.repositories.staff import StaffProfile
from app.schemas.response import ApiResponse

router = APIRouter(prefix="/staff")

Status = Literal["new", "under_review", "quoted", "closed"]
CHANGED = "This request changed. Reload to see the latest."
NOT_FOUND = "Request not found"
Ref = Annotated[str, Field(pattern=r"^QR-[0-9A-Za-z-]{1,40}$")]


class Row(BaseModel):
    reference: str
    customer_name: str
    email: str | None
    phone: str | None
    wardrobe_type: str
    width_mm: int
    height_mm: int
    depth_mm: int
    status: str
    submitted_at: datetime
    revision: int
    assigned_to: str | None
    assigned_name: str | None
    personal_deleted: bool


class Page(BaseModel):
    rows: list[Row]
    total: int
    page: int
    page_size: int


class NoteOut(BaseModel):
    id: str
    author: str
    body: str
    created_at: datetime


class EventOut(BaseModel):
    at: datetime
    kind: str
    actor: str | None
    detail: dict[str, Any]


class QuotationOut(BaseModel):
    amount: Decimal
    includes_vat: bool
    valid_until: date | None
    status: str
    updated_at: datetime

    @field_serializer("amount")
    def two_places(self, amount: Decimal) -> str:
        return str(amount.quantize(Decimal("0.01")))


class Detail(Row):
    customer_notes: str | None
    design: dict[str, Any]
    notes: list[NoteOut]
    history: list[EventOut]
    quotation: QuotationOut | None


class Person(BaseModel):
    id: str
    display_name: str


class StatusChange(BaseModel):
    expected: Status
    status: Status


class AssigneeChange(BaseModel):
    expected: str | None
    staff_id: str | None


class NoteIn(BaseModel):
    body: str = Field(max_length=5000)

    @field_validator("body")
    @classmethod
    def not_blank(cls, body: str) -> str:
        if not body.strip():
            raise ValueError("Write a note first")
        return body.strip()


class DeleteIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class PriceIn(BaseModel):
    amount: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    includes_vat: bool = True
    valid_until: date | None = None


def store(request: Request) -> AdminStore:
    admin = request.app.state.admin_store
    if admin is None:
        raise HTTPException(status_code=503, detail="The admin panel needs the database")
    return admin


Store = Annotated[AdminStore, Depends(store)]


def visible(row: RequestRow, staff: StaffProfile) -> dict[str, Any]:
    data = asdict(row)
    if not sees_contacts(staff.permissions, staff.id, row.assigned_to):
        data["email"] = data["phone"] = None
    return data


def detail_out(detail: RequestDetail, staff: StaffProfile) -> Detail:
    shown = sees_contacts(staff.permissions, staff.id, detail.row.assigned_to)
    return Detail(**visible(detail.row, staff), customer_notes=detail.customer_notes if shown else None,
                  design=detail.design, notes=[NoteOut(**asdict(n) | {"id": str(n.id)}) for n in detail.notes],
                  history=[EventOut(**asdict(e)) for e in detail.history],
                  quotation=detail.quotation and QuotationOut(**asdict(detail.quotation)))


def found(admin: AdminStore, ref: str) -> RequestDetail:
    detail = admin.get_request(ref)
    if detail is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return detail


@router.get("/requests", response_model=ApiResponse[Page])
def list_requests(staff: Staff, admin: Store, status: Status | None = None,
                  date_from: Annotated[date | None, Query(alias="from")] = None,
                  date_to: Annotated[date | None, Query(alias="to")] = None,
                  page: Annotated[int, Query(ge=1, le=10_000)] = 1) -> ApiResponse[Page]:
    rows, total = admin.list_requests(status, date_from, date_to, page)
    return ApiResponse(success=True, data=Page(rows=[Row(**visible(r, staff)) for r in rows], total=total,
                                               page=page, page_size=repo.PAGE_SIZE))


@router.get("/assignees", response_model=ApiResponse[list[Person]])
def assignees(staff: Staff, admin: Store) -> ApiResponse[list[Person]]:
    return ApiResponse(success=True, data=[Person(id=i, display_name=n) for i, n in admin.assignees()])


@router.get("/requests/{ref}", response_model=ApiResponse[Detail])
def get_request(ref: Ref, staff: Staff, admin: Store) -> ApiResponse[Detail]:
    return ApiResponse(success=True, data=detail_out(found(admin, ref), staff))


def _write(action):
    try:
        return action()
    except LookupError as error:
        raise HTTPException(status_code=404, detail=NOT_FOUND) from error
    except Conflict as error:
        raise HTTPException(status_code=409, detail=CHANGED) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.patch("/requests/{ref}/status", response_model=ApiResponse[dict])
def set_status(ref: Ref, body: StatusChange, admin: Store,
               staff: Annotated[StaffProfile, Depends(require("requests.change_status"))]) -> ApiResponse[dict]:
    status = _write(lambda: admin.set_status(ref, body.expected, body.status, staff.id))
    return ApiResponse(success=True, data={"status": status})


@router.patch("/requests/{ref}/assignee", response_model=ApiResponse[dict])
def set_assignee(ref: Ref, body: AssigneeChange, admin: Store,
                 staff: Annotated[StaffProfile, Depends(require("requests.assign"))]) -> ApiResponse[dict]:
    _write(lambda: admin.set_assignee(ref, body.expected, body.staff_id, staff.id))
    return ApiResponse(success=True, data={"assigned_to": body.staff_id})


@router.post("/requests/{ref}/notes", response_model=ApiResponse[NoteOut])
def add_note(ref: Ref, body: NoteIn, staff: Staff, admin: Store) -> ApiResponse[NoteOut]:
    note = _write(lambda: admin.add_note(ref, staff.id, body.body))
    return ApiResponse(success=True, data=NoteOut(**asdict(note) | {"id": str(note.id)}))


@router.put("/requests/{ref}/quotation", response_model=ApiResponse[QuotationOut])
def save_price(ref: Ref, body: PriceIn, admin: Store,
               staff: Annotated[StaffProfile, Depends(require("requests.price"))]) -> ApiResponse[QuotationOut]:
    quote = _write(lambda: admin.save_price(ref, staff.id, body.amount, body.includes_vat, body.valid_until))
    return ApiResponse(success=True, data=QuotationOut(**asdict(quote)))


@router.get("/requests/{ref}/customer", response_model=ApiResponse[list[Row]])
def customer(ref: Ref, staff: Staff, admin: Store) -> ApiResponse[list[Row]]:
    detail = found(admin, ref)
    if not sees_contacts(staff.permissions, staff.id, detail.row.assigned_to):
        raise HTTPException(status_code=403, detail="Contact details are visible to the assigned person")
    rows = admin.customer_requests(ref) or []
    return ApiResponse(success=True, data=[Row(**visible(r, staff)) for r in rows])


@router.post("/requests/{ref}/customer/delete-personal", response_model=ApiResponse[dict])
def delete_personal(ref: Ref, body: DeleteIn, admin: Store,
                    staff: Annotated[StaffProfile, Depends(require("customers.delete_personal"))]) -> ApiResponse[dict]:
    refs = _write(lambda: admin.delete_personal(ref, staff.id, body.reason.strip()))
    return ApiResponse(success=True, data={"references": refs})
