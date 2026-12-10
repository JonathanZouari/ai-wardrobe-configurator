"""Who is active staff: profiles with their role and permissions, and first sign-in from an invite."""

from dataclasses import dataclass

from app.repositories.drafts import Connect

@dataclass(frozen=True)
class StaffProfile:
    id: str
    display_name: str
    role_key: str
    permissions: frozenset[str]
    email: str | None = None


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

    def touch_sign_in(self, user_id: str, email: str | None) -> None:
        """Records the last sign-in, at most every five minutes, and fills a missing email."""
        with self._connect() as conn:
            conn.execute(
                """update public.staff_profiles
                   set last_sign_in_at = now(), email = coalesce(email, lower(btrim(%s)))
                   where id = %s and (last_sign_in_at is null or last_sign_in_at < now() - interval '5 minutes')""",
                (email, user_id),
            )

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
