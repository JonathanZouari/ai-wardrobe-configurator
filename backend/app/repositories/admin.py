"""Admin panel reads and writes on quotation requests. Every write that the audit log covers records its
audit row in the same transaction. Contact hiding is the router's job: this layer returns full rows.
"""

from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from psycopg.types.json import Jsonb

from app.repositories.drafts import Connect

PAGE_SIZE = 50


class Conflict(Exception):
    """The value the caller last saw is no longer current."""


@dataclass(frozen=True)
class RequestRow:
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


@dataclass(frozen=True)
class Note:
    id: int | str
    author: str
    body: str
    created_at: datetime


@dataclass(frozen=True)
class Event:
    at: datetime
    kind: str  # "status" or an audit action such as "request.assign"
    actor: str | None
    detail: dict[str, Any]


@dataclass(frozen=True)
class Quotation:
    amount: Decimal
    includes_vat: bool
    valid_until: date | None
    status: str
    updated_at: datetime


@dataclass(frozen=True)
class RequestDetail:
    row: RequestRow
    customer_notes: str | None
    design: dict[str, Any]
    notes: list[Note]
    history: list[Event]
    quotation: Quotation | None


ROW_SQL = """select r.reference, r.customer_name, r.email, r.phone,
                    v.design->>'wardrobe_type',
                    (v.design->'dimensions_mm'->>'width')::int,
                    (v.design->'dimensions_mm'->>'height')::int,
                    (v.design->'dimensions_mm'->>'depth')::int,
                    r.status::text, r.submitted_at, cur.revision,
                    r.assigned_to::text, a.display_name, r.personal_deleted_at is not null
             from public.quotation_requests r
             join public.design_versions v on v.id = r.submitted_version_id
             join public.designs d on d.id = r.design_id
             join public.design_versions cur on cur.id = d.current_version_id
             left join public.staff_profiles a on a.id = r.assigned_to"""


# Same customer as the request whose reference is the parameter (used twice: phone, then email).
SAME_CUSTOMER = """(r.personal_deleted_at is null and (
      regexp_replace(r.phone, '[^0-9]', '', 'g') =
        (select regexp_replace(phone, '[^0-9]', '', 'g') from public.quotation_requests where reference = %s)
   or lower(r.email) = (select lower(email) from public.quotation_requests where reference = %s)))"""


def audit(conn, actor_id: str, action: str, target_kind: str, target_id: str, detail: dict[str, Any]) -> None:
    conn.execute(
        "insert into public.audit_log (actor_id, action, target_kind, target_id, detail) values (%s, %s, %s, %s, %s)",
        (actor_id, action, target_kind, target_id, Jsonb(detail)),
    )


def money(amount: Decimal | None) -> str | None:
    return None if amount is None else str(Decimal(amount).quantize(Decimal("0.01")))


class AdminStore:
    def __init__(self, connect: Connect):
        self._connect = connect

    # ---------------------------------------------------------------- reads
    def list_requests(self, status: str | None, date_from: date | None, date_to: date | None,
                      page: int) -> tuple[list[RequestRow], int]:
        where, params = [], []
        if status:
            where.append("r.status = %s::public.request_status")
            params.append(status)
        if date_from:
            where.append("r.submitted_at >= %s")
            params.append(date_from)
        if date_to:
            where.append("r.submitted_at < %s::date + 1")
            params.append(date_to)
        clause = f" where {' and '.join(where)}" if where else ""
        with self._connect() as conn:
            (total,) = conn.execute(f"select count(*) from public.quotation_requests r{clause}", params).fetchone()
            rows = conn.execute(
                f"{ROW_SQL}{clause} order by r.submitted_at desc, r.reference desc limit %s offset %s",
                [*params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
            ).fetchall()
        return [RequestRow(*r) for r in rows], total

    def get_request(self, ref: str) -> RequestDetail | None:
        with self._connect() as conn:
            found = conn.execute(f"{ROW_SQL} where r.reference = %s", (ref,)).fetchone()
            if found is None:
                return None
            request_id, notes_text, design = conn.execute(
                """select r.id, r.customer_notes, cur.design from public.quotation_requests r
                   join public.designs d on d.id = r.design_id
                   join public.design_versions cur on cur.id = d.current_version_id
                   where r.reference = %s""", (ref,)).fetchone()
            notes = [Note(*n) for n in conn.execute(
                """select n.id::text, s.display_name, n.body, n.created_at from public.staff_notes n
                   join public.staff_profiles s on s.id = n.staff_id
                   where n.request_id = %s order by n.created_at desc""", (request_id,))]
            history = [Event(*e) for e in conn.execute(
                """select e.created_at, 'status', s.display_name,
                          jsonb_build_object('from', e.from_status, 'to', e.to_status)
                   from public.request_events e left join public.staff_profiles s on s.id = e.staff_id
                   where e.request_id = %s
                   union all
                   select l.at, l.action, s.display_name, l.detail
                   from public.audit_log l left join public.staff_profiles s on s.id = l.actor_id
                   where l.target_kind = 'request' and l.target_id = %s
                   order by 1 desc""", (request_id, ref))]
            quote = conn.execute(
                """select amount, includes_vat, valid_until, status::text, updated_at from public.quotations
                   where request_id = %s order by created_at desc limit 1""", (request_id,)).fetchone()
        return RequestDetail(RequestRow(*found), notes_text, design, notes, history, quote and Quotation(*quote))

    def customer_requests(self, ref: str) -> list[RequestRow] | None:
        """The request `ref` and every other request with the same phone (digits) or email (any case)."""
        with self._connect() as conn:
            if conn.execute("select 1 from public.quotation_requests where reference = %s", (ref,)).fetchone() is None:
                return None
            rows = conn.execute(f"{ROW_SQL} where r.reference = %s or {SAME_CUSTOMER} order by r.submitted_at desc",
                                (ref, ref, ref)).fetchall()
        return [RequestRow(*r) for r in rows]

    def assignees(self) -> list[tuple[str, str]]:
        with self._connect() as conn:
            return [tuple(r) for r in conn.execute(
                "select id::text, display_name from public.staff_profiles where is_active order by display_name")]

    # ---------------------------------------------------------------- writes
    def _locked(self, conn, ref: str):
        found = conn.execute(
            """select id, status::text, assigned_to::text, design_id from public.quotation_requests
               where reference = %s for update""", (ref,)).fetchone()
        if found is None:
            raise LookupError(ref)
        return found

    def set_status(self, ref: str, expected: str, new: str, staff_id: str) -> str:
        with self._connect() as conn, conn.transaction():
            request_id, current, _, _ = self._locked(conn, ref)
            if current != expected:
                raise Conflict()
            if new != current:
                conn.execute("update public.quotation_requests set status = %s::public.request_status where id = %s",
                             (new, request_id))
                conn.execute("""insert into public.request_events (request_id, staff_id, from_status, to_status)
                                values (%s, %s, %s::public.request_status, %s::public.request_status)""",
                             (request_id, staff_id, current, new))
        return new

    def set_assignee(self, ref: str, expected: str | None, new: str | None, staff_id: str) -> None:
        with self._connect() as conn, conn.transaction():
            request_id, _, current, _ = self._locked(conn, ref)
            if current != expected:
                raise Conflict()
            if new is not None and conn.execute(
                    "select 1 from public.staff_profiles where id = %s and is_active", (new,)).fetchone() is None:
                raise ValueError("Choose an active person")
            if new == current:
                return
            conn.execute("update public.quotation_requests set assigned_to = %s where id = %s", (new, request_id))
            audit(conn, staff_id, "request.assign", "request", ref, {"from": current, "to": new})

    def add_note(self, ref: str, staff_id: str, body: str) -> Note:
        with self._connect() as conn, conn.transaction():
            request_id, *_ = self._locked(conn, ref)
            note_id, created = conn.execute(
                "insert into public.staff_notes (request_id, staff_id, body) values (%s, %s, %s) returning id::text, created_at",
                (request_id, staff_id, body)).fetchone()
            (author,) = conn.execute("select display_name from public.staff_profiles where id = %s", (staff_id,)).fetchone()
        return Note(note_id, author, body, created)

    def save_price(self, ref: str, staff_id: str, amount: Decimal, includes_vat: bool,
                   valid_until: date | None) -> Quotation:
        """Creates or updates the request's draft quotation on its current design version."""
        with self._connect() as conn, conn.transaction():
            request_id, _, _, design_id = self._locked(conn, ref)
            draft = conn.execute(
                """select id, amount from public.quotations where request_id = %s and status = 'draft'
                   order by created_at desc limit 1 for update""", (request_id,)).fetchone()
            if draft:
                saved = conn.execute(
                    """update public.quotations set amount = %s, includes_vat = %s, valid_until = %s,
                              design_version_id = (select current_version_id from public.designs where id = %s)
                       where id = %s
                       returning amount, includes_vat, valid_until, status::text, updated_at""",
                    (amount, includes_vat, valid_until, design_id, draft[0])).fetchone()
            else:
                saved = conn.execute(
                    """insert into public.quotations (request_id, design_id, design_version_id, amount, includes_vat,
                                                      valid_until, created_by)
                       values (%s, %s, (select current_version_id from public.designs where id = %s), %s, %s, %s, %s)
                       returning amount, includes_vat, valid_until, status::text, updated_at""",
                    (request_id, design_id, design_id, amount, includes_vat, valid_until, staff_id)).fetchone()
            old = money(draft[1]) if draft else None
            if old != money(amount):
                audit(conn, staff_id, "quotation.price", "request", ref, {"old": old, "new": money(amount)})
        return Quotation(*saved)

    def delete_personal(self, ref: str, staff_id: str, reason: str) -> list[str]:
        """Clears name, phone, email and notes on every request of this customer. The designs, quotations,
        notes and history stay. Running it again changes nothing and writes no second audit row."""
        with self._connect() as conn, conn.transaction():
            self._locked(conn, ref)
            refs = [r for (r,) in conn.execute(
                f"""update public.quotation_requests r
                    set customer_name = 'Deleted customer', phone = null, email = null, customer_notes = null,
                        personal_deleted_at = now()
                    where r.id in (select r.id from public.quotation_requests r
                                   where r.personal_deleted_at is null and (r.reference = %s or {SAME_CUSTOMER})
                                   for update)
                    returning r.reference""", (ref, ref, ref))]
            refs.sort()
            if refs:
                audit(conn, staff_id, "customer.delete_personal", "request", ref, {"reason": reason, "references": refs})
        return refs
