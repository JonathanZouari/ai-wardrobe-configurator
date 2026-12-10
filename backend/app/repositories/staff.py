"""Staff-side reads: who is active staff, and the quotation requests they work on."""

from dataclasses import dataclass
from datetime import datetime

from app.repositories.drafts import Connect

STATUSES = ("new", "under_review", "quoted", "closed")


@dataclass(frozen=True)
class StaffProfile:
    id: str
    display_name: str
    role_key: str
    permissions: frozenset[str]
    email: str | None = None


@dataclass(frozen=True)
class RequestSummary:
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


PROFILE_SQL = """select p.id::text, p.display_name, r.key, r.permissions, p.email
                  from public.staff_profiles p join public.staff_roles r on r.id = p.role_id"""


def _profile(row) -> StaffProfile | None:
    if row is None:
        return None
    user_id, name, role_key, permissions, email = row
    return StaffProfile(user_id, name, role_key, frozenset(permissions), email)


class StaffStore:
    def __init__(self, connect: Connect):
        self._connect = connect

    def active_profile(self, user_id: str) -> StaffProfile | None:
        with self._connect() as conn:
            row = conn.execute(
                f"{PROFILE_SQL} where p.id = %s and p.is_active",
                (user_id,),
            ).fetchone()
        return _profile(row)

    def claim_invite(self, user_id: str, email: str, display_name: str) -> StaffProfile | None:
        """First sign-in of an invited person: turn the open invite for this email into a profile."""
        with self._connect() as conn, conn.transaction():
            invite = conn.execute(
                """update public.staff_invites set used_at = now()
                   where email = lower(btrim(%s)) and used_at is null and revoked_at is null
                   returning role_id""",
                (email,),
            ).fetchone()
            if invite is None:
                return None
            conn.execute(
                """insert into public.staff_profiles (id, display_name, role_id, email, last_sign_in_at)
                   values (%s, %s, %s, lower(btrim(%s)), now())""",
                (user_id, display_name[:120], invite[0], email),
            )
            row = conn.execute(f"{PROFILE_SQL} where p.id = %s", (user_id,)).fetchone()
        return _profile(row)

    def list_requests(self, limit: int = 200) -> list[RequestSummary]:
        # shortcut: one page of the newest requests; add paging when there are more than `limit`.
        with self._connect() as conn:
            rows = conn.execute(
                """select r.reference, r.customer_name, r.email, r.phone,
                          v.design->>'wardrobe_type',
                          (v.design->'dimensions_mm'->>'width')::int,
                          (v.design->'dimensions_mm'->>'height')::int,
                          (v.design->'dimensions_mm'->>'depth')::int,
                          r.status::text, r.submitted_at, cur.revision
                   from public.quotation_requests r
                   join public.design_versions v on v.id = r.submitted_version_id
                   join public.designs d on d.id = r.design_id
                   join public.design_versions cur on cur.id = d.current_version_id
                   order by r.submitted_at desc
                   limit %s""",
                (limit,),
            ).fetchall()
        return [RequestSummary(*row) for row in rows]
